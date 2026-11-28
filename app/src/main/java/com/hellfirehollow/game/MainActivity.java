package com.hellfirehollow.game;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private WebView web;

    // ---------- in-app updates ----------
    // The newest build is published on GitHub Releases. version.json says its build number;
    // if it is higher than this app's, the game shows UPDATE on the title screen.
    private static final String REL = "https://github.com/wessage/hellfire-hollow/releases/latest/download/";
    private volatile boolean installing = false;

    private int myBuild() {
        try {
            if (Build.VERSION.SDK_INT >= 28) return (int) getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode();
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) { return 0; }
    }

    private void push(final String json) {
        runOnUiThread(new Runnable() { @Override public void run() {
            if (web != null) web.evaluateJavascript("(function(d){if(window.__hhUpdPush)window.__hhUpdPush(d);else window.__hhUpdQ=d})(" + json + ")", null);
        }});
    }

    private HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        c.setRequestProperty("User-Agent", "HellfireHollow-Android");
        // GitHub sends release files through a redirect to another host; follow it by hand if needed.
        for (int i = 0; i < 5; i++) {
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                c = (HttpURLConnection) new URL(new URL(url), loc).openConnection();
                c.setConnectTimeout(10000); c.setReadTimeout(20000);
                c.setRequestProperty("User-Agent", "HellfireHollow-Android");
            } else break;
        }
        return c;
    }

    private void checkUpdate() {
        new Thread(new Runnable() { @Override public void run() {
            int mine = myBuild();
            try {
                HttpURLConnection c = open(REL + "version.json?t=" + System.currentTimeMillis());
                if (c.getResponseCode() != 200) throw new Exception("http " + c.getResponseCode());
                InputStream in = c.getInputStream();
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] b = new byte[8192]; int n;
                while ((n = in.read(b)) > 0) bo.write(b, 0, n);
                in.close();
                JSONObject j = new JSONObject(bo.toString("UTF-8"));
                int nb = j.optInt("build", 0);
                String notes = j.optString("notes", "");
                push("{avail:" + (nb > mine ? 1 : 0) + ",build:" + nb + ",cur:" + mine + ",notes:" + JSONObject.quote(notes) + "}");
            } catch (Exception e) {
                push("{avail:0,cur:" + mine + ",checkErr:1}");
            }
        }}).start();
    }

    private void installUpdate() {
        if (installing) return;
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            push("{stage:'perm'}");
            try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { }
            return;
        }
        installing = true;
        new Thread(new Runnable() { @Override public void run() {
            PackageInstaller.Session ss = null;
            try {
                push("{stage:'dl',p:0}");
                PackageInstaller pi = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp.setAppPackageName(getPackageName());
                int id = pi.createSession(sp);
                ss = pi.openSession(id);
                HttpURLConnection c = open(REL + "Hellfire-Hollow.apk?t=" + System.currentTimeMillis());
                if (c.getResponseCode() != 200) throw new Exception("download failed (" + c.getResponseCode() + ")");
                long len = c.getContentLength();
                InputStream in = c.getInputStream();
                OutputStream out = ss.openWrite("update.apk", 0, len > 0 ? len : -1);
                byte[] b = new byte[65536]; int n; long got = 0; int lastPct = -1;
                while ((n = in.read(b)) > 0) {
                    out.write(b, 0, n); got += n;
                    if (len > 0) { int pct = (int) (got * 100 / len); if (pct != lastPct && pct % 2 == 0) { lastPct = pct; push("{stage:'dl',p:" + (pct / 100.0) + "}"); } }
                }
                ss.fsync(out); out.close(); in.close();
                Intent it = new Intent(MainActivity.this, MainActivity.class).setAction("HH_INSTALL").addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
                int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                PendingIntent p = PendingIntent.getActivity(MainActivity.this, id, it, fl);
                ss.commit(p.getIntentSender());
                ss.close(); ss = null;
                push("{stage:'confirm',p:1}");
            } catch (Exception e) {
                if (ss != null) try { ss.abandon(); } catch (Exception x) { }
                push("{stage:'err',msg:" + JSONObject.quote("Update failed: " + e.getMessage()) + "}");
            }
            installing = false;
        }}).start();
    }

    // Android hands the install result back here; it asks the player to confirm the install.
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i == null || !"HH_INSTALL".equals(i.getAction())) return;
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -999);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) { confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); try { startActivity(confirm); } catch (Exception e) { } }
        } else if (st != PackageInstaller.STATUS_SUCCESS) {
            String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            push("{stage:'err',msg:" + JSONObject.quote("Install cancelled or failed" + (m != null ? ": " + m : "")) + "}");
        }
    }

    // What the game can call: HHAndroid.build(), HHAndroid.check(), HHAndroid.install()
    public class Bridge {
        @JavascriptInterface public int build() { return myBuild(); }
        @JavascriptInterface public void check() { checkUpdate(); }
        @JavascriptInterface public void install() { runOnUiThread(new Runnable() { @Override public void run() { installUpdate(); } }); }
    }

    // Watchdog: the game bumps window.__hhBeat on every frame. If it stops moving for ~15 s while
    // the app is in front (or the page stops answering), the game is reloaded instead of staying frozen.
    private final Handler beatH = new Handler(Looper.getMainLooper());
    private boolean resumed = false, waiting = false;
    private long lastBeat = -1;
    private int stale = 0;
    private final Runnable beatCheck = new Runnable() {
        @Override public void run() {
            if (resumed && web != null) {
                if (waiting) {
                    stale++;
                } else {
                    waiting = true;
                    web.evaluateJavascript("(function(){return window.__hhBeat||0})()", new ValueCallback<String>() {
                        @Override public void onReceiveValue(String v) {
                            waiting = false;
                            long b = -1;
                            try { b = Long.parseLong(v.trim()); } catch (Exception e) { }
                            if (b >= 0 && b == lastBeat) stale++; else stale = 0;
                            if (b >= 0) lastBeat = b;
                        }
                    });
                }
                if (stale >= 5) { stale = 0; lastBeat = -1; waiting = false; buildWeb(); }
            }
            beatH.postDelayed(this, 3000);
        }
    };

    // Asks the game which screen it is on ("title", "play", "pause", ...).
    private static final String JS_STATE =
        "(function(){try{return String(state)}catch(e){return 'x'}})()";
    // Presses the game's pause key (the same as Esc on a keyboard).
    private static final String JS_PAUSE = "try{pr.Escape=1}catch(e){}";

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        buildWeb();
        immersive();
    }

    // Builds the WebView that runs the game. Called again if Android ever kills the web
    // process (low memory), so the game restarts instead of freezing on a dark screen.
    private void buildWeb() {
        final WebView old = web;
        WebView w = new WebView(this);
        w.setBackgroundColor(0xFF000000);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != web) return true;
                runOnUiThread(new Runnable() {
                    @Override public void run() { buildWeb(); }
                });
                return true;
            }
        });
        w.setWebChromeClient(new WebChromeClient());
        w.setLongClickable(false);
        w.setHapticFeedbackEnabled(false);
        w.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View v) { return true; }
        });
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        w.addJavascriptInterface(new Bridge(), "HHAndroid");
        web = w;
        lastBeat = -1; stale = 0; waiting = false;
        setContentView(w);
        w.setFocusable(true);
        w.setFocusableInTouchMode(true);
        w.requestFocus();
        w.loadUrl("file:///android_asset/index.html");
        if (old != null) {
            try { old.loadUrl("about:blank"); old.destroy(); } catch (Exception e) { }
        }
        immersive();
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
            View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override protected void onPause() {
        super.onPause();
        resumed = false;
        beatH.removeCallbacks(beatCheck);
        if (web != null) web.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        stale = 0; lastBeat = -1; waiting = false;
        beatH.removeCallbacks(beatCheck);
        beatH.postDelayed(beatCheck, 6000);
        if (web != null) {
            web.onResume();
            // lets the game restart its clock and un-suspend its sound after being in the background
            web.evaluateJavascript("try{window.__hhResume&&window.__hhResume()}catch(e){}", null);
        }
        immersive();
    }

    // Back (button or swipe): pause or resume while playing, leave only from the title screen.
    // A stray edge swipe next to the on-screen stick can never close the game mid-fight.
    private void handleBack() {
        if (web == null) return;
        web.evaluateJavascript(JS_STATE, new ValueCallback<String>() {
            @Override public void onReceiveValue(String value) {
                if (web == null) return;
                String st = value == null ? "" : value.replace("\"", "");
                if (st.equals("play") || st.equals("pause")) {
                    web.evaluateJavascript(JS_PAUSE, null);
                } else if (st.equals("title") || st.equals("x") || st.equals("null") || st.length() == 0) {
                    finish();
                }
            }
        });
    }

    @Override public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            handleBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override public void onBackPressed() {
        handleBack();
    }

    @Override protected void onDestroy() {
        beatH.removeCallbacks(beatCheck);
        if (web != null) { web.loadUrl("about:blank"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
