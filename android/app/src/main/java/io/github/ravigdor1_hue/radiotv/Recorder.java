package io.github.ravigdor1_hue.radiotv;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Environment;
import android.os.IBinder;
import android.os.PowerManager;
import android.provider.MediaStore;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * TV recording that keeps going with the app closed: a foreground service downloads the channel's live stream
 * (HLS) piece by piece into a video file in Movies/MediaCenter. Recordings can start now or at a set time (exact alarm).
 */
public class Recorder {
    static final String UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

    // ---- Jobs, kept in preferences: {id,url,name,start,end,status,file,uri,bytes,error}
    static synchronized JSONArray jobs(Context c) {
        try { return new JSONArray(prefs(c).getString("jobs", "[]")); } catch (Exception e) { return new JSONArray(); }
    }
    static synchronized void saveJobs(Context c, JSONArray a) { prefs(c).edit().putString("jobs", a.toString()).apply(); }
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("rec", Context.MODE_PRIVATE); }
    static synchronized JSONObject job(Context c, String id) {
        JSONArray a = jobs(c);
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && id.equals(o.optString("id"))) return o; }
        return null;
    }
    static synchronized void update(Context c, JSONObject j) {
        JSONArray a = jobs(c), out = new JSONArray(); boolean found = false;
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o == null) continue;
            if (j.optString("id").equals(o.optString("id"))) { out.put(j); found = true; } else out.put(o); }
        if (!found) out.put(j);
        saveJobs(c, out);
    }
    static synchronized void remove(Context c, String id) {
        JSONArray a = jobs(c), out = new JSONArray();
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && !id.equals(o.optString("id"))) out.put(o); }
        saveJobs(c, out);
    }

    /** Adds a recording. start = 0 means now. Returns its id. */
    static String add(Context c, String url, String name, long start, long minutes) {
        try {
            long now = System.currentTimeMillis(), s = start <= 0 ? now : start;
            JSONObject j = new JSONObject();
            String id = "r" + now;
            j.put("id", id); j.put("url", url); j.put("name", name); j.put("start", s); j.put("end", s + Math.max(1, Math.min(minutes, 360)) * 60000L);
            j.put("status", "scheduled");
            update(c, j);
            if (s <= now + 3000) startService(c, id); else schedule(c, j);
            return id;
        } catch (Exception e) { return ""; }
    }

    static void cancel(Context c, String id) {
        JSONObject j = job(c, id); if (j == null) return;
        String st = j.optString("status");
        if ("recording".equals(st)) { Intent i = new Intent(c, Service.class).setAction("stop").putExtra("id", id); c.startService(i); return; }
        if ("scheduled".equals(st)) {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            am.cancel(alarmIntent(c, id));
            remove(c, id);
        }
    }

    static PendingIntent alarmIntent(Context c, String id) {
        Intent i = new Intent(c, Alarm.class).setAction("rec:" + id).putExtra("id", id);
        return PendingIntent.getBroadcast(c, id.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void schedule(Context c, JSONObject j) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        long at = j.optLong("start") - 30000;  // start half a minute early
        PendingIntent pi = alarmIntent(c, j.optString("id"));
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    static void startService(Context c, String id) {
        Intent i = new Intent(c, Service.class).setAction("start").putExtra("id", id);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }

    /** Alarm for a scheduled recording, and re-arming the alarms after the phone restarts. */
    public static class Alarm extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent in) {
            if (Intent.ACTION_BOOT_COMPLETED.equals(in.getAction()) || "android.intent.action.QUICKBOOT_POWERON".equals(in.getAction())) {
                JSONArray a = jobs(c); long now = System.currentTimeMillis();
                for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o == null) continue;
                    if ("scheduled".equals(o.optString("status"))) { if (o.optLong("end") > now) { if (o.optLong("start") <= now) startService(c, o.optString("id")); else schedule(c, o); } }
                    else if ("recording".equals(o.optString("status"))) { if (o.optLong("end") > now) startService(c, o.optString("id")); }
                }
                return;
            }
            String id = in.getStringExtra("id");
            if (id != null) startService(c, id);
        }
    }

    /** The foreground service that does the recording. */
    public static class Service extends android.app.Service {
        private final Map<String, Thread> running = new HashMap<>();
        private final Map<String, Boolean> stopFlags = new HashMap<>();
        private PowerManager.WakeLock wake; private WifiManager.WifiLock wifi;

        @Override public IBinder onBind(Intent i) { return null; }

        @Override public int onStartCommand(Intent in, int flags, int startId) {
            foreground();
            String id = in != null ? in.getStringExtra("id") : null;
            String act = in != null ? in.getAction() : null;
            if ("stop".equals(act) && id != null) { synchronized (this) { stopFlags.put(id, true); } }
            else if (id != null) begin(id);
            synchronized (this) { if (running.isEmpty()) { stopSelfSafe(); } }
            return START_STICKY;
        }

        private void foreground() {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("rec") == null)
                nm.createNotificationChannel(new NotificationChannel("rec", "הקלטות", NotificationManager.IMPORTANCE_LOW));
            Notification n = note("מקליט…", "");
            if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(7, n);
        }

        private Notification note(String title, String text) {
            Intent open = new Intent(this, MainActivity.class).setData(Uri.parse("https://ravigdor1-hue.github.io/radio/tv/?rec=1"));
            PendingIntent po = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "rec") : new Notification.Builder(this);
            b.setSmallIcon(android.R.drawable.presence_video_online).setContentTitle(title).setContentText(text).setOngoing(true).setContentIntent(po);
            synchronized (this) {
                for (String id : running.keySet()) {
                    Intent st = new Intent(this, Service.class).setAction("stop").putExtra("id", id);
                    b.addAction(new Notification.Action.Builder(null, "⏹ עצירה", PendingIntent.getService(this, id.hashCode(), st, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
                    break;
                }
            }
            return b.build();
        }

        private void refreshNote() {
            StringBuilder names = new StringBuilder();
            synchronized (this) { for (String id : running.keySet()) { JSONObject j = job(this, id); if (j != null) { if (names.length() > 0) names.append(", "); names.append(j.optString("name")); } } }
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(7, note("⏺ מקליט: " + names, "ההקלטה נשמרת בתיקיית הסרטונים (Movies/MediaCenter)"));
        }

        private synchronized void begin(String id) {
            if (running.containsKey(id)) return;
            JSONObject j = job(this, id);
            if (j == null || j.optLong("end") < System.currentTimeMillis()) { if (j != null) { try { j.put("status", "failed"); j.put("error", "עבר הזמן של ההקלטה"); update(this, j); } catch (Exception ignored) {} } return; }
            if (wake == null) { wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mediacenter:rec"); wake.setReferenceCounted(false); }
            if (wifi == null) { wifi = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE)).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "mediacenter:rec"); wifi.setReferenceCounted(false); }
            wake.acquire(7 * 3600 * 1000L); wifi.acquire();
            stopFlags.put(id, false);
            Thread t = new Thread(() -> record(id), "rec-" + id);
            running.put(id, t); t.start();
            refreshNote();
        }

        private boolean stopped(String id) { synchronized (this) { Boolean b = stopFlags.get(id); return b != null && b; } }

        private void finished(String id) {
            synchronized (this) { running.remove(id); stopFlags.remove(id);
                if (running.isEmpty()) { try { if (wake != null) wake.release(); if (wifi != null) wifi.release(); } catch (Exception ignored) {} stopSelfSafe(); return; } }
            refreshNote();
        }

        private void stopSelfSafe() { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true); stopSelf(); }

        // ---- The recording itself
        private void record(String id) {
            JSONObject j = job(this, id);
            OutputStream out = null; Uri uri = null; File file = null; long bytes = 0; String err = null;
            try {
                j.put("status", "recording"); update(this, j);
                String url = j.optString("url");
                String master = get(url), media = url, mtext = master;
                if (master.contains("#EXT-X-STREAM-INF")) { media = bestVariant(url, master); mtext = get(media); }
                if (!mtext.contains("#EXTM3U")) throw new Exception("השידור לא נתמך להקלטה");
                boolean fmp4 = mtext.contains("#EXT-X-MAP");
                String name = j.optString("name", "TV").replaceAll("[\\\\/:*?\"<>|]", " ").trim();
                String fname = name + " " + new SimpleDateFormat("yyyy-MM-dd HH-mm", Locale.US).format(new Date(j.optLong("start"))) + (fmp4 ? ".mp4" : ".ts");
                String mime = fmp4 ? "video/mp4" : "video/mp2t";
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Video.Media.DISPLAY_NAME, fname); cv.put(MediaStore.Video.Media.MIME_TYPE, mime);
                    cv.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/MediaCenter"); cv.put(MediaStore.Video.Media.IS_PENDING, 1);
                    ContentResolver cr = getContentResolver();
                    uri = cr.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), cv);
                    if (uri == null) throw new Exception("אי אפשר ליצור קובץ בטלפון");
                    out = cr.openOutputStream(uri);
                } else {
                    File dir = new File(getExternalFilesDir(Environment.DIRECTORY_MOVIES), "MediaCenter"); dir.mkdirs();
                    file = new File(dir, fname); out = new FileOutputStream(file); uri = Uri.fromFile(file);
                }
                j.put("file", fname); j.put("uri", uri.toString()); update(this, j);
                long seqDone = -1; boolean first = true, initDone = false; int fails = 0; long lastSave = 0;
                Map<String, byte[]> keys = new HashMap<>();
                while (!stopped(id) && System.currentTimeMillis() < j.optLong("end")) {
                    String pl;
                    try { pl = first ? mtext : get(media); fails = 0; }
                    catch (Exception e) { if (++fails > 40) throw new Exception("החיבור לשידור נפל"); Thread.sleep(3000); continue; }
                    first = false;
                    List<String[]> segs = segments(media, pl);  // {seq, url, keyUrl, iv}
                    if (!initDone) { String map = attr(pl, "#EXT-X-MAP", "URI"); if (map != null) { byte[] b = getBytes(resolve(media, map)); out.write(b); bytes += b.length; } initDone = true;
                        if (seqDone < 0 && segs.size() > 2) seqDone = Long.parseLong(segs.get(segs.size() - 3)[0]); }  // begin near the live edge
                    for (String[] s : segs) {
                        if (stopped(id) || System.currentTimeMillis() >= j.optLong("end")) break;
                        long sq = Long.parseLong(s[0]); if (sq <= seqDone) continue;
                        byte[] b;
                        try { b = getBytes(s[1]); } catch (Exception e) { seqDone = sq; continue; }
                        if (s[2] != null) {
                            byte[] key = keys.get(s[2]); if (key == null) { key = getBytes(s[2]); keys.put(s[2], key); }
                            byte[] iv = new byte[16];
                            if (s[3] != null) { String h = s[3].replaceFirst("(?i)^0x", ""); while (h.length() < 32) h = "0" + h; for (int k = 0; k < 16; k++) iv[k] = (byte) Integer.parseInt(h.substring(k * 2, k * 2 + 2), 16); }
                            else for (int k = 0; k < 8; k++) iv[15 - k] = (byte) (sq >>> (8 * k));
                            Cipher ci = Cipher.getInstance("AES/CBC/PKCS5Padding"); ci.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new IvParameterSpec(iv)); b = ci.doFinal(b);
                        }
                        out.write(b); bytes += b.length; seqDone = sq;
                    }
                    if (System.currentTimeMillis() - lastSave > 15000) { lastSave = System.currentTimeMillis(); j.put("bytes", bytes); update(this, j); }
                    if (pl.contains("#EXT-X-ENDLIST")) break;
                    int td = 6; Matcher m = Pattern.compile("#EXT-X-TARGETDURATION:(\\d+)").matcher(pl); if (m.find()) td = Integer.parseInt(m.group(1));
                    for (int w = 0; w < Math.max(1, td / 2) * 2 && !stopped(id); w++) Thread.sleep(500);
                }
                if (bytes == 0) throw new Exception("לא הגיע וידאו מהשידור");
            } catch (Exception e) { err = String.valueOf(e.getMessage()); }
            try { if (out != null) out.close(); } catch (Exception ignored) {}
            try {
                if (uri != null && Build.VERSION.SDK_INT >= 29 && "content".equals(uri.getScheme())) {
                    if (bytes > 0) { ContentValues cv = new ContentValues(); cv.put(MediaStore.Video.Media.IS_PENDING, 0); getContentResolver().update(uri, cv, null, null); }
                    else getContentResolver().delete(uri, null, null);
                }
                j = job(this, id); if (j == null) j = new JSONObject().put("id", id);
                j.put("bytes", bytes);
                if (err == null || bytes > 0) { j.put("status", "done"); if (err != null) j.put("error", err); } else { j.put("status", "failed"); j.put("error", err); }
                update(this, j);
            } catch (Exception ignored) {}
            finished(id);
        }

        private static String bestVariant(String base, String master) {
            String best = null; long bw = -1; String[] L = master.split("\\r?\\n");
            for (int i = 0; i < L.length; i++) if (L[i].startsWith("#EXT-X-STREAM-INF")) {
                Matcher m = Pattern.compile("BANDWIDTH=(\\d+)").matcher(L[i]); long b = m.find() ? Long.parseLong(m.group(1)) : 0;
                for (int k = i + 1; k < L.length; k++) { String u = L[k].trim(); if (u.isEmpty() || u.startsWith("#")) continue; if (b > bw) { bw = b; best = u; } break; }
            }
            return best == null ? base : resolve(base, best);
        }

        private static List<String[]> segments(String base, String pl) {
            List<String[]> out = new ArrayList<>(); long seq = 0;
            Matcher m = Pattern.compile("#EXT-X-MEDIA-SEQUENCE:(\\d+)").matcher(pl); if (m.find()) seq = Long.parseLong(m.group(1));
            String keyUrl = null, iv = null;
            for (String line : pl.split("\\r?\\n")) {
                line = line.trim();
                if (line.startsWith("#EXT-X-KEY")) {
                    String meth = attr(line, "#EXT-X-KEY", "METHOD");
                    if ("NONE".equals(meth)) { keyUrl = null; iv = null; }
                    else { String u = attr(line, "#EXT-X-KEY", "URI"); keyUrl = u == null ? null : resolve(base, u); iv = attr(line, "#EXT-X-KEY", "IV"); }
                    continue;
                }
                if (line.isEmpty() || line.startsWith("#")) continue;
                out.add(new String[]{String.valueOf(seq), resolve(base, line), keyUrl, iv}); seq++;
            }
            return out;
        }

        private static String attr(String text, String tag, String name) {
            for (String line : text.split("\\r?\\n")) if (line.startsWith(tag)) {
                Matcher m = Pattern.compile(name + "=(\"([^\"]*)\"|([^,]*))").matcher(line);
                if (m.find()) return m.group(2) != null ? m.group(2) : m.group(3);
            }
            return null;
        }

        private static String resolve(String base, String u) { try { return new URL(new URL(base), u).toString(); } catch (Exception e) { return u; } }
        private static String get(String u) throws Exception { return new String(getBytes(u), "UTF-8"); }
        private static byte[] getBytes(String u) throws Exception {
            for (int hop = 0; hop < 5; hop++) {
                HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
                c.setConnectTimeout(10000); c.setReadTimeout(20000); c.setInstanceFollowRedirects(true); c.setRequestProperty("User-Agent", UA);
                int code = c.getResponseCode();
                if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) { u = new URL(new URL(u), c.getHeaderField("Location")).toString(); continue; }
                if (code != 200 && code != 206) throw new Exception("HTTP " + code);
                try (InputStream in = c.getInputStream()) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); return o.toByteArray(); }
            }
            throw new Exception("too many redirects");
        }
    }
}
