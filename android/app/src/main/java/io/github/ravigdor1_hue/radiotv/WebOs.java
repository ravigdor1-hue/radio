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
import java.security.SecureRandom;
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
    private static final String SIGNED = "{\"forcePairing\":false,\"manifest\":{\"appVersion\":\"1.1\",\"manifestVersion\":1,\"permissions\":[\"LAUNCH\",\"LAUNCH_WEBAPP\",\"APP_TO_APP\",\"CLOSE\",\"TEST_OPEN\",\"TEST_PROTECTED\",\"CONTROL_AUDIO\",\"CONTROL_DISPLAY\",\"CONTROL_INPUT_JOYSTICK\",\"CONTROL_INPUT_MEDIA_RECORDING\",\"CONTROL_INPUT_MEDIA_PLAYBACK\",\"CONTROL_INPUT_TV\",\"CONTROL_POWER\",\"CONTROL_TV_SCREEN\",\"READ_APP_STATUS\",\"READ_CURRENT_CHANNEL\",\"READ_INPUT_DEVICE_LIST\",\"READ_NETWORK_STATE\",\"READ_RUNNING_APPS\",\"READ_TV_CHANNEL_LIST\",\"WRITE_NOTIFICATION_TOAST\",\"READ_POWER_STATE\",\"READ_COUNTRY_INFO\",\"CONTROL_INPUT_TEXT\",\"CONTROL_MOUSE_AND_KEYBOARD\",\"READ_INSTALLED_APPS\",\"READ_SETTINGS\"],\"signatures\":[{\"signature\":\"eyJhbGdvcml0aG0iOiJSU0EtU0hBMjU2Iiwia2V5SWQiOiJ0ZXN0LXNpZ25pbmctY2VydCIsInNpZ25hdHVyZVZlcnNpb24iOjF9.hrVRgjCwXVvE2OOSpDZ58hR+59aFNwYDyjQgKk3auukd7pcegmE2CzPCa0bJ0ZsRAcKkCTJrWo5iDzNhMBWRyaMOv5zWSrthlf7G128qvIlpMT0YNY+n/FaOHE73uLrS/g7swl3/qH/BGFG2Hu4RlL48eb3lLKqTt2xKHdCs6Cd4RMfJPYnzgvI4BNrFUKsjkcu+WD4OO2A27Pq1n50cMchmcaXadJhGrOqH5YmHdOCj5NSHzJYrsW0HPlpuAx/ECMeIZYDh6RMqaFM2DXzdKX9NmmyqzJ3o/0lkk/N97gfVRLW5hA29yeAwaCViZNCP8iC9aO0q9fQojoa7NQnAtw==\",\"signatureVersion\":1}],\"signed\":{\"appId\":\"com.lge.test\",\"created\":\"20140509\",\"localizedAppNames\":{\"\":\"LG Remote App\",\"ko-KR\":\"\\ub9ac\\ubaa8\\ucee8 \\uc571\",\"zxx-XX\":\"\\u041b\\u0413 R\\u044d\\u043cot\\u044d A\\u041f\\u041f\"},\"localizedVendorNames\":{\"\":\"LG Electronics\"},\"permissions\":[\"TEST_SECURE\",\"CONTROL_INPUT_TEXT\",\"CONTROL_MOUSE_AND_KEYBOARD\",\"READ_INSTALLED_APPS\",\"READ_LGE_SDX\",\"READ_NOTIFICATIONS\",\"SEARCH\",\"WRITE_SETTINGS\",\"WRITE_NOTIFICATION_ALERT\",\"CONTROL_POWER\",\"READ_CURRENT_CHANNEL\",\"READ_RUNNING_APPS\",\"READ_UPDATE_INFO\",\"UPDATE_FROM_REMOTE_APP\",\"READ_LGE_TV_INPUT_EVENTS\",\"READ_TV_CURRENT_TIME\"],\"serial\":\"2f930e2d2cfe083771f68e4fe7bb07\",\"vendorId\":\"com.lge\"}},\"pairingType\":\"PROMPT\"}";
    private static final String UNSIGNED = "{\"forcePairing\":false,\"manifest\":{\"appVersion\":\"1.1\",\"manifestVersion\":1,\"permissions\":[\"APP_TO_APP\",\"CLOSE\",\"CONTROL_AUDIO\",\"CONTROL_DISPLAY\",\"CONTROL_INPUT_JOYSTICK\",\"CONTROL_INPUT_MEDIA_PLAYBACK\",\"CONTROL_INPUT_MEDIA_RECORDING\",\"CONTROL_INPUT_TEXT\",\"CONTROL_INPUT_TV\",\"CONTROL_MOUSE_AND_KEYBOARD\",\"CONTROL_POWER\",\"CONTROL_TV_SCREEN\",\"LAUNCH\",\"LAUNCH_WEBAPP\",\"READ_APP_STATUS\",\"READ_COUNTRY_INFO\",\"READ_CURRENT_CHANNEL\",\"READ_INPUT_DEVICE_LIST\",\"READ_INSTALLED_APPS\",\"READ_LGE_SDX\",\"READ_LGE_TV_INPUT_EVENTS\",\"READ_NETWORK_STATE\",\"READ_NOTIFICATIONS\",\"READ_POWER_STATE\",\"READ_RUNNING_APPS\",\"READ_SETTINGS\",\"READ_TV_CHANNEL_LIST\",\"READ_TV_CURRENT_TIME\",\"READ_UPDATE_INFO\",\"SEARCH\",\"TEST_OPEN\",\"TEST_PROTECTED\",\"TEST_SECURE\",\"UPDATE_FROM_REMOTE_APP\",\"WRITE_NOTIFICATION_ALERT\",\"WRITE_NOTIFICATION_TOAST\",\"WRITE_SETTINGS\"]},\"pairingType\":\"PROMPT\"}";
    private final SharedPreferences prefs;
    WebOs(Context c) { prefs = c.getSharedPreferences("webos", Context.MODE_PRIVATE); }

    /** Opens url on the TV at host. Throws with a readable reason when it fails. */
    void open(String host, String url, Say say) throws Exception {
        Exception last = null;
        for (boolean tls : new boolean[]{true, false}) {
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
        String key = prefs.getString("key_" + host, null);
        for (String manifest : new String[]{SIGNED, UNSIGNED}) {
            JSONObject p = new JSONObject(manifest);
            if (key != null) p.put("client-key", key);
            JSONObject msg = new JSONObject(); msg.put("type", "register"); msg.put("id", "register_0"); msg.put("payload", p);
            ws.send(msg.toString());
            long end = System.currentTimeMillis() + 70000;
            boolean retry = false;
            while (System.currentTimeMillis() < end) {
                JSONObject r = new JSONObject(ws.read(65000));
                String t = r.optString("type");
                if ("response".equals(t) && "PROMPT".equals(r.optJSONObject("payload") != null ? r.optJSONObject("payload").optString("pairingType") : "")) {
                    say.status("בטלוויזיה הופיעה בקשה לאשר את הטלפון. לחצו \"אישור\" (Accept) בשלט. זה נדרש רק בפעם הראשונה.");
                    continue;
                }
                if ("registered".equals(t)) {
                    String k = r.optJSONObject("payload") != null ? r.optJSONObject("payload").optString("client-key", null) : null;
                    if (k != null && !k.isEmpty()) prefs.edit().putString("key_" + host, k).apply();
                    return;
                }
                if ("error".equals(t)) {
                    String err = r.optString("error", "");
                    if (err.toLowerCase().contains("denied") || err.toLowerCase().contains("cancel")) throw new Exception("הבקשה נדחתה בטלוויזיה");
                    retry = true; break;
                }
            }
            if (!retry) throw new Exception("לא התקבל אישור מהטלוויזיה");
        }
        throw new Exception("הטלוויזיה סירבה לחיבור");
    }

    /** A minimal websocket client (text messages only). */
    static class Ws {
        private final Socket s; private final InputStream in; private final OutputStream out;
        Ws(String host, int port, boolean tls) throws Exception {
            Socket raw = new Socket(); raw.connect(new InetSocketAddress(host, port), 4000);
            if (tls) {
                SSLContext sc = SSLContext.getInstance("TLS");
                sc.init(null, new TrustManager[]{new X509TrustManager() {
                    public void checkClientTrusted(X509Certificate[] c, String a) {}
                    public void checkServerTrusted(X509Certificate[] c, String a) {}  // the TV's own self-signed certificate, on the home network
                    public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                }}, new SecureRandom());
                SSLSocket ss = (SSLSocket) sc.getSocketFactory().createSocket(raw, host, port, true);
                ss.startHandshake(); s = ss;
            } else s = raw;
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
