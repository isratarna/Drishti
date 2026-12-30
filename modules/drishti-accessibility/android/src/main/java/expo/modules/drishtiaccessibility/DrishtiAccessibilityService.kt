package expo.modules.drishtiaccessibility

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Bitmap
import android.graphics.Path
import android.graphics.Rect
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.Display
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction
import expo.modules.kotlin.exception.CodedException
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume

private const val HOLD_MS = 600L
private const val MAX_NODES = 250
private const val MAX_LABEL = 300
private const val MAX_IMAGE_SIDE = 1280

class DrishtiAccessibilityService : AccessibilityService() {
  private val handler = Handler(Looper.getMainLooper())
  private var holdFired = false
  private val onHold = Runnable {
    holdFired = true
    DrishtiTaskService.start(this)
  }

  @Volatile private var nodes: List<AccessibilityNodeInfo> = emptyList()

  override fun onServiceConnected() {
    instance = this
  }

  override fun onDestroy() {
    instance = null
    super.onDestroy()
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

  override fun onInterrupt() = Unit

  /** Holding Volume Up starts a command; a short press still raises the volume. */
  override fun onKeyEvent(event: KeyEvent): Boolean {
    if (event.keyCode != KeyEvent.KEYCODE_VOLUME_UP) return false
    if (event.action == KeyEvent.ACTION_DOWN) {
      if (event.repeatCount == 0) {
        holdFired = false
        handler.postDelayed(onHold, HOLD_MS)
      }
    } else {
      handler.removeCallbacks(onHold)
      if (!holdFired && !event.isCanceled) {
        getSystemService(AudioManager::class.java).adjustSuggestedStreamVolume(
          AudioManager.ADJUST_RAISE, AudioManager.USE_DEFAULT_STREAM_TYPE, AudioManager.FLAG_SHOW_UI
        )
      }
    }
    return true
  }

  suspend fun readScreen(): Map<String, Any> {
    val root = awaitRoot()
    val found = mutableListOf<AccessibilityNodeInfo>()
    val out = mutableListOf<Map<String, Any>>()

    fun visit(node: AccessibilityNodeInfo, coveredBy: String) {
      if (!node.isVisibleToUser || out.size >= MAX_NODES) return
      val bounds = Rect().also(node::getBoundsInScreen)
      val interactive = node.isClickable || node.isEditable || node.isScrollable || node.isCheckable
      var label = ownLabel(node)
      if (label.isEmpty() && node.isClickable) label = childText(node)
      // A row's text is reported once, on the row, not again for every text view inside it.
      val redundant = !interactive && coveredBy.contains(label)
      if (!bounds.isEmpty && (interactive || label.isNotEmpty()) && !redundant) {
        val item = mutableMapOf<String, Any>(
          "id" to found.size,
          "role" to (node.className?.toString()?.substringAfterLast('.') ?: "View"),
          "label" to label.take(MAX_LABEL),
          "bounds" to listOf(bounds.left, bounds.top, bounds.right, bounds.bottom),
          "clickable" to node.isClickable,
          "editable" to node.isEditable,
          "scrollable" to node.isScrollable,
          "password" to node.isPassword,
          "focused" to node.isFocused
        )
        if (node.isCheckable) item["checked"] = node.isChecked
        found.add(node)
        out.add(item)
      }
      val covered = if (node.isClickable) label.take(MAX_LABEL) else coveredBy
      for (i in 0 until node.childCount) node.getChild(i)?.let { visit(it, covered) }
    }
    visit(root, "")
    nodes = found

    return mapOf("app" to appLabel(root.packageName?.toString() ?: ""), "nodes" to out)
  }

  suspend fun tap(id: Int) {
    val node = node(id)
    val target = generateSequence(node) { it.parent }.firstOrNull { it.isClickable }
    if (target?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) return
    val bounds = Rect().also(node::getBoundsInScreen)
    tapAt(bounds.exactCenterX(), bounds.exactCenterY())
  }

  suspend fun tapAt(x: Float, y: Float) = gesture(Path().apply { moveTo(x, y) }, 60)

  fun typeText(id: Int, text: String) {
    val node = node(id)
    if (node.isPassword) throw CodedException("Drishti does not type into password fields. Ask the user to type it.")
    node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
    val args = Bundle().apply {
      putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
    }
    if (!node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) {
      throw CodedException("This element does not accept text. Tap it first, then read the screen again.")
    }
  }

  suspend fun scroll(direction: String) {
    val (action, fallback) = when (direction) {
      "up" -> AccessibilityAction.ACTION_SCROLL_UP to AccessibilityAction.ACTION_SCROLL_BACKWARD
      "down" -> AccessibilityAction.ACTION_SCROLL_DOWN to AccessibilityAction.ACTION_SCROLL_FORWARD
      "left" -> AccessibilityAction.ACTION_SCROLL_LEFT to null
      "right" -> AccessibilityAction.ACTION_SCROLL_RIGHT to null
      else -> throw CodedException("Unknown direction: $direction")
    }
    val candidates = mutableListOf<AccessibilityNodeInfo>()
    fun collect(node: AccessibilityNodeInfo) {
      if (!node.isVisibleToUser) return
      if (node.actionList.contains(action) || (node.isScrollable && node.actionList.contains(fallback))) candidates.add(node)
      for (i in 0 until node.childCount) node.getChild(i)?.let(::collect)
    }
    collect(awaitRoot())
    val target = candidates.maxByOrNull { Rect().also(it::getBoundsInScreen).run { width() * height() } }
    if (target != null) {
      val chosen = if (target.actionList.contains(action)) action else fallback!!
      if (target.performAction(chosen.id)) return
    }
    val w = resources.displayMetrics.widthPixels.toFloat()
    val h = resources.displayMetrics.heightPixels.toFloat()
    val path = Path()
    when (direction) {
      "down" -> { path.moveTo(w / 2, h * .75f); path.lineTo(w / 2, h * .25f) }
      "up" -> { path.moveTo(w / 2, h * .25f); path.lineTo(w / 2, h * .75f) }
      "right" -> { path.moveTo(w * .75f, h / 2); path.lineTo(w * .25f, h / 2) }
      else -> { path.moveTo(w * .25f, h / 2); path.lineTo(w * .75f, h / 2) }
    }
    gesture(path, 400)
  }

  fun press(key: String) {
    val done = when (key) {
      "back" -> performGlobalAction(GLOBAL_ACTION_BACK)
      "home" -> performGlobalAction(GLOBAL_ACTION_HOME)
      "recents" -> performGlobalAction(GLOBAL_ACTION_RECENTS)
      "notifications" -> performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS)
      "enter" -> (findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
        ?: throw CodedException("No text field is focused.")).performAction(AccessibilityAction.ACTION_IME_ENTER.id)
      else -> throw CodedException("Unknown key: $key")
    }
    if (!done) throw CodedException("Android refused the key: $key")
  }

  suspend fun screenshot(): Map<String, Any> {
    repeat(3) {
      when (val result = captureOnce()) {
        is ScreenshotResult -> return encode(result)
        ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT -> delay(400)
        else -> throw CodedException("Android did not allow a screenshot here (error $result).")
      }
    }
    throw CodedException("The screenshot failed. Try again.")
  }

  /** Either a ScreenshotResult or Android's Int error code. */
  private suspend fun captureOnce(): Any = suspendCancellableCoroutine { cont ->
    takeScreenshot(Display.DEFAULT_DISPLAY, mainExecutor, object : TakeScreenshotCallback {
      override fun onSuccess(screenshot: ScreenshotResult) = cont.resume(screenshot)
      override fun onFailure(errorCode: Int) = cont.resume(errorCode)
    })
  }

  private fun encode(shot: ScreenshotResult): Map<String, Any> {
    val full = shot.hardwareBuffer.use { buffer ->
      Bitmap.wrapHardwareBuffer(buffer, shot.colorSpace)?.copy(Bitmap.Config.ARGB_8888, false)
    } ?: throw CodedException("The screenshot could not be read.")
    val scale = minOf(1f, MAX_IMAGE_SIDE.toFloat() / maxOf(full.width, full.height))
    val small = Bitmap.createScaledBitmap(full, (full.width * scale).toInt(), (full.height * scale).toInt(), true)
    val bytes = ByteArrayOutputStream().also { small.compress(Bitmap.CompressFormat.JPEG, 70, it) }.toByteArray()
    return mapOf(
      "base64" to Base64.encodeToString(bytes, Base64.NO_WRAP),
      "width" to small.width,
      "height" to small.height,
      "scale" to full.width.toDouble() / small.width
    )
  }

  private suspend fun awaitRoot(): AccessibilityNodeInfo {
    // Android caches nodes and can return the screen from before a scroll. Before API 33, setting the
    // service info is the only way to clear that cache.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) clearCache() else serviceInfo = serviceInfo
    repeat(10) {
      rootInActiveWindow?.let { return it }
      delay(150)
    }
    throw CodedException("The screen cannot be read right now.")
  }

  private fun node(id: Int): AccessibilityNodeInfo =
    nodes.getOrNull(id)?.takeIf { it.refresh() }
      ?: throw CodedException("Element $id is no longer on screen. Read the screen again.")

  private suspend fun gesture(path: Path, durationMs: Long) {
    val gesture = GestureDescription.Builder()
      .addStroke(GestureDescription.StrokeDescription(path, 0, durationMs))
      .build()
    val completed = suspendCancellableCoroutine { cont ->
      val callback = object : GestureResultCallback() {
        override fun onCompleted(description: GestureDescription?) = cont.resume(true)
        override fun onCancelled(description: GestureDescription?) = cont.resume(false)
      }
      if (!dispatchGesture(gesture, callback, handler)) cont.resume(false)
    }
    if (!completed) throw CodedException("The touch did not go through.")
  }

  private fun ownLabel(node: AccessibilityNodeInfo): String {
    if (node.isPassword) return node.hintText?.toString().orEmpty()
    return listOf(node.text, node.contentDescription, node.hintText)
      .firstOrNull { !it.isNullOrBlank() }?.toString()?.trim().orEmpty()
  }

  private fun childText(node: AccessibilityNodeInfo): String {
    val parts = mutableListOf<String>()
    fun collect(parent: AccessibilityNodeInfo) {
      for (i in 0 until parent.childCount) {
        if (parts.sumOf { it.length } >= MAX_LABEL) return
        val child = parent.getChild(i) ?: continue
        if (!child.isVisibleToUser || child.isEditable) continue
        ownLabel(child).takeIf { it.isNotEmpty() }?.let(parts::add)
        collect(child)
      }
    }
    collect(node)
    return parts.joinToString(" ")
  }

  private fun appLabel(packageName: String): String = try {
    packageManager.getApplicationLabel(packageManager.getApplicationInfo(packageName, 0)).toString()
  } catch (_: android.content.pm.PackageManager.NameNotFoundException) {
    packageName
  }

  companion object {
    @Volatile
    var instance: DrishtiAccessibilityService? = null
      private set
  }
}
