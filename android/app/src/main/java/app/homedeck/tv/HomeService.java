package app.homedeck.tv;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

import java.util.List;

/** Google TV keeps its own home screen on the Home button and does not let another app take that
 *  place. With this accessibility service turned on (Settings → Accessibility), the Home button
 *  brings HomeDeck to the front instead. It reads no screen content: it only watches the Home key and
 *  which app's window comes to the front. */
public class HomeService extends AccessibilityService {
    private static final String[] STOCK = { "com.google.android.apps.tv.launcherx", "com.google.android.tvlauncher", "com.google.android.leanbacklauncher" };
    /** Set when Google TV Home was asked for (Settings → System): it may stay until another app comes
     *  to the front or Home is pressed. */
    private static volatile boolean stockAllowed;
    private long lastHome;
    /** The service while it runs, for the sleep timer (Bridge.sleep). */
    private static volatile HomeService running;

    @Override protected void onServiceConnected() { running = this; }
    @Override public void onDestroy() { if (running == this) running = null; super.onDestroy(); }

    /** Puts the box to sleep the way its power key would (Android 9 and later). -> "ok", "service" when the
     *  service is off, or "old" on an earlier Android. */
    static String sleep() {
        HomeService s = running;
        if (android.os.Build.VERSION.SDK_INT < 28) return "old";
        if (s == null) return "service";
        return s.performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN) ? "ok" : "refused";
    }

    static void allowStock() { stockAllowed = true; }

    /** The package of the system's own home screen, if one is installed. */
    static String stockHome(Context c) {
        PackageManager pm = c.getPackageManager();
        for (String p : STOCK) { try { pm.getPackageInfo(p, 0); return p; } catch (Exception e) { /* not here */ } }
        List<ResolveInfo> list = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0);
        for (ResolveInfo r : list) if (!c.getPackageName().equals(r.activityInfo.packageName) && !"com.android.settings".equals(r.activityInfo.packageName)) return r.activityInfo.packageName;
        return null;
    }

    static boolean enabled(Context c) {
        String on = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (TextUtils.isEmpty(on)) return false;
        String me = new ComponentName(c, HomeService.class).flattenToString();
        for (String s : on.split(":")) if (s.equalsIgnoreCase(me)) return true;
        return false;
    }

    private void bringHome() {
        long now = SystemClock.uptimeMillis();
        if (now - lastHome < 400) return;
        lastHome = now;
        Intent i = new Intent(this, MainActivity.class);
        i.setAction(Intent.ACTION_MAIN);
        i.addCategory(Intent.CATEGORY_HOME);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        try { startActivity(i); } catch (Exception e) { /* nothing to do */ }
    }

    @Override protected boolean onKeyEvent(KeyEvent e) {
        /* The remote's Settings key opens Google TV's settings panel, which belongs to Google TV Home:
           it may stay until another app (HomeDeck, when the panel closes) comes to the front (0.80.30). */
        if (e.getKeyCode() == KeyEvent.KEYCODE_SETTINGS) { stockAllowed = true; return false; }
        if (e.getKeyCode() != KeyEvent.KEYCODE_HOME) return false;
        if (e.getAction() == KeyEvent.ACTION_UP) { stockAllowed = false; bringHome(); }
        return true;
    }

    /** Whether a window of Google TV Home is its home screen, not one of its panels (the settings panel,
     *  the profile, notifications): the activity Android starts for Home in that package. Unknown, it
     *  counts as the home screen. */
    private boolean isHomeScreen(String pkg, CharSequence cls) {
        if (cls == null) return true;
        String c = cls.toString();
        /* A framework class (a dialog, a layout) says nothing about which screen it is: as before. */
        if (c.length() == 0 || c.startsWith("android.")) return true;
        try {
            ResolveInfo r = getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(pkg), 0);
            if (r != null && r.activityInfo != null && r.activityInfo.name != null) return c.equals(r.activityInfo.name);
        } catch (Exception e) { /* as before */ }
        return true;
    }

    /** Where the key never reaches the service (some remotes send Home straight to the system), the
     *  stock home screen coming to the front is answered by bringing HomeDeck back. */
    @Override public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e == null || e.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || e.getPackageName() == null) return;
        String pkg = e.getPackageName().toString();
        boolean stock = false;
        for (String p : STOCK) if (p.equals(pkg)) stock = true;
        if (!stock) {
            // The keyboard and system overlays do not count as leaving Google TV Home.
            if (!pkg.equals("com.android.systemui") && !pkg.contains("inputmethod") && !pkg.contains(".ime")) stockAllowed = false;
            return;
        }
        if (!stockAllowed && isHomeScreen(pkg, e.getClassName())) bringHome();
    }

    @Override public void onInterrupt() { }
}
