package app.homedeck.tv;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;

/** Planned recordings (assets/recordings.js through android.js HomeDeckWake): the box keeps one alarm,
 *  for the soonest. When it goes off, HomeDeck is woken in the background if it runs (its recording
 *  service keeps it going and ticks the page), or started otherwise; the page then records and, when
 *  it was started for this, goes back behind whatever was on. The times are kept, so the alarm is set
 *  again after the box restarts. */
public final class Wake extends BroadcastReceiver {
    static final String MARK = "homedeck.record";
    private static final String PREFS = "homedeck.wake", TIMES = "times";
    /** When HomeDeck was last started or woken for a recording (ms), for HomeDeckWake.woke(). */
    static volatile long wokeAt = 0;

    /** times: JSON array of ms; the soonest one still to come gets the alarm. */
    static void set(Context c, String times) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(TIMES, times == null ? "[]" : times).apply();
        arm(c);
    }

    static void arm(Context c) {
        long next = 0, now = System.currentTimeMillis();
        try {
            JSONArray a = new JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(TIMES, "[]"));
            for (int i = 0; i < a.length(); i++) { long t = a.optLong(i); if (t > now && (next == 0 || t < next)) next = t; }
        } catch (Exception e) { next = 0; }
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Wake.class).setAction(MARK), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        am.cancel(pi);
        if (next == 0) return;
        try {
            boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (exact) {
                PendingIntent show = PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(next, show), pi);
            } else if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
            else am.set(AlarmManager.RTC_WAKEUP, next, pi);
        } catch (SecurityException e) {
            am.set(AlarmManager.RTC_WAKEUP, next, pi);
        }
    }

    @Override public void onReceive(Context c, Intent i) {
        String what = i.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(what) || "android.intent.action.MY_PACKAGE_REPLACED".equals(what)) { arm(c); return; }
        if (!MARK.equals(what)) return;
        wokeAt = System.currentTimeMillis();
        RecordService.set(c, true);
        MainActivity a = MainActivity.current;
        if (a != null && a.pageAlive()) a.js("window.HomeDeckPulse&&HomeDeckPulse()");
        else {
            try { c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(MARK, true)); }
            catch (Exception e) { /* Android did not let it start: the recording waits until HomeDeck opens */ }
        }
        arm(c);
    }
}
