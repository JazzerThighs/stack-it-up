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

@Keep
@InvokeArg
class ScanArgs {
  var session: Long = 0
  var all = false
  lateinit var events: Channel
}

// All mutable state belongs to the main looper. Each callback checks the
// originating scanner/GATT object before dispatching to the current session.
@SuppressLint("MissingPermission") // DevicesPlugin gates scanning on the OS permission result.
@Suppress("DEPRECATION")
class GanRadio(private val host: Activity) {
  private val main = Handler(Looper.getMainLooper())
  private val serviceId = UUID.fromString("00000010-0000-fff7-fff6-fff5fff4fff0")
  private val commandId = UUID.fromString("0000fff5-0000-1000-8000-00805f9b34fb")
  private val stateId = UUID.fromString("0000fff6-0000-1000-8000-00805f9b34fb")
  private val notifyId = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
  private val adapter get() = host.getSystemService(BluetoothManager::class.java)?.adapter
  private val candidates = mutableListOf<BluetoothDevice>()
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
          if (scanner !== this || candidates.size >= 64) return@post
          val device = result.device
          val label = result.scanRecord?.deviceName ?: runCatching { device.name }.getOrNull().orEmpty()
          if ((!request.all && !label.startsWith("GAN", true)) || device in candidates) return@post
          candidates.add(device)
          request.events.sendObject(mapOf("kind" to "found", "index" to candidates.lastIndex, "name" to label.take(48)))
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
    val device = candidates.getOrNull(invoke.getArgs().getInt("index")) ?: return invoke.reject("Invalid selection.")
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
  private fun packet(link: BluetoothGatt, id: UUID, data: ByteArray) {
    val at = clock()
    if (id != stateId || data.size !in 16..512) return
    val bytes = data.map { it.toInt() and 255 }
    current(link) { session?.events?.sendObject(mapOf("kind" to "packet", "at" to at, "bytes" to bytes)) }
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
      val service = requireNotNull(link.getService(serviceId))
      command = requireNotNull(service.getCharacteristic(commandId))
      val state = requireNotNull(service.getCharacteristic(stateId))
      check(link.setCharacteristicNotification(state, true))
      val descriptor = requireNotNull(state.getDescriptor(notifyId))
      val enable = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
      if (Build.VERSION.SDK_INT >= 33) check(link.writeDescriptor(descriptor, enable) == BluetoothStatusCodes.SUCCESS)
      else {
        descriptor.value = enable
        check(link.writeDescriptor(descriptor))
      }
    }
    override fun onDescriptorWrite(link: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) = current(link) {
      check(status == BluetoothGatt.GATT_SUCCESS && d.uuid == notifyId)
      pending?.resolveObject(mapOf("mac" to link.device.address, "clock" to clock()))
      pending = null
    }
    override fun onCharacteristicChanged(link: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray) {
      packet(link, c.uuid, value)
    }
    override fun onCharacteristicChanged(link: BluetoothGatt, c: BluetoothGattCharacteristic) {
      if (Build.VERSION.SDK_INT < 33) c.value?.let { packet(link, c.uuid, it) }
    }
    override fun onCharacteristicWrite(link: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) = current(link) {
      check(status == BluetoothGatt.GATT_SUCCESS && c.uuid == commandId)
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
      require(data.length() in 16..64)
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
