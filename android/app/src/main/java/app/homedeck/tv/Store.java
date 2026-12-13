package app.homedeck.tv;

import android.content.Context;
import android.os.Environment;
import android.os.StatFs;
import android.util.Base64;
import android.webkit.WebSettings;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Timeshift and recordings on the box (android/web/android.js gives the page FrameUsbIo over this).
 *  The page names a place as "<label>/<path>": the label is a USB drive ("USB drive", "USB drive 2")
 *  or the box's own storage ("Box storage"), each the app's own folder there, so no permission is
 *  needed. Channel parts are downloaded here straight into files (fetch), and the page plays the
 *  recording with plain requests to {@link #URL}, which MainActivity answers from these files. */
final class Store {
    static final String URL = "https://homedeck.files/";
    static final String BOX = "Box storage";

    private final Context ctx;
    private final MainActivity act;
    private final ExecutorService disk = Executors.newFixedThreadPool(2);
    private final ExecutorService net = Executors.newFixedThreadPool(6);

    Store(MainActivity act) { this.act = act; this.ctx = act.getApplicationContext(); }

    /** Label → folder: USB drives first (Samsung records to a drive too), then the box. */
    Map<String, File> roots() {
        Map<String, File> out = new LinkedHashMap<>();
        File[] all = ctx.getExternalFilesDirs(null);
        int usb = 0;
        for (int i = 1; i < all.length; i++) {
            File f = all[i];
            if (f == null || !Environment.MEDIA_MOUNTED.equals(Environment.getExternalStorageState(f))) continue;
            usb++;
            out.put(usb == 1 ? "USB drive" : "USB drive " + usb, f);
        }
        File own = all.length > 0 && all[0] != null && Environment.MEDIA_MOUNTED.equals(Environment.getExternalStorageState(all[0])) ? all[0] : ctx.getFilesDir();
        out.put(BOX, own);
        return out;
    }

    /** [{label, type, state, free, total}] in the shape of Tizen's listStorages. */
    String storages() {
        JSONArray a = new JSONArray();
        for (Map.Entry<String, File> e : roots().entrySet()) {
            try {
                JSONObject o = new JSONObject();
                o.put("label", e.getKey());
                o.put("type", "EXTERNAL");
                o.put("state", "MOUNTED");
                File f = e.getValue();
                if (!f.exists()) f.mkdirs();
                StatFs s = new StatFs(f.getPath());
                o.put("free", s.getAvailableBytes());
                o.put("total", s.getTotalBytes());
                a.put(o);
            } catch (Exception ex) { /* skip this one */ }
        }
        return a.toString();
    }

    /** "<label>/<path>" → the file; null for an unknown label or a path that climbs out. */
    File file(String path) {
        if (path == null) return null;
        int at = path.indexOf('/');
        String label = at < 0 ? path : path.substring(0, at), rest = at < 0 ? "" : path.substring(at + 1);
        File root = roots().get(label);
        if (root == null) return null;
        for (String part : rest.split("/")) if (part.equals("..")) return null;
        return rest.isEmpty() ? root : new File(root, rest);
    }

    /** Runs op on a background thread and answers HomeDeckIO.done(id, error, value) in the page. */
    void op(final String name, final String args, final int id) {
        (name.equals("fetch") ? net : disk).execute(new Runnable() {
            @Override public void run() {
                String err = null, val = null;
                try {
                    JSONObject a = new JSONObject(args);
                    val = Store.this.run(name, a);
                } catch (Exception e) {
                    err = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                }
                act.js("window.HomeDeckIO&&HomeDeckIO.done(" + id + "," + JSONObject.quote(err == null ? "" : err) + "," + JSONObject.quote(val == null ? "" : val) + ")");
            }
        });
    }

    String run(String name, JSONObject a) throws Exception {
        switch (name) {
            case "mkdir": { File f = need(a.getString("path")); if (!f.isDirectory() && !f.mkdirs()) throw new IOException("cannot make the folder"); return ""; }
            case "rmdir": { File f = need(a.getString("path")); wipe(f); return ""; }
            case "del": { File f = need(a.getString("path")); if (f.exists() && !f.delete()) throw new IOException("cannot delete"); return ""; }
            case "text": { write(need(a.getString("path")), a.getString("text").getBytes(StandardCharsets.ISO_8859_1), false); return ""; }
            case "b64": { write(need(a.getString("path")), Base64.decode(a.getString("data"), Base64.DEFAULT), a.optBoolean("append")); return ""; }
            case "read": { return Base64.encodeToString(read(need(a.getString("path"))), Base64.NO_WRAP); }
            case "size": { File f = need(a.getString("path")); if (!f.exists()) throw new IOException("NotFoundError"); return String.valueOf(f.length()); }
            case "move": {
                File from = need(a.getString("from")), to = need(a.getString("to"));
                if (!from.exists()) throw new IOException("NotFoundError");
                if (to.exists() && !to.delete()) throw new IOException("cannot replace");
                if (!from.renameTo(to)) throw new IOException("cannot move");
                return "";
            }
            case "fetch": return String.valueOf(fetch(a.getString("url"), need(a.getString("path")), a.optInt("ms", 30000)));
            default: throw new IOException("unknown " + name);
        }
    }

    private File need(String path) throws IOException {
        File f = file(path);
        if (f == null) throw new IOException("NotFoundError: " + path);
        return f;
    }

    private static void wipe(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) wipe(k);
        f.delete();
    }

    private static void write(File f, byte[] data, boolean append) throws IOException {
        File dir = f.getParentFile();
        if (dir != null && !dir.isDirectory()) dir.mkdirs();
        try (OutputStream o = new FileOutputStream(f, append)) { o.write(data); }
    }

    static byte[] read(File f) throws IOException {
        if (!f.exists()) throw new IOException("NotFoundError");
        byte[] out = new byte[(int) f.length()];
        try (InputStream in = new FileInputStream(f)) {
            int at = 0, n;
            while (at < out.length && (n = in.read(out, at, out.length - at)) > 0) at += n;
        }
        return out;
    }

    /** Downloads url into f (following redirects, also between http and https); the size, or an error
     *  the page shows as the timeshift line does: "HTTP 404", "timeout", "network". */
    long fetch(String url, File f, int ms) throws IOException {
        final long until = System.currentTimeMillis() + ms;
        String at = url;
        String ua = WebSettings.getDefaultUserAgent(ctx);
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection c = (HttpURLConnection) new URL(at).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(Math.max(1000, (int) (until - System.currentTimeMillis())));
            c.setReadTimeout(Math.max(1000, Math.min(15000, (int) (until - System.currentTimeMillis()))));
            c.setRequestProperty("User-Agent", ua);
            int code;
            try { code = c.getResponseCode(); }
            catch (java.net.SocketTimeoutException e) { c.disconnect(); throw new IOException("timeout"); }
            catch (IOException e) { c.disconnect(); throw new IOException("network"); }
            if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                at = new URL(new URL(at), c.getHeaderField("Location")).toString();
                c.disconnect();
                continue;
            }
            if (code < 200 || code >= 300) { c.disconnect(); throw new IOException("HTTP " + code); }
            File dir = f.getParentFile();
            if (dir != null && !dir.isDirectory()) dir.mkdirs();
            long n = 0;
            try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(f)) {
                byte[] buf = new byte[65536];
                int k;
                while ((k = in.read(buf)) > 0) {
                    o.write(buf, 0, k);
                    n += k;
                    if (System.currentTimeMillis() > until) throw new IOException("timeout");
                }
            } catch (IOException e) {
                f.delete();
                throw new IOException(e.getMessage() != null && e.getMessage().equals("timeout") ? "timeout" : "network");
            } finally { c.disconnect(); }
            return n;
        }
        throw new IOException("network");
    }

    /** The recording's file for a request to {@link #URL}, or null. */
    File served(String path) {
        File f = file(path);
        return f != null && f.isFile() ? f : null;
    }

    static String mime(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".m3u8")) return "application/vnd.apple.mpegurl";
        if (n.endsWith(".ts")) return "video/mp2t";
        if (n.endsWith(".aac")) return "audio/aac";
        if (n.endsWith(".ac3")) return "audio/ac3";
        if (n.endsWith(".ec3")) return "audio/eac3";
        if (n.endsWith(".mp3")) return "audio/mpeg";
        if (n.endsWith(".mp4")) return "video/mp4";
        return "application/octet-stream";
    }
}
