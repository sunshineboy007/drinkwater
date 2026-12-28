import expo.modules.wateralarms.WidgetState;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.Instant;
import java.util.TimeZone;

public class WidgetStateTest {
  static final TimeZone zone = TimeZone.getTimeZone("Asia/Shanghai");
  static long ms(String hhmm) { return Instant.parse("2026-12-27T"+hhmm+":00+08:00").toEpochMilli(); }
  static void check(boolean ok) { if (!ok) throw new AssertionError(); }
  static WidgetState at(JSONObject s, JSONArray taps, String clock) throws Exception {
    return new WidgetState(s,taps,ms(clock),zone);
  }
  public static void main(String[] args) throws Exception {
    JSONObject s = new JSONObject().put("ready",true).put("enabled",true).put("date","2026-12-27")
      .put("base",1250).put("goal",2000).put("cup",250).put("start",1380).put("end",420)
      .put("interval",30).put("since",ms("12:11"));
    JSONArray taps = new JSONArray();
    WidgetState normal=at(s,taps,"12:29");
    check(!normal.due && normal.nextTime(ms("12:29"),zone)==ms("12:30"));
    check(at(s,taps,"12:30").due);
    JSONObject tap=new JSONObject().put("date","2026-12-27").put("key","a").put("time","12:31").put("ml",250);
    taps.put(tap);
    WidgetState done=at(s,taps,"12:31");
    check(done.total==1500 && done.recorded && !done.due && done.undoKey.equals("a"));
    check(done.nextMinute==756 && !at(s,taps,"12:36").recorded && at(s,taps,"13:00").due);
    taps.put(new JSONObject().put("date","2026-12-27").put("key","b").put("undo","a"));
    check(at(s,taps,"12:32").total==1250 && at(s,taps,"12:32").due);
    JSONArray rest=WidgetState.remaining(taps,"a");
    check(rest.length()==1 && rest.getJSONObject(0).getString("key").equals("b"));
    s.put("entries",new JSONArray().put(tap));
    check(at(s,rest,"12:33").total==1250 && at(s,rest,"12:33").undoKey.isEmpty());
    check(at(s,rest,"23:00").night && !at(s,rest,"23:00").due);
    check(!at(s,rest,"06:45").night && !at(s,rest,"06:45").due);
    check(at(s,rest,"18:00").night && !at(s,rest,"17:59").night);
    s.put("lighting","night").put("goal",1500);
    WidgetState met=at(s,new JSONArray(),"13:00");
    check(met.met && !met.due && met.night && met.nextMinute==1440);
    WidgetState tomorrow=new WidgetState(s,taps,ms("00:00")+86400000L,zone);
    check(tomorrow.total==0 && tomorrow.undoKey.isEmpty() && !tomorrow.due && tomorrow.nextMinute==420);
    s.put("enabled",false);
    check(!at(s,rest,"15:30").due);
    s.put("enabled",true).put("start",480).put("end",1320).put("since",0);
    check(!at(s,rest,"14:00").due && at(s,rest,"22:00").due);
    s.put("start",420).put("end",420);
    check(at(s,rest,"23:30").due);
    check(!at(new JSONObject(),new JSONArray(),"13:00").ready);
    JSONObject smart=new JSONObject().put("ready",true).put("enabled",true).put("smart",true)
      .put("date","2026-12-27").put("goal",500).put("cup",250).put("interval",60)
      .put("start",1380).put("end",420);
    JSONObject entry=new JSONObject().put("time","08:45").put("ml",250);
    smart.put("entries",new JSONArray().put(entry));
    JSONArray pending=new JSONArray();
    check(at(smart,pending,"08:46").recorded && at(smart,pending,"08:46").undoKey.isEmpty());
    check(!at(smart,pending,"09:00").due);
    check(at(smart,pending,"09:01").reminderLabel.equals("下次提醒 09:45"));
    check(at(smart,pending,"09:01").nextTime(ms("09:01"),zone)==ms("09:45"));
    check(at(smart,pending,"09:45").due);
    // A widget-only drink is projected before JS starts, including across process death.
    pending.put(new JSONObject().put("key","new").put("date","2026-12-27").put("time","09:50").put("ml",250));
    WidgetState reached=at(smart,pending,"09:50");
    check(reached.met && !reached.due && reached.reminderLabel.isEmpty());
    smart.put("goal",700);
    check(at(smart,pending,"09:51").recorded && at(smart,pending,"09:51").reminderLabel.equals("下次提醒 10:50"));
    check(!at(smart,pending,"10:45").due && at(smart,pending,"10:50").due);
    pending.put(new JSONObject().put("key","undo").put("date","2026-12-27").put("undo","new"));
    check(at(smart,pending,"10:00").due);
    smart.getJSONArray("entries").put(new JSONObject().put("time","07:15").put("ml",125));
    check(at(smart,pending,"09:05").latestMinute==525 && at(smart,pending,"09:05").nextMinute==585);
    check(!at(smart,pending,"23:15").due && at(smart,pending,"23:15").reminderLabel.equals("明天 07:00"));
    smart.put("start",600).put("end",610);
    check(!at(smart,pending,"10:11").due && at(smart,pending,"10:11").nextMinute==645);
    smart.put("start",1380).put("end",420);
    smart.put("enabled",false);
    check(!at(smart,pending,"09:45").due && at(smart,pending,"09:45").reminderLabel.isEmpty());
    smart.put("enabled",true).put("smart",false);
    check(at(smart,pending,"09:00").due);
    // Sunday, no new state has been sent by JS yet. Old snapshots stay usable.
    JSONObject mail = new JSONObject().put("date","2026-12-27").put("ready",true)
      .put("enabled",false).put("start",1380).put("end",420).put("interval",30);
    JSONArray empty = new JSONArray();
    check(at(mail,empty,"12:15").letterWeek.isEmpty());
    mail.put("mailWeek","2026-12-14").put("mailUnread",true);
    check(at(mail,empty,"12:15").letterWeek.equals("2026-12-14"));
    mail.put("enabled",true);
    WidgetState alert=at(mail,empty,"12:30");
    check(alert.due && alert.letterWeek.isEmpty());
    WidgetState justDrank=at(mail,new JSONArray().put(tap),"12:31");
    check(justDrank.recorded && justDrank.letterWeek.equals("2026-12-14") &&
          justDrank.total==250 && justDrank.undoKey.equals("a"));
    check(at(mail,empty,"23:01").letterWeek.equals("2026-12-14"));
    mail.put("mailUnread",false);
    check(at(mail,empty,"23:59").letterWeek.isEmpty());
    long monday = Instant.parse("2026-12-28T00:00:00+08:00").toEpochMilli();
    check(at(mail,empty,"23:59").nextTime(ms("23:59"),zone)==monday);
    check(new WidgetState(mail,empty,monday,zone).letterWeek.equals("2026-12-21"));
    // At the same instant the previous week has not ended in California.
    check(new WidgetState(mail,empty,monday,TimeZone.getTimeZone("America/Los_Angeles")).letterWeek.isEmpty());
    long later=Instant.parse("2027-01-11T01:40:00+08:00").toEpochMilli();
    check(new WidgetState(mail,empty,later,zone).letterWeek.equals("2027-01-04"));
    mail.put("mailWeek","2027-01-04").put("mailUnread",false);
    check(new WidgetState(mail,empty,later,zone).letterWeek.isEmpty());
    mail.put("mailUnread",true);
    check(at(mail,empty,"23:59").letterWeek.isEmpty());
    mail.put("ready",false);
    check(new WidgetState(mail,empty,later,zone).letterWeek.isEmpty());
    System.out.println("PASS unread envelope, due priority, Sunday catch-up, timezone, stale snapshot and rollover");
    System.out.println("PASS widget journal, undo, goal, day/night, rollover, quiet hours and reminder clock");
  }
}
