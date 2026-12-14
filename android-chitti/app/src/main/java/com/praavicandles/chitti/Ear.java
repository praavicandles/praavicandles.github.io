package com.praavicandles.chitti;

import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Log;

import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.concurrent.ConcurrentLinkedQueue;

/**
 * Chitti's own ears. Listens inside the phone with an offline Telugu model:
 * no internet, no Google screen, no waiting for a server.
 * Mode 1 waits for "హాయ్ చిట్టి"; mode 2 writes down the command.
 */
class Ear implements Runnable {
  interface Host {
    void earWake();
    void earCommand(String text);
    void earPartial(String text);
    void earQuiet();
    void earMicFailed();
    boolean earMuted();
  }

  static final String TAG = "Chitti";
  static final int RATE = 16000, CHUNK = 1600; // 0.1 s of sound
  static final String WAKE_WORDS = "[\"హాయ్ చిట్టి\", \"హలో చిట్టి\", \"హాయ్ చిట్టీ\", \"చిట్టి\", \"చిట్టీ\", \"[unk]\"]";

  final Host host;
  final boolean allowNoMic;
  final Recognizer g, f; // g: only the wake words, f: any Telugu speech
  volatile int mode = 0;  // 0 paused, 1 waiting for the wake word, 2 hearing a command
  volatile boolean running = false, resetNow = false;
  volatile int gen = 0;
  boolean closed = false;       // each listening thread has its own number; an old thread stops when it changes
  final Object lock = new Object(); // only one thread may use the recognizers at a time
  Thread th;
  final ConcurrentLinkedQueue<short[]> fake = new ConcurrentLinkedQueue<>();

  // wake bookkeeping
  long wakeAt = 0, gEndAt = 0;
  int wakeWords = 2;
  // command bookkeeping
  long cmdAt = 0, lastWordAt = 0;
  String lastPartial = "";

  Ear(Model m, Host h, boolean allowNoMic) throws IOException {
    host = h;
    this.allowNoMic = allowNoMic;
    g = new Recognizer(m, RATE, WAKE_WORDS);
    f = new Recognizer(m, RATE);
  }

  synchronized void start() {
    if (running) return;
    if (th != null && th.isAlive()) { gen++; try { th.join(1500); } catch (InterruptedException ignored) {} }
    running = true;
    gen++;
    th = new Thread(this, "chitti-ear");
    th.start();
  }

  synchronized void stop() {
    running = false;
    gen++;
    mode = 0;
    if (th != null) { try { th.join(800); } catch (InterruptedException ignored) {} th = null; }
  }

  boolean on() { return running; }

  void waitWake() { lastPartial = ""; fHead = ""; wakeAt = 0; gEndAt = 0; resetNow = true; mode = 1; Log.i(TAG, "EAR wait for wake word"); }

  void hearCommand() { lastPartial = ""; lastWordAt = 0; cmdAt = System.currentTimeMillis(); resetNow = true; mode = 2; Log.i(TAG, "EAR command mode"); }

  void pause() { mode = 0; }

  AudioRecord openMic() {
    AudioRecord ar = null;
    try {
      int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
      ar = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE * 2));
      if (ar.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("mic not ready");
      ar.startRecording();
      Log.i(TAG, "EAR mic open");
      return ar;
    } catch (Exception e) {
      Log.w(TAG, "EAR mic failed: " + e);
      try { if (ar != null) ar.release(); } catch (Exception ignored) {}
      return null;
    }
  }

  @Override public void run() {
    final int my = gen;
    short[] buf = new short[CHUNK];
    AudioRecord ar = openMic();
    if (ar == null && !allowNoMic) { if (my == gen) { running = false; host.earMicFailed(); } return; }
    int errs = 0;
    try {
      while (running && my == gen) {
        short[] d;
        int n;
        short[] fk = fake.poll();
        if (fk != null) {
          d = fk; n = fk.length;
          // Test clip: throw away live mic sound without waiting for it; decoding itself sets the pace.
          if (ar != null) ar.read(buf, 0, CHUNK, AudioRecord.READ_NON_BLOCKING);
        } else if (ar != null) {
          n = ar.read(buf, 0, CHUNK);
          d = buf;
          if (n <= 0) {
            // The phone's sound service can restart (calls, other apps). Then open the mic again.
            if (n == AudioRecord.ERROR_DEAD_OBJECT || ++errs > 50) {
              Log.w(TAG, "EAR mic lost (" + n + "), opening again");
              try { ar.stop(); ar.release(); } catch (Exception ignored) {}
              ar = null; sleep(500);
              while (ar == null && running && my == gen) { ar = openMic(); if (ar == null) sleep(2000); }
              errs = 0; resetNow = true;
            } else sleep(20);
            continue;
          }
          errs = 0;
        } else { sleep(50); continue; }

        if (my != gen) break;
        synchronized (lock) {
          if (closed || my != gen) break;
          if (resetNow) { g.reset(); f.reset(); ring.clear(); resetNow = false; }
          if (mode == 0 || host.earMuted()) { if (mode != 0) resetNow = true; continue; }
          if (mode == 1) wakeStep(d, n); else if (mode == 2) cmdStep(d, n);
        }
      }
    } catch (Exception e) {
      Log.w(TAG, "EAR stopped", e);
    } finally {
      try { if (ar != null) { ar.stop(); ar.release(); } } catch (Exception ignored) {}
      Log.i(TAG, "EAR mic closed");
    }
  }

  // While waiting, only the small wake-word listener runs (half the work, less battery, no lag on a slow phone).
  // The last 2.5 s of sound are kept, so a command said in the same breath is still heard in full.
  final java.util.ArrayDeque<short[]> ring = new java.util.ArrayDeque<>();
  static final int RING = 25;
  String fHead = "";

  void wakeStep(short[] d, int n) {
    long now = System.currentTimeMillis();
    boolean gEnd = g.acceptWaveForm(d, n);
    String gt = gEnd ? text(g.getResult(), "text") : text(g.getPartialResult(), "partial");
    if (wakeAt == 0) {
      ring.addLast(java.util.Arrays.copyOf(d, n));
      while (ring.size() > RING) ring.removeFirst();
      if (!isWake(gt)) return;
      wakeAt = now;
      wakeWords = Math.max(1, words(gt));
      f.reset();
      boolean caught = false;
      for (short[] c : ring) caught = f.acceptWaveForm(c, c.length);
      ring.clear();
      String ft0 = caught ? text(f.getResult(), "text") : text(f.getPartialResult(), "partial");
      fHead = caught ? ft0 : ""; // words already finished during the catch-up
      Log.i(TAG, "WAKE word: " + gt + " | " + ft0);
      if (gEnd) gEndAt = now;
      return;
    }
    boolean fEnd = f.acceptWaveForm(d, n);
    String ft = (fHead + " " + (fEnd ? text(f.getResult(), "text") : text(f.getPartialResult(), "partial"))).trim();
    if (fEnd && ft.equals(fHead.trim())) fEnd = false; // nothing new after the wake word yet
    if (gEnd && gEndAt == 0) gEndAt = now;
    String rest = dropWords(ft, wakeWords);
    // Answer as soon as they stop speaking. If they went on ("హాయ్ చిట్టి టైం ఎంత"), that rest is the command.
    if (fEnd || (gEndAt > 0 && now - gEndAt > 1200 && rest.isEmpty()) || now - wakeAt > 8000) {
      if (!fEnd) { String fin = (fHead + " " + text(f.getFinalResult(), "text")).trim(); if (!fin.isEmpty()) rest = dropWords(fin, wakeWords); }
      wakeAt = 0; gEndAt = 0; fHead = ""; mode = 0; resetNow = true;
      Log.i(TAG, "WAKE done, rest: '" + rest + "'");
      if (rest.isEmpty()) host.earWake(); else host.earCommand(rest);
    }
  }

  void cmdStep(short[] d, int n) {
    long now = System.currentTimeMillis();
    boolean end = f.acceptWaveForm(d, n);
    if (end) {
      String t = text(f.getResult(), "text");
      if (!t.isEmpty()) { mode = 0; resetNow = true; Log.i(TAG, "EAR heard: " + t); host.earCommand(t); return; }
    } else {
      String p = text(f.getPartialResult(), "partial");
      if (!p.equals(lastPartial)) { lastPartial = p; if (!p.isEmpty()) { lastWordAt = now; host.earPartial(p); } }
    }
    if (lastWordAt == 0 && now - cmdAt > 7000) { mode = 0; resetNow = true; Log.i(TAG, "EAR quiet"); host.earQuiet(); return; }
    if (now - cmdAt > 15000) {
      String t = text(f.getFinalResult(), "text");
      mode = 0; resetNow = true;
      if (t.isEmpty()) host.earQuiet(); else { Log.i(TAG, "EAR heard (long): " + t); host.earCommand(t); }
    }
  }

  /** Test only: play a recorded voice clip (16 kHz mono WAV) into the ears, at real speed. */
  int feedWav(File file) throws IOException {
    byte[] all;
    try (FileInputStream in = new FileInputStream(file)) {
      all = new byte[(int) file.length()];
      int off = 0, r;
      while (off < all.length && (r = in.read(all, off, all.length - off)) > 0) off += r;
    }
    int p = 12, data = -1, len = 0;
    while (p + 8 <= all.length) {
      String id = new String(all, p, 4, "US-ASCII");
      int sz = (all[p + 4] & 255) | (all[p + 5] & 255) << 8 | (all[p + 6] & 255) << 16 | (all[p + 7] & 255) << 24;
      if (id.equals("data")) { data = p + 8; len = Math.min(sz, all.length - data); break; }
      p += 8 + sz + (sz & 1);
    }
    if (data < 0) throw new IOException("no sound in file");
    int samples = len / 2, chunks = 0;
    for (int s = 0; s < samples; s += CHUNK) {
      int m = Math.min(CHUNK, samples - s);
      short[] c = new short[m];
      for (int i = 0; i < m; i++) { int b = data + 2 * (s + i); c[i] = (short) ((all[b] & 255) | (all[b + 1] << 8)); }
      fake.add(c);
      chunks++;
    }
    for (int i = 0; i < 15; i++) fake.add(new short[CHUNK]); // 1.5 s of quiet after the clip, like a pause after speaking
    return chunks;
  }

  void close() {
    stop();
    synchronized (lock) {
      closed = true;
      try { g.close(); } catch (Exception ignored) {}
      try { f.close(); } catch (Exception ignored) {}
    }
  }

  static boolean isWake(String t) { return t.contains("చిట్టి") || t.contains("చిట్టీ"); }

  static int words(String t) { t = t.trim(); return t.isEmpty() ? 0 : t.split("\\s+").length; }

  static String dropWords(String t, int k) {
    String[] w = t.trim().isEmpty() ? new String[0] : t.trim().split("\\s+");
    StringBuilder b = new StringBuilder();
    for (int i = k; i < w.length; i++) { if (b.length() > 0) b.append(' '); b.append(w[i]); }
    return b.toString();
  }

  static String text(String json, String key) {
    try { return new JSONObject(json).optString(key, "").trim(); } catch (Exception e) { return ""; }
  }

  static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException ignored) {} }
}
