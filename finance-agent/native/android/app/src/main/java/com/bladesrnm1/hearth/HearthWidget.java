package com.bladesrnm1.hearth;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/** Home-screen widget: safe to spend and the next charges. Reads what the page last sent through setWidget. */
public class HearthWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(c));
    }

    static void updateAll(Context c) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c, HearthWidget.class));
        if (ids.length > 0) for (int id : ids) mgr.updateAppWidget(id, build(c));
    }

    static String money(double v) {
        return (v < 0 ? "-$" : "$") + String.format(Locale.US, "%,.0f", Math.abs(v));
    }

    static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_hearth);
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.widget_root, open);
        String json = c.getSharedPreferences("hearth", 0).getString("widget", null);
        int[] rows = {R.id.w_next1, R.id.w_next2, R.id.w_next3};
        if (json == null) {
            v.setTextViewText(R.id.w_label, "Hearth");
            v.setTextViewText(R.id.w_amount, "Open to start");
            v.setTextViewText(R.id.w_sub, "Import your bank statements");
            for (int r : rows) v.setTextViewText(r, "");
            return v;
        }
        try {
            JSONObject o = new JSONObject(json);
            v.setTextViewText(R.id.w_label, o.optString("label", "Left to spend"));
            v.setTextViewText(R.id.w_amount, money(o.optDouble("left", 0)));
            double perDay = o.optDouble("perDay", 0);
            int review = o.optInt("review", 0);
            v.setTextViewText(R.id.w_sub, "About " + money(perDay) + " a day" + (review > 0 ? "  ·  " + review + " to review" : ""));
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
        } catch (Exception e) {
            v.setTextViewText(R.id.w_sub, "Open Hearth to refresh");
        }
        return v;
    }
}
