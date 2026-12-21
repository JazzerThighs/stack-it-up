package io.github.jazzerthighs.stackitup

import android.annotation.SuppressLint
import android.app.Activity
import android.bluetooth.*
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.annotation.Keep
import app.tauri.annotation.InvokeArg
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

@Keep
@InvokeArg
class ScanArgs {
  var session: Long = 0
  var all = false
  lateinit var events: Channel
}

// The same fixed endpoints are compiled into the Windows host. Never take
// service IDs, addresses or command permissions from the picker.
private class CubeProfile(source: JSONObject) {
  val service = UUID.fromString(source.getString("service"))
  val state = UUID.fromString(source.getString("state"))
  val motion = source.optString("motion").takeIf { it.isNotEmpty() }?.let { UUID.fromString(it) }
  val verifyByTurn = source.optBoolean("verifyByTurn")
  val command = source.optString("command").takeIf { it.isNotEmpty() }?.let { UUID.fromString(it) }
  val address = source.optBoolean("address")
  private val requireName = source.optBoolean("requireName")
  private val prefixes = source.getJSONArray("prefixes").let { a -> List(a.length()) { a.getString(it) } }
  private val writes = source.getJSONArray("writes").let { a -> List(a.length()) { a.getInt(it) } }
  private val single = source.optJSONArray("single")?.let { a -> List(a.length()) { a.getInt(it) } }.orEmpty()
  fun named(name: String) = prefixes.any { name.startsWith(it, true) }
  fun matches(id: UUID, name: String) = service == id && (!requireName || named(name))
  fun validPacket(sensor: Boolean, bytes: List<Int>) = when {
    sensor -> motion != null && bytes.size == 20
    verifyByTurn -> bytes.isNotEmpty() && bytes.first() > 0 && 1 + bytes.first() * 6 <= bytes.size
    command == null -> bytes.size == 20
    single.isNotEmpty() -> bytes.size in 5..512
    else -> bytes.size in 16..512
  }
  fun accepts(data: JSONArray) = data.length() in writes || (data.length() == 1 && data.getInt(0) in single)
}

// All mutable state belongs to the main looper. Each callback checks the
// originating scanner/GATT object before dispatching to the current session.
@SuppressLint("MissingPermission") // DevicesPlugin gates scanning on the OS permission result.
@Suppress("DEPRECATION")
class SmartcubeRadio(private val host: Activity) {
  private val main = Handler(Looper.getMainLooper())
  private val profiles by lazy {
    val data = host.assets.open("smartcubes.json").bufferedReader().use { JSONArray(it.readText()) }
    List(data.length()) { CubeProfile(data.getJSONObject(it)) }
  }
  private var profile: CubeProfile? = null
  private var state: BluetoothGattCharacteristic? = null
  private var motion: BluetoothGattCharacteristic? = null
  private var selectedName = ""
  private val notifyId = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
  private val adapter get() = host.getSystemService(BluetoothManager::class.java)?.adapter
  private val candidates = mutableMapOf<BluetoothDevice, String>()
  private var session: ScanArgs? = null
  private var scanner: ScanCallback? = null
  private var gatt: BluetoothGatt? = null
  private var pending: Invoke? = null
  private var writing: Invoke? = null
  private var command: BluetoothGattCharacteristic? = null
  private var discovering = false
  private fun clock() = SystemClock.elapsedRealtimeNanos() / 1000000.0
  private fun owns(invoke: Invoke) = session?.session == invoke.getArgs().getLong("session")
  private fun stopScan() {
    val previous = scanner ?: return
    scanner = null
    runCatching { adapter?.bluetoothLeScanner?.stopScan(previous) }
  }
  fun stop(notify: Boolean = true) {
    val active = session
    session = null
    stopScan()
    val previous = gatt
    gatt = null
    profile = null
    selectedName = ""
    state = null
    motion = null
    command = null
    candidates.clear()
    discovering = false
    pending?.reject("Cube connection closed.")
    pending = null
    writing?.reject("Cube disconnected.")
    writing = null
    runCatching { previous?.disconnect() }
    runCatching { previous?.close() }
    if (notify) active?.events?.sendObject(mapOf("kind" to "lost"))
  }
  fun close(invoke: Invoke) {
    if (owns(invoke)) stop(false)
    invoke.resolve()
  }
  fun prepare(invoke: Invoke): Boolean {
    stop()
    session = invoke.parseArgs(ScanArgs::class.java)
    pending = invoke
    return true
  }
  fun denied(invoke: Invoke) {
    if (pending !== invoke) return
    pending = null
    invoke.resolveObject(mapOf("status" to "denied"))
    stop(false)
  }
  fun scan(invoke: Invoke) {
    if (pending !== invoke) return
    val request = session ?: return
    val callback = object : ScanCallback() {
      override fun onScanFailed(errorCode: Int) { main.post { if (scanner === this) stop() } }
      override fun onScanResult(callbackType: Int, result: ScanResult) {
        main.post {
          if (scanner !== this) return@post
          val device = result.device
          val label = result.scanRecord?.deviceName ?: runCatching { device.name }.getOrNull().orEmpty()
          if (!request.all && profiles.none { profile ->
              profile.named(label) || result.scanRecord?.serviceUuids.orEmpty().any { profile.matches(it.uuid, label) }
            }) return@post
          val previous = candidates[device]
          if (previous == null && candidates.size >= 64) return@post
          if (previous != null && (previous.isNotEmpty() || label.isEmpty())) return@post
          candidates[device] = label.take(48)
          request.events.sendObject(mapOf("kind" to "found", "index" to candidates.keys.indexOf(device), "name" to candidates[device]))
        }
      }
    }
    try {
      val radio = requireNotNull(adapter?.bluetoothLeScanner)
      scanner = callback
      radio.startScan(callback)
      pending = null
      invoke.resolveObject(mapOf("status" to "ready"))
    } catch (_: Exception) { stop(false) }
  }

  fun connect(invoke: Invoke) {
    if (!owns(invoke) || scanner == null) return invoke.reject("Selection expired.")
    val device = candidates.keys.elementAtOrNull(invoke.getArgs().getInt("index")) ?: return invoke.reject("Invalid selection.")
    selectedName = candidates.getValue(device)
    stopScan()
    pending = invoke
    try { gatt = requireNotNull(device.connectGatt(host, false, callbacks, BluetoothDevice.TRANSPORT_LE)) }
    catch (_: Exception) { stop() }
  }

  private fun current(link: BluetoothGatt, action: () -> Unit) {
    main.post {
      if (link === gatt) {
        try { action() } catch (_: Exception) { stop() }
      }
    }
  }
  private fun discover(link: BluetoothGatt) {
    if (discovering) return
    discovering = true
    check(link.discoverServices())
  }
  private fun incompatible(reason: String = "unsupported") {
    pending?.resolveObject(mapOf("status" to reason))
    pending = null
    stop(false)
  }
  private fun ready(link: BluetoothGatt, initial: ByteArray? = null) {
    val selected = requireNotNull(profile)
    pending?.resolveObject(mapOf(
      "service" to selected.service.toString(), "state" to selected.state.toString(),
      "motion" to motion?.uuid?.toString(), "verifyByTurn" to selected.verifyByTurn,
      "command" to selected.command?.toString(), "name" to selectedName, "address" to selected.address,
      "mac" to if (selected.address) link.device.address else null, "clock" to clock(),
      "initial" to initial?.map { it.toInt() and 255 }
    ))
    pending = null
  }
  private fun packet(link: BluetoothGatt, c: BluetoothGattCharacteristic, data: ByteArray) {
    val at = clock()
    if (data.size !in 5..512) return
    val bytes = data.map { it.toInt() and 255 }
    current(link) {
      val sensor = c === motion
      if ((c === state || sensor) && profile?.validPacket(sensor, bytes) == true)
        session?.events?.sendObject(mapOf("kind" to "packet", "channel" to (if (sensor) "motion" else "state"),
          "at" to at, "bytes" to bytes))
    }
  }

  private fun subscribe(link: BluetoothGatt, input: BluetoothGattCharacteristic): Boolean {
    if (input.properties and BluetoothGattCharacteristic.PROPERTY_NOTIFY == 0) return false
    val descriptor = input.getDescriptor(notifyId) ?: return false
    if (!link.setCharacteristicNotification(input, true)) return false
    val enable = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
    if (Build.VERSION.SDK_INT >= 33) return link.writeDescriptor(descriptor, enable) == BluetoothStatusCodes.SUCCESS
    descriptor.value = enable
    return link.writeDescriptor(descriptor)
  }

  private val callbacks = object : BluetoothGattCallback() {
    override fun onConnectionStateChange(link: BluetoothGatt, status: Int, newState: Int) = current(link) {
      if (status != BluetoothGatt.GATT_SUCCESS || newState == BluetoothProfile.STATE_DISCONNECTED) stop()
      else if (newState == BluetoothProfile.STATE_CONNECTED && !discovering) {
        if (!link.requestMtu(128)) discover(link)
        else main.postDelayed({ current(link) { discover(link) } }, 1800)
      }
    }
    override fun onMtuChanged(link: BluetoothGatt, mtu: Int, status: Int) = current(link) { discover(link) }
    override fun onServicesDiscovered(link: BluetoothGatt, status: Int) = current(link) {
      check(status == BluetoothGatt.GATT_SUCCESS)
      val matches = link.services.mapNotNull { service ->
        profiles.find { it.matches(service.uuid, selectedName) }?.let { service to it }
      }
      if (matches.size != 1) return@current incompatible(if (matches.isEmpty()) "unsupported" else "ambiguous")
      val (service, selected) = matches.single()
      val input = service.getCharacteristic(selected.state) ?: return@current incompatible()
      if (selected.command == null) {
        if (!selected.verifyByTurn && input.properties and BluetoothGattCharacteristic.PROPERTY_READ == 0)
          return@current incompatible()
      } else {
        val output = service.getCharacteristic(selected.command) ?: return@current incompatible()
        val writable = BluetoothGattCharacteristic.PROPERTY_WRITE or BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE
        if (output.properties and writable == 0) return@current incompatible()
        command = output
      }
      profile = selected
      state = input
      motion = selected.motion?.let { service.getCharacteristic(it) }
      if (!subscribe(link, input)) incompatible()
    }
    override fun onDescriptorWrite(link: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) = current(link) {
      check(d.uuid == notifyId && pending != null)
      val sensor = motion
      if (sensor != null && d.characteristic === sensor) {
        if (status != BluetoothGatt.GATT_SUCCESS) motion = null
        return@current ready(link)
      }
      check(status == BluetoothGatt.GATT_SUCCESS && d.characteristic === state)
      // Android allows just one outstanding descriptor write. Enable the
      // optional sensor after the turn stream, falling back to face turns.
      if (sensor != null) {
        if (subscribe(link, sensor)) return@current
        motion = null
      }
      if (command == null && profile?.verifyByTurn != true) check(link.readCharacteristic(requireNotNull(state)))
      else ready(link)
    }
    override fun onCharacteristicRead(link: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray, status: Int) = current(link) {
      check(status == BluetoothGatt.GATT_SUCCESS && c === state && command == null &&
        profile?.verifyByTurn == false && pending != null)
      if (value.size != 20) incompatible() else ready(link, value)
    }
    override fun onCharacteristicRead(link: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) {
      if (Build.VERSION.SDK_INT < 33) onCharacteristicRead(link, c, c.value?.copyOf() ?: byteArrayOf(), status)
    }
    override fun onCharacteristicChanged(link: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray) {
      packet(link, c, value)
    }
    override fun onCharacteristicChanged(link: BluetoothGatt, c: BluetoothGattCharacteristic) {
      if (Build.VERSION.SDK_INT < 33) c.value?.let { packet(link, c, it) }
    }
    override fun onCharacteristicWrite(link: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) = current(link) {
      check(status == BluetoothGatt.GATT_SUCCESS && c === command)
      writing?.resolve()
      writing = null
    }
  }
  fun write(invoke: Invoke) {
    if (!owns(invoke) || writing != null || pending != null) return invoke.reject("Cube unavailable.")
    writing = invoke
    try {
      val link = requireNotNull(gatt)
      val target = requireNotNull(command)
      val data = invoke.getArgs().getJSONArray("bytes")
      require(profile?.accepts(data) == true)
      val bytes = ByteArray(data.length()) { data.getInt(it).toByte() }
      val type = if (target.properties and BluetoothGattCharacteristic.PROPERTY_WRITE != 0)
        BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT else BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
      if (Build.VERSION.SDK_INT >= 33) check(link.writeCharacteristic(target, bytes, type) == BluetoothStatusCodes.SUCCESS)
      else {
        target.writeType = type
        target.value = bytes
        check(link.writeCharacteristic(target))
      }
      main.postDelayed({ if (writing === invoke) stop() }, 5000)
    } catch (_: Exception) { stop() }
  }
}
