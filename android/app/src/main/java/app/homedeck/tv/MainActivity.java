package app.homedeck.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PendingIntent;
import android.app.PictureInPictureParams;
import android.app.RemoteAction;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.graphics.drawable.Icon;
import android.content.res.Configuration;
import android.os.Build;
import android.util.Rational;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.HashMap;
import java.util.Map;

/** HomeDeck's one screen: the web app (assets/www, the same files as the Samsung widget) in a
 *  transparent WebView, over a SurfaceView where the native player draws Live TV. */
public class MainActivity extends Activity {
    static MainActivity current;
    WebView web;
    SurfaceView video;
    NativePlayer player;
    Bridge bridge;
    Store store;
    boolean pageReady;
    /** Keys the page asked for (tizen.tvinputdevice.registerKey in android.js): the volume keys reach it
     *  only then, so they set Spotify's volume on Now playing and the box's volume everywhere else. */
    static volatile boolean volumeKeys = false;
    /** The phone app (web/mobile.js) says when Live TV plays on its own, so Home shrinks it to a window
     *  in a corner (picture in picture) instead of stopping it; the TV app never says so. */
    volatile boolean pipAllowed = false;
    /** Whether Live TV plays (not paused), for the window's play / pause button (the page says). */
    volatile boolean pipPlaying = true;
    /** Sound only (the window's headphones): Live TV plays on in the background (AudioService). */
    boolean soundOnly = false;
    private BroadcastReceiver pipReceiver;
    static final String PIP_ACT = "app.homedeck.PIP";
    /** In that window Live TV went on although the activity paused: it stops when the window is closed. */
    private boolean pipKept = false;

    boolean pageAlive() { return web != null && pageReady; }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        current = this;
        if (getIntent() != null && getIntent().getBooleanExtra(Wake.MARK, false)) Wake.wokeAt = System.currentTimeMillis();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        video = new SurfaceView(this);
        video.setVisibility(View.GONE);
        root.addView(video, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        // A new size (turned, unfolded, the picture-in-picture window): the picture is laid out again.
        root.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override public void onLayoutChange(View v, int l, int t, int r, int b, int ol, int ot, int or, int ob) {
                if (player != null && (r - l != or - ol || b - t != ob - ot)) player.relayout();
            }
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        // The Samsung widget may reach any server (config.xml <access origin="*">): playlists, guides
        // and the phone relays send no CORS headers. A page from the app's own files gets the same.
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        // The layout is a fixed 1920 × 1080 stage scaled to the screen; Android's font size must not grow it.
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setUserAgentString(s.getUserAgentString() + " HomeDeckAndroid/" + BuildConfigInfo.version(this));
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) { pageReady = true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String u = req.getUrl().toString();
                if (u.startsWith(Store.URL)) return recording(req);
                if (!u.startsWith(Bridge.ICON_PREFIX)) return null;
                byte[] png = bridge != null ? bridge.iconPng(u) : null;
                if (png == null) return new WebResourceResponse("image/png", null, 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
                return new WebResourceResponse("image/png", null, new ByteArrayInputStream(png));
            }
        });

        player = new NativePlayer(this, video);
        pipListen();
        store = new Store(this);
        bridge = new Bridge(this);
        web.addJavascriptInterface(bridge, "HomeDeckAndroid");
        web.loadUrl("file:///android_asset/www/index.html");
        web.requestFocus();
    }

    /** A file of a recording, for hls.js in the page (Store.URL + "<label>/<path>"). */
    private WebResourceResponse recording(WebResourceRequest req) {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Cache-Control", "no-store");
        String path = req.getUrl().getPath();
        File f = store != null && path != null ? store.served(path.startsWith("/") ? path.substring(1) : path) : null;
        if (f == null) return new WebResourceResponse("text/plain", null, 404, "Not found", h, new ByteArrayInputStream(new byte[0]));
        try { return new WebResourceResponse(Store.mime(f.getName()), null, 200, "OK", h, new FileInputStream(f)); }
        catch (Exception e) { return new WebResourceResponse("text/plain", null, 404, "Not found", h, new ByteArrayInputStream(new byte[0])); }
    }

    /** Runs a line of JavaScript in the page (on the UI thread). */
    void js(final String code) {
        runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(code, null); } });
    }

    // ---------- the remote ----------
    /** Android key → the key code the web app knows from the Samsung remote (main.js KEYS). */
    static int webKey(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_LEFT: return 37;
            case KeyEvent.KEYCODE_DPAD_UP: return 38;
            case KeyEvent.KEYCODE_DPAD_RIGHT: return 39;
            case KeyEvent.KEYCODE_DPAD_DOWN: return 40;
            case KeyEvent.KEYCODE_DPAD_CENTER: case KeyEvent.KEYCODE_ENTER: case KeyEvent.KEYCODE_NUMPAD_ENTER: case KeyEvent.KEYCODE_BUTTON_A: return 13;
            case KeyEvent.KEYCODE_BACK: case KeyEvent.KEYCODE_BUTTON_B: return 10009;
            case KeyEvent.KEYCODE_ESCAPE: return 27;
            case KeyEvent.KEYCODE_CHANNEL_UP: case KeyEvent.KEYCODE_PAGE_UP: return 427;
            case KeyEvent.KEYCODE_CHANNEL_DOWN: case KeyEvent.KEYCODE_PAGE_DOWN: return 428;
            case KeyEvent.KEYCODE_GUIDE: case KeyEvent.KEYCODE_TV: return 458;
            case KeyEvent.KEYCODE_INFO: return 457;
            case KeyEvent.KEYCODE_PROG_RED: return 403;
            case KeyEvent.KEYCODE_PROG_GREEN: return 404;
            case KeyEvent.KEYCODE_PROG_YELLOW: return 405;
            case KeyEvent.KEYCODE_PROG_BLUE: return 406;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case KeyEvent.KEYCODE_HEADSETHOOK: return 10252;
            case KeyEvent.KEYCODE_MEDIA_PLAY: return 415;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: return 19;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: return 417;
            case KeyEvent.KEYCODE_MEDIA_REWIND: return 412;
            case KeyEvent.KEYCODE_MEDIA_NEXT: return 10233;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS: return 10232;
            default: return 0;
        }
    }

    /** The volume keys, as the Samsung remote sends them (447, 448, 449), while the page wants them. */
    static int volumeKey(int code) {
        if (!volumeKeys) return 0;
        switch (code) {
            case KeyEvent.KEYCODE_VOLUME_UP: return 447;
            case KeyEvent.KEYCODE_VOLUME_DOWN: return 448;
            case KeyEvent.KEYCODE_VOLUME_MUTE: return 449;
            default: return 0;
        }
    }

    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        int code = webKey(e.getKeyCode());
        if (code == 0) code = volumeKey(e.getKeyCode());
        // Home, power and the rest stay with Android (volume too, unless the page asked); letters reach a focused text field.
        if (code == 0 || web == null || !pageReady) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_DOWN) js("window.HomeDeckKey&&HomeDeckKey('keydown'," + code + "," + (e.getRepeatCount() > 0) + ")");
        else if (e.getAction() == KeyEvent.ACTION_UP) js("window.HomeDeckKey&&HomeDeckKey('keyup'," + code + ",false)");
        return true;
    }

    // ---------- coming back ----------
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getBooleanExtra(Wake.MARK, false)) Wake.wokeAt = System.currentTimeMillis();
        // Home pressed (by Android, or by HomeService): the web app closes every panel (main.js goHome).
        if (pageReady) js("window.dispatchEvent(new Event('appcontrol'))");
    }

    // ---------- picture in picture and sound only (the phone app) ----------
    /** The window's shape and buttons: the headphones (sound only) and play / pause. On Android 12 and
     *  later it opens by itself when the app goes to the background while the page allows it (also with
     *  gestures and on a folded phone's outer screen); before that, onUserLeaveHint opens it. */
    private PictureInPictureParams pipParams() {
        float ratio = player != null ? player.ratio() : 0;
        if (ratio <= 0) ratio = 16f / 9f;
        ratio = Math.max(1f / 2.39f, Math.min(2.39f, ratio));
        java.util.List<RemoteAction> acts = new java.util.ArrayList<>();
        acts.add(pipAction(R.drawable.ic_pip_audio, R.string.pip_audio, "sound", 11));
        acts.add(pipAction(pipPlaying ? R.drawable.ic_pip_pause : R.drawable.ic_pip_play, pipPlaying ? R.string.pip_pause : R.string.pip_play, "playpause", 12));
        PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational(Math.round(ratio * 1000), 1000)).setActions(acts);
        if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(pipAllowed).setSeamlessResizeEnabled(true);
        return b.build();
    }
    private RemoteAction pipAction(int icon, int name, String what, int code) {
        Intent i = new Intent(PIP_ACT).setPackage(getPackageName()).putExtra("what", what);
        PendingIntent pi = PendingIntent.getBroadcast(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new RemoteAction(Icon.createWithResource(this, icon), getString(name), getString(name), pi);
    }
    /** The page's word changed (pipAllow, pipState): the window's settings follow. */
    void updatePip() {
        if (Build.VERSION.SDK_INT < 26) return;
        runOnUiThread(new Runnable() { @Override public void run() {
            try { setPictureInPictureParams(pipParams()); } catch (Exception e) { /* an activity without picture in picture (the TV app) */ }
        }});
    }
    private void pipListen() {
        if (Build.VERSION.SDK_INT < 26 || pipReceiver != null) return;
        pipReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                String what = i.getStringExtra("what");
                if ("sound".equals(what)) soundOnlyStart();
                else if ("playpause".equals(what)) js("window.HomeDeckKey&&(HomeDeckKey('keydown',10252,false),HomeDeckKey('keyup',10252,false))");
            }
        };
        IntentFilter f = new IntentFilter(PIP_ACT);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(pipReceiver, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(pipReceiver, f);
    }

    @Override protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (!pipAllowed || Build.VERSION.SDK_INT < 26 || Build.VERSION.SDK_INT >= 31) return;
        try { enterPictureInPictureMode(pipParams()); } catch (Exception e) { /* not allowed here: it stops as before */ }
    }

    @Override public void onPictureInPictureModeChanged(boolean in, Configuration c) {
        super.onPictureInPictureModeChanged(in, c);
        js("window.HomeDeckPip&&HomeDeckPip(" + in + ")");
    }

    private boolean inPip() { return Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode(); }

    /** The headphones: the window closes, the app goes to the background and Live TV's sound plays on,
     *  in the phone's media controls; the page is told, so it does not stop it (main.js HomeDeckSound). */
    void soundOnlyStart() {
        if (soundOnly || player == null) return;
        soundOnly = true;
        js("window.HomeDeckSound&&HomeDeckSound(true)");
        player.keepAwake(true);
        AudioService.start(this);
        moveTaskToBack(true);
    }
    /** Back in the app (stop: from the media controls, the sound stops as well). */
    void soundOnlyEnd(final boolean stop) {
        runOnUiThread(new Runnable() { @Override public void run() {
            if (!soundOnly) return;
            soundOnly = false;
            AudioService.stop(MainActivity.this);
            if (player != null) { player.keepAwake(false); if (stop) player.stopForPause(); else player.play(); }
            js("window.HomeDeckSound&&HomeDeckSound(false," + stop + ")");
        }});
    }

    @Override protected void onStop() {
        // Sound only: it plays on. Otherwise, no longer on the screen (the picture-in-picture window
        // closed, another app in front of the phone app): now Live TV stops, as it does for any other app.
        if (soundOnly) { pipKept = false; super.onStop(); return; }
        if (pipKept) { pipKept = false; if (player != null) player.stopForPause(); if (web != null) web.onPause(); }
        super.onStop();
    }

    @Override protected void onResume() {
        super.onResume();
        current = this;
        pipKept = false;
        if (soundOnly) soundOnlyEnd(false);
        if (web != null) { web.onResume(); web.resumeTimers(); }
    }

    @Override protected void onPause() {
        // The phone app (the page allows picture in picture, or sound only plays): it may still be on the
        // screen, in the window Android opens by itself after this (Android 12 and later, where the window
        // can come only after onPause) or beside another app; it stops in onStop, once it is not.
        if (inPip() || soundOnly || pipAllowed) { pipKept = !soundOnly; super.onPause(); return; }
        // The TV app: another app in front, Live TV stops (the page does so too on visibilitychange).
        if (player != null) player.stopForPause();
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        if (soundOnly) { soundOnly = false; AudioService.stop(this); }
        if (pipReceiver != null) { try { unregisterReceiver(pipReceiver); } catch (Exception e) { /* gone */ } pipReceiver = null; }
        if (player != null) player.release();
        if (web != null) { web.destroy(); web = null; }
        if (current == this) current = null;
        super.onDestroy();
    }

    // Back never leaves a home screen: the web app handles it (see dispatchKeyEvent).
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { }
}
