package com.manashops.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Keeps the shop's device key on this phone, locked behind the phone's own screen lock.
 *  The device key is encrypted with an Android Keystore key that can be used only for 15 seconds after the owner
 *  passes fingerprint / face / phone PIN. The passcode is never stored. Backups are off (allowBackup=false). */
final class PhoneLock {
  interface Done { void ok(String device, String key, String shop); void fail(String why); }

  private static final String ALIAS = "manashops_phone_lock";
  private static final String PREFS = "phone_lock";
  private final FragmentActivity act;
  private final SharedPreferences prefs;

  PhoneLock(FragmentActivity act) { this.act = act; this.prefs = act.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

  private static int authenticators() {
    return Build.VERSION.SDK_INT >= 30
        ? BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL
        : BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
  }

  /** The phone has a screen lock (PIN / pattern / password, maybe fingerprint) that can protect the key. */
  boolean canLock() {
    if (Build.VERSION.SDK_INT < 23) return false;
    if (Build.VERSION.SDK_INT >= 30) return BiometricManager.from(act).canAuthenticate(authenticators()) == BiometricManager.BIOMETRIC_SUCCESS;
    KeyguardManager km = (KeyguardManager) act.getSystemService(Context.KEYGUARD_SERVICE);
    return km != null && km.isDeviceSecure();
  }

  boolean hasKey() { return prefs.contains("ct") && prefs.contains("device"); }
  String shop() { return prefs.getString("shop", ""); }
  String device() { return prefs.getString("device", ""); }

  void forget() {
    prefs.edit().clear().apply();
    try { KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null); ks.deleteEntry(ALIAS); } catch (Exception ignored) { }
  }

  /** Ask for fingerprint / PIN, then encrypt and keep {device, key}. */
  void save(String shop, String device, String key, Done done) {
    if (!canLock()) { done.fail("nolock"); return; }
    ask("Turn on phone lock", "Use your fingerprint or phone PIN to open this app", () -> {
      try {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, secretKey(true));
        byte[] ct = c.doFinal((device + "\n" + key).getBytes(StandardCharsets.UTF_8));
        prefs.edit().putString("shop", shop).putString("device", device)
            .putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
            .putString("ct", Base64.encodeToString(ct, Base64.NO_WRAP)).apply();
        done.ok(device, null, shop);
      } catch (Exception e) { done.fail("store"); }
    }, done);
  }

  /** Ask for fingerprint / PIN, then give back {device, key}. */
  void unlock(Done done) {
    if (!hasKey()) { done.fail("none"); return; }
    ask("Open Orders", "Use your fingerprint or phone PIN", () -> {
      try {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, secretKey(false), new GCMParameterSpec(128, Base64.decode(prefs.getString("iv", ""), Base64.NO_WRAP)));
        String[] p = new String(c.doFinal(Base64.decode(prefs.getString("ct", ""), Base64.NO_WRAP)), StandardCharsets.UTF_8).split("\n", 2);
        if (p.length != 2) { forget(); done.fail("broken"); return; }
        done.ok(p[0], p[1], shop());
      } catch (KeyPermanentlyInvalidatedException e) { forget(); done.fail("changed"); }   // screen lock was removed or changed
      catch (Exception e) { done.fail("auth"); }
    }, done);
  }

  private interface Then { void run(); }

  private void ask(String title, String sub, Then then, Done done) {
    BiometricPrompt.PromptInfo.Builder b = new BiometricPrompt.PromptInfo.Builder().setTitle(title).setSubtitle(sub)
        .setAllowedAuthenticators(authenticators());
    BiometricPrompt p = new BiometricPrompt(act, ContextCompat.getMainExecutor(act), new BiometricPrompt.AuthenticationCallback() {
      @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { then.run(); }
      @Override public void onAuthenticationError(int code, CharSequence msg) {
        done.fail(code == BiometricPrompt.ERROR_USER_CANCELED || code == BiometricPrompt.ERROR_NEGATIVE_BUTTON || code == BiometricPrompt.ERROR_CANCELED ? "cancel" : "auth");
      }
    });
    p.authenticate(b.build());
  }

  @SuppressWarnings("deprecation")
  private SecretKey secretKey(boolean create) throws Exception {
    KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
    if (ks.containsAlias(ALIAS)) {
      if (!create) return (SecretKey) ks.getKey(ALIAS, null);
      ks.deleteEntry(ALIAS); // a new device key gets a new Keystore key
    } else if (!create) throw new IllegalStateException("no key");
    KeyGenParameterSpec.Builder s = new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256).setUserAuthenticationRequired(true);
    if (Build.VERSION.SDK_INT >= 30) s.setUserAuthenticationParameters(15, KeyProperties.AUTH_BIOMETRIC_STRONG | KeyProperties.AUTH_DEVICE_CREDENTIAL);
    else s.setUserAuthenticationValidityDurationSeconds(15);
    KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    g.init(s.build());
    return g.generateKey();
  }
}
