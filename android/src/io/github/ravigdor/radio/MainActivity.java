package io.github.ravigdor.radio;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    static final String HOME = "https://ravigdor1-hue.github.io/radio/";
    static MainActivity current;
    WebView web;

    static final String HOOK_JS =
        "(function(){if(window.__radioHook)return;window.__radioHook=1;var tm;" +
        "function playing(){var a=document.querySelectorAll('audio,video');" +
        "for(var i=0;i<a.length;i++){if(!a[i].paused&&!a[i].ended)return true}return false}" +
        "function send(p){var t=(document.getElementById('title')||{}).textContent||'';" +
        "try{RadioApp.state(p,t)}catch(e){}}" +
        "function st(){clearTimeout(tm);if(playing())send(true);" +
        "else tm=setTimeout(function(){if(!playing())send(false)},8000)}" +
        "['play','playing','pause','ended','emptied'].forEach(function(e){document.addEventListener(e,st,true)});" +
        "var ib=document.getElementById('inst');if(ib)ib.style.display='none';})();";

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = this;
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#0d2530"));
        w.setNavigationBarColor(Color.parseColor("#0d2530"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0d2530"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.addJavascriptInterface(new Bridge(), "RadioApp");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (u.toString().startsWith(HOME)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
            @Override
            public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript(HOOK_JS, null);
            }
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) {
                    v.loadDataWithBaseURL(null,
                        "<html dir='rtl'><body style='background:#0d2530;color:#fff;font-family:sans-serif;text-align:center;padding-top:40vh'>" +
                        "<p style='font-size:20px'>אין חיבור לאינטרנט</p>" +
                        "<button style='font-size:18px;padding:10px 24px;border-radius:24px;border:0' onclick=\"location.href='" + HOME + "'\">נסו שוב</button>" +
                        "</body></html>", "text/html", "utf-8", null);
                }
            }
        });

        if (b != null) web.restoreState(b);
        if (b == null || web.getUrl() == null) web.loadUrl(HOME);

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }

    class Bridge {
        @JavascriptInterface
        public void state(final boolean playing, final String title) {
            runOnUiThread(new Runnable() { public void run() {
                if (playing) PlaybackService.start(MainActivity.this, title);
                else PlaybackService.stop(MainActivity.this);
            }});
        }
    }

    void pauseAll() {
        if (web != null) web.evaluateJavascript(
            "document.querySelectorAll('audio,video').forEach(function(a){a.pause()})", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else moveTaskToBack(true); // keep the radio playing in the background
    }

    @Override
    protected void onDestroy() {
        if (current == this) current = null;
        PlaybackService.stop(this);
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
