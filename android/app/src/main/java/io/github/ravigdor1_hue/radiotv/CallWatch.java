package io.github.ravigdor1_hue.radiotv;

import android.content.Context;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.util.function.Consumer;

/**
 * Knows when the phone is in a call: ringing, dialling or talking, also in WhatsApp and the like.
 * It only looks at the phone's sound mode, so it needs no permission and learns nothing about the call itself.
 */
class CallWatch {
    /** The sound mode is "normal" for a moment between ringing and answering: only this long without a call is its end. */
    private static final long END_MS = 1500, POLL_MS = 1000;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final AudioManager am;
    private final Context c;
    private final Consumer<Boolean> cb;
    private AudioManager.OnModeChangedListener l;
    boolean on = false;
    private final Runnable end = () -> { if (on && !busy()) { on = false; tell(); } };
    private final Runnable poll = new Runnable() { @Override public void run() { check(); h.postDelayed(this, POLL_MS); } };

    CallWatch(Context c, Consumer<Boolean> cb) {
        this.c = c.getApplicationContext();
        am = (AudioManager) c.getApplicationContext().getSystemService(Context.AUDIO_SERVICE);
        this.cb = cb;
        on = busy();  // already in a call when we start: not a new one
        if (Build.VERSION.SDK_INT >= 31) try { l = m -> check(); am.addOnModeChangedListener(h::post, l); } catch (Throwable e) { l = null; }
        if (l == null) h.postDelayed(poll, POLL_MS);
    }
    private boolean busy() { try { return am.getMode() > AudioManager.MODE_NORMAL; } catch (Throwable e) { return false; } }
    private void tell() { BgPlay.log(c, on ? "📞 שיחה התחילה (" + am.getMode() + ")" : "📞 השיחה נגמרה");
         try { cb.accept(on); } catch (Throwable ignored) {} }
    /** Also called when the app comes back to the screen, in case the phone had frozen it when the call ended. */
    void check() {
        if (busy()) { h.removeCallbacks(end); if (!on) { on = true; tell(); } }
        else if (on) { h.removeCallbacks(end); h.postDelayed(end, END_MS); }
    }
    void close() {
        h.removeCallbacksAndMessages(null);
        if (Build.VERSION.SDK_INT >= 31 && l != null) try { am.removeOnModeChangedListener(l); } catch (Throwable ignored) {}
        l = null;
    }
}
