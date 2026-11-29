package com.bladesrnm1.hearth;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Shows a scheduled reminder, and re-arms reminders after the phone restarts. */
public class AlertReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            String saved = c.getSharedPreferences("hearth", 0).getString("alerts", null);
            if (saved != null) AlertScheduler.schedule(c, saved);
            return;
        }
        String title = intent.getStringExtra("title");
        if (title == null) return;
        AlertScheduler.createChannel(c);
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, AlertScheduler.CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat_hearth)
                .setContentTitle(title)
                .setContentText(intent.getStringExtra("body"))
                .setContentIntent(open)
                .setAutoCancel(true);
        try {
            c.getSystemService(NotificationManager.class).notify(title.hashCode(), b.build());
        } catch (SecurityException ignored) {
            // notifications not allowed
        }
    }
}
