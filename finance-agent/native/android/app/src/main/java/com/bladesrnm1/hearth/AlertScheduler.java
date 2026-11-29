package com.bladesrnm1.hearth;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;

/** Schedules "charges tomorrow" reminders on the device. Nothing leaves the phone. */
public class AlertScheduler {
    static final String CHANNEL = "charges";
    static final int MAX = 30;

    static void createChannel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Upcoming charges", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("A reminder the day before a subscription charges you");
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }

    static void schedule(Context c, String json) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        for (int i = 0; i < MAX; i++) am.cancel(pending(c, i, null, null));
        SharedPreferences prefs = c.getSharedPreferences("hearth", 0);
        prefs.edit().putString("alerts", json).apply();
        try {
            JSONArray list = new JSONArray(json);
            long now = System.currentTimeMillis();
            int slot = 0;
            for (int i = 0; i < list.length() && slot < MAX; i++) {
                JSONObject a = list.getJSONObject(i);
                String[] d = a.getString("date").split("-");
                Calendar when = Calendar.getInstance();
                when.set(Integer.parseInt(d[0]), Integer.parseInt(d[1]) - 1, Integer.parseInt(d[2]), 9, 0, 0);
                when.add(Calendar.DAY_OF_MONTH, -1); // 9am the day before
                if (when.getTimeInMillis() <= now) continue;
                String title = a.getString("title") + " charges tomorrow";
                String body = String.format(Locale.US, "About $%.2f. Still using it?", a.optDouble("amount", 0));
                am.set(AlarmManager.RTC_WAKEUP, when.getTimeInMillis(), pending(c, slot++, title, body));
            }
        } catch (Exception ignored) {
            // malformed list: leave reminders cleared
        }
    }

    private static PendingIntent pending(Context c, int slot, String title, String body) {
        Intent i = new Intent(c, AlertReceiver.class);
        i.setAction("com.bladesrnm1.hearth.ALERT_" + slot);
        if (title != null) { i.putExtra("title", title); i.putExtra("body", body); }
        return PendingIntent.getBroadcast(c, slot, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
