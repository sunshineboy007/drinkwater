package expo.modules.wateralarms;

import java.util.Calendar;
import java.util.TimeZone;
import java.util.TreeSet;

/** Local wall time shared by the native receiver and JVM regression tests. */
public final class WaterPlan {
  private WaterPlan() {}

  public static int minute(long at, TimeZone zone) {
    Calendar c = Calendar.getInstance(zone);
    c.setTimeInMillis(at);
    return c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE);
  }

  // The widget and both wakeups use the same local-minute calendar.
  public static int[] slots(int start, int end, int step, int latest, boolean met) {
    if (step <= 0 || step > 1440) throw new IllegalArgumentException("Invalid interval");
    if (met) return new int[0];
    int span = (start - end + 1440) % 1440;
    if (span == 0) span = 1440;
    if (latest < 0) {
      int[] regular = new int[(span + step - 1) / step];
      for (int i = 0; i < regular.length; i++) regular[i] = (end + i * step) % 1440;
      return regular;
    }
    // The first drink replaces the fixed grid. If quiet time interrupts a
    // cycle, resume at the next active opening, respecting the full interval.
    int[] times = new int[1440 / step + 2];
    int count = 0;
    for (int m = latest + step; m < 1440; m += step) {
      if ((m - end + 1440) % 1440 >= span) {
        if (end <= m) break;
        m = end;
      }
      times[count++] = m;
    }
    return java.util.Arrays.copyOf(times, count);
  }

  // Two independent wakeups. If the first receiver never runs, the second can
  // still restore the chain. A local minute missing during DST is skipped.
  public static long[] next(int[] slots, long now, TimeZone zone) {
    return next(slots, slots, now, zone);
  }

  public static long[] next(int[] today, int[] slots, long now, TimeZone zone) {
    if (slots.length == 0) return new long[0];
    TreeSet<Long> times = new TreeSet<>();
    Calendar day = Calendar.getInstance(zone);
    day.setTimeInMillis(now);
    day.set(Calendar.HOUR_OF_DAY, 12);
    for (int i = 0; i < 5 && times.size() < 2; i++, day.add(Calendar.DATE, 1)) {
      for (int slot : (i == 0 ? today : slots)) {
        if (slot < 0 || slot >= 1440) throw new IllegalArgumentException("Invalid minute");
        Calendar c = (Calendar) day.clone();
        c.set(Calendar.HOUR_OF_DAY, slot / 60);
        c.set(Calendar.MINUTE, slot % 60);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        long at = c.getTimeInMillis();
        if (at > now && minute(at, zone) == slot) times.add(at);
      }
    }
    if (times.size() < 2) throw new IllegalStateException("No upcoming reminders");
    return new long[] {times.pollFirst(), times.first()};
  }

  // Android may batch both wakeups. Handle the newest due slot before
  // replacing the alarms, even if the older broadcast arrived first.
  public static long latestDue(long first, long reserve, long now) {
    if (reserve > 0 && reserve <= now) return reserve;
    return first > 0 && first <= now ? first : 0;
  }

  public static boolean deliver(long due, long now, long previous, int start, int end, TimeZone zone) {
    if (due <= previous || now < due || now - due >= 10 * 60_000L) return false;
    int m = minute(now, zone);
    return start == end || (start < end ? m < start || m >= end : m >= end && m < start);
  }
}
