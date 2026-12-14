package com.praavicandles.chitti;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;

/** Talks to the robot's ESP32 and smart switches on the home Wi-Fi. Only plain local addresses, never the internet. */
final class Home {
  static boolean local(InetAddress a) {
    return a.isSiteLocalAddress() || a.isLinkLocalAddress() || a.isLoopbackAddress();
  }

  /** GET a local http address. Returns {code, body}. Throws if the address is not on the home network or does not answer. */
  static Object[] get(String url, int timeoutMs) throws Exception {
    URI u = new URI(url);
    if (!"http".equals(u.getScheme())) throw new IllegalArgumentException("http only");
    String host = u.getHost();
    if (host == null) throw new IllegalArgumentException("no host");
    InetAddress a = InetAddress.getByName(host);
    if (!local(a)) throw new SecurityException("not a home address");
    int port = u.getPort() > 0 ? u.getPort() : 80;
    String path = u.getRawPath() == null || u.getRawPath().isEmpty() ? "/" : u.getRawPath();
    if (u.getRawQuery() != null) path += "?" + u.getRawQuery();
    try (Socket s = new Socket()) {
      s.connect(new InetSocketAddress(a, port), timeoutMs);
      s.setSoTimeout(timeoutMs);
      OutputStream o = s.getOutputStream();
      o.write(("GET " + path + " HTTP/1.0\r\nHost: " + host + "\r\nUser-Agent: Chitti\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.UTF_8));
      o.flush();
      InputStream in = s.getInputStream();
      ByteArrayOutputStream b = new ByteArrayOutputStream();
      byte[] buf = new byte[4096];
      int n;
      while ((n = in.read(buf)) > 0 && b.size() < 65536) b.write(buf, 0, n);
      String all = b.toString("UTF-8");
      int code = 0;
      try { code = Integer.parseInt(all.split(" ", 3)[1]); } catch (Exception ignored) {}
      int k = all.indexOf("\r\n\r\n");
      return new Object[]{code, k >= 0 ? all.substring(k + 4) : ""};
    }
  }

  private Home() {}
}
