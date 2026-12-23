package io.github.ravigdor1_hue.radiotv;

import android.content.Context;
import android.util.AtomicFile;
import android.util.Base64;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** The player's songs and song list as private files of the app. Unlike the WebView's storage,
 *  Android never clears these by itself: they go only when the user deletes a song, clears the app's data or uninstalls. */
class Songs {
    /** Free space always left for the phone. */
    private static final long SPARE = 150L << 20;
    private final File dir;
    private final AtomicFile lib;

    Songs(Context c) {
        dir = new File(c.getNoBackupFilesDir(), "songs");  // songs are too big for Android's cloud backup
        dir.mkdirs();
        lib = new AtomicFile(new File(c.getFilesDir(), "player-library.json"));
        File[] l = dir.listFiles((d, n) -> n.endsWith(".part"));  // copies cut off when the app was closed
        if (l != null) for (File f : l) f.delete();
    }

    private File file(String id, String ext) throws IOException {
        if (id == null || !id.matches("[A-Za-z0-9_]{1,64}")) throw new IOException("bad id");
        return new File(dir, id + ext);
    }

    synchronized boolean start(String id, long size) {
        try {
            File p = file(id, ".part");
            p.delete();
            return size > 0 && dir.getUsableSpace() > size + SPARE && p.createNewFile();
        } catch (Exception e) { return false; }
    }

    synchronized boolean put(String id, String b64) {
        try {
            File p = file(id, ".part");
            if (!p.exists()) return false;
            try (FileOutputStream o = new FileOutputStream(p, true)) { o.write(Base64.decode(b64, Base64.DEFAULT)); }
            return true;
        } catch (Exception e) { drop(id); return false; }
    }

    synchronized boolean done(String id, String type, long size) {
        try {
            File p = file(id, ".part");
            if (p.length() != size) { p.delete(); return false; }
            try (FileOutputStream o = new FileOutputStream(p, true)) { o.getFD().sync(); }
            try (FileOutputStream o = new FileOutputStream(file(id, ".type"))) { o.write((type == null ? "" : type).getBytes(StandardCharsets.UTF_8)); }
            return p.renameTo(file(id, ".song"));
        } catch (Exception e) { drop(id); return false; }
    }

    private void drop(String id) { try { file(id, ".part").delete(); } catch (Exception ignored) {} }

    /** Size in bytes, -1 when there is no such song. */
    long size(String id) {
        try { File f = file(id, ".song"); return f.isFile() ? f.length() : -1; } catch (Exception e) { return -1; }
    }

    synchronized void del(String id) {
        for (String x : new String[]{".song", ".type", ".part"}) try { file(id, x).delete(); } catch (Exception ignored) {}
    }

    InputStream open(String id) throws IOException { return new FileInputStream(file(id, ".song")); }

    String type(String id) {
        try (InputStream in = new FileInputStream(file(id, ".type"))) {
            byte[] b = new byte[100];
            int n = in.read(b);
            String t = n > 0 ? new String(b, 0, n, StandardCharsets.UTF_8) : "";
            if (t.matches("[\\w.+-]+/[\\w.+-]+")) return t;
        } catch (Exception ignored) {}
        return "application/octet-stream";
    }

    synchronized boolean libSet(String json) {
        if (json == null) return false;
        FileOutputStream o = null;
        try { o = lib.startWrite(); o.write(json.getBytes(StandardCharsets.UTF_8)); lib.finishWrite(o); return true; }
        catch (Exception e) { if (o != null) lib.failWrite(o); return false; }
    }

    synchronized String libGet() {
        try { return new String(lib.readFully(), StandardCharsets.UTF_8); } catch (Exception e) { return ""; }
    }
}
