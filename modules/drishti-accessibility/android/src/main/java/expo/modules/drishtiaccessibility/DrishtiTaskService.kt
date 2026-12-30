package expo.modules.drishtiaccessibility

import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** Runs a command as a headless task: React Native pauses JS timers in the background otherwise. */
class DrishtiTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?) =
    HeadlessJsTaskConfig("DrishtiCommand", Arguments.createMap(), 0, true)

  // Not redelivered: a command must never start again on its own after a crash.
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    super.onStartCommand(intent, flags, startId)
    return START_NOT_STICKY
  }

  companion object {
    fun start(context: Context) {
      context.startService(Intent(context, DrishtiTaskService::class.java))
    }
  }
}
