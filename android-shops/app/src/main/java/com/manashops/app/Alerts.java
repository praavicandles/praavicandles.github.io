package com.manashops.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** New-order alerts from the server (Firebase Cloud Messaging).
 *  When the app is closed, Android shows the notification itself (and the count on the app icon).
 *  When the app is open, this shows it and tells the page to reload the orders. */
public class Alerts extends FirebaseMessagingService {
  static final String CHANNEL = "orders";

  static void channel(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager nm = c.getSystemService(NotificationManager.class);
    if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
    NotificationChannel ch = new NotificationChannel(CHANNEL, "New orders", NotificationManager.IMPORTANCE_HIGH);
    ch.setDescription("A notification for every new order");
    ch.setShowBadge(true);
    nm.createNotificationChannel(ch);
  }

  @Override public void onNewToken(String token) {
    getSharedPreferences("alerts", MODE_PRIVATE).edit().putString("token", token).apply();
    MainActivity.tell("{\"type\":\"push\",\"token\":" + MainActivity.q(token) + "}");
  }

  @Override public void onMessageReceived(RemoteMessage m) {
    RemoteMessage.Notification n = m.getNotification();
    String title = n != null && n.getTitle() != null ? n.getTitle() : "🛒 New order";
    String body = n != null && n.getBody() != null ? n.getBody() : "";
    channel(this);
    Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
    NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
        .setSmallIcon(android.R.drawable.stat_notify_more).setContentTitle(title).setContentText(body)
        .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(pi)
        .setDefaults(NotificationCompat.DEFAULT_ALL);
    Integer count = n != null ? n.getNotificationCount() : null;
    if (count != null && count > 0) b.setNumber(count);
    try { NotificationManagerCompat.from(this).notify("new-orders", 1, b.build()); } catch (SecurityException e) { /* notifications not allowed */ }
    MainActivity.tell("{\"type\":\"refresh\"}");
  }
}
