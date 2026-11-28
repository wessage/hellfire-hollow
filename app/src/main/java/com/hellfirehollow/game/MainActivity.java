package com.hellfirehollow.game;

import android.app.Activity;
import android.os.Bundle;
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
