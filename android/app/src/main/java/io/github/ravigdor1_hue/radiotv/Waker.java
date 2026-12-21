package io.github.ravigdor1_hue.radiotv;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaPlayer;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import java.lang.reflect.Method;
import java.util.Calendar;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Alarm clock: wakes the user with a radio station, through the app's Bluetooth speaker when one is chosen.
 * Alarms: {id,h,m,days (bit 0 = Sunday … bit 6 = Saturday; 0 = once),on,name,urls[],vol (0-100),bt}.
 * Works with the app closed (exact alarm clock + foreground service), and survives a reboot.
 */
public class Waker {
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("wake", Context.MODE_PRIVATE); }
    static synchronized JSONArray list(Context c) {
        try { return new JSONArray(prefs(c).getString("list", "[]")); } catch (Exception e) { return new JSONArray(); }
    }
    static synchronized void saveList(Context c, JSONArray a) { prefs(c).edit().putString("list", a.toString()).apply(); }
    static JSONObject find(Context c, String id) {
        JSONArray a = list(c);
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && id.equals(o.optString("id"))) return o; }
        return null;
    }

    /** Adds or updates an alarm, schedules it, and returns the list (with each alarm's next time). */
    static synchronized String save(Context c, String json) {
        try {
            JSONObject j = new JSONObject(json);
            if (j.optString("id").isEmpty()) j.put("id", "w" + System.currentTimeMillis());
            JSONArray a = list(c), out = new JSONArray(); boolean found = false;
            for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o == null) continue;
                if (o.optString("id").equals(j.optString("id"))) { out.put(j); found = true; } else out.put(o); }
            if (!found) out.put(j);
            saveList(c, out);
            schedule(c, j);
        } catch (Exception ignored) {}
        return listOut(c);
    }
    static synchronized String del(Context c, String id) {
        JSONArray a = list(c), out = new JSONArray();
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && !id.equals(o.optString("id"))) out.put(o); }
        saveList(c, out);
        am(c).cancel(fireIntent(c, id));
        return listOut(c);
    }
    static String listOut(Context c) {
        JSONArray a = list(c);
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o == null) continue;
            try { o.put("next", o.optBoolean("on", true) ? next(o) : 0); } catch (Exception ignored) {} }
        return a.toString();
    }

    /** Short log of what the alarm did, shown in the app ("יומן ההשכמה האחרונה"). */
    static synchronized void log(Context c, String msg) {
        try {
            SharedPreferences p = prefs(c);
            String t = new java.text.SimpleDateFormat("dd.MM HH:mm:ss", java.util.Locale.ROOT).format(new java.util.Date());
            String old = p.getString("log", "");
            String[] lines = old.isEmpty() ? new String[0] : old.split("\n");
            StringBuilder b = new StringBuilder();
            for (int i = Math.max(0, lines.length - 39); i < lines.length; i++) b.append(lines[i]).append('\n');
            b.append(t).append("  ").append(msg);
            p.edit().putString("log", b.toString()).apply();
        } catch (Exception ignored) {}
    }
    static String logOut(Context c) { return prefs(c).getString("log", ""); }

    static AlarmManager am(Context c) { return (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); }
    static PendingIntent fireIntent(Context c, String id) {
        Intent i = new Intent(c, Fire.class).setAction("io.github.ravigdor1_hue.radiotv.WAKE").putExtra("id", id);
        return PendingIntent.getBroadcast(c, ("wake" + id).hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Next ring time (ms), or 0. */
    static long next(JSONObject o) {
        int h = o.optInt("h"), m = o.optInt("m"), days = o.optInt("days");
        long snooze = o.optLong("snooze");
        Calendar c = Calendar.getInstance();
        c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
        c.set(Calendar.HOUR_OF_DAY, h); c.set(Calendar.MINUTE, m);
        long now = System.currentTimeMillis(), best = 0;
        for (int d = 0; d < 8; d++) {
            if (c.getTimeInMillis() > now + 1000 && (days == 0 || (days & (1 << (c.get(Calendar.DAY_OF_WEEK) - 1))) != 0)) { best = c.getTimeInMillis(); break; }
            c.add(Calendar.DAY_OF_MONTH, 1);
        }
        if (snooze > now && (best == 0 || snooze < best)) best = snooze;
        return best;
    }

    static void schedule(Context c, JSONObject o) {
        String id = o.optString("id");
        PendingIntent pi = fireIntent(c, id);
        am(c).cancel(pi);
        if (!o.optBoolean("on", true)) return;
        long t = next(o);
        if (t <= 0) return;
        Intent open = new Intent(c, MainActivity.class).setData(Uri.parse("https://ravigdor1-hue.github.io/radio/?wake=1"));
        PendingIntent show = PendingIntent.getActivity(c, 5, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        try { am(c).setAlarmClock(new AlarmManager.AlarmClockInfo(t, show), pi); log(c, "נקבעה השכמה ל-" + new java.text.SimpleDateFormat("dd.MM HH:mm", java.util.Locale.ROOT).format(new java.util.Date(t))); }
        catch (SecurityException e) { am(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); log(c, "אין הרשאת שעון מעורר מדויק, נקבעה השכמה לא מדויקת"); }
    }
    static void scheduleAll(Context c) {
        JSONArray a = list(c);
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null) schedule(c, o); }
    }

    /** Alarm went off (or the phone restarted). */
    public static class Fire extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent in) {
            String act = in.getAction() == null ? "" : in.getAction();
            if (!act.endsWith(".WAKE")) { scheduleAll(c); return; }
            String id = in.getStringExtra("id");
            JSONObject o = id == null ? null : find(c, id);
            log(c, "⏰ ההשכמה הופעלה" + (o == null ? " (לא נמצאה ברשימה)" : ""));
            if (o == null) return;
            try {
                o.remove("snooze");
                if (o.optInt("days") == 0) o.put("on", false);
                save(c, o.toString());
            } catch (Exception ignored) {}
            Intent s = new Intent(c, Service.class).putExtra("alarm", o.toString());
            try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s); }
            catch (Throwable e) { log(c, "הטלפון חסם את הפעלת ההשכמה: " + e.getClass().getSimpleName()); ringNow(c); }
        }
    }

    /** Last resort when the service can't start: the phone's alarm sound, straight from the receiver. */
    static void ringNow(Context c) {
        try {
            Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            Ringtone r = RingtoneManager.getRingtone(c, u);
            if (r != null) { r.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()); r.play(); }
        } catch (Throwable ignored) {}
    }

    static boolean online(Context c) {
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            Network n = cm.getActiveNetwork();
            NetworkCapabilities nc = n == null ? null : cm.getNetworkCapabilities(n);
            return nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        } catch (Throwable e) { return true; }
    }

    /** Connects to a paired Bluetooth speaker (works where the phone allows it). */
    static void connectSpeaker(Context c, String addr) {
        try {
            BluetoothAdapter ad = ((BluetoothManager) c.getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter();
            if (ad == null || !ad.isEnabled() || addr.isEmpty()) return;
            BluetoothDevice dev = ad.getRemoteDevice(addr);
            ad.getProfileProxy(c, new BluetoothProfile.ServiceListener() {
                @Override public void onServiceConnected(int profile, BluetoothProfile proxy) {
                    try { Method m = proxy.getClass().getMethod("connect", BluetoothDevice.class); m.invoke(proxy, dev); } catch (Throwable ignored) {}
                    // make it the active speaker even if headphones / a car are connected too (where the phone allows it)
                    try { Method m = proxy.getClass().getMethod("setActiveDevice", BluetoothDevice.class); m.invoke(proxy, dev); } catch (Throwable ignored) {}
                    try { ad.closeProfileProxy(BluetoothProfile.A2DP, proxy); } catch (Throwable ignored) {}
                }
                @Override public void onServiceDisconnected(int profile) {}
            }, BluetoothProfile.A2DP);
        } catch (Throwable ignored) {}
    }
    static boolean speakerOn(Context c, String addr, String name) {
        AudioManager a = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        for (AudioDeviceInfo d : a.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            if (d.getType() != AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) continue;
            if (addr.isEmpty()) return true;
            if (Build.VERSION.SDK_INT >= 28 && addr.equalsIgnoreCase(d.getAddress())) return true;
            CharSequence pn = d.getProductName();
            if (pn != null && pn.toString().equals(name)) return true;
        }
        return false;
    }

    /** Plays the alarm: connects the speaker, raises the volume slowly, plays the station (or the phone's alarm sound). */
    public static class Service extends android.app.Service {
        static volatile boolean ringing = false;
        private final Handler h = new Handler(Looper.getMainLooper());
        private MediaPlayer mp;
        private ExoPlayer xp;
        private Ringtone ring;
        private PowerManager.WakeLock wl;
        private AudioManager am;
        private int prevVol = -1;
        private JSONObject cur;
        private int urlIx = 0, round = 0;
        private int target = 60;
        private String spAddr = "", spName = "";

        @Override public IBinder onBind(Intent i) { return null; }

        @Override public int onStartCommand(Intent in, int flags, int startId) {
            String act = in == null ? null : in.getAction();
            if ("stop".equals(act)) { stopAll(); return START_NOT_STICKY; }
            if ("snooze".equals(act)) {
                if (cur != null) try {
                    JSONObject o = find(this, cur.optString("id"));
                    if (o == null) { o = cur; }
                    o.put("snooze", System.currentTimeMillis() + 9 * 60000L);
                    o.put("on", true);
                    if (o.optInt("days") == 0) o.put("once", true);
                    save(this, o.toString());
                } catch (Exception ignored) {}
                stopAll(); return START_NOT_STICKY;
            }
            JSONObject o;
            try { o = new JSONObject(in.getStringExtra("alarm")); } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
            release();
            BgPlay.take(this);  // the alarm takes over from sound playing in the background
            cur = o;
            ringing = true;
            try { foreground(o); } catch (Throwable e) { log(this, "שגיאה בהתראה: " + e.getClass().getSimpleName()); }
            log(this, "מתחיל לנגן: " + o.optString("name"));
            am = (AudioManager) getSystemService(AUDIO_SERVICE);
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "radiotv:wake");
            wl.acquire(65 * 60000L);
            target = Math.max(5, Math.min(100, o.optInt("vol", 60)));
            SharedPreferences bt = getSharedPreferences("bt", MODE_PRIVATE);
            String addr = o.has("addr") ? o.optString("addr") : bt.getString("addr", ""), name = o.has("addr") ? o.optString("aname") : bt.getString("name", "");
            spAddr = addr; spName = name;
            boolean useBt = !addr.isEmpty();
            if (useBt) {
                // connect (or re-take) the alarm speaker, whatever else the phone is connected to
                connectSpeaker(this, addr);
                waitSpeaker(addr, name, 0);
            } else waitNet(0);
            h.postDelayed(this::stopAll, 60 * 60000L);
            return START_NOT_STICKY;
        }

        private void waitSpeaker(String addr, String name, int n) {
            if (speakerOn(this, addr, name) || n >= 15) { log(this, speakerOn(this, addr, name) ? "הרמקול מחובר: " + name : "הרמקול לא התחבר, מנגן בטלפון"); h.postDelayed(() -> waitNet(0), 1000); return; }
            h.postDelayed(() -> waitSpeaker(addr, name, n + 1), 1000);
        }

        /** After the phone wakes, Wi-Fi / data can take a while to come back: wait up to 40 s for internet. */
        private void waitNet(int n) {
            if (cur == null) return;
            if (online(this) || n >= 40) { if (n > 0) log(this, online(this) ? "האינטרנט חזר אחרי " + n + " שניות" : "אין אינטרנט אחרי 40 שניות"); start(); return; }
            h.postDelayed(() -> waitNet(n + 1), 1000);
        }

        private void foreground(JSONObject o) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("wake") == null) {
                NotificationChannel ch = new NotificationChannel("wake", "שעון מעורר", NotificationManager.IMPORTANCE_HIGH);
                ch.setSound(null, null);
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(this, MainActivity.class).setData(Uri.parse("https://ravigdor1-hue.github.io/radio/?wake=1")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent po = PendingIntent.getActivity(this, 6, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            PendingIntent stop = PendingIntent.getService(this, 61, new Intent(this, Service.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            PendingIntent snooze = PendingIntent.getService(this, 62, new Intent(this, Service.class).setAction("snooze"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "wake") : new Notification.Builder(this);
            b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                    .setContentTitle("⏰ בוקר טוב")
                    .setContentText(o.optString("name", "רדיו"))
                    .setCategory(Notification.CATEGORY_ALARM)
                    .setOngoing(true)
                    .setContentIntent(po)
                    .setDeleteIntent(stop)
                    .addAction(new Notification.Action.Builder(null, "⏹ כיבוי", stop).build())
                    .addAction(new Notification.Action.Builder(null, "😴 עוד 9 דקות", snooze).build());
            if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_MAX);
            try { b.setFullScreenIntent(po, true); } catch (Exception ignored) {}
            Notification n = b.build();
            if (Build.VERSION.SDK_INT >= 29) startForeground(9, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(9, n);
        }

        private AudioDeviceInfo speakerDev() {
            if (spAddr.isEmpty()) return null;
            for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                if (d.getType() != AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) continue;
                if (Build.VERSION.SDK_INT >= 28 && spAddr.equalsIgnoreCase(d.getAddress())) return d;
                CharSequence pn = d.getProductName();
                if (pn != null && pn.toString().equals(spName)) return d;
            }
            return null;
        }

        private void setVol(int pct) {
            int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            try { am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, Math.round(pct * max / 100f)), 0); } catch (Exception ignored) {}
        }

        private void start() {
            if (cur == null) return;
            if (prevVol < 0) prevVol = am.getStreamVolume(AudioManager.STREAM_MUSIC);
            setVol(Math.max(5, target / 4));
            // raise the volume slowly over a minute
            for (int i = 1; i <= 12; i++) { final int k = i; h.postDelayed(() -> { if (cur != null) setVol(target / 4 + (target - target / 4) * k / 12); }, i * 5000L); }
            urlIx = 0; round = 0;
            playNext();
        }

        private void playNext() {
            JSONArray urls = cur.optJSONArray("urls");
            if (urls != null && urlIx >= urls.length() && round < 2) { round++; urlIx = 0; log(this, "התחנה לא עלתה, מנסה שוב (" + (round + 1) + "/3)"); h.postDelayed(this::playNext, 3000); return; }
            if (urls == null || urlIx >= urls.length()) { log(this, "התחנה לא עלתה, מנגן צליל השכמה"); fallback(); return; }
            String u = urls.optString(urlIx++);
            try {
                releasePlayer();
                androidx.media3.datasource.DefaultHttpDataSource.Factory http = new androidx.media3.datasource.DefaultHttpDataSource.Factory()
                        .setUserAgent(Recorder.UA).setAllowCrossProtocolRedirects(true).setConnectTimeoutMs(8000).setReadTimeoutMs(10000);
                ExoPlayer p = new ExoPlayer.Builder(this)
                        .setMediaSourceFactory(new androidx.media3.exoplayer.source.DefaultMediaSourceFactory(new androidx.media3.datasource.DefaultDataSource.Factory(this, http)))
                        .setWakeMode(androidx.media3.common.C.WAKE_MODE_NETWORK)
                        .build();
                p.setAudioAttributes(new androidx.media3.common.AudioAttributes.Builder().setUsage(androidx.media3.common.C.USAGE_MEDIA).setContentType(androidx.media3.common.C.AUDIO_CONTENT_TYPE_MUSIC).build(), false);
                AudioDeviceInfo sp = speakerDev();
                if (sp != null && Build.VERSION.SDK_INT >= 28) try { p.setPreferredAudioDevice(sp); } catch (Throwable ignored) {}
                final boolean[] ok = {false};
                p.addListener(new Player.Listener() {
                    @Override public void onPlaybackStateChanged(int st) {
                        if (st == Player.STATE_READY && !ok[0]) { ok[0] = true; log(Service.this, "🎵 הרדיו מתנגן"); }
                        if (st == Player.STATE_ENDED && xp == p) { urlIx = Math.max(0, urlIx - 1); playNext(); }
                    }
                    @Override public void onPlayerError(PlaybackException e) { log(Service.this, "שגיאת שידור: " + e.getErrorCodeName()); if (xp == p) playNext(); }
                });
                p.setMediaItem(MediaItem.fromUri(u));
                p.setPlayWhenReady(true);
                p.prepare();
                xp = p;
                // a station that doesn't start within 20 seconds: try the next source, then again, then the alarm sound
                h.postDelayed(() -> { if (xp == p && !ok[0]) { log(Service.this, "השידור לא התחיל תוך 20 שניות"); playNext(); } }, 20000);
            } catch (Throwable e) { log(this, "שגיאה בנגן: " + e.getClass().getSimpleName()); playNext(); }
        }

        private void releasePlayer() {
            if (xp != null) { try { xp.release(); } catch (Throwable ignored) {} xp = null; }
            if (mp != null) { try { mp.release(); } catch (Throwable ignored) {} mp = null; }
        }

        /** The station didn't play: use the phone's alarm sound so the user still wakes up. */
        private void fallback() {
            releasePlayer();
            try {
                Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                ring = RingtoneManager.getRingtone(this, u);
                if (ring != null) {
                    ring.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build());
                    if (Build.VERSION.SDK_INT >= 28) { AudioDeviceInfo sp = speakerDev(); if (sp != null) try { Method m = ring.getClass().getMethod("setPreferredDevice", AudioDeviceInfo.class); m.invoke(ring, sp); } catch (Throwable ignored) {} }
                    if (Build.VERSION.SDK_INT >= 28) ring.setLooping(true);
                    ring.play();
                }
            } catch (Exception ignored) {}
        }

        private void release() {
            h.removeCallbacksAndMessages(null);
            releasePlayer();
            if (ring != null) { try { ring.stop(); } catch (Exception ignored) {} ring = null; }
        }

        private void stopAll() {
            if (cur != null) log(this, "ההשכמה כובתה");
            release();
            cur = null;
            ringing = false;
            if (am != null && prevVol >= 0) { try { am.setStreamVolume(AudioManager.STREAM_MUSIC, prevVol, 0); } catch (Exception ignored) {} }
            prevVol = -1;
            if (wl != null && wl.isHeld()) wl.release();
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
            stopSelf();
        }

        @Override public void onDestroy() { ringing = false; release(); if (wl != null && wl.isHeld()) wl.release(); super.onDestroy(); }
    }
}
