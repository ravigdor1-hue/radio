package io.github.ravigdor1_hue.radiotv;

import android.content.Context;
import android.net.wifi.WifiManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** Sends a stream address to a smart TV on the home network (DLNA / UPnP MediaRenderer), the way TV-channel apps do. */
class Dlna {
    interface Cb { void done(JSONObject result); }
    static class Dev { String name, control; }
    private final Context ctx;
    private final Map<String, Dev> devs = new ConcurrentHashMap<>();
    Dlna(Context c) { ctx = c.getApplicationContext(); }

    void scan(Cb cb) {
        new Thread(() -> {
            JSONObject res = new JSONObject();
            WifiManager.MulticastLock lock = null;
            try {
                WifiManager wm = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
                if (wm != null) { lock = wm.createMulticastLock("dlna"); lock.setReferenceCounted(false); lock.acquire(); }
                Set<String> locs = new LinkedHashSet<>();
                try (DatagramSocket s = new DatagramSocket()) {
                    s.setSoTimeout(700);
                    InetAddress grp = InetAddress.getByName("239.255.255.250");
                    String[] sts = {"urn:schemas-upnp-org:service:AVTransport:1", "urn:schemas-upnp-org:device:MediaRenderer:1"};
                    for (int round = 0; round < 2; round++) for (String st : sts) {
                        byte[] m = ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: " + st + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII);
                        s.send(new DatagramPacket(m, m.length, grp, 1900));
                    }
                    long end = System.currentTimeMillis() + 4000;
                    byte[] buf = new byte[4096];
                    while (System.currentTimeMillis() < end) {
                        try {
                            DatagramPacket p = new DatagramPacket(buf, buf.length);
                            s.receive(p);
                            String r = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8);
                            Matcher mm = Pattern.compile("(?im)^location:\\s*(\\S+)").matcher(r);
                            if (mm.find()) locs.add(mm.group(1).trim());
                        } catch (java.net.SocketTimeoutException ignored) {}
                    }
                }
                JSONArray list = new JSONArray();
                for (String loc : locs) {
                    try {
                        String xml = get(loc);
                        Dev d = new Dev();
                        d.name = tag(xml, "friendlyName");
                        Matcher sm = Pattern.compile("(?is)<service>(.*?)</service>").matcher(xml);
                        String ctl = null;
                        while (sm.find()) { String sv = sm.group(1); if (sv.contains("AVTransport")) { ctl = tag(sv, "controlURL"); break; } }
                        if (ctl == null) continue;
                        String base = tag(xml, "URLBase");
                        d.control = new URL(new URL(base != null && !base.isEmpty() ? base : loc), ctl).toString();
                        if (d.name == null || d.name.isEmpty()) d.name = new URL(loc).getHost();
                        d.name = unxml(d.name);
                        devs.put(loc, d);
                        JSONObject o = new JSONObject(); o.put("id", loc); o.put("name", d.name); list.put(o);
                    } catch (Exception ignored) {}
                }
                res.put("type", "devices"); res.put("list", list);
            } catch (Exception e) {
                try { res.put("type", "devices"); res.put("list", new JSONArray()); res.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
            } finally { if (lock != null) try { lock.release(); } catch (Exception ignored) {} }
            cb.done(res);
        }).start();
    }

    void play(String id, String url, String title, Cb cb) {
        new Thread(() -> {
            JSONObject res = new JSONObject();
            String err = "הטלוויזיה לא נמצאה. חפשו שוב.";
            Dev d = devs.get(id);
            if (d != null) {
                boolean hls = url.toLowerCase(Locale.ROOT).contains(".m3u8");
                String[] mimes = hls ? new String[]{"application/vnd.apple.mpegurl", "application/x-mpegURL", "video/mp4"} : new String[]{"video/mp4", "audio/mpeg"};
                try { soap(d.control, "Stop", ""); } catch (Exception ignored) {}
                err = "";
                for (String mime : mimes) {
                    try {
                        String meta = "<DIDL-Lite xmlns=\"urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:upnp=\"urn:schemas-upnp-org:metadata-1-0/upnp/\">"
                            + "<item id=\"0\" parentID=\"-1\" restricted=\"1\"><dc:title>" + xml(title) + "</dc:title><upnp:class>object.item.videoItem</upnp:class>"
                            + "<res protocolInfo=\"http-get:*:" + mime + ":DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000\">" + xml(url) + "</res></item></DIDL-Lite>";
                        soap(d.control, "SetAVTransportURI", "<CurrentURI>" + xml(url) + "</CurrentURI><CurrentURIMetaData>" + xml(meta) + "</CurrentURIMetaData>");
                        soap(d.control, "Play", "<Speed>1</Speed>");
                        err = null; break;
                    } catch (Exception e) { err = String.valueOf(e.getMessage()); }
                }
            }
            try { res.put("type", "played"); res.put("ok", err == null); res.put("name", d != null ? d.name : ""); if (err != null) res.put("error", err); } catch (Exception ignored) {}
            cb.done(res);
        }).start();
    }

    void stop(String id, Cb cb) {
        new Thread(() -> {
            Dev d = devs.get(id);
            try { if (d != null) soap(d.control, "Stop", ""); } catch (Exception ignored) {}
            JSONObject res = new JSONObject();
            try { res.put("type", "stopped"); } catch (Exception ignored) {}
            cb.done(res);
        }).start();
    }

    private static void soap(String control, String action, String args) throws Exception {
        String body = "<?xml version=\"1.0\" encoding=\"utf-8\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body>"
            + "<u:" + action + " xmlns:u=\"urn:schemas-upnp-org:service:AVTransport:1\"><InstanceID>0</InstanceID>" + args + "</u:" + action + "></s:Body></s:Envelope>";
        HttpURLConnection c = (HttpURLConnection) new URL(control).openConnection();
        c.setConnectTimeout(4000); c.setReadTimeout(8000); c.setDoOutput(true); c.setRequestMethod("POST");
        c.setRequestProperty("Content-Type", "text/xml; charset=\"utf-8\"");
        c.setRequestProperty("SOAPAction", "\"urn:schemas-upnp-org:service:AVTransport:1#" + action + "\"");
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        c.setFixedLengthStreamingMode(b.length);
        try (OutputStream o = c.getOutputStream()) { o.write(b); }
        int code = c.getResponseCode();
        if (code != 200) {
            String r = ""; try { r = read(c.getErrorStream()); } catch (Exception ignored) {}
            String ec = tag(r, "errorCode");
            throw new Exception(action + " " + code + (ec != null ? " (" + ec + ")" : ""));
        }
        try { read(c.getInputStream()); } catch (Exception ignored) {}
    }

    private static String get(String u) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        c.setConnectTimeout(3000); c.setReadTimeout(4000);
        return read(c.getInputStream());
    }

    private static String read(InputStream in) throws Exception {
        if (in == null) return "";
        try (InputStream i = in) {
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n;
            while ((n = i.read(b)) > 0) o.write(b, 0, n);
            return o.toString("UTF-8");
        }
    }

    private static String tag(String xml, String name) {
        Matcher m = Pattern.compile("(?is)<(?:\\w+:)?" + name + "\\b[^>]*>(.*?)</(?:\\w+:)?" + name + ">").matcher(xml);
        return m.find() ? m.group(1).trim() : null;
    }
    private static String xml(String s) { return s == null ? "" : s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;"); }
    private static String unxml(String s) { return s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&"); }
}
