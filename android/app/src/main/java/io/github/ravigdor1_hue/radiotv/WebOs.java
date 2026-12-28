package io.github.ravigdor1_hue.radiotv;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import org.json.JSONObject;

/**
 * LG webOS TVs (no Chromecast): talks to the TV the way LG's own remote apps do (webOS "second screen" websocket)
 * and opens the channel on the TV. The first time, the TV asks to allow the phone; the answer is remembered.
 */
class WebOs {
    interface Say { void status(String text); }
    /** What the app asks the TV for: only to open a web address on it. */
    private static final String MANIFEST = "{\"forcePairing\":false,\"pairingType\":\"PROMPT\",\"manifest\":{\"manifestVersion\":1,\"appVersion\":\"1.0\",\"permissions\":[\"LAUNCH\",\"LAUNCH_WEBAPP\"]}}";
    private final SharedPreferences prefs;
    WebOs(Context c) { prefs = c.getSharedPreferences("webos", Context.MODE_PRIVATE); }

    /** Opens url on the TV at host. Throws with a readable reason when it fails. */
    void open(String host, String url, Say say) throws Exception {
        Exception last = null;
        for (boolean tls : new boolean[]{true, false}) {
            if (!tls && prefs.contains("cert_" + host)) break;  // this TV works encrypted: never send its key in the open
            Ws ws = null;
            try {
                ws = new Ws(host, tls ? 3001 : 3000, tls);
                register(ws, host, say);
                JSONObject req = new JSONObject();
                req.put("id", "open_1"); req.put("type", "request"); req.put("uri", "ssap://system.launcher/open");
                req.put("payload", new JSONObject().put("target", url));
                ws.send(req.toString());
                long end = System.currentTimeMillis() + 10000;
                while (System.currentTimeMillis() < end) {
                    JSONObject r = new JSONObject(ws.read(10000));
                    if (!"open_1".equals(r.optString("id"))) continue;
                    if ("error".equals(r.optString("type"))) throw new Exception(r.optString("error", "open failed"));
                    return;
                }
                throw new Exception("no answer from TV");
            } catch (Exception e) { last = e; }
            finally { if (ws != null) ws.close(); }
        }
        throw last != null ? last : new Exception("connect failed");
    }

    private void register(Ws ws, String host, Say say) throws Exception {
        // the key goes only to the TV that gave it: a new or different certificate at this address means asking for approval again
        String key = prefs.getString("key_" + host, null), pin = prefs.getString("cert_" + host, null);
        if (ws.cert != null && !ws.cert.equals(pin)) key = null;
        JSONObject p = new JSONObject(MANIFEST);
        if (key != null) p.put("client-key", key);
        JSONObject msg = new JSONObject(); msg.put("type", "register"); msg.put("id", "register_0"); msg.put("payload", p);
        ws.send(msg.toString());
        long end = System.currentTimeMillis() + 70000;
        while (System.currentTimeMillis() < end) {
            JSONObject r = new JSONObject(ws.read(65000)), pl = r.optJSONObject("payload");
            String t = r.optString("type");
            if ("response".equals(t) && pl != null && "PROMPT".equals(pl.optString("pairingType"))) {
                say.status("בטלוויזיה הופיעה בקשה לאשר את הטלפון. לחצו \"אישור\" (Accept) בשלט. זה נדרש רק בפעם הראשונה.");
                continue;
            }
            if ("registered".equals(t)) {
                String k = pl != null ? pl.optString("client-key", "") : "";
                SharedPreferences.Editor e = prefs.edit();
                if (!k.isEmpty()) e.putString("key_" + host, k);
                if (ws.cert != null) e.putString("cert_" + host, ws.cert);
                e.apply();
                return;
            }
            if ("error".equals(t)) {
                String err = r.optString("error", "").toLowerCase(java.util.Locale.ROOT);
                if (err.contains("denied") || err.contains("cancel")) throw new Exception("הבקשה נדחתה בטלוויזיה");
                throw new Exception("הטלוויזיה סירבה לחיבור");
            }
        }
        throw new Exception("לא התקבל אישור מהטלוויזיה");
    }

    /** The TV's certificate is self-signed, so no authority can vouch for it. Its fingerprint is
     *  kept, and register() compares it with the one of the TV that the user approved. */
    private static class TvCert implements X509TrustManager {
        String sha256;
        @Override public void checkClientTrusted(X509Certificate[] c, String a) throws CertificateException { throw new CertificateException("not a server"); }
        @Override public void checkServerTrusted(X509Certificate[] c, String a) throws CertificateException {
            if (c == null || c.length == 0) throw new CertificateException("no certificate");
            try {
                StringBuilder h = new StringBuilder();
                for (byte b : MessageDigest.getInstance("SHA-256").digest(c[0].getEncoded())) h.append(String.format("%02x", b));
                sha256 = h.toString();
            } catch (java.security.NoSuchAlgorithmException e) { throw new CertificateException(e); }
        }
        @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
    }

    /** A minimal websocket client (text messages only). */
    static class Ws {
        /** SHA-256 of the TV's certificate, null without encryption. */
        final String cert;
        private final Socket s; private final InputStream in; private final OutputStream out;
        Ws(String host, int port, boolean tls) throws Exception {
            Socket raw = new Socket(); raw.connect(new InetSocketAddress(host, port), 4000);
            if (tls) {
                SSLContext sc = SSLContext.getInstance("TLS");
                TvCert tv = new TvCert();
                sc.init(null, new TrustManager[]{tv}, new SecureRandom());
                SSLSocket ss = (SSLSocket) sc.getSocketFactory().createSocket(raw, host, port, true);
                ss.startHandshake(); s = ss; cert = tv.sha256;
            } else { s = raw; cert = null; }
            s.setSoTimeout(10000);
            in = new BufferedInputStream(s.getInputStream()); out = s.getOutputStream();
            byte[] k = new byte[16]; new SecureRandom().nextBytes(k);
            String req = "GET / HTTP/1.1\r\nHost: " + host + ":" + port + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: "
                + Base64.encodeToString(k, Base64.NO_WRAP) + "\r\nSec-WebSocket-Version: 13\r\n\r\n";
            out.write(req.getBytes(StandardCharsets.US_ASCII)); out.flush();
            StringBuilder h = new StringBuilder(); int c;
            while ((c = in.read()) != -1) { h.append((char) c); if (h.length() >= 4 && h.substring(h.length() - 4).equals("\r\n\r\n")) break; if (h.length() > 8192) break; }
            if (!h.toString().startsWith("HTTP/1.1 101")) throw new Exception("websocket refused");
        }
        void send(String text) throws Exception {
            byte[] p = text.getBytes(StandardCharsets.UTF_8);
            ByteArrayOutputStream f = new ByteArrayOutputStream();
            f.write(0x81);
            if (p.length < 126) f.write(0x80 | p.length);
            else if (p.length < 65536) { f.write(0x80 | 126); f.write(p.length >> 8); f.write(p.length & 255); }
            else { f.write(0x80 | 127); for (int i = 7; i >= 0; i--) f.write((int) ((long) p.length >> (8 * i)) & 255); }
            byte[] m = new byte[4]; new SecureRandom().nextBytes(m); f.write(m);
            for (int i = 0; i < p.length; i++) f.write(p[i] ^ m[i & 3]);
            synchronized (this) { out.write(f.toByteArray()); out.flush(); }
        }
        String read(int timeoutMs) throws Exception {
            s.setSoTimeout(timeoutMs);
            ByteArrayOutputStream msg = new ByteArrayOutputStream();
            while (true) {
                int b0 = in.read(), b1 = in.read();
                if (b0 < 0 || b1 < 0) throw new Exception("connection closed");
                int op = b0 & 15; long len = b1 & 127;
                if (len == 126) len = (in.read() << 8) | in.read();
                else if (len == 127) { len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | in.read(); }
                byte[] mask = null; if ((b1 & 128) != 0) { mask = new byte[4]; readFully(mask); }
                byte[] p = new byte[(int) len]; readFully(p);
                if (mask != null) for (int i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
                if (op == 8) throw new Exception("connection closed by TV");
                if (op == 9) { pong(p); continue; }
                if (op == 10) continue;
                msg.write(p);
                if ((b0 & 128) != 0) return msg.toString("UTF-8");
            }
        }
        private void pong(byte[] p) throws Exception {
            ByteArrayOutputStream f = new ByteArrayOutputStream(); f.write(0x8A); f.write(0x80 | p.length);
            byte[] m = new byte[4]; new SecureRandom().nextBytes(m); f.write(m); for (int i = 0; i < p.length; i++) f.write(p[i] ^ m[i & 3]);
            synchronized (this) { out.write(f.toByteArray()); out.flush(); }
        }
        private void readFully(byte[] b) throws Exception { int o = 0; while (o < b.length) { int n = in.read(b, o, b.length - o); if (n < 0) throw new Exception("connection closed"); o += n; } }
        void close() { try { s.close(); } catch (Exception ignored) {} }
    }
}
