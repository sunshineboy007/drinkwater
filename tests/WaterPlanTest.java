import expo.modules.wateralarms.WaterPlan;
import java.time.Instant;
import java.util.TimeZone;

public class WaterPlanTest {
  static long ms(String time) {return Instant.parse(time).toEpochMilli();}
  static void check(boolean ok) {if (!ok) throw new AssertionError();}
  public static void main(String[] args) {
    TimeZone cn=TimeZone.getTimeZone("Asia/Shanghai");
    long morning=ms("2026-12-26T23:00:00Z");
    int[] daily=WaterPlan.slots(1380,420,60,-1,false);
    int[] adjusted=WaterPlan.slots(1380,420,60,525,false);
    long nextDrink=morning+165*60000L;
    long[] alarms=WaterPlan.next(adjusted,daily,morning+120*60000L,cn);
    check(alarms[0]==nextDrink && alarms[1]==nextDrink+3600000L);
    check(WaterPlan.next(adjusted,daily,nextDrink,cn)[0]==alarms[1]);
    // Goal met or the next interval lands in overnight quiet time.
    for(int[] today:new int[][]{WaterPlan.slots(1380,420,60,525,true),WaterPlan.slots(1380,420,60,1350,false)}){
      check(today.length==0);
      long[] tomorrow=WaterPlan.next(today,daily,morning,cn);
      check(tomorrow[0]==morning+86400000L && tomorrow[1]==morning+90000000L);
    }
    check(WaterPlan.slots(1380,420,60,300,false)[0]==420);
    check(WaterPlan.slots(1380,420,60,400,false)[0]==460);
    check(WaterPlan.slots(720,840,60,705,false)[0]==840);
    check(WaterPlan.slots(420,420,15,1394,false)[0]==1409);
    for(int step:new int[]{15,30,45,60,90}) for(int start:new int[]{0,420,720,1380})
      for(int end:new int[]{0,420,655,1380}) for(int last=0;last<1440;last+=7){
        int previous=last;
        for(int m:WaterPlan.slots(start,end,step,last,false)){
          check(m>=previous+step && m<1440);
          check(start==end || (m-end+1440)%1440 < (start-end+1440)%1440);
          previous=m;
        }
      }
    int[] slots=new int[32];
    for(int i=0;i<32;i++) slots[i]=420+i*30;
    long[] times=WaterPlan.next(slots, morning-1,cn);
    check(times[0]==morning && times[1]==morning+1800000);
    check(WaterPlan.latestDue(times[0],times[1],morning-1)==0);
    check(WaterPlan.latestDue(times[0],times[1],morning)==morning);
    long batch=times[1]+120000;
    long latest=WaterPlan.latestDue(times[0],times[1],batch);
    check(latest==times[1] && WaterPlan.deliver(latest,batch,0,1380,420,cn));
    check(!WaterPlan.deliver(latest,batch,latest,1380,420,cn));
    long[] following=WaterPlan.next(slots,morning,cn);
    check(following[0]==times[1] && following[1]==morning+3600000);
    check(WaterPlan.next(slots,morning+16*3600000,cn)[0]==morning+86400000);
    check(WaterPlan.next(new int[0],morning,cn).length==0);
    check(WaterPlan.next(new int[]{420},morning,cn)[1]==morning+2*86400000);
    check(WaterPlan.deliver(morning,morning,0,1380,420,cn));
    check(!WaterPlan.deliver(morning,morning+1,morning,1380,420,cn));
    check(!WaterPlan.deliver(morning,morning-1,0,1380,420,cn));
    check(!WaterPlan.deliver(morning,morning+600000,0,1380,420,cn));
    check(!WaterPlan.deliver(morning,morning+120000,0,421,540,cn));
    check(WaterPlan.deliver(morning,morning+120000,0,420,420,cn));
    long midnight=morning+17*3600000;
    check(WaterPlan.next(new int[]{1430,5,20},midnight-1,cn)[0]==midnight+300000);
    check(!WaterPlan.deliver(midnight-60000,midnight,0,0,390,cn));
    TimeZone ny=TimeZone.getTimeZone("America/New_York");
    // 02:30 is skipped on spring forward. Do not move the reminder into 03:30.
    check(WaterPlan.next(new int[]{150},ms("2026-03-08T05:00:00Z"),ny)[0]==ms("2026-03-09T06:30:00Z"));
    long[] fall=WaterPlan.next(new int[]{90},ms("2026-11-01T04:00:00Z"),ny);
    check(fall[1]==ms("2026-11-02T06:30:00Z"));
    System.out.println("PASS local time, next two alarms, quiet periods, rollover, stale/duplicate, DST");
  }
}
