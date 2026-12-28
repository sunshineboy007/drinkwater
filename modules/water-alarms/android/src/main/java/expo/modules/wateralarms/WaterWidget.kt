package expo.modules.wateralarms

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.Executors

class WaterWidget : AppWidgetProvider() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync()
    val ctx = context.applicationContext
    val now = System.currentTimeMillis()
    Widgets.executor.execute {
      try {
        val action = intent.action
        if (action == Widgets.ADD || action == Widgets.UNDO) {
          try {
            val saved = Widgets.record(ctx, action, intent.data?.lastPathSegment, now)
            if (saved) runCatching { Widgets.onTap?.invoke() }
            else message(ctx,"记录已变化，请重新确认")
          } catch (err: Exception) {
            Log.e("WaterWidget","Tap failed",err)
            message(ctx,"无法保存，请打开应用检查记录")
          }
        }
        Widgets.render(ctx)
      } catch (err: Exception) {
        Log.e("WaterWidget","Widget refresh failed",err)
      } finally { pending.finish() }
    }
  }

  private fun message(ctx: Context, text: String) {
    Handler(Looper.getMainLooper()).post { Toast.makeText(ctx,text,Toast.LENGTH_SHORT).show() }
  }
}

internal object Widgets {
  const val ADD = "expo.modules.wateralarms.WIDGET_ADD"
  const val LETTER = "expo.modules.wateralarms.WIDGET_LETTER"
  const val UNDO = "expo.modules.wateralarms.WIDGET_UNDO"
  private const val REFRESH = "expo.modules.wateralarms.WIDGET_REFRESH"
  val executor = Executors.newSingleThreadExecutor()
  @Volatile var onTap: (() -> Unit)? = null
  private fun prefs(ctx:Context) = ctx.getSharedPreferences("water-widget-v1", Context.MODE_PRIVATE)
  private fun snapshot(ctx:Context) = JSONObject(prefs(ctx).getString("snapshot","{}")!!)
  @Synchronized fun pending(ctx:Context) = prefs(ctx).getString("taps","[]")!!

  @Synchronized fun model(ctx:Context,now:Long) =
    WidgetState(snapshot(ctx),JSONArray(pending(ctx)),now,TimeZone.getDefault())

  // Only acknowledge the prefix imported by JS. A tap between reading and
  // committing a snapshot must remain both visible and available to replay.
  @Synchronized fun sync(ctx:Context, json:String, through:String) {
    val old = snapshot(ctx)
    val next = JSONObject(json)
    val unchanged = listOf("enabled","interval","start","end","ready","smart").all { old.opt(it)==next.opt(it) }
    next.put("since", if (unchanged) old.optLong("since") else System.currentTimeMillis())
    val rest = WidgetState.remaining(JSONArray(pending(ctx)),through)
    if (through.isEmpty() && old.toString()==next.toString()) return
    val encoded = next.toString()
    // A read receipt changes the envelope only. Never dismiss or re-arm a drink alarm for it.
    val mailOnly = through.isEmpty() && old.optBoolean("mailUnread") != next.optBoolean("mailUnread") &&
      old.put("mailUnread", next.optBoolean("mailUnread")).toString() == encoded
    val before = if (mailOnly) null else model(ctx,System.currentTimeMillis())
    check(prefs(ctx).edit().putString("snapshot",encoded).putString("taps",rest.toString()).commit())
    if (before != null) Alarms(ctx).changed(before)
    refresh(ctx)
  }

  @Synchronized fun record(ctx:Context, action:String, token:String?, now:Long):Boolean {
    val taps = JSONArray(pending(ctx))
    val state = WidgetState(snapshot(ctx),taps,now,TimeZone.getDefault())
    if (!state.ready) return false
    val tap = JSONObject().put("key",UUID.randomUUID().toString())
      .put("time",state.time).put("date",state.date).put("ml",state.cup)
    if (action==UNDO) {
      if (state.undoKey.isEmpty() || token!=state.undoKey) return false
      tap.put("undo",state.undoKey)
    } else if (token!=state.cup.toString()) return false
    check(prefs(ctx).edit().putString("taps",taps.put(tap).toString()).commit())
    Alarms(ctx).changed(state)
    return true
  }

  fun refresh(ctx:Context) {
    executor.execute {
      try { render(ctx) } catch (err:Exception) { Log.e("WaterWidget","Refresh failed",err) }
    }
  }

  private fun broadcast(ctx:Context, action:String, key:String = "clock"):PendingIntent {
    val intent = Intent(ctx,WaterWidget::class.java).setAction(action)
      .setData(Uri.Builder().scheme("waterwidget").authority("local").appendPath(key).build())
    return PendingIntent.getBroadcast(ctx,0,intent,PendingIntent.FLAG_IMMUTABLE)
  }

  private fun schedule(ctx:Context, next:Long) {
    val alarms = ctx.getSystemService(AlarmManager::class.java)
    val intent = broadcast(ctx,REFRESH)
    if (next<=0) { alarms.cancel(intent); return }
    // The tile alone never wakes a sleeping phone. A regular reminder also
    // refreshes the tile. This path works with notifications disabled.
    try {
      if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
        alarms.setExact(AlarmManager.RTC,next,intent)
        return
      }
    } catch (_:SecurityException) { /* Precise access changed. */ }
    alarms.set(AlarmManager.RTC,next,intent)
  }

  fun render(ctx:Context) {
    val manager = AppWidgetManager.getInstance(ctx)
    val ids = manager.getAppWidgetIds(ComponentName(ctx,WaterWidget::class.java))
    if (ids.isEmpty()) { schedule(ctx,0); return }
    val now = System.currentTimeMillis()
    val zone = TimeZone.getDefault()
    val state = model(ctx,now)
    schedule(ctx, if (state.ready) state.nextTime(now,zone) else 0)
    val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
    // An explicit activity intent avoids browser/deep-link routing and receiver trampolines.
    // Separate identities keep a stale launcher view from opening a different week.
    val mail = if (launch != null && state.letterWeek.isNotEmpty()) {
      val intent = Intent(launch).setAction(LETTER).putExtra(LETTER, state.letterWeek)
      val request = state.letterWeek.replace("-", "").toInt()
      PendingIntent.getActivity(ctx, request, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    } else null
    val artwork = mutableMapOf<Float, android.graphics.Bitmap>()
    for (id in ids) {
      val opts = manager.getAppWidgetOptions(id)
      val width = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,320)
      val height = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,150)
      val aspect = if (height>0 && width>0) (width.toFloat()/height).coerceIn(1.65f,2.6f) else 2.15f
      val views = RemoteViews(ctx.packageName,R.layout.water_widget)
      views.setViewVisibility(R.id.water_loading,View.GONE)
      views.setImageViewBitmap(R.id.water_card,artwork.getOrPut(aspect) { WidgetCard.draw(ctx,state,aspect) })
      views.setViewVisibility(R.id.water_letter, if (mail != null) View.VISIBLE else View.INVISIBLE)
      if (mail != null) views.setOnClickPendingIntent(R.id.water_letter, mail)
      views.setContentDescription(R.id.water_card, if (state.ready)
        (if (state.due) "该喝水啦，" else if (state.reminderLabel.isNotEmpty()) state.reminderLabel+"，" else "") + "今日饮水 ${state.total} 毫升，目标 ${state.goal} 毫升，打开饮山"
        else "打开应用完成设置")
      if (launch!=null) views.setOnClickPendingIntent(R.id.water_root,
        PendingIntent.getActivity(ctx,0,launch,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
      views.setViewVisibility(R.id.water_add,if(state.ready) View.VISIBLE else View.GONE)
      views.setContentDescription(R.id.water_add,"记录 ${state.cup} 毫升")
      views.setOnClickPendingIntent(R.id.water_add,broadcast(ctx,ADD,state.cup.toString()))
      val undo = state.ready && state.undoKey.isNotEmpty()
      // INVISIBLE retains the exact hit area of the adjacent drink button.
      views.setViewVisibility(R.id.water_undo, if(undo) View.VISIBLE else View.INVISIBLE)
      if (undo) {
        views.setOnClickPendingIntent(R.id.water_undo,broadcast(ctx,UNDO,state.undoKey))
        views.setContentDescription(R.id.water_undo,"撤销上一杯 ${state.lastMl} 毫升")
      }
      manager.updateAppWidget(id,views)
    }
  }
}
