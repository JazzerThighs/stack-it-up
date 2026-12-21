package io.github.jazzerthighs.stackitup

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.activity.result.ActivityResult
import androidx.annotation.Keep
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import app.tauri.annotation.*
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import kotlin.concurrent.thread

@Keep
@TauriPlugin(permissions = [
  Permission(strings = [Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT], alias = "nearby"),
  Permission(strings = [Manifest.permission.ACCESS_FINE_LOCATION], alias = "legacy")
])
class DevicesPlugin(private val host: Activity) : Plugin(host) {
  private val cube = SmartcubeRadio(host)
  private fun Invoke.done(state: String) = resolveObject(mapOf("status" to state))
  private fun Invoke.staged(): File {
    val args = getArgs()
    val token = args.getString("token")
    require(token.matches(Regex("[a-f0-9]{16}")))
    return File(host.cacheDir, "outgoing/.stack-$token.part").also {
      require(it.isFile && it.length() == args.getLong("size"))
    }
  }
  private fun Invoke.ui(action: () -> Unit) = host.runOnUiThread {
    try { action() } catch (_: Exception) { reject("System action unavailable.") }
  }
  private fun Invoke.io(action: () -> Unit) {
    thread(name = "stack-document") {
      try { action() } catch (_: Exception) { reject("Cannot access the selected document.") }
    }
  }
  private fun Invoke.picker(intent: Intent, callback: String) {
    try { startActivityForResult(this, intent.addCategory(Intent.CATEGORY_OPENABLE), callback) }
    catch (_: Exception) { reject("Document picker unavailable.") }
  }

  @Command fun exportFile(invoke: Invoke) = invoke.ui {
    val name = invoke.getArgs().getString("name")
    require(name.matches(Regex("[a-zA-Z0-9_-]{1,155}\\.(3mf|glb|json)")))
    val mime = when (name.substringAfterLast('.')) {
      "3mf" -> "model/3mf"
      "glb" -> "model/gltf-binary"
      else -> "application/json"
    }
    fun save() = invoke.picker(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
      type = mime
      putExtra(Intent.EXTRA_TITLE, name)
    }, "onSave")
    // Backups can contain private positions. Send them straight to the picker.
    if (name.endsWith(".json")) save()
    else AlertDialog.Builder(host).setTitle(name)
      .setPositiveButton("Save as") { _, _ -> save() }
      .setNeutralButton("Share") { _, _ -> shareModel(invoke, name, mime) }
      .setNegativeButton("Cancel") { _, _ -> invoke.done("cancelled") }
      .setOnCancelListener { invoke.done("cancelled") }.show()
  }

  @ActivityCallback fun onSave(invoke: Invoke, result: ActivityResult) {
    if (result.resultCode == Activity.RESULT_CANCELED) return invoke.done("cancelled")
    val uri = result.data?.data
    if (result.resultCode != Activity.RESULT_OK || uri?.scheme != "content") return invoke.reject("Missing destination.")
    invoke.io {
      val source = invoke.staged()
      val dest = requireNotNull(host.contentResolver.openOutputStream(uri, "w"))
      dest.use { output ->
        val count = source.inputStream().use { it.copyTo(output, 65536) }
        check(count == source.length())
        output.flush()
      }
      invoke.done("saved")
    }
  }

  @Command fun openBackup(invoke: Invoke) = invoke.ui {
    invoke.picker(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      type = "*/*"
      putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain", "application/octet-stream"))
    }, "onOpen")
  }
  @ActivityCallback fun onOpen(invoke: Invoke, result: ActivityResult) {
    if (result.resultCode == Activity.RESULT_CANCELED) return invoke.done("cancelled")
    val uri = result.data?.data
    if (result.resultCode != Activity.RESULT_OK || uri?.scheme != "content") return invoke.reject("Missing backup.")
    invoke.io {
      val bytes = ByteArrayOutputStream()
      val buffer = ByteArray(16384)
      requireNotNull(host.contentResolver.openInputStream(uri)).use { input ->
        while (true) {
          val n = input.read(buffer)
          if (n < 0) break
          require(n > 0 && bytes.size() + n <= 2097152)
          bytes.write(buffer, 0, n)
        }
      }
      invoke.resolveObject(mapOf("text" to bytes.toByteArray().decodeToString(throwOnInvalidSequence = true)))
    }
  }

  // The receiving app reads asynchronously, so keep only explicitly shared models
  // in a separate read-only grant directory. Prune them after a day on next launch.
  private val shares get() = File(host.cacheDir, "shared-models")
  init {
    thread(name = "stack-expire") {
      shares.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 86400000L }?.forEach { dir ->
        dir.listFiles()?.filter { it.isFile }?.forEach { it.delete() }
        dir.delete()
      }
    }
  }
  private fun shareModel(invoke: Invoke, name: String, mime: String) = invoke.io {
    val dir = File(shares, UUID.randomUUID().toString())
    check(dir.mkdirs())
    val copy = invoke.staged().copyTo(File(dir, name))
    val uri = FileProvider.getUriForFile(host, host.packageName + ".fileprovider", copy)
    invoke.ui {
      host.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
        type = mime
        putExtra(Intent.EXTRA_STREAM, uri)
        clipData = ClipData.newRawUri(name, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }, "Share model"))
      invoke.done("sharing")
    }
  }

  @Command fun shareText(invoke: Invoke) = invoke.ui {
    host.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
      type = "text/plain"
      putExtra(Intent.EXTRA_TEXT, invoke.getArgs().getString("text"))
    }, "Share with"))
    invoke.resolve()
  }
  @Command fun openLink(invoke: Invoke) = invoke.ui {
    host.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(invoke.getArgs().getString("url"))))
    invoke.resolve()
  }

  private val permissions get() = if (Build.VERSION.SDK_INT >= 31)
    listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
    else listOf(Manifest.permission.ACCESS_FINE_LOCATION)
  private fun allowed() = permissions.all { host.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

  @Command fun scan(invoke: Invoke) = invoke.ui {
    if (!cube.prepare(invoke)) return@ui
    if (allowed()) cube.scan(invoke)
    else requestPermissionForAlias(if (Build.VERSION.SDK_INT >= 31) "nearby" else "legacy", invoke, "afterPermission")
  }
  @PermissionCallback fun afterPermission(invoke: Invoke) {
    if (allowed()) cube.scan(invoke) else cube.denied(invoke)
  }
  @Command fun connect(invoke: Invoke) = invoke.ui { cube.connect(invoke) }
  @Command fun write(invoke: Invoke) = invoke.ui { cube.write(invoke) }
  @Command fun close(invoke: Invoke) = invoke.ui { cube.close(invoke) }
  override fun onStop(activity: AppCompatActivity) { cube.stop() }
  override fun onDestroy(activity: AppCompatActivity) { cube.stop() }
}
