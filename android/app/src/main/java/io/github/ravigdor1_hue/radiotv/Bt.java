package io.github.ravigdor1_hue.radiotv;

import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import java.lang.reflect.Method;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The app's own Bluetooth speaker: the user picks one paired speaker, the app can connect to it,
 * and while it is the sound output the media volume jumps to the speaker's own saved level
 * (and goes back to the phone's level when it disconnects). Volume keys pressed while it is
 * connected are remembered as the speaker's level.
 */
public class Bt {
    public interface Out { void send(JSONObject o); }
    private final Activity a;
    private final AudioManager am;
    private final SharedPreferences p;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Out out;
    private boolean on = false, applying = false;
    private int phoneVol = -1;

    public Bt(Activity a, Out out) {
        this.a = a; this.out = out;
        am = (AudioManager) a.getSystemService(Context.AUDIO_SERVICE);
        p = a.getSharedPreferences("bt", Context.MODE_PRIVATE);
        am.registerAudioDeviceCallback(new AudioDeviceCallback() {
            @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { check(); }
            @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { check(); }
        }, h);
        a.getContentResolver().registerContentObserver(Settings.System.CONTENT_URI, true, new ContentObserver(h) {
            @Override public void onChange(boolean self) {
                if (!on || applying) return;
                p.edit().putInt("vol", pct()).apply();
                send();
            }
        });
        h.postDelayed(this::check, 500);
    }

    private boolean hasPerm() {
        return Build.VERSION.SDK_INT < 31 || a.checkSelfPermission("android.permission.BLUETOOTH_CONNECT") == PackageManager.PERMISSION_GRANTED;
    }
    public void askPerm() {
        if (!hasPerm()) a.runOnUiThread(() -> a.requestPermissions(new String[]{"android.permission.BLUETOOTH_CONNECT"}, 78));
    }

    private int pct() {
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        return max > 0 ? Math.round(am.getStreamVolume(AudioManager.STREAM_MUSIC) * 100f / max) : 0;
    }
    private void setPct(int v) {
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        applying = true;
        try { am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(0, Math.min(max, Math.round(v * max / 100f))), 0); } catch (Exception ignored) {}
        h.postDelayed(() -> applying = false, 400);
    }

    /** Is the chosen speaker the current media output? */
    private boolean speakerOn() {
        String addr = p.getString("addr", ""), name = p.getString("name", "");
        if (addr.isEmpty()) return false;
        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            if (d.getType() != AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) continue;
            if (Build.VERSION.SDK_INT >= 28 && addr.equalsIgnoreCase(d.getAddress())) return true;
            CharSequence pn = d.getProductName();
            if (pn != null && pn.toString().equals(name)) return true;
        }
        return false;
    }

    private void check() {
        boolean now = speakerOn();
        if (now == on) { send(); return; }
        on = now;
        if (on) {
            phoneVol = pct();
            int v = p.getInt("vol", -1);
            if (v >= 0) h.postDelayed(() -> { if (on) setPct(v); send(); }, 700);
        } else if (phoneVol >= 0) {
            // back on the phone: Android already restores the phone's own level, nothing to force
            phoneVol = -1;
        }
        send();
    }

    public JSONObject state() {
        JSONObject o = new JSONObject();
        try {
            o.put("type", "state");
            o.put("addr", p.getString("addr", ""));
            o.put("name", p.getString("name", ""));
            o.put("connected", on);
            o.put("vol", p.getInt("vol", -1));
            o.put("now", pct());
            o.put("perm", hasPerm());
        } catch (Exception ignored) {}
        return o;
    }
    private void send() { out.send(state()); }

    /** Paired audio devices: [{addr,name}] (asks for the Bluetooth permission if needed). */
    public String list() {
        JSONArray arr = new JSONArray();
        if (!hasPerm()) { askPerm(); return "perm"; }
        try {
            BluetoothAdapter ad = ((BluetoothManager) a.getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter();
            if (ad == null) return "none";
            if (!ad.isEnabled()) return "off";
            for (BluetoothDevice d : ad.getBondedDevices()) {
                BluetoothClass c = d.getBluetoothClass();
                boolean audio = c == null || c.getMajorDeviceClass() == BluetoothClass.Device.Major.AUDIO_VIDEO
                        || c.hasService(BluetoothClass.Service.AUDIO) || c.hasService(BluetoothClass.Service.RENDER);
                if (!audio) continue;
                JSONObject o = new JSONObject();
                o.put("addr", d.getAddress());
                o.put("name", d.getName() == null ? d.getAddress() : d.getName());
                arr.put(o);
            }
        } catch (Exception e) { return "err"; }
        return arr.toString();
    }

    public void pick(String addr, String name) {
        p.edit().putString("addr", addr).putString("name", name).apply();
        on = false; check();
    }
    public void forget() { p.edit().clear().apply(); on = false; send(); }

    public void setVol(int v) {
        p.edit().putInt("vol", v).apply();
        if (on) setPct(v);
        send();
    }

    /** Connect to the chosen speaker. Uses the hidden A2DP connect where the phone allows it,
     *  otherwise opens the Bluetooth settings so the user taps the speaker there. */
    public void connect() {
        String addr = p.getString("addr", "");
        if (addr.isEmpty()) return;
        if (!hasPerm()) { askPerm(); return; }
        try {
            BluetoothAdapter ad = ((BluetoothManager) a.getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter();
            if (ad == null) { settings(); return; }
            if (!ad.isEnabled()) {
                try { a.startActivity(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE)); } catch (Exception e) { settings(); }
                return;
            }
            BluetoothDevice dev = ad.getRemoteDevice(addr);
            boolean ok = ad.getProfileProxy(a, new BluetoothProfile.ServiceListener() {
                @Override public void onServiceConnected(int profile, BluetoothProfile proxy) {
                    boolean done = false;
                    try {
                        Method m = proxy.getClass().getMethod("connect", BluetoothDevice.class);
                        Object r = m.invoke(proxy, dev);
                        done = !(r instanceof Boolean) || (Boolean) r;
                    } catch (Throwable ignored) {}
                    try { ad.closeProfileProxy(BluetoothProfile.A2DP, proxy); } catch (Throwable ignored) {}
                    final boolean d = done;
                    h.postDelayed(() -> { if (!on) { if (!d) settings(); else h.postDelayed(() -> { if (!on) settings(); }, 6000); } }, 2500);
                }
                @Override public void onServiceDisconnected(int profile) {}
            }, BluetoothProfile.A2DP);
            if (!ok) settings();
        } catch (Throwable e) { settings(); }
    }

    private void settings() {
        a.runOnUiThread(() -> {
            JSONObject o = new JSONObject();
            try { o.put("type", "settings"); } catch (Exception ignored) {}
            out.send(o);
            try { a.startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)); } catch (Exception ignored) {}
        });
    }
}
