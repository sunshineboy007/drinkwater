package expo.modules.wateralarms

import android.app.ActivityManager
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.util.TimeZone
import kotlin.concurrent.thread

private fun Context.exactAllowed() =
  Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
    getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

class WaterAlarmsModule : Module() {
  // Both lifecycle callbacks and the consuming function run on the main thread.
  private var pendingLetter: String? = null
  private fun extractLetter(intent: Intent?): String? {
    if (intent == null || intent.action != Widgets.LETTER) return null
    if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return null
    val week = intent.getStringExtra(Widgets.LETTER)
    intent.removeExtra(Widgets.LETTER)
    return week
  }

  private fun host() = requireNotNull(appContext.reactContext).applicationContext

  override fun definition() = ModuleDefinition {
    Name("WaterAlarms")
    Events("onWidgetTap")
    OnStartObserving { Widgets.onTap = { sendEvent("onWidgetTap", emptyMap<String,Any>()) } }
    OnStopObserving { Widgets.onTap = null }
    OnNewIntent { intent ->
      extractLetter(intent)?.let {
        pendingLetter = it
        Widgets.onTap?.invoke()
      }
    }
    AsyncFunction("takeWidgetLetter") {
      // Cold start has no OnNewIntent. Consume the launch extra once, even if
      // the activity also received a newer tap while JS was loading.
      val initial = extractLetter(appContext.currentActivity?.intent)
      val request = pendingLetter ?: initial
      pendingLetter = null
      request
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("widgetPending") { Widgets.pending(host()) }
    AsyncFunction("syncWidget") { snapshot: String, through: String ->
      Widgets.sync(host(), snapshot, through)
    }
    Function("canScheduleExactAlarms") { host().exactAllowed() }
    AsyncFunction("openSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val context = host()
        context.startActivity(
          Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
    }
    AsyncFunction("setDaily") { plan: String ->
      synchronized(Widgets) { Alarms(host()).configure(plan) }
    }
    AsyncFunction("testReminder") {
      synchronized(Widgets) { Alarms(host()).test() }
    }
    AsyncFunction("diagnostics") {
      synchronized(Widgets) { Alarms(host()).status() }
    }
  }
}

internal class Alarms(private val ctx: Context) {
  companion object {
    const val DUE = "expo.modules.wateralarms.DUE"
    const val TEST = "expo.modules.wateralarms.TEST"
    const val CHANNEL = "water-reminder-default"
  }

  private val prefs = ctx.getSharedPreferences("water-alarms-v1", Context.MODE_PRIVATE)
  private val manager = ctx.getSystemService(AlarmManager::class.java)
  private val notifications = ctx.getSystemService(NotificationManager::class.java)
  private val zone = TimeZone.getDefault()
  private val now get() = System.currentTimeMillis()
  private fun value(key: String) = prefs.getLong(key, 0)
  private fun upcoming() = listOf(value("first"), value("reserve")).filter { it > 0 }
  private fun latestDue(at: Long) = WaterPlan.latestDue(value("first"), value("reserve"), at)
  private fun saved() = JSONObject(prefs.getString("plan", "{}") ?: "{}")

  // URI identity keeps a replaced, already in-flight broadcast from delivering
  // a new plan early. The test never shares a PendingIntent with regular slots.
  private fun token(at: Long, test: Boolean = false): PendingIntent {
    val intent = Intent(ctx, WaterAlarmReceiver::class.java)
      .setAction(if (test) TEST else DUE)
      .setData(Uri.parse("water-alarm://local/$at"))
    return PendingIntent.getBroadcast(ctx, 0, intent, PendingIntent.FLAG_IMMUTABLE)
  }

  private fun arm(at: Long, test: Boolean = false): Boolean {
    val pi = token(at, test)
    if (ctx.exactAllowed()) {
      try {
        manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        return true
      } catch (_: SecurityException) {
        // Access can be revoked between checking and scheduling.
      }
    }
    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    return false
  }

  private fun today(plan: JSONObject, at: Long, regular: IntArray): IntArray {
    if (!plan.optBoolean("smart")) return regular
    val state = Widgets.model(ctx,at)
    return WaterPlan.slots(plan.getInt("quietStart"),plan.getInt("quietEnd"),
      plan.getInt("interval"),state.latestMinute,state.met)
  }

  // Called under the same lock as fire(), including when the JS process is gone.
  // A committed tap must never be retried just because the OS rejected an alarm.
  fun changed(before: WidgetState) {
    try {
      val plan = saved()
      if (!plan.optBoolean("smart")) return
      val at = now
      val current = Widgets.model(ctx,at)
      if (current.met || current.total > before.total || current.latestMinute > before.latestMinute)
        notifications.cancel("drinkwater",1)
      if (current.latestMinute != before.latestMinute || current.met != before.met ||
          current.date != before.date || prefs.getBoolean("failed",false)) install(plan,at)
    } catch (error: Exception) {
      prefs.edit().putBoolean("failed",true).commit()
      Log.e("WaterAlarms","Unable to update reminder after entry",error)
    }
  }

  private fun install(plan: JSONObject, after: Long) {
    val old = upcoming()
    val slots = plan.optJSONArray("slots")
    val minutes = IntArray(slots?.length() ?: 0) { slots!!.getInt(it) }
    val dates = WaterPlan.next(today(plan,after,minutes), minutes, after, zone)
    var exact = true
    try {
      for (at in dates) exact = arm(at) && exact
      check(prefs.edit().putString("plan", plan.toString())
        .putLong("first", dates.getOrNull(0) ?: 0L)
        .putLong("reserve", dates.getOrNull(1) ?: 0L)
        .putBoolean("precise", exact).putBoolean("failed", false).commit())
    } catch (error: Exception) {
      dates.filterNot { it in old }.forEach { manager.cancel(token(it)) }
      prefs.edit().putBoolean("failed", true).commit()
      throw error
    }
    old.filterNot { it in dates }.forEach { manager.cancel(token(it)) }
    if (dates.isEmpty()) {
      notifications.cancel("drinkwater",1)
      if (value("test") > 0) manager.cancel(token(value("test"), true))
      prefs.edit().remove("test").commit()
    }
  }

  fun configure(raw: String) {
    val plan = JSONObject(raw)
    val at = now
    val due = latestDue(at)
    val same = saved().optString("key") == plan.optString("key")
    if (same && due > 0 && plan.has("slots")) {
      // An OEM may remove alarms while keeping the stored plan. On resume
      // allow at most one recent reminder, never a backlog or a quiet-hour ping.
      fire(due, false, true)
    } else {
      install(plan, at)
    }
  }

  fun restore(clockChanged: Boolean) {
    if (clockChanged) prefs.edit().remove("consumed").commit()
    install(saved(), now)
  }

  fun test() {
    check(upcoming().isNotEmpty())
    val old = value("test")
    val due = now + 10_000
    arm(due, true)
    prefs.edit().putLong("test", due).commit()
    if (old > 0 && old != due) manager.cancel(token(old, true))
  }

  fun fire(scheduled: Long, test: Boolean, recovered: Boolean = false) {
    val plan = saved()
    val at = now
    if (test) {
      if (value("test") != scheduled || upcoming().isEmpty()) return
      prefs.edit().remove("test").commit()
      if (at - scheduled in 0L until 120_000L) post(plan, true)
      return
    }
    if (scheduled !in upcoming()) return
    val due = latestDue(at)
    if (due == 0L) { install(plan, at); return }
    val currentSlot = !plan.optBoolean("smart") ||
      (WidgetState.clock("yyyy-MM-dd",at,zone) == WidgetState.clock("yyyy-MM-dd",due,zone) &&
        WaterPlan.minute(due,zone) in today(plan,at,intArrayOf()))
    val allowed = currentSlot && WaterPlan.deliver(due, at, value("consumed"),
      plan.getInt("quietStart"), plan.getInt("quietEnd"), zone)
    // Claim before posting. All callbacks and JS calls share the same lock.
    prefs.edit().putLong("consumed", due).putLong("lastDue", due)
      .putLong("handled", at).putBoolean("recovered", recovered).commit()
    try {
      val result = if (allowed) post(plan, false) else "skipped"
      prefs.edit().putString("result", result).commit()
    } catch (error: Exception) {
      prefs.edit().putString("result", "error").commit()
      Log.e("WaterAlarms", "Notification submission failed", error)
    } finally {
      install(plan, now)
    }
  }

  private fun post(plan: JSONObject, test: Boolean): String {
    if (!notifications.areNotificationsEnabled()) return "blocked"
    if (Build.VERSION.SDK_INT >= 26) {
      if (notifications.getNotificationChannel(CHANNEL) == null) {
        notifications.createNotificationChannel(NotificationChannel(CHANNEL,
          "日常喝水提醒", NotificationManager.IMPORTANCE_DEFAULT))
      }
      if (notifications.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE) return "blocked"
    }
    val quotes = plan.getJSONArray("quotes")
    val index = (prefs.getInt("quote", -1) + 1) % quotes.length()
    val body = if (test) "测试提醒已送达" else quotes.getString(index)
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, CHANNEL)
      else Notification.Builder(ctx).setDefaults(Notification.DEFAULT_ALL)
    builder.setSmallIcon(R.drawable.water_reminder)
      .setContentTitle(plan.getString("title")).setContentText(body)
      .setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
    ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let { launch ->
      builder.setContentIntent(PendingIntent.getActivity(ctx, 0, launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    }
    notifications.notify("drinkwater", if (test) 2 else 1, builder.build())
    if (!test) prefs.edit().putInt("quote", index).commit()
    return "submitted"
  }

  fun status(): String = JSONObject()
    .put("next", value("first")).put("due", value("lastDue"))
    .put("handled", value("handled")).put("recovered", prefs.getBoolean("recovered", false))
    .put("result", prefs.getString("result", ""))
    .put("precise", prefs.getBoolean("precise", false))
    .put("failed", prefs.getBoolean("failed", false))
    .put("restricted", Build.VERSION.SDK_INT >= 28 &&
      ctx.getSystemService(ActivityManager::class.java).isBackgroundRestricted)
    .put("brand", Build.MANUFACTURER).toString()
}

class WaterAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync()
    thread(name = "WaterAlarmDispatch") {
      try {
        if (intent.action != Alarms.TEST) Widgets.refresh(context.applicationContext)
        synchronized(Widgets) {
          val engine = Alarms(context.applicationContext)
          when (intent.action) {
            Alarms.DUE, Alarms.TEST -> intent.data?.lastPathSegment?.toLongOrNull()?.let {
              engine.fire(it, intent.action == Alarms.TEST)
            }
            Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> engine.restore(true)
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED,
            AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED -> engine.restore(false)
          }
        }
      } catch (error: Exception) {
        Log.e("WaterAlarms", "Alarm dispatch failed", error)
      } finally {
        pending.finish()
      }
    }
  }
}
