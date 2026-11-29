package com.bladesrnm1.hearth;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.view.HapticFeedbackConstants;
import android.webkit.JavascriptInterface;

/** window.HearthNative in the page. Methods are called on a WebView thread; UI work hops to the main thread. */
public class HearthBridge {
    private final MainActivity activity;
    private String lastAlerts;

    HearthBridge(MainActivity activity) { this.activity = activity; }

    @JavascriptInterface
    public String platform() { return "android"; }

    @JavascriptInterface
    public void haptic(String kind) {
        activity.runOnUiThread(() -> activity.web.performHapticFeedback(
                "success".equals(kind) && Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.KEYBOARD_TAP));
    }

    @JavascriptInterface
    public void saveFile(String name, String text) {
        activity.runOnUiThread(() -> activity.saveFile(name, text));
    }

    @JavascriptInterface
    public void scheduleAlerts(String json) {
        if (json == null || json.equals(lastAlerts)) return; // called after every save; only reschedule on change
        lastAlerts = json;
        boolean any = json.trim().length() > 2;
        if (any && Build.VERSION.SDK_INT >= 33
                && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            activity.runOnUiThread(() -> activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7));
        }
        AlertScheduler.schedule(activity, json);
    }

    @JavascriptInterface
    public void setWidget(String json) {
        // Home-screen widget data (HearthWidget reads it).
        activity.getSharedPreferences("hearth", 0).edit().putString("widget", json).apply();
        HearthWidget.updateAll(activity);
    }
}
