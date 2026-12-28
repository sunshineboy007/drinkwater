package expo.modules.wateralarms;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A projection of today's entries plus taps awaiting the app's durable acknowledgement. */
public final class WidgetState {
  public final String date, time, undoKey;
  public final long total, unknown;
  public final boolean ready, night, due, met, recorded;
  public final int goal, cup, lastMl, nextMinute, latestMinute;
  public final String reminderLabel, letterWeek;

  // The application may not have run since Sunday. Project only the week key;
  // JS reconciles all pending taps and generates the actual postcard on launch.
  private static String unreadWeek(JSONObject snapshot, long now, TimeZone zone) {
    String known = snapshot.optString("mailWeek", "");
    if (known.isEmpty()) return ""; // Pre-1.7.5 snapshot
    Calendar c = Calendar.getInstance(zone, Locale.US);
    c.setTimeInMillis(now);
    int offset = (c.get(Calendar.DAY_OF_WEEK) + 5) % 7;
    c.add(Calendar.DAY_OF_MONTH, -7 - offset);
    String week = clock("yyyy-MM-dd", c.getTimeInMillis(), zone);
    int delta = week.compareTo(known);
    return delta > 0 || (delta == 0 && snapshot.optBoolean("mailUnread")) ? week : "";
  }

  static String clock(String format, long now, TimeZone zone) {
    SimpleDateFormat f = new SimpleDateFormat(format, Locale.US);
    f.setTimeZone(zone);
    return f.format(now);
  }

  public static JSONArray remaining(JSONArray taps, String through) throws JSONException {
    if (through.isEmpty()) return taps;
    for (int i=0; i<taps.length(); i++) {
      if (!through.equals(taps.getJSONObject(i).getString("key"))) continue;
      JSONArray rest = new JSONArray();
      for (int j=i+1; j<taps.length(); j++) rest.put(taps.get(j));
      return rest;
    }
    throw new JSONException("Unknown widget acknowledgement");
  }

  public WidgetState(JSONObject s, JSONArray taps, long now, TimeZone zone) throws JSONException {
    ready = s.optBoolean("ready");
    date = clock("yyyy-MM-dd", now, zone);
    time = clock("HH:mm", now, zone);
    int minute = WaterPlan.minute(now, zone);
    String mode = s.optString("lighting", "auto");
    boolean auto = "auto".equals(mode);
    night = auto ? minute < 360 || minute >= 1080 : "night".equals(mode);
    boolean sameDay = date.equals(s.optString("date"));
    goal = s.optInt("goal", 2000);
    cup = s.optInt("cup", 250);
    unknown = sameDay ? s.optLong("unknown") : 0;
    long amount = sameDay ? s.optLong("base") : 0;
    LinkedHashMap<String,JSONObject> entries = new LinkedHashMap<>();
    JSONArray rows = s.optJSONArray("entries");
    if (sameDay && rows != null) for (int i=0; i<rows.length(); i++) {
      JSONObject entry = rows.getJSONObject(i);
      String key = entry.optString("key");
      entries.put(key.isEmpty() ? "app:"+i : key, entry);
    }
    for (int i=0; i<taps.length(); i++) {
      JSONObject tap = taps.getJSONObject(i);
      if (!date.equals(tap.getString("date"))) continue;
      if (tap.has("undo")) entries.remove(tap.getString("undo"));
      else entries.put(tap.getString("key"), tap);
    }
    int latest = -1, recentMl = 0;
    JSONObject last = null;
    for (JSONObject entry : entries.values()) {
      last = entry;
      amount += entry.getInt("ml");
      String t = entry.getString("time");
      int m = Integer.parseInt(t.substring(0,2))*60 + Integer.parseInt(t.substring(3));
      if (m <= minute && m >= latest) {
        latest = m;
        recentMl = entry.getInt("ml");
      }
    }
    latestMinute = latest;
    total = amount;
    met = (sameDay && s.optBoolean("legacyMet")) ||
      total - (sameDay ? s.optLong("partial") : 0) >= goal;
    undoKey = last == null ? "" : last.optString("key");
    lastMl = recentMl;
    int age = latest < 0 ? 1440 : minute - latest;
    recorded = age >= 0 && age < 5;
    // Re-evaluate even if the notification channel was blocked or delivery was delayed.
    int start = s.optInt("start",1380), end = s.optInt("end",420);
    int step = s.optInt("interval",30);
    int elapsed = (minute-end+1440)%1440;
    int span = start == end ? 1440 : (start-end+1440)%1440;
    boolean reminders = ready && !met && s.optBoolean("enabled");
    int[] regular = WaterPlan.slots(start,end,step,-1,false);
    int[] today = s.optBoolean("smart") ? WaterPlan.slots(start,end,step,latest,met) : regular;
    int slot = -1, upcoming = 1440;
    for (int m : today) {
      if (m <= minute) slot = Math.max(slot,m);
      else upcoming = Math.min(upcoming,m);
    }
    long slotTime = now - now%60000 - (minute-slot)*60000L;
    due = reminders && elapsed < span && slot >= 0 && (start == end || slot >= minute - elapsed) && latest < slot &&
      slotTime >= s.optLong("since");
    letterWeek = ready && !due ? unreadWeek(s, now, zone) : "";
    if (reminders) {
      boolean tomorrow = upcoming == 1440;
      int target = upcoming;
      if (tomorrow) for (int m : regular) target = Math.min(target,m);
      reminderLabel = (tomorrow ? "明天 " : "下次提醒 ") +
        String.format(Locale.US, "%02d:%02d",target / 60,target % 60);
    } else reminderLabel = "";
    int next = 1440;
    if (auto && minute < 1080) next = minute < 360 ? 360 : 1080;
    if (recorded) next = Math.min(next, latest+5);
    if (reminders) {
      if (start > minute) next = Math.min(next,start);
      next = Math.min(next,upcoming);
    }
    nextMinute = next;
  }

  public long nextTime(long now, TimeZone zone) {
    Calendar c = Calendar.getInstance(zone);
    c.setTimeInMillis(now);
    if (nextMinute == 1440) c.add(Calendar.DATE,1);
    c.set(Calendar.HOUR_OF_DAY, nextMinute/60%24);
    c.set(Calendar.MINUTE,nextMinute%60);
    c.set(Calendar.SECOND,0);
    c.set(Calendar.MILLISECOND,0);
    return c.getTimeInMillis();
  }
}
