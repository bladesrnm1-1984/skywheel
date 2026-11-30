package com.bladesrnm1.hearth;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Home-screen widget: safe to spend and the next charges. Reads what the page last sent through setWidget.
 *  Small sizes get a compact layout (amount only); taller sizes add the next three charges. */
public class HearthWidget extends AppWidgetProvider {
    /** Below this height (dp) only the compact layout fits without lines running into each other. */
    static final int FULL_MIN_HEIGHT_DP = 150;

    @Override
    public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, views(c, mgr, id));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager mgr, int id, Bundle options) {
        mgr.updateAppWidget(id, views(c, mgr, id)); // resized: pick the layout that fits
    }

    static void updateAll(Context c) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c, HearthWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, views(c, mgr, id));
    }

    static RemoteViews views(Context c, AppWidgetManager mgr, int id) {
        if (Build.VERSION.SDK_INT >= 31) {
            // Android 12+: the launcher chooses the layout for each size itself.
            Map<SizeF, RemoteViews> m = new HashMap<>();
            m.put(new SizeF(110f, 40f), build(c, false));
            m.put(new SizeF(200f, FULL_MIN_HEIGHT_DP), build(c, true));
            return new RemoteViews(m);
        }
        int minH = mgr.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        return build(c, minH >= FULL_MIN_HEIGHT_DP);
    }

    static String money(double v) {
        return (v < 0 ? "-$" : "$") + String.format(Locale.US, "%,.0f", Math.abs(v));
    }

    static RemoteViews build(Context c, boolean full) {
        RemoteViews v = new RemoteViews(c.getPackageName(), full ? R.layout.widget_hearth : R.layout.widget_small);
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.widget_root, open);
        String json = c.getSharedPreferences("hearth", 0).getString("widget", null);
        int[] rows = {R.id.w_next1, R.id.w_next2, R.id.w_next3};
        if (json == null) {
            v.setTextViewText(R.id.w_label, "Hearth");
            v.setTextViewText(R.id.w_amount, "Open Hearth");
            v.setTextViewText(R.id.w_sub, "Import your statements to start");
            if (full) for (int r : rows) v.setTextViewText(r, "");
            return v;
        }
        try {
            JSONObject o = new JSONObject(json);
            v.setTextViewText(R.id.w_label, o.optString("label", "Left to spend"));
            v.setTextViewText(R.id.w_amount, money(o.optDouble("left", 0)));
            int review = o.optInt("review", 0);
            v.setTextViewText(R.id.w_sub, "About " + money(o.optDouble("perDay", 0)) + " a day" + (full && review > 0 ? " · " + review + " to review" : ""));
            if (full) {
                JSONArray next = o.optJSONArray("next");
                for (int i = 0; i < rows.length; i++) {
                    if (next != null && i < next.length()) {
                        JSONObject n = next.getJSONObject(i);
                        String[] d = n.optString("date", "").split("-");
                        String day = d.length == 3 ? Integer.parseInt(d[1]) + "/" + Integer.parseInt(d[2]) : "";
                        v.setTextViewText(rows[i], day + "  " + n.optString("title", "") + "  " + String.format(Locale.US, "$%.2f", n.optDouble("amount", 0)));
                    } else {
                        v.setTextViewText(rows[i], "");
                    }
                }
            }
        } catch (Exception e) {
            v.setTextViewText(R.id.w_sub, "Open Hearth to refresh");
        }
        return v;
    }
}
