package io.github.ravigdor1_hue.radiotv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.database.Cursor;
import android.widget.Toast;
import java.net.HttpURLConnection;
import java.net.URL;
import android.provider.OpenableColumns;
import android.webkit.JavascriptInterface;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceResponse;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.provider.DocumentsContract;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/** Opens the radio + TV web app and moves to a floating window when the user leaves while video plays. */
public class MainActivity extends Activity {
    private static final String START = "https://ravigdor1-hue.github.io/radio/";
    private WebView web;
    private FrameLayout root;
    private View fullView;
    private boolean pageFull = false, hideNav = false, wide = false;
    private WebChromeClient.CustomViewCallback fullCallback;
    private volatile boolean videoPlaying = false;
    private volatile boolean pipPausedNow = false;
    private volatile String pipLay = "yt";
    private static final String PIP_ACT = "io.github.ravigdor1_hue.radiotv.PIP";
    /** The floating window's own buttons (⏮ ⏯ ⏭ and 🎧) come back here and go to the page. */
    private final android.content.BroadcastReceiver pipRx = new android.content.BroadcastReceiver() {
        @Override public void onReceive(android.content.Context c, Intent i) {
            String a = i.getStringExtra("a");
            if (a == null || web == null) return;
            web.evaluateJavascript("window.appTouch&&appTouch();window.appPipAct&&appPipAct('" + a.replaceAll("[^a-z]", "") + "')", null);
            // sound only: close the window and let the sound go on in the background
            if ("audio".equals(a)) {
                // right away: the app's player takes the sound, and the window goes away
                // the page switches to sound only; the window goes away and the page keeps playing in the background
                wasPip = false;
                sleepH.postDelayed(() -> { moveTaskToBack(true); }, 300);
                sleepH.postDelayed(() -> { if (isInPictureInPictureMode()) { BgPlay.keep(MainActivity.this, bgNow.isEmpty() ? BgPlay.cur : bgNow); finishAndRemoveTask(); } }, 1200);
            }
        }
    };
    /** Sound only in the background: what the page plays now, whether the app is on screen, whether a floating window was open. */
    private volatile String bgNow = "";
    /** What played a moment ago, and what was paused for the phone call that goes on now (null = nothing). */
    private volatile String lastItem = "", callItem = null;
    private volatile long lastAt = 0;
    private CallWatch calls;
    private final android.os.Handler callH = new android.os.Handler(android.os.Looper.getMainLooper());
    private volatile boolean shown = false;
    private boolean wasPip = false;
    private final android.os.Handler bgIdle = new android.os.Handler(android.os.Looper.getMainLooper());
    private static final String FILE_PATH = "/radio/__appfile/";
    /** Files handed to the app ("Open with" / Share), served to the page at FILE_PATH + id. */
    private final Map<String, Uri> files = new HashMap<>();
    private final Map<String, String> fileTypes = new HashMap<>();
    private final JSONArray pending = new JSONArray();
    private int nextId = 1;
    private Dlna dlna;
    private Songs songs;
    private Bt bt;
    private final android.os.Handler sleepH = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable sleepRun = () -> {
        web.evaluateJavascript("window.appSleepFire&&appSleepFire()", null);
        BgPlay.take(this);
        sleepH.postDelayed(() -> { try { web.loadUrl("about:blank"); } catch (Exception ignored) {} finishAndRemoveTask(); }, 2500);
    };
    /** File picking for the page's <input type=file>; a folder pick (the page calls pickFolder first) lists every song in it. */
    private ValueCallback<Uri[]> fileCb;
    private volatile boolean folderNext = false;
    private volatile String folderInfo = "";
    /** On a TV box (or any TV with Android) the app opens its own screen, box/, which is driven only by the remote. */
    private boolean tv = false, touched = false, tvAsked = false;
    private static final int REQ_FILES = 41, REQ_TREE = 42;

    private void toPage(JSONObject o) {
        String js = "window.dispatchEvent(new CustomEvent('dlna',{detail:" + o.toString() + "}))";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    /** Called from the page: true while a video (not audio-only) is playing. */
    public class Bridge {
        @JavascriptInterface public void setVideoPlaying(boolean on) { videoPlaying = on; updatePipParams(); }
        /** True while a picture is being watched (also in full screen, split screen and the floating window): the phone doesn't turn the screen off. */
        @JavascriptInterface public void keepScreen(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
        /** Shows ⏸ or ▶ on the floating window's middle button. */
        @JavascriptInterface public void pipPaused(boolean p) { if (pipPausedNow != p) { pipPausedNow = p; updatePipParams(); } }
        @JavascriptInterface public boolean isApp() { return true; }
        /** The TV screen's "exit", and its setting that goes back to the phone's screens (and from there the other way). */
        @JavascriptInterface public void appExit() { runOnUiThread(() -> finishAndRemoveTask()); }
        @JavascriptInterface public void setTvMode(boolean on) { runOnUiThread(() -> switchTv(on)); }
        /** Settings button "update the app": opens the newest published version in the browser for download. */
        @JavascriptInterface public void appUpdate() { new Thread(() -> checkUpdate(true)).start(); }
        /** What the page plays now ({url,title,sub,kind,item} as JSON, "" when nothing), for sound in the background. */
        @JavascriptInterface public void bgSet(String json) {
            json = json == null ? "" : json;
            // "paused" comes only from the background, to show the right button in the media notification
            boolean paused = json.contains("\"paused\":true");
            String was = bgNow;
            bgNow = paused ? "" : json;
            if (bgNow.isEmpty() && !was.isEmpty()) { lastItem = was; lastAt = android.os.SystemClock.elapsedRealtime(); }
            if (!shown) { if (!json.isEmpty()) BgPlay.keepUpdate(json, paused); return; }
            bgIdle.removeCallbacksAndMessages(null);
            if (!bgNow.isEmpty()) {
                // the page plays by itself again while the app is open: the background player waits (Android lets it start only now)
                if (BgPlay.playing) BgPlay.take(MainActivity.this);
                BgPlay.ready(MainActivity.this, bgNow);
            } else bgIdle.postDelayed(() -> { if (bgNow.isEmpty() && shown && callItem == null) BgPlay.idle(MainActivity.this); }, 4000);
        }
        /** This version has more buttons in the media notification: the page may report also while paused in the background. */
        @JavascriptInterface public boolean bgCmds() { return true; }
        /** The page's 🗗 button: open the floating window now (it no longer opens by itself unless the setting says so). */
        @JavascriptInterface public void enterPip() { runOnUiThread(() -> { try { enterPictureInPictureMode(pipParams()); } catch (Exception ignored) {} }); }
        @JavascriptInterface public String bgLog() { return BgPlay.logOut(MainActivity.this); }
        /** Floating window buttons: "yt" = 🎧 ⏯ ⏭ like YouTube, "arrows" = ⏮ ⏯ ⏭. */
        @JavascriptInterface public void pipLayout(String l) { pipLay = "arrows".equals(l) ? "arrows" : "yt"; updatePipParams(); }
        @JavascriptInterface public String bgPeek() { String s = BgPlay.peek(); return s == null ? "" : s; }
        @JavascriptInterface public String bgTake() { String s = BgPlay.take(MainActivity.this); return s == null ? "" : s; }
        @JavascriptInterface public void pickFolder() { folderNext = true; }
        /** The last folder pick: {id,name,files:[{n,d}]}, files in the order the page got them, d = sub-folder path. Handed over once. */
        @JavascriptInterface public String folderFiles() { String s = folderInfo; folderInfo = ""; return s; }
        /** TV recording (keeps going with the app closed). start = 0 for now; times in ms. */
        @JavascriptInterface public String recAdd(String url, String name, double start, double minutes) { askNotify(); return Recorder.add(MainActivity.this, url, name, (long) start, (long) minutes); }
        @JavascriptInterface public String recList() { return Recorder.jobs(MainActivity.this).toString(); }
        @JavascriptInterface public void recCancel(String id) { Recorder.cancel(MainActivity.this, id); }
        @JavascriptInterface public void recForget(String id) { Recorder.remove(MainActivity.this, id); }
        @JavascriptInterface public void recOpen(String id) {
            org.json.JSONObject j = Recorder.job(MainActivity.this, id); if (j == null) return;
            String u = j.optString("uri"), f = j.optString("file");
            if (u.isEmpty()) return;
            runOnUiThread(() -> { try {
                Intent v = new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(u), f.endsWith(".mp4") ? "video/mp4" : "video/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(v, "פתיחת ההקלטה"));
            } catch (Exception e) { Toast.makeText(MainActivity.this, "אין בטלפון נגן שפותח את הקובץ. אפשר למצוא אותו בגלריה, בתיקייה MediaCenter.", Toast.LENGTH_LONG).show(); } });
        }
        /** Safe copy of the page's settings, favorites and library list, kept by the app itself
         *  so they survive even if the WebView loses its storage or the app is closed before it saved. */
        @JavascriptInterface public void kvSet(String k, String v) {
            SharedPreferences.Editor e = getSharedPreferences("kv", MODE_PRIVATE).edit();
            if (v == null) e.remove(k); else e.putString(k, v);
            e.apply();
        }
        /** The player's songs and song list, kept as the app's own files (see Songs). */
        @JavascriptInterface public boolean songStart(String id, double size) { return songs.start(id, (long) size); }
        @JavascriptInterface public boolean songPut(String id, String b64) { return songs.put(id, b64); }
        @JavascriptInterface public boolean songDone(String id, String type, double size) { return songs.done(id, type, (long) size); }
        @JavascriptInterface public double songSize(String id) { return songs.size(id); }
        @JavascriptInterface public void songDel(String id) { songs.del(id); }
        @JavascriptInterface public boolean libSet(String json) { return songs.libSet(json); }
        @JavascriptInterface public String libGet() { return songs.libGet(); }
        @JavascriptInterface public String kvAll() {
            JSONObject o = new JSONObject();
            try { for (Map.Entry<String, ?> en : getSharedPreferences("kv", MODE_PRIVATE).getAll().entrySet()) o.put(en.getKey(), String.valueOf(en.getValue())); } catch (Exception ignored) {}
            return o.toString();
        }
        @JavascriptInterface public int appVersion() { try { android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0); return Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode; } catch (Throwable e) { return 0; } }
        /** App-wide sleep timer: at this time (ms since epoch) playback stops and the app closes. 0 cancels. */
        @JavascriptInterface public void sleepSet(double at) {
            runOnUiThread(() -> {
                sleepH.removeCallbacksAndMessages(null);
                long d = (long) at - System.currentTimeMillis();
                if (at > 0) sleepH.postDelayed(sleepRun, Math.max(0, d));
            });
        }
        /** The app's Bluetooth speaker; changes come back as an 'appbt' event on the page. */
        @JavascriptInterface public String btState() { return bt.state().toString(); }
        @JavascriptInterface public String btList() { return bt.list(); }
        @JavascriptInterface public void btPick(String addr, String name) { runOnUiThread(() -> bt.pick(addr, name)); }
        @JavascriptInterface public void btForget() { runOnUiThread(bt::forget); }
        @JavascriptInterface public void btConnect() { runOnUiThread(bt::connect); }
        /** The page fills the window with the picture (the phone was turned sideways): hide the phone's bars too. A page's own request for full screen is refused without a touch. nav = hide the back/home buttons as well. */
        @JavascriptInterface public void fullBars(boolean on, boolean nav) { runOnUiThread(() -> { pageFull = on; hideNav = nav; hideBars(pageFull || fullView != null); }); }
        /** The phone's media volume in percent, for the volume swipe on the playing screen. */
        @JavascriptInterface public int volGet() {
            android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
            int max = am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
            return max > 0 ? Math.round(am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC) * 100f / max) : 0;
        }
        @JavascriptInterface public void volSet(int v) {
            android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
            int max = am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
            try { am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, Math.max(0, Math.min(max, Math.round(v * max / 100f))), 0); } catch (Exception ignored) {}
        }
        @JavascriptInterface public void btSetVol(int v) { runOnUiThread(() -> bt.setVol(v)); }
        /** Alarm clock (radio wake-up through the app's speaker). Lists come back as JSON with each alarm's next time. */
        @JavascriptInterface public String wakeList() { return Waker.listOut(MainActivity.this); }
        @JavascriptInterface public String wakeSave(String json) { askNotify(); askAlarmPerms(); return Waker.save(MainActivity.this, json); }
        @JavascriptInterface public String wakeLog() { return Waker.logOut(MainActivity.this); }
        /** Opens the phone's Bluetooth settings to pair a new device. */
        @JavascriptInterface public void btSettings() { runOnUiThread(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_BLUETOOTH_SETTINGS)); } catch (Exception ignored) {} }); }
        @JavascriptInterface public String wakeDel(String id) { return Waker.del(MainActivity.this, id); }
        @JavascriptInterface public void wakeTest(String json) { askNotify(); Waker.log(MainActivity.this, "▶ ניסיון מהאפליקציה"); wakeCmd(null, json); }
        @JavascriptInterface public boolean wakeRinging() { return Waker.Service.ringing; }
        @JavascriptInterface public void wakeStop() { wakeCmd("stop", null); }
        @JavascriptInterface public void wakeSnooze() { wakeCmd("snooze", null); }
        /** Smart-TV casting (DLNA): results come back as a 'dlna' event on the page. */
        @JavascriptInterface public void dlnaScan() { dlna.scan(MainActivity.this::toPage); }
        @JavascriptInterface public void dlnaPlay(String id, String url, String title) { dlna.play(id, url, title, MainActivity.this::toPage); }
        @JavascriptInterface public void dlnaStop(String id) { dlna.stop(id, MainActivity.this::toPage); }
        /** Files waiting to be played: [{url,name,type}]. Each call hands them over once. */
        @JavascriptInterface public String pendingFiles() {
            synchronized (pending) {
                String out = pending.toString();
                while (pending.length() > 0) pending.remove(0);
                return out;
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        tv = isTv();
        dlna = new Dlna(this);
        songs = new Songs(this);
        bt = new Bt(this, o -> runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.dispatchEvent(new CustomEvent('appbt',{detail:" + o.toString() + "}))", null); }));
        getWindow().setStatusBarColor(Color.parseColor("#0d2530"));
        getWindow().setNavigationBarColor(Color.parseColor("#0d2530"));
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) root.setOnApplyWindowInsetsListener((v, in) -> {
            if (wide) { android.graphics.Insets n = in.getInsets(WindowInsets.Type.navigationBars() | WindowInsets.Type.ime()); v.setPadding(n.left, n.top, n.right, n.bottom); }
            return v.onApplyWindowInsets(in);
        });
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " RadioTVApp/4");
        web.addJavascriptInterface(new Bridge(), "RadioTVApp");
        if (tv) { s.setTextZoom(100); web.setBackgroundColor(Color.BLACK); }
        if (Build.VERSION.SDK_INT >= 24) {
            ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
                @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { return serveFile(r.getUrl()); }
            });
        }
        web.setWebViewClient(new WebViewClient() {
            // another page: it asks again if it needs the whole screen
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { if (pageFull) { pageFull = false; hideBars(fullView != null); } }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serveFile(r.getUrl()); }
            // a box that is switched on before its network is ready: say so and try again, instead of the browser's error page
            @Override public void onReceivedError(WebView v, WebResourceRequest r, android.webkit.WebResourceError e) {
                if (!tv || !r.isForMainFrame()) return;
                v.loadDataWithBaseURL(null, "<body dir=rtl style='margin:0;background:#0b0c10;color:#f6f3ee;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center'><div><h1>אין חיבור לאינטרנט</h1><p style='font-size:20px'>מרכז המדיה ייפתח לבד כשהחיבור יחזור.</p></div>", "text/html", "utf-8", null);
                sleepH.postDelayed(() -> { if (tv && !isFinishing()) web.loadUrl(START + "box/"); }, 5000);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("ravigdor1-hue.github.io".equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback cb) {
                if (fullView != null) { cb.onCustomViewHidden(); return; }
                fullView = view; fullCallback = cb;
                root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
                hideBars(true);
            }
            @Override public void onHideCustomView() { exitFull(); }
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                boolean folder = folderNext; folderNext = false; folderInfo = "";
                try {
                    if (folder) { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), REQ_TREE); return true; }
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    List<String> mimes = new ArrayList<>();
                    for (String a : params.getAcceptTypes()) for (String t : a.split(",")) { t = t.trim(); if (t.contains("/")) mimes.add(t); }
                    boolean anyFile = false;
                    for (String a : params.getAcceptTypes()) if (a.contains(".")) anyFile = true;  // extensions like .lrc / .srt: allow any file
                    if (mimes.isEmpty() || anyFile) i.setType("*/*"); else { i.setType(mimes.size() == 1 ? mimes.get(0) : "*/*"); }
                    if (!anyFile && mimes.size() > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                    if (anyFile && !mimes.isEmpty()) { mimes.add("text/plain"); mimes.add("application/octet-stream"); i.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0])); }
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                    startActivityForResult(i, REQ_FILES);
                } catch (Exception e) { fileCb = null; cb.onReceiveValue(null); return false; }
                return true;
            }
        });
        Uri data = getIntent().getData();
        boolean opened = takeFiles(getIntent());
        if (opened) web.loadUrl(START + "player/?open=1");
        else if (tv && data == null) web.loadUrl(START + "box/");
        else if (saved != null) web.restoreState(saved);
        else if (data == null && BgPlay.peek() != null) web.loadUrl(BgPlay.peek().contains("\"kind\":\"tv\"") ? START + "tv/" : START);  // reopened while the sound plays in the background: open its page, which takes it back
        else web.loadUrl(data != null && "ravigdor1-hue.github.io".equals(data.getHost()) ? data.toString() : START);
        BgPlay.onPageCmd = c -> runOnUiThread(() -> { try { if (web == null) return; if ("toggle".equals(c)) web.evaluateJavascript("window.appTouch&&appTouch();window.appMediaToggle&&appMediaToggle()", null); else { String[] a = c.split(":"); web.evaluateJavascript(("pause".equals(c) || "play".equals(c) ? "" : "window.appTouch&&appTouch();") + "window.appMediaCmd&&appMediaCmd('" + a[0].replaceAll("[^a-z]", "") + "'" + (a.length > 1 ? "," + Long.parseLong(a[1]) / 1000.0 : "") + ")", null); } } catch (Throwable ignored) {} });
        BgPlay.onStopPage = () -> runOnUiThread(() -> { try { if (web != null) web.evaluateJavascript("window.appBgOut&&appBgOut()", null); } catch (Throwable ignored) {} });
        BgPlay.onTook = () -> runOnUiThread(() -> { try { if (web != null) web.evaluateJavascript("window.appBgOut&&appBgOut()", null); } catch (Throwable ignored) {} });
        if (!tv) calls = new CallWatch(this, this::callChanged);
        updatePipParams();
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(pipRx, new android.content.IntentFilter(PIP_ACT), RECEIVER_NOT_EXPORTED);
        else registerReceiver(pipRx, new android.content.IntentFilter(PIP_ACT));
        new Thread(this::checkUpdate).start();
    }

    // ---- New version notice: when the repo's apk-release branch has a newer APK, offer to download it in the browser (installing over this one keeps the data).
    private static final String UPDATE_JSON = "https://raw.githubusercontent.com/ravigdor1-hue/radio/apk-release/latest.json";

    private long lastCheck = 0;
    private void checkUpdate() { checkUpdate(false); }
    private void checkUpdate(boolean now) {
        lastCheck = System.currentTimeMillis();
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(UPDATE_JSON + "?t=" + System.currentTimeMillis()).openConnection();
            c.setConnectTimeout(6000); c.setReadTimeout(8000);
            StringBuilder sb = new StringBuilder();
            try (InputStream in = c.getInputStream()) { byte[] b = new byte[4096]; int n; while ((n = in.read(b)) > 0) sb.append(new String(b, 0, n, "UTF-8")); }
            JSONObject j = new JSONObject(sb.toString());
            long mine = Build.VERSION.SDK_INT >= 28 ? getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode() : getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
            if (j.optLong("versionCode") <= mine) { if (now) runOnUiThread(() -> Toast.makeText(this, "האפליקציה כבר בגרסה האחרונה (" + mine + ")", Toast.LENGTH_LONG).show()); return; }
            String url = j.getString("url"), notes = j.optString("notes", "");
            if (tv) {  // TV boxes have no browser to download with, so only say how, and once for each version
                SharedPreferences sp = getSharedPreferences("tv", MODE_PRIVATE);
                if (sp.getLong("told", 0) >= j.optLong("versionCode")) return;
                sp.edit().putLong("told", j.optLong("versionCode")).apply();
                runOnUiThread(() -> { if (!isFinishing()) new AlertDialog.Builder(this).setTitle("יש גרסה חדשה של מרכז המדיה")
                    .setMessage((notes.isEmpty() ? "" : notes + "\n\n") + "כדי לעדכן, פתחו את האפליקציה Downloader והקלידו:\nravigdor1-hue.github.io/tv\n\nהמועדפים וההגדרות נשמרים.").setPositiveButton("הבנתי", null).show(); });
                return;
            }
            if (now) { openUpdate(url); return; }
            runOnUiThread(() -> {
                if (isFinishing()) return;
                new AlertDialog.Builder(this)
                    .setTitle("יש גרסה חדשה של מרכז המדיה")
                    .setMessage((notes.isEmpty() ? "" : notes + "\n\n") + "הקובץ יורד בדפדפן. בסיום פותחים אותו ומאשרים את ההתקנה. המועדפים, הרשימות וההגדרות נשמרים.")
                    .setPositiveButton("להורדת העדכון", (d, w) -> openUpdate(url))
                    .setNegativeButton("אחר כך", null)
                    .show();
            });
        } catch (Exception e) { if (now) runOnUiThread(() -> Toast.makeText(this, "לא הצלחתי לבדוק עדכון. בדקו את החיבור לאינטרנט.", Toast.LENGTH_LONG).show()); }
    }

    /** Opens the new version's file in the phone's browser. The user downloads and installs it there; the app itself installs nothing. */
    private void openUpdate(String url) {
        runOnUiThread(() -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                Toast.makeText(this, "הקובץ יורד בדפדפן. בסיום פתחו אותו ואשרו את ההתקנה.", Toast.LENGTH_LONG).show();
            } catch (Exception e) { Toast.makeText(this, "לא נמצא בטלפון דפדפן להורדת העדכון.", Toast.LENGTH_LONG).show(); }
        });
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (takeFiles(intent)) {
            String cur = web.getUrl();
            if (cur != null && cur.contains("/radio/player/")) web.evaluateJavascript("window.appOpenFiles&&appOpenFiles()", null);
            else web.loadUrl(START + "player/?open=1");
            return;
        }
        Uri data = intent.getData();
        if (data != null && "1".equals(data.getQueryParameter("wake")) && web.getUrl() != null && web.getUrl().contains("ravigdor1-hue.github.io")) { web.evaluateJavascript("window.appWakeShow&&appWakeShow()", null); return; }
        if (data != null && "ravigdor1-hue.github.io".equals(data.getHost())) web.loadUrl(data.toString());
    }

    /** Collects music files from an "Open with" (VIEW) or Share (SEND) intent. */
    private boolean takeFiles(Intent in) {
        if (in == null || in.getAction() == null) return false;
        List<Uri> uris = new ArrayList<>();
        String a = in.getAction();
        if (Intent.ACTION_VIEW.equals(a)) {
            Uri d = in.getData();
            if (d != null && ("content".equals(d.getScheme()) || "file".equals(d.getScheme()))) uris.add(d);
        } else if (Intent.ACTION_SEND.equals(a)) {
            Uri d = in.getParcelableExtra(Intent.EXTRA_STREAM);
            if (d != null) uris.add(d);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(a)) {
            ArrayList<Uri> l = in.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) uris.addAll(l);
        }
        if (uris.isEmpty()) return false;
        synchronized (pending) {
            for (Uri u : uris) {
                String id = String.valueOf(nextId++);
                String type = in.getType();
                try { String t = getContentResolver().getType(u); if (t != null) type = t; } catch (Exception ignored) {}
                if (type == null || type.endsWith("/*")) type = "audio/mpeg";
                files.put(id, u); fileTypes.put(id, type);
                try {
                    JSONObject o = new JSONObject();
                    o.put("url", "https://ravigdor1-hue.github.io" + FILE_PATH + id);
                    o.put("name", displayName(u));
                    o.put("type", type);
                    pending.put(o);
                } catch (Exception ignored) {}
            }
        }
        return true;
    }

    private String displayName(Uri u) {
        String name = null;
        if ("content".equals(u.getScheme())) {
            try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) name = c.getString(0);
            } catch (Exception ignored) {}
        }
        if (name == null) name = u.getLastPathSegment();
        return name == null ? "song.mp3" : name;
    }

    /** Serves a handed-over file to the page (same origin, so the page can fetch it). */
    private WebResourceResponse serveFile(Uri url) {
        if (!BuildConfig.TEST_SITE.isEmpty() && url != null && "ravigdor1-hue.github.io".equals(url.getHost()) && url.getPath() != null) try {  // the emulator test: the site's files come from the test itself
            String p = url.getPath().endsWith("/") ? url.getPath() + "index.html" : url.getPath();
            HttpURLConnection c = (HttpURLConnection) new URL(BuildConfig.TEST_SITE + p).openConnection();
            String t = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".png") ? "image/png" : "application/json";
            return new WebResourceResponse(t, t.startsWith("image") ? null : "utf-8", c.getInputStream());
        } catch (Exception e) { return null; }
        if (url == null || !"ravigdor1-hue.github.io".equals(url.getHost()) || url.getPath() == null || !url.getPath().startsWith(FILE_PATH)) return null;
        String id = url.getPath().substring(FILE_PATH.length());
        Uri u = files.get(id);
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Cache-Control", "no-store");
        try {
            if (id.startsWith("song/")) {
                String sid = id.substring(5);
                return new WebResourceResponse(songs.type(sid), null, 200, "OK", h, songs.open(sid));
            }
            if (u == null) throw new Exception("gone");
            InputStream in = getContentResolver().openInputStream(u);
            return new WebResourceResponse(fileTypes.get(id), null, 200, "OK", h, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    private void exitFull() {
        if (fullView == null) return;
        root.removeView(fullView); fullView = null;
        web.setVisibility(View.VISIBLE);
        if (fullCallback != null) fullCallback.onCustomViewHidden();
        fullCallback = null;
        hideBars(pageFull);
    }

    private void hideBars(boolean hide) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            // full screen hides the status bar; the phone's navigation buttons stay unless the page asks for them to go
            if (hide) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.statusBars());
                if (hideNav && pageFull) c.hide(WindowInsets.Type.navigationBars()); else c.show(WindowInsets.Type.navigationBars());
            } else c.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(!hide ? 0 : View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | (hideNav && pageFull ? View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : 0));
        }
        if (Build.VERSION.SDK_INT >= 30) {  // the picture also uses the strip beside the camera hole; only the buttons, while they show, keep their place
            wide = hide;
            android.view.WindowManager.LayoutParams a = getWindow().getAttributes();
            a.layoutInDisplayCutoutMode = hide ? android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES : android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            getWindow().setAttributes(a);
            getWindow().setDecorFitsSystemWindows(!hide);
            root.setBackgroundColor(hide ? Color.BLACK : Color.TRANSPARENT);
            if (!hide) root.setPadding(0, 0, 0, 0);
            root.requestApplyInsets();
        }
    }

    private android.app.RemoteAction pipBtn(String a, int icon, String label, int req) {
        Intent i = new Intent(PIP_ACT).setPackage(getPackageName()).putExtra("a", a);
        PendingIntent p = PendingIntent.getBroadcast(this, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new android.app.RemoteAction(android.graphics.drawable.Icon.createWithResource(this, icon), label, label, p);
    }

    private PictureInPictureParams pipParams() {
        PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9));
        // arrows on both sides of play/pause, and sound-only when the window has room for a fourth button
        List<android.app.RemoteAction> acts = new ArrayList<>();
        int max = 3;
        try { max = getMaxNumPictureInPictureActions(); } catch (Throwable ignored) {}
        // left to right as the user sees them: 🎧 ⏯ ⏭ (like YouTube) or ⏮ ⏯ ⏭; all four when the phone allows four
        boolean four = max >= 4, arrows = "arrows".equals(pipLay);
        if (four || !arrows) acts.add(pipBtn("audio", R.drawable.ic_pip_audio, "שמע בלבד", 204));
        if (four || arrows) acts.add(pipBtn("prev", android.R.drawable.ic_media_previous, "הקודם", 201));
        acts.add(pipBtn("toggle", pipPausedNow ? android.R.drawable.ic_media_play : android.R.drawable.ic_media_pause, pipPausedNow ? "ניגון" : "השהיה", 202));
        acts.add(pipBtn("next", android.R.drawable.ic_media_next, "הבא", 203));
        // the window lays buttons out right to left in Hebrew: reverse so they appear as above
        if (getResources().getConfiguration().getLayoutDirection() == View.LAYOUT_DIRECTION_RTL) java.util.Collections.reverse(acts);
        b.setActions(acts);
        if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(videoPlaying).setSeamlessResizeEnabled(true);
        return b.build();
    }

    private void updatePipParams() {
        runOnUiThread(() -> { try { setPictureInPictureParams(pipParams()); } catch (Exception ignored) {} });
    }

    @Override protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (videoPlaying && Build.VERSION.SDK_INT < 31) {
            try { enterPictureInPictureMode(pipParams()); } catch (Exception ignored) {}
        }
    }

    @Override public void onPictureInPictureModeChanged(boolean inPip, Configuration cfg) {
        super.onPictureInPictureModeChanged(inPip, cfg);
        if (inPip) wasPip = true;
        web.evaluateJavascript("document.body.classList.toggle('apppip'," + inPip + ");window.dispatchEvent(new Event('apppip'))", null);
    }

    // Keep the page (and its sound) running in the background: don't pause the WebView when the app is hidden.
    @Override protected void onPause() { super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume();
        // the app often stays open for days: look for a new version again every 6 hours, not only on a fresh start
        if (System.currentTimeMillis() - lastCheck > 6 * 3600_000L) new Thread(this::checkUpdate).start(); if (!isInPictureInPictureMode()) wasPip = false; }

    // Sound only in the background (setting "when leaving the app" = sound only): the app's own player goes on with it,
    // also after the app is closed. Not when a floating window was closed, and not while the screen only turns.
    @Override protected void onStart() {
        super.onStart();
        shown = true;
        if (calls != null) calls.check();
        if (tv && web != null) web.evaluateJavascript("window.boxShow&&boxShow()", null);
        if (BgPlay.keeping) BgPlay.unkeep();
        if (BgPlay.peek() != null && web != null) web.evaluateJavascript("window.appBgIn&&appBgIn()", null);
        else if (!bgNow.isEmpty()) BgPlay.ready(this, bgNow);
    }
    @Override protected void onStop() {
        super.onStop();
        shown = false;
        if (tv) web.evaluateJavascript("window.boxHide&&boxHide()", null);  // on a TV the Home button ends the sound
        bgIdle.removeCallbacksAndMessages(null);
        if (isChangingConfigurations()) return;
        // closing the floating window (✕) also goes on as sound only in the background, like closing the app
        wasPip = false;
        if (BgPlay.playing) return;  // already playing in the background (🎧 in the floating window)
        String it = bgNow;
        // the call's screen covers the app: stay awake with what was paused, to go on when the call ends
        if (it.isEmpty() && callItem != null && !callItem.isEmpty()) { BgPlay.keep(this, callItem, true); return; }
        if (it == null || it.isEmpty()) { BgPlay.idle(this); return; }
        // the page goes on playing (also with the screen off and locked); the service keeps the app alive and awake,
        // and the phone's own player takes over only if the app gets closed
        BgPlay.keep(this, it);
    }

    @Override protected void onDestroy() {
        try { unregisterReceiver(pipRx); } catch (Exception ignored) {}
        if (calls != null) { calls.close(); calls = null; }
        callH.removeCallbacksAndMessages(null);
        if (!isChangingConfigurations()) BgPlay.fromKeep(this);  // closed with the back button / from recent apps
        super.onDestroy();
    }

    // ---- Phone calls ----
    /** A call began or ended: the page (theme.js, appHold) pauses what plays, and goes on with it afterwards, on screen or in the background. */
    private void callChanged(boolean on) {
        callH.removeCallbacksAndMessages(null);
        BgPlay.log(this, on ? "📞 שיחה התחילה" : "📞 השיחה נגמרה");
        if (!on) { callOver(); return; }
        String it = !bgNow.isEmpty() ? bgNow : android.os.SystemClock.elapsedRealtime() - lastAt < 3000 ? lastItem : "";
        if (callItem == null) callItem = it;
        web.evaluateJavascript("!!(window.appHold&&appHold(true))", r -> { if ("true".equals(r)) BgPlay.keepCall(true); else callItem = null; });
    }
    private void callOver() {
        if (BgPlay.recHeld()) { callH.postDelayed(this::callOver, 700); return; }  // the microphone is still open
        web.evaluateJavascript("!!(window.appHold&&appHold(false))", r -> {
            callItem = null;
            if ("true".equals(r)) BgPlay.keepCall(false);
            else if (shown && bgNow.isEmpty()) BgPlay.idle(this);
        });
    }

    // ---- TV boxes ----
    private boolean isTv() {
        int m = getSharedPreferences("tv", MODE_PRIVATE).getInt("mode", -1);
        if (m >= 0) return m == 1;
        android.app.UiModeManager u = (android.app.UiModeManager) getSystemService(UI_MODE_SERVICE);
        android.content.pm.PackageManager p = getPackageManager();
        return (u != null && u.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION) || p.hasSystemFeature("android.software.leanback") || p.hasSystemFeature("android.hardware.type.television");
    }

    private void switchTv(boolean on) {
        getSharedPreferences("tv", MODE_PRIVATE).edit().putInt("mode", on ? 1 : 0).apply();
        tv = on; web.getSettings().setTextZoom(on ? 100 : Math.round(getResources().getConfiguration().fontScale * 100));
        web.loadUrl(on ? START + "box/" : START);
    }

    private static String keyName(int c) {
        if (c >= android.view.KeyEvent.KEYCODE_0 && c <= android.view.KeyEvent.KEYCODE_9) return "d" + (c - android.view.KeyEvent.KEYCODE_0);
        if (c >= android.view.KeyEvent.KEYCODE_NUMPAD_0 && c <= android.view.KeyEvent.KEYCODE_NUMPAD_9) return "d" + (c - android.view.KeyEvent.KEYCODE_NUMPAD_0);
        switch (c) {
            case android.view.KeyEvent.KEYCODE_DPAD_UP: return "up";
            case android.view.KeyEvent.KEYCODE_DPAD_DOWN: return "down";
            case android.view.KeyEvent.KEYCODE_DPAD_LEFT: return "left";
            case android.view.KeyEvent.KEYCODE_DPAD_RIGHT: return "right";
            case android.view.KeyEvent.KEYCODE_DPAD_CENTER: case android.view.KeyEvent.KEYCODE_ENTER: case android.view.KeyEvent.KEYCODE_NUMPAD_ENTER: case android.view.KeyEvent.KEYCODE_BUTTON_A: return "ok";
            case android.view.KeyEvent.KEYCODE_BACK: case android.view.KeyEvent.KEYCODE_ESCAPE: case android.view.KeyEvent.KEYCODE_BUTTON_B: return "back";
            case android.view.KeyEvent.KEYCODE_MENU: return "menu";
            case android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case android.view.KeyEvent.KEYCODE_HEADSETHOOK: return "toggle";
            case android.view.KeyEvent.KEYCODE_MEDIA_PLAY: return "playonly";
            case android.view.KeyEvent.KEYCODE_MEDIA_PAUSE: return "pause";
            case android.view.KeyEvent.KEYCODE_MEDIA_STOP: return "stop";
            case android.view.KeyEvent.KEYCODE_MEDIA_NEXT: return "next";
            case android.view.KeyEvent.KEYCODE_MEDIA_PREVIOUS: return "prev";
            case android.view.KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: return "ff";
            case android.view.KeyEvent.KEYCODE_MEDIA_REWIND: return "rw";
            case android.view.KeyEvent.KEYCODE_CHANNEL_UP: case android.view.KeyEvent.KEYCODE_PAGE_UP: return "chup";
            case android.view.KeyEvent.KEYCODE_CHANNEL_DOWN: case android.view.KeyEvent.KEYCODE_PAGE_DOWN: return "chdown";
            case android.view.KeyEvent.KEYCODE_GUIDE: return "guide";
            case android.view.KeyEvent.KEYCODE_SEARCH: return "search";
            case android.view.KeyEvent.KEYCODE_INFO: return "info";
            default: return null;
        }
    }

    /** The remote's keys go straight to the TV screen's own code, whatever has the focus in the page (a YouTube frame, for example). */
    @Override public boolean dispatchKeyEvent(android.view.KeyEvent e) {
        String k = keyName(e.getKeyCode());
        if (k == null || web == null) return super.dispatchKeyEvent(e);
        if (!tv) { askTv(e); return super.dispatchKeyEvent(e); }
        String u = web.getUrl();
        if (u == null || !u.contains("/radio/box/")) return super.dispatchKeyEvent(e);
        boolean down = e.getAction() == android.view.KeyEvent.ACTION_DOWN;
        if (!down && e.getAction() != android.view.KeyEvent.ACTION_UP) return true;
        web.evaluateJavascript("window.boxKey?(boxKey('" + k + "'," + down + "," + (e.getRepeatCount() > 0) + "),1):0",
            r -> { if (!"1".equals(r) && down && "back".equals(k)) finish(); });  // the page has not loaded: back still leaves
        return true;
    }

    @Override public boolean dispatchTouchEvent(android.view.MotionEvent e) { touched = true; return super.dispatchTouchEvent(e); }

    /** Some cheap boxes say they are a tablet. Arrows from a remote, with no touch before them, give them away: ask once. */
    private void askTv(android.view.KeyEvent e) {
        int c = e.getKeyCode();
        if (touched || tvAsked || c < android.view.KeyEvent.KEYCODE_DPAD_UP || c > android.view.KeyEvent.KEYCODE_DPAD_CENTER) return;
        android.view.InputDevice d = e.getDevice();
        if (d != null && d.getKeyboardType() == android.view.InputDevice.KEYBOARD_TYPE_ALPHABETIC && !d.isVirtual() && getResources().getConfiguration().keyboard == Configuration.KEYBOARD_QWERTY) return;
        SharedPreferences sp = getSharedPreferences("tv", MODE_PRIVATE);
        tvAsked = true;
        if (sp.contains("mode")) return;
        new AlertDialog.Builder(this).setTitle("משתמשים בשלט?").setMessage("יש למרכז המדיה מסך שמתאים לטלוויזיה ולשלט.")
            .setPositiveButton("מעבר למסך הטלוויזיה", (a, w) -> switchTv(true))
            .setNegativeButton("להישאר כאן", (a, w) -> sp.edit().putInt("mode", 0).apply()).show();
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override public void onBackPressed() {
        if (fullView != null) { exitFull(); return; }
        if (!tv && web.canGoBack()) { web.goBack(); return; }
        super.onBackPressed();
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FILES && req != REQ_TREE) return;
        ValueCallback<Uri[]> cb = fileCb; fileCb = null;
        if (cb == null) return;
        if (res != RESULT_OK || data == null) { cb.onReceiveValue(null); return; }
        if (req == REQ_FILES) {
            List<Uri> out = new ArrayList<>();
            if (data.getClipData() != null) for (int i = 0; i < data.getClipData().getItemCount(); i++) out.add(data.getClipData().getItemAt(i).getUri());
            else if (data.getData() != null) out.add(data.getData());
            cb.onReceiveValue(out.toArray(new Uri[0]));
            return;
        }
        Uri tree = data.getData();
        new Thread(() -> {
            List<Uri> out = new ArrayList<>();
            JSONArray names = new JSONArray();
            try {
                String root = DocumentsContract.getTreeDocumentId(tree);
                listTree(tree, root, "", out, names, 0);
                String rootName = displayName(DocumentsContract.buildDocumentUriUsingTree(tree, root));
                folderInfo = new JSONObject().put("id", root).put("name", rootName == null ? "" : rootName).put("files", names).toString();
            } catch (Exception ignored) {}
            runOnUiThread(() -> {
                if (out.isEmpty()) Toast.makeText(this, "לא נמצאו שירים בתיקייה הזו", Toast.LENGTH_LONG).show();
                cb.onReceiveValue(out.toArray(new Uri[0]));
            });
        }).start();
    }

    /** All songs, videos and lyric files in a picked folder (and its sub-folders, a few levels deep). */
    private void listTree(Uri tree, String docId, String dir, List<Uri> out, JSONArray names, int depth) {
        if (depth > 4 || out.size() > 2000) return;
        Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        try (Cursor c = getContentResolver().query(kids, new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext()) {
                String id = c.getString(0), mime = c.getString(1), name = c.getString(2);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) { listTree(tree, id, dir.isEmpty() ? name : dir + "/" + name, out, names, depth + 1); continue; }
                String n = name == null ? "" : name.toLowerCase(java.util.Locale.ROOT);
                if ((mime != null && (mime.startsWith("audio/") || mime.startsWith("video/"))) || n.matches(".*\\.(mp3|m4a|aac|flac|wav|ogg|opus|mp4|mkv|webm|mov|lrc|srt|vtt)$")) {
                    names.put(new JSONObject().put("n", name == null ? "" : name).put("d", dir));
                    out.add(DocumentsContract.buildDocumentUriUsingTree(tree, id));
                }
            }
        } catch (Exception ignored) {}
    }

    @Override public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req == 78 && bt != null) { org.json.JSONObject o = bt.state(); try { o.put("type", "perm"); } catch (Exception ignored) {} String js = "window.dispatchEvent(new CustomEvent('appbt',{detail:" + o + "}))"; web.evaluateJavascript(js, null); }
    }

    private void wakeCmd(String act, String json) {
        Intent i = new Intent(this, Waker.Service.class);
        if (act != null) i.setAction(act);
        if (json != null) i.putExtra("alarm", json);
        try { if (act == null && Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i); } catch (Exception ignored) {}
    }

    /** Once per install: let the alarm run while the phone sleeps (battery), and show over the lock screen (Android 14). */
    private void askAlarmPerms() {
        runOnUiThread(() -> {
            SharedPreferences sp = getSharedPreferences("wake", MODE_PRIVATE);
            try {
                android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
                if (!pm.isIgnoringBatteryOptimizations(getPackageName()) && !sp.getBoolean("askedBattery", false)) {
                    sp.edit().putBoolean("askedBattery", true).apply();
                    startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
                    return;
                }
            } catch (Throwable ignored) {}
            try {
                if (Build.VERSION.SDK_INT >= 34 && !getSystemService(android.app.NotificationManager.class).canUseFullScreenIntent() && !sp.getBoolean("askedFull", false)) {
                    sp.edit().putBoolean("askedFull", true).apply();
                    startActivity(new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", Uri.parse("package:" + getPackageName())));
                }
            } catch (Throwable ignored) {}
        });
    }

    private void askNotify() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
            runOnUiThread(() -> requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 77));
    }
}
