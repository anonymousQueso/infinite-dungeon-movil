package com.infinitedungeon.roguelike;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.AtomicFile;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;

/** Única pantalla: el juego a pantalla completa, servido desde los archivos de la propia aplicación. */
public final class MainActivity extends Activity {
    /** Dominio reservado por Google para contenido local: da un origen https sin salir a internet. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String INICIO = "https://" + HOST + "/index.html";

    private FrameLayout marco;
    private WebView web;
    private String margenes = "";
    /** Sala a la que lleva el enlace con el que se ha abierto la aplicación. */
    private String sala = "";

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        Window v = getWindow();
        v.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowManager.LayoutParams p = v.getAttributes();
        if (Build.VERSION.SDK_INT >= 30) {
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            v.setDecorFitsSystemWindows(false);
        } else if (Build.VERSION.SDK_INT >= 28) {
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        v.setAttributes(p);

        marco = new FrameLayout(this);
        marco.setBackgroundColor(Color.rgb(7, 5, 11));
        marco.setOnApplyWindowInsetsListener((vista, i) -> { ajustar(i); return i; });
        setContentView(marco);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        if (estado == null) leerEnlace(getIntent());
        abrir();

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::atras);
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void abrir() {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(7, 5, 11));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        // Mantener pulsado sólo sirve para pegar texto en un campo.
        web.setOnLongClickListener(x -> web.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100); // el diseño no depende del tamaño de letra del sistema
        s.setSupportZoom(false);
        web.addJavascriptInterface(new Puente(), "AppNativa");
        web.setWebViewClient(new Cliente());
        marco.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(INICIO);
    }

    /** Ejecuta algo en el juego desde cualquier hilo. */
    private void decir(String js) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); }); }

    /* ----- Enlaces de invitación: infinitedungeon://sala/CODIGO ----- */
    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (leerEnlace(i)) decir("window.Movil&&Movil.pedirSala()");
    }

    private synchronized boolean leerEnlace(Intent i) {
        // Al volver desde «recientes» Android repite el último enlace: esa sala ya se usó.
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        Uri u = i.getData();
        if (u == null || !"infinitedungeon".equals(u.getScheme()) || !"sala".equals(u.getHost())) return false;
        String id = u.getLastPathSegment();
        if (id == null || !id.matches("[A-Za-z0-9_-]{1,80}")) return false;
        sala = id;
        return true;
    }

    private synchronized String gastarSala() { String s = sala; sala = ""; return s; }

    /** Pasa al juego la muesca de la pantalla y deja sitio al teclado cuando se escribe. */
    private void ajustar(WindowInsets i) {
        int iz = 0, ar = 0, de = 0, ab = 0, teclado = 0;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets c = i.getInsets(WindowInsets.Type.displayCutout());
            iz = c.left; ar = c.top; de = c.right; ab = c.bottom;
            teclado = i.getInsets(WindowInsets.Type.ime()).bottom;
        } else if (Build.VERSION.SDK_INT >= 28) {
            DisplayCutout c = i.getDisplayCutout();
            if (c != null) { iz = c.getSafeInsetLeft(); ar = c.getSafeInsetTop(); de = c.getSafeInsetRight(); ab = c.getSafeInsetBottom(); }
        }
        marco.setPadding(0, 0, 0, teclado);
        float d = getResources().getDisplayMetrics().density;
        margenes = String.format(Locale.US, "window.Movil&&Movil.margenes(%.1f,%.1f,%.1f,%.1f)", iz / d, ar / d, de / d, ab / d);
        if (web != null) web.evaluateJavascript(margenes, null);
    }

    private void inmersivo() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean foco) {
        super.onWindowFocusChanged(foco);
        if (foco) inmersivo();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { marco.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }

    /** El juego decide: cerrar la ventana abierta, pausar o, en el menú principal, salir. */
    private void atras() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.Movil?Movil.atras():'salir'", r -> { if ("\"salir\"".equals(r)) moveTaskToBack(true); });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { atras(); }

    /* ----- Archivos del juego ----- */
    private final class Cliente extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest q) {
            if (!HOST.equals(q.getUrl().getHost())) return null;
            String ruta = q.getUrl().getPath();
            ruta = ruta == null || ruta.length() < 2 ? "index.html" : ruta.substring(1);
            try {
                return new WebResourceResponse(tipo(ruta), "utf-8", getAssets().open(ruta));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        }

        private String tipo(String r) {
            if (r.endsWith(".html")) return "text/html";
            if (r.endsWith(".js")) return "text/javascript";
            if (r.endsWith(".css")) return "text/css";
            if (r.endsWith(".png")) return "image/png";
            return "application/octet-stream";
        }

        /** El juego nunca navega a otra página. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest q) { return !HOST.equals(q.getUrl().getHost()); }

        @Override
        public void onPageFinished(WebView w, String url) { if (!margenes.isEmpty()) w.evaluateJavascript(margenes, null); }

        /** Si el sistema mata el proceso web por falta de memoria, se vuelve a abrir con la partida guardada. */
        @Override
        public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) {
            marco.removeView(w); w.destroy();
            if (w == web) { web = null; if (!isFinishing() && !isDestroyed()) abrir(); }
            return true;
        }
    }

    /* ----- Lo que el juego puede pedir al teléfono ----- */
    private final class Puente {
        private final AtomicFile archivo = new AtomicFile(new File(getFilesDir(), "partida.json"));
        private final Vibrator vibrador = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);

        @JavascriptInterface
        public void vibrar(int ms, int fuerza) {
            if (vibrador == null || !vibrador.hasVibrator() || ms < 1) return;
            int f = vibrador.hasAmplitudeControl() ? Math.max(1, Math.min(255, fuerza)) : VibrationEffect.DEFAULT_AMPLITUDE;
            vibrador.vibrate(VibrationEffect.createOneShot(Math.min(ms, 400), f));
        }

        @JavascriptInterface
        public synchronized void guardar(String datos) {
            FileOutputStream f = null;
            try {
                f = archivo.startWrite();
                f.write(datos.getBytes(StandardCharsets.UTF_8));
                archivo.finishWrite(f);
            } catch (IOException e) {
                if (f != null) archivo.failWrite(f);
            }
        }

        @JavascriptInterface
        public synchronized String leer() {
            try { return new String(archivo.readFully(), StandardCharsets.UTF_8); } catch (IOException e) { return ""; }
        }

        @JavascriptInterface
        public String sala() { return gastarSala(); }

        @JavascriptInterface
        public void portapapeles(String s) {
            runOnUiThread(() -> ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Infinite Dungeon", s)));
        }
    }
}