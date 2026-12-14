package com.praavicandles.chitti;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/** Robot mode: when the phone powers on (or the app is updated), start listening and show Chitti's face. */
public class BootReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    String a = String.valueOf(i.getAction());
    if (a.startsWith("com.praavicandles.chitti.TEST_")) {
      // Only for automatic tests on a computer (needs USB debugging and a setting only adb can make).
      if (!MainActivity.testMode(c)) return;
      if (a.endsWith("HEAR")) { MainActivity m = MainActivity.live; if (m != null) m.testHearClip(i.getStringExtra("clip")); else Log.w(Robot.TAG, "TEST no app"); return; }
      if (!a.endsWith("BOOT")) return;
    }
    if (!Robot.on(c)) return;
    Log.i(Robot.TAG, "ROBOT boot: " + i.getAction());
    Robot.startService(c);
    Robot.front(c, "boot");
  }
}
