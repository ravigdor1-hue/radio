package io.github.ravigdor1_hue.radiotv;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.media.MediaMetadata;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import org.json.JSONObject;

/**
 * Sound only in the background (like YouTube): when the user leaves or closes the app while a radio station or a TV
 * channel plays, the app keeps playing it here with the phone's own player and a media notification
 * (lock screen, headphones and Bluetooth buttons work too). TV channels play without their picture.
 * When the app comes back, the page takes the item back (take) and this stops.
 */
public class BgPlay extends Service {
    /** What plays now: the page's item {url,title,sub,kind,item}; null when nothing. */
    static volatile String cur = null;
    private static final String CH = "bgplay";
    private static final int NID = 12;

    /** The running service; true while it plays in the background (not only waiting). */
    static volatile BgPlay inst = null;
    static volatile boolean playing = false;
    /** Called once the phone's player really plays: only then the page stops its own sound (so nothing goes silent if it fails). */
    static volatile Runnable onTook = null;
    /** "Keep" mode: the app is in the background (screen off, other app, window closed) and the PAGE goes on playing;
     *  this service only keeps the phone awake and the app alive. The phone's own player takes over only if the app is closed. */
    static volatile boolean keeping = false;
    static volatile Runnable onStopPage = null;
    /** Media buttons (notification, lock screen, status-bar chip, headphones) while the page plays: "toggle" goes to the page. */
    static volatile java.util.function.Consumer<String> onPageCmd = null;
    private static volatile boolean keepPaused = false;
    private static void pageCmd(String c) { java.util.function.Consumer<String> f = onPageCmd; if (f != null) try { f.accept(c); } catch (Throwable ignored) {} }
    private android.os.PowerManager.WakeLock wl;
    private android.net.wifi.WifiManager.WifiLock wifi;

    static void keep(Context c, String json) { keep(c, json, false); }
    /** inCall: the page was paused for a phone call and goes on after it. */
    static void keep(Context c, String json, boolean inCall) {
        if (!keeping) keepPaused = false;  // the page plays now; a pause from an earlier time in the background is over
        if (inCall) keepPaused = true;
        cur = json; keeping = true;
        BgPlay i = inst;
        log(c, "⏸ האפליקציה ברקע, הדף ממשיך לנגן");
        if (i != null) { i.h.post(i::readyUpdate); return; }
        Intent s = new Intent(c, BgPlay.class).setAction("ready");
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s); } catch (Exception e) { log(c, "✖ אנדרואיד לא הרשה שירות ברקע: " + e.getClass().getSimpleName()); }
    }
    /** In the background the page switched to another channel / station / song, or paused: show it, and remember it in case the app gets closed. */
    static void keepUpdate(String json, boolean paused) {
        if (!keeping || playing) return;
        cur = json; keepPaused = paused;
        BgPlay i = inst;
        if (i != null) i.h.post(() -> { if (keeping) i.readyUpdate(); });
    }
    /** A phone call began or ended while the page plays in the background; the page itself is paused by the window (MainActivity). */
    static void keepCall(boolean on) {
        if (!keeping || playing || keepPaused == on) return;
        keepPaused = on;
        BgPlay i = inst;
        if (i != null) { log(i, on ? "שיחת טלפון: השהיה" : "השיחה נגמרה: ממשיך לנגן"); i.h.post(i::readyUpdate); }
    }
    /** Another app records and we paused for it: the end of a call must not start the sound meanwhile. */
    static boolean recHeld() { BgPlay i = inst; return i != null && i.recPaused; }
    /** Back in the app: the page plays as usual. */
    static void unkeep() { keeping = false; keepPaused = false; BgPlay i = inst; if (i != null) i.h.post(i::readyUpdate); }
    /** The app itself is going away (closed from recent apps, or the window was removed): the phone's player goes on. */
    static void fromKeep(Context c) {
        if (!keeping || playing || cur == null) return;
        keeping = false;
        // paused: closing the app must not start the sound again
        if (keepPaused) { keepPaused = false; log(c, "האפליקציה נסגרה בזמן השהיה: לא ממשיך לנגן"); cur = null; stop(c); return; }
        if (cur.contains("\"nox\"")) { log(c, "האפליקציה נסגרה: שיר מהטלפון לא יכול להמשיך בלי האפליקציה"); cur = null; stop(c); return; }
        log(c, "האפליקציה נסגרה, ממשיך בנגן של הטלפון");
        if (!go(cur)) start(c, cur);
    }
    private boolean handed = false;

    /** Short log of the background sound, shown in the settings ("יומן שמע ברקע"). */
    static synchronized void log(Context c, String msg) {
        try {
            android.content.SharedPreferences p = c.getSharedPreferences("bg", MODE_PRIVATE);
            String t = new java.text.SimpleDateFormat("dd.MM HH:mm:ss", java.util.Locale.ROOT).format(new java.util.Date());
            String old = p.getString("log", "");
            String[] lines = old.isEmpty() ? new String[0] : old.split("\n");
            StringBuilder b = new StringBuilder();
            for (int i = Math.max(0, lines.length - 29); i < lines.length; i++) b.append(lines[i]).append('\n');
            b.append(t).append("  ").append(msg);
            p.edit().putString("log", b.toString()).apply();
        } catch (Exception ignored) {}
    }
    static String logOut(Context c) { return c.getSharedPreferences("bg", MODE_PRIVATE).getString("log", ""); }

    /**
     * While the page plays and the app is on screen, the service is started and waits ("ready").
     * Android doesn't let an app start a foreground service once it is in the background,
     * so it must already run when the user leaves; then go() only starts the player.
     */
    static void ready(Context c, String json) {
        cur = json;
        BgPlay i = inst;
        if (i != null) { i.h.post(i::readyUpdate); return; }
        Intent s = new Intent(c, BgPlay.class).setAction("ready");
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s); } catch (Exception ignored) {}
    }

    /** The user left the app: play the item here. False if the service isn't running. */
    static boolean go(String json) {
        BgPlay i = inst;
        if (i == null) return false;
        cur = json;
        playing = true;
        i.h.post(i::begin);
        return true;
    }

    /** Last try when the service wasn't waiting (may be refused by Android in the background). */
    static boolean start(Context c, String json) {
        cur = json;
        Intent s = new Intent(c, BgPlay.class).setAction("play");
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s); playing = true; return true; } catch (Exception e) { cur = null; return false; }
    }

    /** The item that plays in the background (or null), without stopping it. */
    static String peek() { return playing ? cur : null; }

    /** Hands the item back to the page and stops playing. */
    static String take(Context c) {
        String s = playing ? cur : null;
        cur = null;
        playing = false;
        stop(c);
        return s;
    }

    /** Nothing plays on the page any more: the waiting service is not needed. */
    static void idle(Context c) { if (playing) return; cur = null; stop(c); }

    private static void stop(Context c) {
        if (inst != null) try { c.stopService(new Intent(c, BgPlay.class)); } catch (Exception ignored) {}
    }

    private final Handler h = new Handler(Looper.getMainLooper());
    private ExoPlayer xp;
    private MediaSession ms;
    private String url = "", title = "", sub = "";
    private int fails = 0;
    /** From the page's item: radio / tv / player, whether there is something to skip to, favourite, and a song's place and length. */
    private String kind = "", posOf = null;
    private boolean many = false, fav = false;
    private long durMs = 0, posMs = 0, posAt = 0;
    private float speed = 1f;

    // ---- The buttons of the media notification: ⏮ ⏯ ⏭ and two more, by what plays:
    // TV: 10 seconds back, stop. Radio: favourite, stop. Songs: 10 seconds back and forward, and the bar can be dragged.
    private String[] extras() {
        if (kind.equals("player")) return new String[]{"back", "fwd"};
        if (kind.equals("tv")) return new String[]{"back", "stop"};
        // the favourites are kept by the page, so only while it is alive
        return keeping ? new String[]{"fav", "stop"} : new String[]{"stop"};
    }
    private int icon(String c) {
        switch (c) {
            case "back": return R.drawable.ic_bg_back10;
            case "fwd": return R.drawable.ic_bg_fwd10;
            case "fav": return fav ? R.drawable.ic_bg_fav_on : R.drawable.ic_bg_fav;
            default: return R.drawable.ic_bg_stop;
        }
    }
    private String label(String c) {
        switch (c) {
            case "back": return "10 שניות אחורה";
            case "fwd": return "10 שניות קדימה";
            case "fav": return fav ? "הסרה מהמועדפים" : "הוספה למועדפים";
            default: return "עצירה";
        }
    }
    private PlaybackState state(int st) {
        long acts = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP;
        if (many) acts |= PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        boolean song = keeping && durMs > 0;
        if (song) acts |= PlaybackState.ACTION_SEEK_TO;
        PlaybackState.Builder b = new PlaybackState.Builder().setActions(acts);
        for (String c : extras()) b.addCustomAction(new PlaybackState.CustomAction.Builder(c, label(c), icon(c)).build());
        if (song) b.setState(st, posMs, st == PlaybackState.STATE_PLAYING ? speed : 0f, posAt);
        else b.setState(st, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f);
        return b.build();
    }
    private MediaMetadata meta() {
        MediaMetadata.Builder b = new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title).putString(MediaMetadata.METADATA_KEY_ARTIST, sub);
        if (keeping && durMs > 0) b.putLong(MediaMetadata.METADATA_KEY_DURATION, durMs);
        return b.build();
    }
    /** The same buttons on the notification itself (Android 12 and older draw these; newer ones draw the session's). */
    private void buttons(Notification.Builder b, boolean on) {
        java.util.List<Integer> compact = new java.util.ArrayList<>();
        int n = 0;
        if (many) { b.addAction(act(android.R.drawable.ic_media_previous, "הקודם", "cmd.prev", 124)); compact.add(n++); }
        b.addAction(act(on ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, on ? "השהיה" : "ניגון", "toggle", 122)); compact.add(n++);
        if (many) { b.addAction(act(android.R.drawable.ic_media_next, "הבא", "cmd.next", 125)); compact.add(n++); }
        int rc = 126;
        for (String c : extras()) { b.addAction(act(icon(c), label(c), c.equals("stop") ? "stop" : "cmd." + c, c.equals("stop") ? 123 : rc++)); if (!many && compact.size() < 3) compact.add(n); n++; }
        int[] k = new int[compact.size()];
        for (int i = 0; i < k.length; i++) k[i] = compact.get(i);
        Notification.MediaStyle style = new Notification.MediaStyle().setShowActionsInCompactView(k);
        if (ms != null) style.setMediaSession(ms.getSessionToken());
        b.setStyle(style);
    }
    private Notification.Action act(int ic, String txt, String action, int rc) {
        PendingIntent p = PendingIntent.getService(this, rc, new Intent(this, BgPlay.class).setAction(action), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, ic), txt, p).build();
    }
    /** prev, next, back, fwd, fav: the page does it while it is alive; after the app was closed, the phone's player does. */
    private void cmd(String c) {
        if (keeping) { pageCmd(c); return; }
        if (!playing) return;
        if (c.equals("next")) skip(1);
        else if (c.equals("prev")) skip(-1);
        else if (c.equals("back") && xp != null && xp.isCurrentMediaItemSeekable()) xp.seekTo(Math.max(0, xp.getCurrentPosition() - 10000));
    }
    /** App closed: the next / previous one from the list the page left (q, with qi = the place of what plays). */
    private void skip(int d) {
        try {
            JSONObject o = new JSONObject(cur);
            org.json.JSONArray q = o.getJSONArray("q");
            int i = Math.floorMod(o.optInt("qi") + d, q.length());
            JSONObject e = q.getJSONObject(i);
            o.put("qi", i).put("url", e.getString("url")).put("title", e.optString("title")).put("item", e.opt("item"));
            cur = o.toString();
            readItem();
            fails = 0;
            playUrl();
        } catch (Exception ignored) {}
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent in, int flags, int startId) {
        String act = in == null ? null : in.getAction();
        inst = this;
        if ("stop".equals(act) || cur == null) {
            if (keeping) { keeping = false; Runnable r = onStopPage; if (r != null) try { r.run(); } catch (Throwable ignored) {} }
            cur = null; playing = false; notifyStart(false); finish(); return START_NOT_STICKY;
        }
        if ("toggle".equals(act) && keeping) { keepPaused = !keepPaused; pageCmd("toggle"); readyUpdate(); return START_NOT_STICKY; }
        if ("toggle".equals(act)) { if (xp == null && !playing) { notifyStart(false); return START_NOT_STICKY; } toggle(); return START_NOT_STICKY; }
        if (act != null && act.startsWith("cmd.")) { if (!keeping && !playing) { notifyStart(false); return START_NOT_STICKY; } cmd(act.substring(4)); return START_NOT_STICKY; }
        if ("ready".equals(act)) { if (!playing) readyUpdate(); return START_NOT_STICKY; }
        begin();
        return START_NOT_STICKY;
    }

    @Override public void onCreate() { super.onCreate(); inst = this; recWatch(true); calls = new CallWatch(this, this::callChanged); }

    // Another app records (WhatsApp voice message, keyboard dictation): pause while it records, then go on if we paused it.
    private android.media.AudioManager.AudioRecordingCallback recCb;
    private boolean recPaused = false;
    private void recWatch(boolean on) {
        if (Build.VERSION.SDK_INT < 24) return;
        try {
            android.media.AudioManager am = getSystemService(android.media.AudioManager.class);
            if (!on) { if (recCb != null) am.unregisterAudioRecordingCallback(recCb); recCb = null; return; }
            recCb = new android.media.AudioManager.AudioRecordingCallback() {
                @Override public void onRecordingConfigChanged(java.util.List<android.media.AudioRecordingConfiguration> l) { recChanged(l != null && !l.isEmpty()); }
            };
            am.registerAudioRecordingCallback(recCb, new Handler(Looper.getMainLooper()));
        } catch (Throwable ignored) {}
    }
    // A phone call after the app was closed, when the phone's own player plays: pause it, then go on if we paused it.
    private CallWatch calls;
    private boolean callPaused = false, recOn = false;
    private long lostAt = 0;
    private void callChanged(boolean on) {
        if (on) {
            // the call may have taken the sound for good a moment earlier: then the player is already paused, though nobody asked
            boolean was = xp != null && (xp.getPlayWhenReady() || android.os.SystemClock.elapsedRealtime() - lostAt < 3000);
            if (playing && !callPaused && !recPaused && was) { callPaused = true; xp.pause(); log(this, "שיחת טלפון: השהיה"); }
        } else if (callPaused) {
            callPaused = false;
            if (recOn) recPaused = true;  // the microphone is still open: goes on when it closes
            else if (playing && xp != null) { resume(); log(this, "השיחה נגמרה: ממשיך לנגן"); }
        } else if (recPaused && !recOn) recChanged(false);
    }
    private void resume() {
        if (xp.getPlaybackState() == Player.STATE_IDLE || xp.getPlaybackState() == Player.STATE_ENDED) playUrl(); else xp.play();
    }
    private void recChanged(boolean rec) {
        recOn = rec;
        if (rec && !recPaused) {
            if (callPaused) return;
            if (keeping && !keepPaused) { keepPaused = true; recPaused = true; pageCmd("pause"); readyUpdate(); log(this, "הקלטה באפליקציה אחרת: השהיה"); }
            else if (playing && xp != null && xp.isPlaying()) { recPaused = true; xp.pause(); log(this, "הקלטה באפליקציה אחרת: השהיה"); }
        } else if (!rec && recPaused) {
            if (calls != null && calls.on) return;  // a WhatsApp call also records: goes on when the call ends
            recPaused = false;
            if (keeping && keepPaused) { keepPaused = false; pageCmd("play"); readyUpdate(); }
            else if (playing && xp != null) xp.play();
            log(this, "ההקלטה נגמרה: ממשיך לנגן");
        }
    }

    private boolean readItem() {
        try {
            JSONObject o = new JSONObject(cur);
            url = o.optString("url"); title = o.optString("title", "מרכז המדיה"); sub = o.optString("sub", "");
            kind = o.optString("kind", ""); fav = o.optBoolean("fav");
            org.json.JSONArray q = o.optJSONArray("q"); many = kind.equals("player") || (q != null && q.length() > 1);
            durMs = (long) (o.optDouble("dur", 0) * 1000); posMs = (long) (o.optDouble("pos", 0) * 1000); speed = (float) o.optDouble("speed", 1);
            if (!cur.equals(posOf)) { posOf = cur; posAt = android.os.SystemClock.elapsedRealtime(); }
            return true;
        } catch (Exception e) { return false; }
    }

    /** Waiting while the app is open: a quiet notification, no player yet. */
    private void readyUpdate() {
        if (playing) return;
        if (cur == null || !readItem()) { notifyStart(false); finish(); return; }
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            channel(nm);
            Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent po = PendingIntent.getActivity(this, 121, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
            b.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle(title)
                    .setContentText(keeping ? "🎧 מתנגן ברקע" : "🎧 ימשיך להתנגן גם כשיוצאים מהאפליקציה").setOngoing(true).setShowWhen(false).setContentIntent(po);
            if (keeping) {
                // like YouTube: a real media notification (status-bar chip, lock screen, headphone buttons) for what the page plays
                if (ms == null) session(); else ms.setActive(true);
                ms.setMetadata(meta());
                ms.setPlaybackState(state(keepPaused ? PlaybackState.STATE_PAUSED : PlaybackState.STATE_PLAYING));
                b.setContentText(sub.isEmpty() ? "🎧 מתנגן ברקע" : "🎧 " + sub).setCategory(Notification.CATEGORY_TRANSPORT).setVisibility(Notification.VISIBILITY_PUBLIC);
                buttons(b, !keepPaused);
            } else if (ms != null) ms.setActive(false);
            locks(keeping);
            Notification n = b.build();
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NID, n);
        } catch (Throwable ignored) {}
    }

    /** Starts playing the item here (the user left the app). */
    private void begin() {
        if (cur == null || !readItem()) { cur = null; playing = false; notifyStart(false); finish(); return; }
        playing = true;
        keeping = false;
        if (ms != null) ms.setActive(true);
        locks(false);
        handed = false;
        log(this, "▶ ממשיך ברקע: " + title);
        if (ms == null) session();
        notifyStart(true);
        fails = 0;
        playUrl();
    }

    /** Keeps the phone (and Wi-Fi) awake while the sound plays with the screen off and locked. */
    private void locks(boolean on) {
        try {
            if (on) {
                if (wl == null) { wl = ((android.os.PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "radiotv:bg"); wl.setReferenceCounted(false); }
                if (!wl.isHeld()) wl.acquire(6 * 3600_000L);
                if (wifi == null) { android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE); wifi = wm.createWifiLock(Build.VERSION.SDK_INT >= 29 ? android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY : android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF, "radiotv:bg"); wifi.setReferenceCounted(false); }
                if (!wifi.isHeld()) wifi.acquire();
            } else {
                if (wl != null && wl.isHeld()) wl.release();
                if (wifi != null && wifi.isHeld()) wifi.release();
            }
        } catch (Throwable ignored) {}
    }

    private void channel(NotificationManager nm) {
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "שמע ברקע", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    private void session() {
        ms = new MediaSession(this, "radiotv-bg");
        ms.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { if (keeping) { if (keepPaused) { keepPaused = false; pageCmd("toggle"); readyUpdate(); } return; } callPaused = recPaused = false; if (xp != null) { if (xp.getPlaybackState() == Player.STATE_IDLE || xp.getPlaybackState() == Player.STATE_ENDED) playUrl(); else xp.play(); } else playUrl(); }
            @Override public void onPause() { if (keeping) { if (!keepPaused) { keepPaused = true; pageCmd("toggle"); readyUpdate(); } return; } callPaused = recPaused = false; if (xp != null) xp.pause(); }
            @Override public void onSkipToNext() { cmd("next"); }
            @Override public void onSkipToPrevious() { cmd("prev"); }
            @Override public void onSeekTo(long pos) { if (keeping) pageCmd("seek:" + pos); }
            @Override public void onCustomAction(String c, android.os.Bundle x) { if ("stop".equals(c)) onStop(); else cmd(c); }
            @Override public void onStop() { if (keeping) { keeping = false; Runnable r = onStopPage; if (r != null) try { r.run(); } catch (Throwable ignored) {} } cur = null; playing = false; finish(); }
        });
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        ms.setSessionActivity(PendingIntent.getActivity(this, 120, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        ms.setActive(true);
    }

    private void toggle() {
        callPaused = recPaused = false;  // the user decides from here on
        if (xp == null) { playUrl(); return; }
        if (xp.isPlaying() || xp.getPlayWhenReady()) xp.pause();
        else if (xp.getPlaybackState() == Player.STATE_IDLE || xp.getPlaybackState() == Player.STATE_ENDED) playUrl();
        else xp.play();
    }

    private void playUrl() {
        h.removeCallbacksAndMessages(null);
        releasePlayer();
        if (url.isEmpty()) { finish(); return; }
        try {
            androidx.media3.datasource.DefaultHttpDataSource.Factory http = new androidx.media3.datasource.DefaultHttpDataSource.Factory()
                    .setUserAgent(Recorder.UA).setAllowCrossProtocolRedirects(true).setConnectTimeoutMs(10000).setReadTimeoutMs(15000);
            // like the page: some TV streams only answer requests that come from the site
            java.util.Map<String, String> hd = new java.util.HashMap<>();
            hd.put("Referer", "https://ravigdor1-hue.github.io/");
            hd.put("Origin", "https://ravigdor1-hue.github.io");
            http.setDefaultRequestProperties(hd);
            ExoPlayer p = new ExoPlayer.Builder(this)
                    .setMediaSourceFactory(new androidx.media3.exoplayer.source.DefaultMediaSourceFactory(new androidx.media3.datasource.DefaultDataSource.Factory(this, http)))
                    .setWakeMode(C.WAKE_MODE_NETWORK)
                    .setHandleAudioBecomingNoisy(true)
                    .build();
            androidx.media3.common.AudioAttributes aa = new androidx.media3.common.AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build();
            // Until the page has stopped, don't ask the phone for the sound: the page would take it back, and this player would stop.
            p.setAudioAttributes(aa, handed);
            // sound only: don't download or decode the picture of TV channels
            p.setTrackSelectionParameters(p.getTrackSelectionParameters().buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, true).build());
            p.addListener(new Player.Listener() {
                @Override public void onPlaybackStateChanged(int st) {
                    if (xp != p) return;
                    if (st == Player.STATE_READY) {
                        fails = 0;
                        if (!handed) {
                            handed = true;
                            log(BgPlay.this, "🎵 מתנגן ברקע");
                            Runnable r = onTook; if (r != null) try { r.run(); } catch (Throwable ignored) {}
                            h.postDelayed(() -> { if (xp == p) { p.setVolume(1f); p.setAudioAttributes(aa, true); } }, 350);
                        }
                    }
                    // a live stream that "ends" or drops: connect again
                    if (st == Player.STATE_ENDED) retry();
                    update();
                }
                @Override public void onPlayWhenReadyChanged(boolean w, int why) { if (!w && why == Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_FOCUS_LOSS) { lostAt = android.os.SystemClock.elapsedRealtime(); log(BgPlay.this, "אפליקציה אחרת לקחה את השמע"); } }
                @Override public void onIsPlayingChanged(boolean playing) { if (xp == p) update(); }
                @Override public void onPlayerError(PlaybackException e) { log(BgPlay.this, "שגיאה: " + e.getErrorCodeName()); if (xp == p) retry(); }
            });
            // silent until it really plays; the page goes on meanwhile
            if (!handed) p.setVolume(0f);
            p.setMediaItem(MediaItem.fromUri(Uri.parse(url)));
            p.setPlayWhenReady(!callPaused);
            p.prepare();
            xp = p;
            update();
        } catch (Throwable e) { retry(); }
    }

    private void retry() {
        if (cur == null) return;
        // still not playing after a few tries: give up, the page keeps its own sound
        if (!handed && fails >= 3) { log(this, "✖ לא הצליח, הדף ממשיך לנגן בעצמו"); cur = null; playing = false; finish(); return; }
        if (++fails > 8) { log(this, "✖ השידור נפל"); releasePlayer(); update(); return; }
        h.postDelayed(this::playUrl, Math.min(15000, 2000L * fails));
    }

    private void update() {
        boolean playing = xp != null && xp.getPlayWhenReady();
        if (ms != null) {
            ms.setMetadata(meta());
            ms.setPlaybackState(state(playing ? (xp.getPlaybackState() == Player.STATE_BUFFERING ? PlaybackState.STATE_BUFFERING : PlaybackState.STATE_PLAYING) : PlaybackState.STATE_PAUSED));
        }
        if (BgPlay.playing) try { getSystemService(NotificationManager.class).notify(NID, build(playing)); } catch (Exception ignored) {}
    }

    private Notification build(boolean playing) {
        channel(getSystemService(NotificationManager.class));
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent po = PendingIntent.getActivity(this, 121, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent st = PendingIntent.getService(this, 123, new Intent(this, BgPlay.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title)
                .setContentText(sub.isEmpty() ? "🎧 שמע בלבד" : "🎧 " + sub)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(playing)
                .setShowWhen(false)
                .setContentIntent(po)
                .setDeleteIntent(st);
        buttons(b, playing);
        return b.build();
    }

    /** startForegroundService must always be followed by startForeground, even when stopping right away. */
    private void notifyStart(boolean playing) {
        try {
            Notification n = build(playing);
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NID, n);
        } catch (Throwable ignored) {}
    }

    private void releasePlayer() {
        if (xp != null) { try { xp.release(); } catch (Throwable ignored) {} xp = null; }
    }

    private void finish() {
        h.removeCallbacksAndMessages(null);
        releasePlayer();
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
        stopSelf();
    }

    // Closing the app (swiping it away) doesn't stop the sound: only the notification's stop button does.
    @Override public void onTaskRemoved(Intent root) { super.onTaskRemoved(root); fromKeep(this); }

    @Override public void onDestroy() {
        recWatch(false);
        if (calls != null) { calls.close(); calls = null; }
        if (inst == this) inst = null;
        playing = false; keeping = false;
        locks(false);
        h.removeCallbacksAndMessages(null);
        releasePlayer();
        if (ms != null) { try { ms.setActive(false); ms.release(); } catch (Exception ignored) {} ms = null; }
        try { getSystemService(NotificationManager.class).cancel(NID); } catch (Exception ignored) {}
        super.onDestroy();
    }
}
