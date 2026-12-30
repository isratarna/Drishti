package expo.modules.drishtiaccessibility

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.delay

class DrishtiAccessibilityModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun isEnabled(): Boolean {
    val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
    val ours = ComponentName(context, DrishtiAccessibilityService::class.java)
    return enabled.orEmpty().split(':').any { ComponentName.unflattenFromString(it) == ours }
  }

  private suspend fun service(): DrishtiAccessibilityService {
    // Android connects the service shortly after the process starts.
    repeat(10) {
      DrishtiAccessibilityService.instance?.let { return it }
      if (isEnabled()) delay(200)
    }
    throw CodedException("Drishti's accessibility service is turned off.")
  }

  private fun launch(from: Context, intent: Intent) =
    from.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

  private fun findApp(name: String): Intent {
    val pm = context.packageManager
    val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
      .map { it.loadLabel(pm).toString() to it.activityInfo.packageName }
    val match = apps.firstOrNull { it.first.equals(name, ignoreCase = true) }
      ?: apps.firstOrNull { it.first.contains(name, ignoreCase = true) }
    return match?.let { pm.getLaunchIntentForPackage(it.second) }
      ?: throw CodedException("No app called \"$name\". Installed: ${apps.map { it.first }.distinct().sorted().joinToString()}")
  }

  override fun definition() = ModuleDefinition {
    Name("DrishtiAccessibility")

    Function("isEnabled") { isEnabled() }
    Function("openAccessibilitySettings") { launch(context, Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
    Function("trigger") { DrishtiTaskService.start(context) }
    Function("vibrate") { ms: Int ->
      context.getSystemService(Vibrator::class.java)
        .vibrate(VibrationEffect.createOneShot(ms.toLong(), VibrationEffect.DEFAULT_AMPLITUDE))
    }

    AsyncFunction("readScreen") Coroutine { -> service().readScreen() }
    AsyncFunction("takeScreenshot") Coroutine { -> service().screenshot() }
    AsyncFunction("tap") Coroutine { id: Int -> service().tap(id) }
    AsyncFunction("tapAt") Coroutine { x: Double, y: Double -> service().tapAt(x.toFloat(), y.toFloat()) }
    AsyncFunction("typeText") Coroutine { id: Int, text: String -> service().typeText(id, text) }
    AsyncFunction("scroll") Coroutine { direction: String -> service().scroll(direction) }
    AsyncFunction("press") Coroutine { key: String -> service().press(key) }
    // Started from the service: Android blocks background activity starts from anything else.
    AsyncFunction("openApp") Coroutine { name: String -> launch(service(), findApp(name)) }
    AsyncFunction("openUrl") Coroutine { url: String ->
      if (!url.startsWith("https://")) throw CodedException("Only https links can be opened.")
      launch(service(), Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }
  }
}
