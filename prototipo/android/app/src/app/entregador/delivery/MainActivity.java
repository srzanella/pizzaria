package app.entregador.delivery;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;

/**
 * Tela do app: a página /motoboy do servidor da empresa dentro de um WebView, mais a ponte "EntregadorNativo"
 * que liga e desliga o serviço de localização em primeiro plano (RastreioService).
 * Um app só para todas as empresas: o endereço da empresa vem do pareamento (QR Code da gestão, lido pela tela de
 * início com a câmera, ou digitado) e fica guardado até "Trocar de empresa".
 * Links para outros endereços (Maps, Waze, WhatsApp, telefone) abrem fora do app.
 */
public class MainActivity extends Activity {
    static final String PREFS = "entregador";
    private static final int PEDIDO_PERMISSAO = 7, PEDIDO_CAMERA = 8;
    // a tela de início (assets/) é servida num endereço https falso, interceptado aqui: só assim a página é um
    // "contexto seguro" de verdade e o WebView libera a câmera (getUserMedia) para ler o QR Code
    private static final String ASSETS = "appassets.androidplatform.net";
    private static final String INICIO = "https://" + ASSETS + "/inicio.html";

    private WebView web;
    private SharedPreferences prefs;
    private boolean querIniciar = false;
    private PermissionRequest pedidoCamera = null;

    @Override
    protected void onCreate(Bundle salvo) {
        super.onCreate(salvo);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(0xFF07170D);
        web = new WebView(this);
        web.setBackgroundColor(0xFF07170D);
        raiz.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(raiz);
        getWindow().setStatusBarColor(0xFF07170D);
        getWindow().setNavigationBarColor(0xFF07170D);
        // conteúdo fora das barras do sistema (inclusive com o Android desenhando de ponta a ponta)
        raiz.setOnApplyWindowInsetsListener((v, ins) -> {
            v.setPadding(ins.getSystemWindowInsetLeft(), ins.getSystemWindowInsetTop(), ins.getSystemWindowInsetRight(), ins.getSystemWindowInsetBottom());
            return ins;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " AppEntregador/" + versao());
        CookieManager.getInstance().setAcceptCookie(true);
        Ponte ponte = new Ponte();
        web.addJavascriptInterface(ponte, "EntregadorNativo");
        // nome antigo: a página /motoboy de servidores ainda não atualizados procura por ele
        web.addJavascriptInterface(ponte, "PereiraNativo");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest pedido) {
                runOnUiThread(() -> pedeCamera(pedido));
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return abreFora(r.getUrl());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return ASSETS.equals(r.getUrl().getHost()) ? arquivoLocal(r.getUrl().getPath()) : null;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && !ASSETS.equals(r.getUrl().getHost())) mostraErro(String.valueOf(e.getDescription()));
            }
        });
        RastreioService.ouvinte = this::avisaPagina;
        carrega();
    }

    private String versao() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "1"; }
    }

    private void carrega() {
        String srv = prefs.getString("servidor", "");
        if (srv.isEmpty()) web.loadUrl(INICIO);
        else web.loadUrl(srv + "/motoboy");
    }

    private void mostraErro(String desc) {
        web.loadUrl(INICIO + "#erro=" + Uri.encode(desc));
    }

    /** Arquivos da tela de início (assets/), no endereço https falso. */
    private WebResourceResponse arquivoLocal(String caminho) {
        String nome = caminho == null ? "" : caminho.replaceAll("^/+", "");
        HashMap<String, String> cab = new HashMap<>();
        cab.put("Cache-Control", "no-store");
        if (nome.isEmpty() || nome.contains("..")) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", cab, null);
        String tipo = nome.endsWith(".html") ? "text/html" : nome.endsWith(".js") ? "text/javascript" : nome.endsWith(".css") ? "text/css" : nome.endsWith(".svg") ? "image/svg+xml" : "text/plain";
        try {
            InputStream in = getAssets().open(nome);
            return new WebResourceResponse(tipo, "utf-8", 200, "OK", cab, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", cab, null);
        }
    }

    /* ---------------- câmera (QR Code do pareamento) ---------------- */
    /** A câmera só é liberada para a tela de início do próprio app, nunca para a página de uma empresa. */
    private void pedeCamera(PermissionRequest pedido) {
        boolean video = false;
        for (String r : pedido.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
        if (!video || !ASSETS.equals(pedido.getOrigin().getHost())) { pedido.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            pedido.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
            return;
        }
        if (pedidoCamera != null) pedidoCamera.deny();
        pedidoCamera = pedido;
        requestPermissions(new String[] { Manifest.permission.CAMERA }, PEDIDO_CAMERA);
    }

    /** Endereço da empresa: o mesmo host continua no app; o resto vai para o app certo do celular. */
    private boolean abreFora(Uri u) {
        String esquema = u.getScheme() == null ? "" : u.getScheme();
        if (esquema.equals("file")) return false;
        if (esquema.equals("https") && ASSETS.equals(u.getHost())) return false;
        if (esquema.equals("http") || esquema.equals("https")) {
            Uri srv = Uri.parse(prefs.getString("servidor", "http://x"));
            if (u.getHost() != null && u.getHost().equalsIgnoreCase(srv.getHost()) && u.getPort() == srv.getPort()) return false;
        }
        try {
            Intent i = esquema.equals("intent") ? Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, u);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            if (u.toString().contains("waze")) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.waze"))); } catch (Exception ignorado) { /* sem loja */ }
            }
        } catch (Exception ignorado) { /* link inválido */ }
        return true;
    }

    static String limpaServidor(String url) {
        String u = url == null ? "" : url.trim();
        if (u.isEmpty()) return "";
        if (!u.matches("(?i)^https?://.*")) u = "http://" + u;
        u = u.replaceAll("/+$", "");
        if (u.toLowerCase().endsWith("/motoboy")) u = u.substring(0, u.length() - 8);
        return u.replaceAll("/+$", "");
    }

    /* ---------------- jornada: permissões e serviço ---------------- */
    private void iniciaComPermissao() {
        ArrayList<String> faltam = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            faltam.add(Manifest.permission.ACCESS_FINE_LOCATION);
            faltam.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            faltam.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!faltam.isEmpty()) {
            querIniciar = true;
            requestPermissions(faltam.toArray(new String[0]), PEDIDO_PERMISSAO);
            return;
        }
        comeca();
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] permissoes, int[] resultados) {
        if (codigo == PEDIDO_CAMERA) {
            PermissionRequest p = pedidoCamera;
            pedidoCamera = null;
            if (p == null) return;
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) p.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
            else p.deny();
            return;
        }
        if (codigo != PEDIDO_PERMISSAO || !querIniciar) return;
        querIniciar = false;
        boolean fina = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean grossa = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!fina && !grossa) {
            avisaPagina("permissao", json("ok", false, "msg", "Sem permissão de localização a loja não acompanha a entrega. Libere em Configurações > Apps > Entregador > Permissões > Localização."));
            return;
        }
        if (!fina) avisaPagina("aviso", json("msg", "Ative a \"localização precisa\" para o cliente ver a moto no lugar certo."));
        comeca();
    }

    private void comeca() {
        String srv = prefs.getString("servidor", ""), tok = prefs.getString("token", "");
        if (srv.isEmpty() || tok.isEmpty()) {
            avisaPagina("permissao", json("ok", false, "msg", "Este celular precisa ser pareado de novo."));
            return;
        }
        RastreioService.iniciar(this, srv, tok);
        if (!isentoBateria() && !prefs.getBoolean("pediuIsencao", false)) {
            prefs.edit().putBoolean("pediuIsencao", true).apply();
            pedeIsencao();
        }
    }

    private boolean isentoBateria() {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
    }

    private void pedeIsencao() {
        try {
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            try { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } catch (Exception ignorado) { /* sem tela */ }
        }
    }

    /* ---------------- conversa com a página ---------------- */
    private static JSONObject json(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); } catch (Exception ignorado) { /* nunca */ }
        return o;
    }

    void avisaPagina(String evento, JSONObject dados) {
        final String js = "window.__nativo&&window.__nativo(" + JSONObject.quote(evento) + "," + (dados == null ? "null" : dados.toString()) + ")";
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    private class Ponte {
        @JavascriptInterface public String versao() { return MainActivity.this.versao(); }
        @JavascriptInterface public String aparelho() { return (Build.MANUFACTURER + " " + Build.MODEL).trim() + " · Android " + Build.VERSION.RELEASE; }
        @JavascriptInterface public String servidor() { return prefs.getString("servidor", ""); }
        @JavascriptInterface public String servidorPadrao() { String s = getString(R.string.servidor_padrao); return s.startsWith("%%") ? "" : s; }
        @JavascriptInterface public void definirServidor(String url) { definirEmpresa(url, ""); }
        /**
         * Guarda o endereço da empresa (lido do QR Code ou digitado) e abre a página /motoboy dela; com o código,
         * a página já faz o pareamento sozinha (#parear=, que não vai para o servidor no endereço).
         */
        @JavascriptInterface public boolean definirEmpresa(String url, String codigo) {
            String u = limpaServidor(url);
            if (u.isEmpty() || !u.matches("(?i)^https?://[^\\s/?#@]+$")) return false;
            if (!u.equals(prefs.getString("servidor", ""))) {
                RastreioService.parar(MainActivity.this);
                prefs.edit().putString("servidor", u).putString("token", "").apply();
            }
            String cod = codigo == null ? "" : codigo.replaceAll("\\D", "");
            runOnUiThread(() -> { if (cod.length() == 6) web.loadUrl(u + "/motoboy#parear=" + cod); else carrega(); });
            return true;
        }
        /** Trocar de empresa: para a jornada, esquece o endereço e o token e volta para a tela de início. */
        @JavascriptInterface public void trocarEmpresa() {
            runOnUiThread(() -> {
                RastreioService.parar(MainActivity.this);
                prefs.edit().putString("servidor", "").putString("token", "").apply();
                web.clearHistory();
                web.loadUrl(INICIO + "#trocar");
            });
        }
        // nome antigo (página /motoboy de servidores ainda não atualizados)
        @JavascriptInterface public void trocarServidor() { trocarEmpresa(); }
        /** Tela de erro: tenta abrir de novo a empresa guardada. */
        @JavascriptInterface public void tentarDeNovo() { runOnUiThread(MainActivity.this::carrega); }
        @JavascriptInterface public void guardarToken(String t) { prefs.edit().putString("token", t == null ? "" : t).apply(); }
        @JavascriptInterface public void iniciarJornada() { runOnUiThread(MainActivity.this::iniciaComPermissao); }
        @JavascriptInterface public void encerrarJornada() { runOnUiThread(() -> RastreioService.parar(MainActivity.this)); }
        @JavascriptInterface public String estado() { return RastreioService.estado(MainActivity.this).toString(); }
        @JavascriptInterface public void pedirIsencaoBateria() { runOnUiThread(MainActivity.this::pedeIsencao); }
        @JavascriptInterface public void abrirExterno(String url) { runOnUiThread(() -> abreFora(Uri.parse(url))); }
    }

    @Override
    protected void onResume() {
        super.onResume();
        avisaPagina("retomou", null);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else moveTaskToBack(true); // não fecha: a jornada continua
    }

    @Override
    protected void onDestroy() {
        if (RastreioService.ouvinte != null) RastreioService.ouvinte = null;
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
