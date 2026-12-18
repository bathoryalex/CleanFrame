package app.homedeck.tv;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;

/** The phone app's sound only (the headphones in the picture-in-picture window, MainActivity): Live TV
 *  plays on in the background, its picture away, and shows in the phone's media controls (the
 *  notification shade, the quick settings' player) with its channel and programme, a play / pause
 *  button, and a tap that brings the app back. A foreground service of the media kind keeps it
 *  running; the player stays MainActivity's (NativePlayer). Declared in src/mobile only. */
public final class AudioService extends Service {
    private static final String CHANNEL = "livetv-sound";
    static final String ACT = "app.homedeck.SOUND";
    private static volatile AudioService live;
    private static volatile String title = "", text = "";
    private static volatile boolean playing = true;
    private MediaSession session;

    static void start(Context c) {
        Intent i = new Intent(c, AudioService.class);
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } catch (Exception e) { /* not allowed now */ }
    }
    static void stop(Context c) { try { c.stopService(new Intent(c, AudioService.class)); } catch (Exception e) { /* gone */ } }
    static boolean on() { return live != null; }
    /** What plays (the channel, its programme), for the controls. */
    static void info(String t, String sub) {
        t = t == null ? "" : t; sub = sub == null ? "" : sub;
        if (t.equals(title) && sub.equals(text)) return;
        title = t; text = sub;
        AudioService s = live;
        if (s != null) s.show();
    }

    @Override public void onCreate() {
        super.onCreate();
        live = this; playing = true;
        session = new MediaSession(this, "HomeDeckLiveTV");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { toggle(true); }
            @Override public void onPause() { toggle(false); }
            @Override public void onStop() { quit(); }
        });
        session.setSessionActivity(back());
        session.setActive(true);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.audio_channel), NotificationManager.IMPORTANCE_LOW));
        }
        Notification n = build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(8, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(8, n);
        show();
    }

    /** The player's own play and pause (the page's Pause works with the picture, which is away). */
    private void toggle(boolean play) {
        MainActivity a = MainActivity.current;
        if (a != null && a.player != null) { if (play) a.player.play(); else a.player.pause(); }
        playing = play;
        show();
    }
    private void quit() {
        MainActivity a = MainActivity.current;
        if (a != null) a.soundOnlyEnd(true);
        stopSelf();
    }

    private PendingIntent back() {
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        return PendingIntent.getActivity(this, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private PendingIntent self(String what, int code) {
        Intent i = new Intent(this, AudioService.class).setAction(ACT).putExtra("what", what);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @SuppressWarnings("deprecation")
    private Notification build() {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        Notification.Action act = new Notification.Action.Builder(playing ? R.drawable.ic_pip_pause : R.drawable.ic_pip_play,
            getString(playing ? R.string.pip_pause : R.string.pip_play), self(playing ? "pause" : "play", playing ? 2 : 3)).build();
        return b.setSmallIcon(R.drawable.ic_stat_tv)
            .setContentTitle(title.length() > 0 ? title : getString(R.string.app_name))
            .setContentText(text.length() > 0 ? text : getString(R.string.audio_running))
            .setContentIntent(back()).setDeleteIntent(self("stop", 4))
            .setOngoing(playing).setShowWhen(false).setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(act)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0))
            .build();
    }

    private void show() {
        if (session == null) return;
        session.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title.length() > 0 ? title : getString(R.string.app_name))
            .putString(MediaMetadata.METADATA_KEY_ARTIST, text.length() > 0 ? text : getString(R.string.audio_running))
            .build());
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, playing ? 1f : 0f)
            .build());
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        try { if (nm != null) nm.notify(8, build()); } catch (Exception e) { /* not allowed to show it: the sound plays on */ }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String what = intent != null && ACT.equals(intent.getAction()) ? intent.getStringExtra("what") : null;
        if ("play".equals(what)) toggle(true);
        else if ("pause".equals(what)) toggle(false);
        else if ("stop".equals(what)) quit();
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        live = null;
        if (session != null) { session.setActive(false); session.release(); session = null; }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
