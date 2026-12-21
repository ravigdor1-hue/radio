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

    static void start(Context c, String json) {
        cur = json;
        Intent s = new Intent(c, BgPlay.class).setAction("play");
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s); } catch (Exception e) { cur = null; }
    }

    /** The item that played (or null), without stopping it. */
    static String peek() { return cur; }

    /** Hands the item back to the page and stops playing. */
    static String take(Context c) {
        String s = cur;
        cur = null;
        if (s != null) try { c.stopService(new Intent(c, BgPlay.class)); } catch (Exception ignored) {}
        return s;
    }

    private final Handler h = new Handler(Looper.getMainLooper());
    private ExoPlayer xp;
    private MediaSession ms;
    private String url = "", title = "", sub = "";
    private int fails = 0;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent in, int flags, int startId) {
        String act = in == null ? null : in.getAction();
        if ("stop".equals(act) || cur == null) { cur = null; notifyStart(false); finish(); return START_NOT_STICKY; }
        if ("toggle".equals(act)) { toggle(); return START_NOT_STICKY; }
        try {
            JSONObject o = new JSONObject(cur);
            url = o.optString("url"); title = o.optString("title", "מרכז המדיה"); sub = o.optString("sub", "");
        } catch (Exception e) { cur = null; notifyStart(false); finish(); return START_NOT_STICKY; }
        if (ms == null) session();
        notifyStart(true);
        fails = 0;
        playUrl();
        return START_NOT_STICKY;
    }

    private void session() {
        ms = new MediaSession(this, "radiotv-bg");
        ms.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { if (xp != null) { if (xp.getPlaybackState() == Player.STATE_IDLE || xp.getPlaybackState() == Player.STATE_ENDED) playUrl(); else xp.play(); } else playUrl(); }
            @Override public void onPause() { if (xp != null) xp.pause(); }
            @Override public void onStop() { cur = null; finish(); }
        });
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        ms.setSessionActivity(PendingIntent.getActivity(this, 120, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        ms.setActive(true);
    }

    private void toggle() {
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
            ExoPlayer p = new ExoPlayer.Builder(this)
                    .setMediaSourceFactory(new androidx.media3.exoplayer.source.DefaultMediaSourceFactory(new androidx.media3.datasource.DefaultDataSource.Factory(this, http)))
                    .setWakeMode(C.WAKE_MODE_NETWORK)
                    .setHandleAudioBecomingNoisy(true)
                    .build();
            p.setAudioAttributes(new androidx.media3.common.AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true);
            // sound only: don't download or decode the picture of TV channels
            p.setTrackSelectionParameters(p.getTrackSelectionParameters().buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, true).build());
            p.addListener(new Player.Listener() {
                @Override public void onPlaybackStateChanged(int st) {
                    if (xp != p) return;
                    if (st == Player.STATE_READY) fails = 0;
                    // a live stream that "ends" or drops: connect again
                    if (st == Player.STATE_ENDED) retry();
                    update();
                }
                @Override public void onIsPlayingChanged(boolean playing) { if (xp == p) update(); }
                @Override public void onPlayerError(PlaybackException e) { if (xp == p) retry(); }
            });
            p.setMediaItem(MediaItem.fromUri(Uri.parse(url)));
            p.setPlayWhenReady(true);
            p.prepare();
            xp = p;
            update();
        } catch (Throwable e) { retry(); }
    }

    private void retry() {
        if (cur == null) return;
        if (++fails > 8) { releasePlayer(); update(); return; }
        h.postDelayed(this::playUrl, Math.min(15000, 2000L * fails));
    }

    private void update() {
        boolean playing = xp != null && xp.getPlayWhenReady();
        if (ms != null) {
            ms.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title).putString(MediaMetadata.METADATA_KEY_ARTIST, sub).build());
            ms.setPlaybackState(new PlaybackState.Builder()
                    .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP)
                    .setState(playing ? (xp.getPlaybackState() == Player.STATE_BUFFERING ? PlaybackState.STATE_BUFFERING : PlaybackState.STATE_PLAYING) : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
                    .build());
        }
        try { getSystemService(NotificationManager.class).notify(NID, build(playing)); } catch (Exception ignored) {}
    }

    private Notification build(boolean playing) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "שמע ברקע", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent po = PendingIntent.getActivity(this, 121, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent tg = PendingIntent.getService(this, 122, new Intent(this, BgPlay.class).setAction("toggle"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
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
                .setDeleteIntent(st)
                .addAction(new Notification.Action.Builder(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, playing ? "השהיה" : "ניגון", tg).build())
                .addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel, "עצירה", st).build());
        Notification.MediaStyle style = new Notification.MediaStyle().setShowActionsInCompactView(0, 1);
        if (ms != null) style.setMediaSession(ms.getSessionToken());
        b.setStyle(style);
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
    @Override public void onTaskRemoved(Intent root) { super.onTaskRemoved(root); }

    @Override public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        releasePlayer();
        if (ms != null) { try { ms.setActive(false); ms.release(); } catch (Exception ignored) {} ms = null; }
        try { getSystemService(NotificationManager.class).cancel(NID); } catch (Exception ignored) {}
        super.onDestroy();
    }
}
