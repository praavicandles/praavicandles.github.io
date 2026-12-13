package com.praavicandles.chitti;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Rings a reminder as a loud notification, then schedules the next one. */
public class ReminderReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context c, Intent in) {
    String msg = in.getStringExtra("msg");
    String kind = in.getStringExtra("kind");
    if (msg == null || msg.isEmpty()) msg = "Chitti reminder";
    Rem.channel(c);
    Intent open = new Intent(c, MainActivity.class);
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    open.putExtra("say", msg);
    open.putExtra("kind", kind == null ? "other" : kind);
    int id = (int) (System.currentTimeMillis() % 100000);
    PendingIntent pi = PendingIntent.getActivity(c, id, open,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26
        ? new Notification.Builder(c, Rem.CHANNEL) : new Notification.Builder(c);
    b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle("చిట్టి గుర్తు చేస్తోంది")
        .setContentText(msg)
        .setStyle(new Notification.BigTextStyle().bigText(msg))
        .setContentIntent(pi)
        .setAutoCancel(true)
        .setCategory(Notification.CATEGORY_REMINDER);
    if (Build.VERSION.SDK_INT < 26) {
      b.setPriority(Notification.PRIORITY_MAX).setDefaults(Notification.DEFAULT_ALL);
    }
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    try { if (nm != null) nm.notify(id, b.build()); } catch (SecurityException ignored) {}
    MainActivity live = MainActivity.live;
    if (live != null) live.reminderNow(msg, kind);
    Rem.scheduleAll(c);
  }
}
