package com.praavicandles.chitti;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

/** Robot mode: keeps Chitti alive and listening with the screen off, and brings the face back on charge or after a crash. */
public class ChittiService extends Service {
  static volatile boolean running = false;
  final Handler h = new Handler(Looper.getMainLooper());
  PowerManager.WakeLock cpu;

  final BroadcastReceiver power = new BroadcastReceiver() {
    @Override public void onReceive(Context c, Intent i) {
      if (!Robot.on(c)) return;
      Log.i(Robot.TAG, "ROBOT power: " + i.getAction());
      if (Intent.ACTION_POWER_CONNECTED.equals(i.getAction())) Robot.front(c, "charge");
    }
  };

  final Runnable watch = new Runnable() {
    @Override public void run() {
      if (!Robot.on(ChittiService.this)) { stopSelf(); return; }
      if (MainActivity.live == null) Robot.front(ChittiService.this, "watch"); // the face was closed: open it again
      h.postDelayed(this, 30_000);
    }
  };

  @Override public void onCreate() {
    super.onCreate();
    Robot.channel(this);
    goForeground();
    running = true;
    IntentFilter f = new IntentFilter(Intent.ACTION_POWER_CONNECTED);
    f.addAction(Intent.ACTION_POWER_DISCONNECTED);
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(power, f, Context.RECEIVER_EXPORTED); else registerReceiver(power, f);
    try {
      PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
      cpu = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "chitti:ear");
      cpu.acquire(); // keeps the ear running with the screen off; robot mode only, the phone sits on charge
    } catch (Exception e) { Log.w(Robot.TAG, "cpu lock", e); }
    h.postDelayed(watch, 20_000);
    Log.i(Robot.TAG, "ROBOT service on");
  }

  void goForeground() {
    Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
    PendingIntent pi = PendingIntent.getActivity(this, 5, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, Robot.CH) : new Notification.Builder(this);
    Notification n = b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle("చిట్టి వింటోంది")
        .setContentText("“హాయ్ చిట్టి” అని పిలవండి").setContentIntent(pi).setOngoing(true).build();
    try {
      if (Build.VERSION.SDK_INT >= 30) startForeground(9, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
      else startForeground(9, n);
    } catch (Exception e) {
      // Android 14 may refuse a microphone service started at power-on; the face (home app) still opens and listens in front.
      Log.w(Robot.TAG, "ROBOT foreground refused: " + e);
      try { if (Build.VERSION.SDK_INT >= 29) startForeground(9, n, 0); } catch (Exception ignored) {}
    }
  }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    if (!Robot.on(this)) { stopSelf(); return START_NOT_STICKY; }
    return START_STICKY;
  }

  @Override public void onDestroy() {
    running = false;
    h.removeCallbacks(watch);
    try { unregisterReceiver(power); } catch (Exception ignored) {}
    try { if (cpu != null && cpu.isHeld()) cpu.release(); } catch (Exception ignored) {}
    Log.i(Robot.TAG, "ROBOT service off");
    super.onDestroy();
  }

  @Override public IBinder onBind(Intent i) { return null; }
}
