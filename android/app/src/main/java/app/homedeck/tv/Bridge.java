package app.homedeck.tv;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** What the page may ask of Android (window.HomeDeckAndroid): the installed apps, opening one,
 *  Android's own settings and home screen, and the Live TV player. Nothing else is reachable. */
final class Bridge {
    private final MainActivity act;
    private String appsJson;
    private long appsAt;

    Bridge(MainActivity act) { this.act = act; }

    @JavascriptInterface public String version() { return BuildConfigInfo.version(act); }

    /** [{pkg, name, tv, icon}]: the apps Android TV lists, then the other launchable ones. An icon is an
     *  address MainActivity answers with the app's PNG (main.js takes file:/// icon paths only). */
    @JavascriptInterface public synchronized String apps() {
        if (appsJson != null && System.currentTimeMillis() - appsAt < 60000) return appsJson;
        PackageManager pm = act.getPackageManager();
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<>();
        seen.add(act.getPackageName());
        String[] cats = { Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER };
        for (String cat : cats) {
            Intent q = new Intent(Intent.ACTION_MAIN).addCategory(cat);
            List<ResolveInfo> list = pm.queryIntentActivities(q, 0);
            for (ResolveInfo r : list) {
                String pkg = r.activityInfo.packageName;
                if (!seen.add(pkg)) continue;
                try {
                    JSONObject o = new JSONObject();
                    o.put("pkg", pkg);
                    o.put("name", String.valueOf(r.loadLabel(pm)));
                    o.put("tv", Intent.CATEGORY_LEANBACK_LAUNCHER.equals(cat));
                    o.put("icon", ICON_PREFIX + pkg + ".png");
                    out.put(o);
                } catch (Exception e) { /* skip this one */ }
            }
        }
        appsJson = out.toString();
        appsAt = System.currentTimeMillis();
        return appsJson;
    }

    static final String ICON_PREFIX = "file:///homedeck-icon/";
    private final Map<String, byte[]> icons = new HashMap<>();

    /** The PNG for an icon address from apps(), or null. Called on the WebView's loader thread. */
    synchronized byte[] iconPng(String url) {
        if (!url.startsWith(ICON_PREFIX) || !url.endsWith(".png")) return null;
        String pkg = url.substring(ICON_PREFIX.length(), url.length() - 4);
        if (icons.containsKey(pkg)) return icons.get(pkg);
        byte[] png = null;
        try { png = icon(act.getPackageManager().getApplicationIcon(pkg)); } catch (Exception e) { /* not installed */ }
        icons.put(pkg, png);
        return png;
    }

    private static byte[] icon(Drawable d) {
        if (d == null) return null;
        int size = 192;
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        d.setBounds(0, 0, size, size);
        d.draw(c);
        ByteArrayOutputStream s = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, s);
        b.recycle();
        return s.toByteArray();
    }

    /** "" when it opened, else why not. */
    @JavascriptInterface public String launch(String pkg) {
        PackageManager pm = act.getPackageManager();
        Intent i = pm.getLeanbackLaunchIntentForPackage(pkg);
        if (i == null) i = pm.getLaunchIntentForPackage(pkg);
        if (i == null) return "missing";
        return start(i);
    }

    private String start(final Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { act.startActivity(i); return ""; }
        catch (ActivityNotFoundException e) { return "missing"; }
        catch (Exception e) { return String.valueOf(e.getMessage()); }
    }

    @JavascriptInterface public String openSettings() { return start(new Intent(Settings.ACTION_SETTINGS)); }

    /** Google TV's own home screen, once: HomeService lets it stay in front this time. */
    @JavascriptInterface public String openStockHome() {
        String pkg = HomeService.stockHome(act);
        if (pkg == null) return "missing";
        HomeService.allowStock();
        Intent i = act.getPackageManager().getLaunchIntentForPackage(pkg);
        if (i == null) i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(pkg);
        return start(i);
    }

    /** Whether the Home button brings HomeDeck back (the accessibility service is on). */
    @JavascriptInterface public boolean homeButton() { return HomeService.enabled(act); }
    @JavascriptInterface public String openAccessibility() { return start(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); }

    // ---------- Live TV (android.js turns these into webapis.avplay) ----------
    @JavascriptInterface public void avOpen(String url, int gen) { act.player.open(url, gen); }
    @JavascriptInterface public void avPrepare() { act.player.prepare(); }
    @JavascriptInterface public void avAhead(int secs) { act.player.ahead(secs); }
    @JavascriptInterface public void avPlay() { act.player.play(); }
    @JavascriptInterface public void avPause() { act.player.pause(); }
    @JavascriptInterface public void avStop() { act.player.stop(); }
    @JavascriptInterface public void avClose() { act.player.close(); }
    @JavascriptInterface public String avTracks() { return act.player.totalTracks(); }
    @JavascriptInterface public String avCurrent() { return act.player.current(); }
    @JavascriptInterface public boolean avSelectAudio(int index) { return act.player.selectAudio(index); }
}
