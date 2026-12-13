package app.homedeck.tv;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/** Keeps HomeDeck running while a recording is under way or near (assets/recordings.js asks through
 *  HomeDeckWake.busy). Android may stop an app in the background, and may hold back the timers of a
 *  page that is not on screen; this foreground service keeps the app, the CPU (a partial wake lock)
 *  and the page's recorder going: every two seconds it calls HomeDeckPulse() in the page. */
public final class RecordService extends Service {
    private static final String CHANNEL = "recordings";
    private final Handler loop = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock lock;
    private static volatile boolean on = false;

    static void set(Context c, boolean want) {
        if (want == on) return;
        Intent i = new Intent(c, RecordService.class);
        try {
            if (want) { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); }
            else c.stopService(i);
            on = want;
        } catch (Exception e) { /* not allowed now: tried again with the next change */ }
    }

    private final Runnable pulse = new Runnable() {
        @Override public void run() {
            MainActivity a = MainActivity.current;
            if (a != null && a.pageAlive()) a.js("window.HomeDeckPulse&&HomeDeckPulse()");
            loop.postDelayed(this, 2000);
        }
    };

    @Override public void onCreate() {
        super.onCreate();
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.recordings_channel), NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, CHANNEL);
        } else b = new Notification.Builder(this);
        Notification n = b.setSmallIcon(android.R.drawable.presence_video_online).setContentTitle(getString(R.string.app_name))
            .setContentText(getString(R.string.recordings_running)).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(7, n);
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) { lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "homedeck:recording"); lock.setReferenceCounted(false); lock.acquire(4 * 3600 * 1000L); }
        loop.post(pulse);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) { return START_NOT_STICKY; }

    @Override public void onDestroy() {
        loop.removeCallbacks(pulse);
        if (lock != null && lock.isHeld()) lock.release();
        on = false;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
