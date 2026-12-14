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
  volatile Recognizer g; volatile Recognizer f; // g: only the wake words, f: any Telugu speech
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
  final Model model;
  // The listener's word times keep counting across reset(), so we count the sound we gave it ourselves.
  long fFed = 0, fOrigin = 0;
  // command bookkeeping
  long cmdAt = 0, lastWordAt = 0;
  String lastPartial = "";

  Ear(Model m, Host h, boolean allowNoMic) throws IOException {
    host = h;
    model = m;
    this.allowNoMic = allowNoMic;
    g = new Recognizer(m, RATE, WAKE_WORDS);
    f = makeF();
    g.setWords(true); // word times tell exactly where "హాయ్ చిట్టి" ends and the command starts
    spareLater();
  }

  // The speech listener gets worse each time it is only reset (it keeps tuning itself to earlier sound),
  // so every sentence gets a brand-new one. A spare is made ahead in the background, so there is no lag.
  Recognizer spare = null;
  final Object spareLock = new Object();
  Recognizer makeF() throws IOException { Recognizer r = new Recognizer(model, RATE); r.setWords(true); return r; }
  void spareLater() {
    Thread t = new Thread(() -> {
      try {
        Recognizer r = makeF();
        synchronized (spareLock) { if (spare == null && !closed) { spare = r; r = null; } }
        if (r != null) r.close();
      } catch (Exception e) { Log.w(TAG, "EAR spare", e); }
    }, "chitti-spare");
    t.setPriority(Thread.MIN_PRIORITY);
    t.start();
  }
  Recognizer takeFresh() throws IOException {
    Recognizer r;
    synchronized (spareLock) { r = spare; spare = null; }
    if (r == null) r = makeF();
    spareLater();
    return r;
  }
  /** A clean speech listener for the next sentence (only if the current one has heard anything). */
  void freshF() {
    if (fFed == 0) return;
    try { Recognizer old = f; f = takeFresh(); fFed = 0; fOrigin = 0; old.close(); }
    catch (Exception e) { try { f.reset(); } catch (Exception ignored) {} }
  }

  synchronized void start() {
    if (running) return;
    // Never let two listeners hold the mic at once: wait for the old one to let go.
    if (th != null && th.isAlive()) { gen++; letGo(); try { th.join(3000); } catch (InterruptedException ignored) {} }
    running = true;
    gen++;
    th = new Thread(this, "chitti-ear");
    th.start();
  }

  synchronized void stop() {
    running = false;
    gen++;
    mode = 0;
    letGo();
    if (th != null) { try { th.join(800); } catch (InterruptedException ignored) {} if (!th.isAlive()) th = null; }
  }

  boolean on() { return running; }

  // The mic the listener thread holds. Stopping it from here wakes a read that is waiting,
  // so the old listener lets go before a new one opens the mic (two open mics crash some phones' sound service).
  volatile AudioRecord curAr = null;
  void letGo() { AudioRecord a = curAr; if (a != null) try { a.stop(); } catch (Exception ignored) {} }

  void waitWake() { lastPartial = ""; wakeAt = 0; wakeEnd = -1; resetNow = true; mode = 1; Log.i(TAG, "EAR wait for wake word"); }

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
    curAr = ar;
    if (ar == null && !allowNoMic) { if (my == gen) { running = false; host.earMicFailed(); } return; }
    int errs = 0, noMic = 0;
    try {
      while (running && my == gen) {
        short[] d;
        int n;
        // A test clip waits while Chitti is talking or not listening, like a person who waits for their turn.
        short[] fk = (mode != 0 && !host.earMuted()) ? fake.poll() : null;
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
              curAr = null;
              while (ar == null && running && my == gen) { ar = openMic(); if (ar == null) sleep(2000); }
              curAr = ar;
              errs = 0; // keep what was heard so far; a short gap in sound is fine
            } else sleep(20);
            continue;
          }
          errs = 0;
        } else {
          // No mic yet (the sound service was busy): keep trying every 2 s.
          if (++noMic % 40 == 0) { ar = openMic(); curAr = ar; }
          sleep(50); continue;
        }
        if (fk == null && allowNoMic && ++live % 100 == 0) Log.i(TAG, "EAR live level " + level(d, n));

        if (my != gen) break;
        synchronized (lock) {
          if (closed || my != gen) break;
          if (resetNow) { freshWake(); freshF(); ring.clear(); pos = 0; lastSound = 0; resetNow = false; }
          if (mode == 0 || host.earMuted()) { if (mode != 0) resetNow = true; continue; }
          pos += n;
          if (mode == 1) wakeStep(d, n); else if (mode == 2) cmdStep(d, n);
        }
      }
    } catch (Exception e) {
      Log.w(TAG, "EAR stopped", e);
    } finally {
      if (curAr == ar) curAr = null;
      try { if (ar != null) { ar.stop(); ar.release(); } } catch (Exception ignored) {}
      Log.i(TAG, "EAR mic closed");
    }
  }

  // While waiting, only the small wake-word listener runs (half the work, less battery, no lag on a slow phone).
  // The last 2.5 s of sound are kept, so a command said in the same breath is still heard in full.
  // All timing counts sound (samples), not the clock, so a slow phone never cuts anyone off.
  final java.util.ArrayDeque<short[]> ring = new java.util.ArrayDeque<>();
  static final int RING = 25;
  long pos = 0, ringStart = 0, wakePos = 0, lastSpeech = 0;
  double wakeEnd = -1;            // seconds (since reset) where the wake word ended, from the word times
  final java.util.ArrayList<double[]> fStarts = new java.util.ArrayList<>();
  final java.util.ArrayList<String> fWords = new java.util.ArrayList<>();
  String fLast = "";

  int live = 0;
  final java.util.ArrayList<short[]> cap = new java.util.ArrayList<>(); // sound from just before the wake word to now

  /** Seconds of clear speech after time `cut` (pos seconds), judged against this room's own quiet level. */
  double loudAfter(double cut) {
    java.util.ArrayList<Integer> lv = new java.util.ArrayList<>();
    long at = ringStart; long from = (long) (cut * RATE);
    for (short[] c : cap) {
      for (int k = 0; k + 320 <= c.length; k += 320) {
        if (at + k >= from) { long sum = 0; for (int i = k; i < k + 320; i++) sum += Math.abs(c[i]); lv.add((int) (sum / 320)); }
      }
      at += c.length;
    }
    if (lv.isEmpty()) return 0;
    java.util.ArrayList<Integer> sorted = new java.util.ArrayList<>(lv); java.util.Collections.sort(sorted);
    int floor = sorted.get(sorted.size() / 5);
    int th = Math.max(300, floor * 3);
    int n = 0; for (int v : lv) if (v > th) n++;
    return n * 0.02;
  }

  /** Listen again to only the sound after the wake word. */
  String secondPass(double cut) {
    Recognizer f;
    try { f = takeFresh(); } catch (Exception e) { return ""; }
    try {
      long at = ringStart; long from = (long) (cut * RATE) + RATE / 10; // just after the wake word ends: starting inside "చిట్టి" turns "టైం" into nonsense
      StringBuilder t = new StringBuilder();
      for (short[] c : cap) {
        int st = (int) Math.max(0, Math.min(c.length, from - at));
        at += c.length;
        if (st >= c.length) continue;
        short[] part = st == 0 ? c : java.util.Arrays.copyOfRange(c, st, c.length);
        if (f.acceptWaveForm(part, part.length)) t.append(' ').append(text(f.getResult(), "text"));
      }
      t.append(' ').append(text(f.getFinalResult(), "text"));
      java.util.ArrayList<String> ws = new java.util.ArrayList<>(java.util.Arrays.asList(t.toString().trim().split("\\s+")));
      while (!ws.isEmpty() && (ws.get(0).isEmpty() || isWake(ws.get(0)) || ws.get(0).startsWith("చిట్") || ws.get(0).equals("హాయ్") || ws.get(0).equals("హలో"))) ws.remove(0);
      return android.text.TextUtils.join(" ", ws).trim();
    } catch (Exception e) { return ""; }
    finally { try { f.close(); } catch (Exception ignored) {} }
  }
  static int level(short[] d, int n) { long sum = 0; for (int i = 0; i < n; i++) sum += Math.abs(d[i]); return n > 0 ? (int) (sum / n) : 0; }

  static long ms(long samples) { return samples * 1000 / RATE; }

  void takeWords(String json, boolean fromF, long base) {
    try {
      JSONObject o = new JSONObject(json);
      org.json.JSONArray a = o.optJSONArray("result");
      if (a == null) return;
      for (int i = 0; i < a.length(); i++) {
        JSONObject w = a.getJSONObject(i);
        String word = w.optString("word");
        double st = w.optDouble("start") + base / (double) RATE, en = w.optDouble("end") + base / (double) RATE;
        if (fromF) { fWords.add(word); fStarts.add(new double[]{st, en}); }
        else if (isWake(word) && en > wakeEnd) wakeEnd = en;
      }
    } catch (Exception ignored) {}
  }

  void wakeStep(short[] d, int n) {
    boolean gEnd = g.acceptWaveForm(d, n);
    String gj = gEnd ? g.getResult() : g.getPartialResult();
    String gt = gEnd ? text(gj, "text") : text(gj, "partial");
    if (gEnd) takeWords(gj, false, 0);
    if (wakeAt == 0) {
      ring.addLast(java.util.Arrays.copyOf(d, n));
      while (ring.size() > RING) ring.removeFirst();
      if (!isWake(gt)) return;
      wakeAt = System.currentTimeMillis();
      wakePos = pos; lastSpeech = pos;
      long rs = pos; for (short[] c : ring) rs -= c.length;
      ringStart = rs;
      freshF(); fWords.clear(); fStarts.clear(); fLast = "";
      cap.clear(); cap.addAll(ring);
      fOrigin = fFed;
      for (short[] c : ring) { fFed += c.length; if (f.acceptWaveForm(c, c.length)) takeWords(f.getResult(), true, ringStart - fOrigin); }
      ring.clear();
      Log.i(TAG, "WAKE word: " + gt);
      return;
    }
    cap.add(java.util.Arrays.copyOf(d, n));
    fFed += n;
    boolean fEnd = f.acceptWaveForm(d, n);
    if (fEnd) { takeWords(f.getResult(), true, ringStart - fOrigin); lastSpeech = pos; }
    else { String p = text(f.getPartialResult(), "partial"); if (!p.equals(fLast)) { fLast = p; if (!p.isEmpty()) lastSpeech = pos; } }
    // Answer once they have been quiet for a second, or after 8 s of talking.
    if ((ms(pos - lastSpeech) > 1000 && ms(pos - wakePos) > 600) || ms(pos - wakePos) > 8000) {
      takeWords(f.getFinalResult(), true, ringStart - fOrigin);
      if (wakeEnd < 0) takeWords(g.getFinalResult(), false, 0);
      double cut = wakeEnd >= 0 ? wakeEnd - 0.05 : (wakePos) / (double) RATE;
      StringBuilder b = new StringBuilder();
      for (int i = 0; i < fWords.size(); i++) {
        String w = fWords.get(i);
        if (fStarts.get(i)[0] < cut) continue;
        if (b.length() == 0 && (isWake(w) || w.startsWith("చిట్"))) continue;
        if (b.length() > 0) b.append(' ');
        b.append(w);
      }
      String rest = b.toString().trim();
      // The streaming listener sometimes closes a sentence early and then misses the command.
      // If there was clear speech after the wake word, listen to just that part once more.
      String how = "stream";
      double loud = loudAfter(cut);
      if ((rest.isEmpty() || rest.indexOf(' ') < 0) && loud >= 0.3) {
        String again = secondPass(cut);
        if (words(again) > words(rest)) { rest = again; how = "second pass"; }
      }
      // Second way, using this listener's own timing only: words that start after the moment the wake word was caught.
      if (rest.isEmpty()) {
        double caught = wakePos / (double) RATE - 0.35;
        java.util.ArrayList<String> fb = new java.util.ArrayList<>();
        for (int i = 0; i < fWords.size(); i++) if (fStarts.get(i)[0] >= caught) fb.add(fWords.get(i));
        while (!fb.isEmpty() && (isWake(fb.get(0)) || fb.get(0).startsWith("చిట్") || fb.get(0).equals("హాయ్") || fb.get(0).equals("హలో"))) fb.remove(0);
        if (fb.size() >= 2) rest = android.text.TextUtils.join(" ", fb);
      }
      if (allowNoMic) {
        StringBuilder dbg = new StringBuilder();
        for (int i = 0; i < fWords.size(); i++) dbg.append(fWords.get(i)).append('@').append(String.format(java.util.Locale.US, "%.2f", fStarts.get(i)[0])).append(' ');
        Log.i(TAG, String.format(java.util.Locale.US, "WAKE dbg cut=%.2f wakeEnd=%.2f caught=%.2f ring=%.2f speech-after=%.2fs %s f=[%s]", cut, wakeEnd, wakePos / (double) RATE, ringStart / (double) RATE, loud, how, dbg.toString().trim()));
      }
      cap.clear();
      wakeAt = 0; wakeEnd = -1; mode = 0; resetNow = true;
      Log.i(TAG, "WAKE done, rest: '" + rest + "'");
      if (rest.isEmpty()) host.earWake(); else host.earCommand(rest);
    }
  }

  long lastSound = 0;
  void cmdStep(short[] d, int n) {
    if (level(d, n) > 500) lastSound = pos;
    fFed += n;
    boolean end = f.acceptWaveForm(d, n);
    if (end) {
      String t = text(f.getResult(), "text");
      if (!t.isEmpty()) { mode = 0; resetNow = true; Log.i(TAG, "EAR heard: " + t); host.earCommand(t); return; }
    } else {
      String p = text(f.getPartialResult(), "partial");
      if (!p.equals(lastPartial)) { lastPartial = p; if (!p.isEmpty()) { lastWordAt = pos; host.earPartial(p); } }
    }
    if (lastWordAt == 0 && (ms(pos) > 7000 || System.currentTimeMillis() - cmdAt > 9000) && ms(pos - lastSound) > 1500) { mode = 0; resetNow = true; Log.i(TAG, "EAR quiet"); host.earQuiet(); return; }
    if (ms(pos) > 15000) {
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

  // A new wake listener each time it starts waiting: it costs under a millisecond and never carries
  // anything over from earlier talk (an old one can miss a short "చిట్టి" right after a reset).
  void freshWake() {
    try {
      Recognizer n = new Recognizer(model, RATE, WAKE_WORDS);
      n.setWords(true);
      Recognizer old = g; g = n;
      try { old.close(); } catch (Exception ignored) {}
    } catch (Exception e) { try { g.reset(); } catch (Exception ignored) {} }
  }

  void close() {
    stop();
    synchronized (lock) {
      closed = true;
      try { g.close(); } catch (Exception ignored) {}
      try { f.close(); } catch (Exception ignored) {}
      synchronized (spareLock) { if (spare != null) { try { spare.close(); } catch (Exception ignored) {} spare = null; } }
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
