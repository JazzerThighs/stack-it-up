package io.github.jazzerthighs.stackitup

import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var gameView: WebView? = null
  private val back = object : OnBackPressedCallback(true) {
    override fun handleOnBackPressed() {
      val view = gameView ?: return
      // dispatchEvent returns false when the game consumed this press.
      view.evaluateJavascript(
        "window.dispatchEvent(new Event('stack-it-up:back', {cancelable:true}))"
      ) { result ->
        if (result != "false" && gameView === view && !isFinishing && !isDestroyed) {
          isEnabled = false
          try {
            onBackPressedDispatcher.onBackPressed()
          } finally {
            isEnabled = true
          }
        }
      }
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    gameView = webView
    // Install after Tauri's history handler so it remains the fallback.
    webView.post {
      if (gameView === webView && !isDestroyed) {
        back.remove()
        onBackPressedDispatcher.addCallback(this, back)
      }
    }
  }

  override fun onPause() {
    gameView?.evaluateJavascript("window.dispatchEvent(new Event('stack-it-up:pause'))", null)
    super.onPause()
  }

  override fun onResume() {
    super.onResume()
    gameView?.evaluateJavascript("window.dispatchEvent(new Event('stack-it-up:resume'))", null)
  }

  override fun onDestroy() {
    gameView = null
    super.onDestroy()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    val darkBar = SystemBarStyle.dark(getColor(R.color.shell_background))
    enableEdgeToEdge(statusBarStyle = darkBar, navigationBarStyle = darkBar)
    super.onCreate(savedInstanceState)

    // The shared app positions its toolbar and game controls against the WebView edges.
    // Inset the parent so both the game and the diagnostics get a safe viewport.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val edges = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(edges.left, edges.top, edges.right, edges.bottom)
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(content)
  }
}
