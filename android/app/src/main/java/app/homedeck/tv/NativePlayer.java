package app.homedeck.tv;

import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.SurfaceView;
import android.view.View;
import android.widget.FrameLayout;

import androidx.annotation.OptIn;
import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.Tracks;
import androidx.media3.common.VideoSize;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Live TV's player: ExoPlayer drawing on the SurfaceView under the page. assets/www/android.js
 *  gives the web app the part of Samsung's AVPlay it uses (open, prepareAsync, play, pause, stop,
 *  close, the listener, getTotalTrackInfo, getCurrentStreamInfo, setSelectTrack), so iptv.js plays
 *  the same way on both. Calls come from the page's bridge thread and run on the main thread;
 *  the track lists are kept ready for the page to read at once. */
@OptIn(markerClass = UnstableApi.class)
final class NativePlayer {
    private final MainActivity act;
    private final SurfaceView surface;
    private final Handler main = new Handler(Looper.getMainLooper());
    private ExoPlayer exo;
    private String url = "";
    /** android.js numbers each open(); events carry the number, so a late one from the last stream is dropped. */
    private volatile int gen;
    private boolean prepared, buffering, wantPlay;
    private MediaItem item;
    private long aheadMs;
    private volatile String total = "[]", currentInfo = "[]";
    /** Every track by the index the page knows it under: its group and its place in the group. */
    private volatile List<int[]> where = new ArrayList<>();
    private volatile Tracks tracks = Tracks.EMPTY;

    NativePlayer(MainActivity act, SurfaceView surface) { this.act = act; this.surface = surface; }

    /** Where the picture goes, in the page's 1920 × 1080 stage (webapis.avplay.setDisplayRect), and
     *  whether it keeps its shape inside that box (LETTER_BOX) or fills it (FULL_SCREEN). A box larger
     *  than the stage zooms in; the screen cuts off what falls outside. */
    private String method = "PLAYER_DISPLAY_MODE_LETTER_BOX";
    private float rx = 0, ry = 0, rw = 1920, rh = 1080, videoRatio = 0;

    void shape(final String m, final float x, final float y, final float w, final float h) {
        main.post(new Runnable() { @Override public void run() {
            if (m != null && m.length() > 0) method = m;
            if (w > 0 && h > 0) { rx = x; ry = y; rw = w; rh = h; }
            layout();
        }});
    }
    private void layout() {
        View parent = (View) surface.getParent();
        int pw = parent != null ? parent.getWidth() : 0, ph = parent != null ? parent.getHeight() : 0;
        if (pw <= 0 || ph <= 0) { main.postDelayed(new Runnable() { @Override public void run() { layout(); } }, 200); return; }
        float k = pw / 1920f, bx = rx * k, by = ry * (ph / 1080f), bw = rw * k, bh = rh * (ph / 1080f), w = bw, h = bh;
        if (!"PLAYER_DISPLAY_MODE_FULL_SCREEN".equals(method) && videoRatio > 0) {
            if (bw / bh > videoRatio) w = bh * videoRatio; else h = bw / videoRatio;
        }
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Math.round(w), Math.round(h));
        lp.gravity = Gravity.TOP | Gravity.LEFT;
        lp.leftMargin = Math.round(bx + (bw - w) / 2); lp.topMargin = Math.round(by + (bh - h) / 2);
        surface.setLayoutParams(lp);
    }

    private void emit(String what, String detail) {
        act.js("window.HomeDeckAV&&HomeDeckAV.emit(" + gen + "," + JSONObject.quote(what) + "," + JSONObject.quote(detail == null ? "" : detail) + ")");
    }

    private ExoPlayer player() {
        if (exo != null) return exo;
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15000).setReadTimeoutMs(20000)
            .setUserAgent("HomeDeck/" + BuildConfigInfo.version(act) + " (Android TV)");
        // A few seconds in hand, like the Samsung buffer settings (state.buf, 6 s by default).
        DefaultLoadControl load = new DefaultLoadControl.Builder().setBufferDurationsMs(6000, 30000, 1500, 3000).build();
        exo = new ExoPlayer.Builder(act).setMediaSourceFactory(new DefaultMediaSourceFactory(http)).setLoadControl(load).build();
        exo.setVideoSurfaceView(surface);
        exo.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_READY) {
                    if (!prepared) { prepared = true; emit("prepared", ""); }
                    else if (buffering) { buffering = false; emit("bufferingcomplete", ""); }
                } else if (state == Player.STATE_BUFFERING && prepared && !buffering) { buffering = true; emit("bufferingstart", ""); }
                else if (state == Player.STATE_ENDED) emit("streamcompleted", "");
            }
            @Override public void onPlayerError(PlaybackException e) {
                emit(prepared ? "error" : "preparefailed", e.getErrorCodeName());
            }
            @Override public void onTracksChanged(Tracks t) { readTracks(t); }
            @Override public void onVideoSizeChanged(VideoSize v) {
                if (v.width > 0 && v.height > 0) { videoRatio = v.width * v.pixelWidthHeightRatio / v.height; layout(); }
            }
        });
        return exo;
    }

    private static String fourCC(Format f) {
        String m = f.sampleMimeType != null ? f.sampleMimeType : f.codecs != null ? f.codecs : "";
        if (m.contains("mp4a") || m.equals(MimeTypes.AUDIO_AAC)) return "AAC";
        if (m.equals(MimeTypes.AUDIO_AC3)) return "AC3";
        if (m.equals(MimeTypes.AUDIO_E_AC3) || m.equals(MimeTypes.AUDIO_E_AC3_JOC)) return "EAC3";
        if (m.equals(MimeTypes.AUDIO_MPEG) || m.equals(MimeTypes.AUDIO_MPEG_L2)) return "MPEG";
        if (m.equals(MimeTypes.AUDIO_OPUS)) return "OPUS";
        if (m.equals(MimeTypes.VIDEO_H264)) return "H264";
        if (m.equals(MimeTypes.VIDEO_H265)) return "HEVC";
        int s = m.indexOf('/');
        return (s >= 0 ? m.substring(s + 1) : m).toUpperCase();
    }

    /** Samsung's shape: [{index, type: VIDEO|AUDIO|TEXT, extra_info: "{…}"}]. */
    private void readTracks(Tracks t) {
        JSONArray all = new JSONArray(), now = new JSONArray();
        List<int[]> at = new ArrayList<>();
        tracks = t;
        int index = 0;
        try {
            for (int g = 0; g < t.getGroups().size(); g++) {
                Tracks.Group group = t.getGroups().get(g);
                String type = group.getType() == C.TRACK_TYPE_VIDEO ? "VIDEO" : group.getType() == C.TRACK_TYPE_AUDIO ? "AUDIO" : group.getType() == C.TRACK_TYPE_TEXT ? "TEXT" : null;
                if (type == null) continue;
                for (int i = 0; i < group.length; i++) {
                    Format f = group.getTrackFormat(i);
                    JSONObject extra = new JSONObject();
                    if ("VIDEO".equals(type)) {
                        if (f.width > 0) extra.put("Width", String.valueOf(f.width));
                        if (f.height > 0) extra.put("Height", String.valueOf(f.height));
                        if (f.bitrate > 0) extra.put("Bit_rate", String.valueOf(f.bitrate));
                    } else {
                        extra.put("language", f.language != null ? f.language : "");
                        if (f.channelCount > 0) extra.put("channels", String.valueOf(f.channelCount));
                    }
                    extra.put("fourCC", fourCC(f));
                    JSONObject o = new JSONObject();
                    o.put("index", index); o.put("type", type); o.put("extra_info", extra.toString());
                    all.put(o);
                    if (group.isTrackSelected(i)) now.put(o);
                    at.add(new int[] { g, i });
                    index++;
                }
            }
        } catch (Exception e) { /* keep what was read */ }
        where = at;
        total = all.toString();
        currentInfo = now.toString();
    }

    // ---------- called from the page (bridge thread) ----------
    void open(final String u, final int g) {
        main.post(new Runnable() { @Override public void run() {
            ExoPlayer p = player();
            gen = g;
            p.stop(); p.clearMediaItems();
            url = u; prepared = false; buffering = false; wantPlay = false;
            total = "[]"; currentInfo = "[]"; where = new ArrayList<>(); tracks = Tracks.EMPTY;
            // A track chosen on the last stream does not carry over; iptv.js picks the kept one again.
            p.setTrackSelectionParameters(p.getTrackSelectionParameters().buildUpon().clearOverrides().build());
            MediaItem.Builder b = new MediaItem.Builder().setUri(Uri.parse(u));
            if (u.toLowerCase().contains(".m3u8") || u.toLowerCase().contains("type=m3u")) b.setMimeType(MimeTypes.APPLICATION_M3U8);
            item = b.build(); aheadMs = 0;
            p.setMediaItem(item);
            surface.setVisibility(View.VISIBLE);
        }});
    }
    void prepare() {
        main.post(new Runnable() { @Override public void run() {
            ExoPlayer p = player();
            // More than the usual few seconds ahead (iptv.js, a channel that keeps stopping): a live stream
            // then plays that far behind its live edge, as far as the stream's list reaches back.
            if (item != null && aheadMs > 6000)
                p.setMediaItem(item.buildUpon().setLiveConfiguration(new MediaItem.LiveConfiguration.Builder().setTargetOffsetMs(aheadMs + 4000).build()).build());
            p.setPlayWhenReady(wantPlay); p.prepare();
        } });
    }
    /** Seconds to load ahead, set between open and prepare (webapis.avplay.setBufferingParam). */
    void ahead(final int secs) {
        main.post(new Runnable() { @Override public void run() { aheadMs = Math.max(0, Math.min(secs, 60)) * 1000L; } });
    }
    void play() {
        main.post(new Runnable() { @Override public void run() { wantPlay = true; player().setPlayWhenReady(true); } });
    }
    void pause() {
        main.post(new Runnable() { @Override public void run() { wantPlay = false; if (exo != null) exo.setPlayWhenReady(false); } });
    }
    void stop() {
        main.post(new Runnable() { @Override public void run() { wantPlay = false; prepared = false; if (exo != null) { exo.stop(); exo.clearMediaItems(); } } });
    }
    void close() {
        main.post(new Runnable() { @Override public void run() {
            wantPlay = false; prepared = false; url = "";
            if (exo != null) { exo.stop(); exo.clearMediaItems(); }
            total = "[]"; currentInfo = "[]";
            surface.setVisibility(View.GONE);
        }});
    }
    String totalTracks() { return total; }
    String current() { return currentInfo; }
    boolean selectAudio(final int index) {
        List<int[]> w = where;
        if (index < 0 || index >= w.size()) return false;
        final int[] at = w.get(index);
        main.post(new Runnable() { @Override public void run() {
            Tracks t = tracks;
            if (exo == null || at[0] >= t.getGroups().size()) return;
            Tracks.Group group = t.getGroups().get(at[0]);
            if (group.getType() != C.TRACK_TYPE_AUDIO) return;
            exo.setTrackSelectionParameters(exo.getTrackSelectionParameters().buildUpon()
                .setOverrideForType(new TrackSelectionOverride(group.getMediaTrackGroup(), at[1])).build());
        }});
        return true;
    }

    void stopForPause() { close(); }
    /** Sound only, the screen perhaps off: the player keeps the CPU and the Wi-Fi awake while it plays. */
    void keepAwake(final boolean on) {
        main.post(new Runnable() { @Override public void run() { if (exo != null) exo.setWakeMode(on ? C.WAKE_MODE_NETWORK : C.WAKE_MODE_NONE); } });
    }
    /** The picture's shape (width / height), 0 before the first frame. */
    float ratio() { return videoRatio; }
    /** The screen changed size: the picture is placed again in the same part of the stage. */
    void relayout() { main.post(new Runnable() { @Override public void run() { layout(); } }); }
    void release() {
        main.post(new Runnable() { @Override public void run() { if (exo != null) { exo.release(); exo = null; } } });
    }
}
