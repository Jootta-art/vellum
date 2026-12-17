package studio.vellum.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Locale;

import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final String HOST = "vellum.local";
    private static final String HOME = "https://" + HOST + "/";
    private static final String OFFLINE = "file:///android_asset/offline.html";
    private static final int REQ_FILE = 1001;
    private static final String TAG = "Vellum";

    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private boolean showingOffline = false;
    private boolean lowRamDevice = false;

    /* ditado por voz (reconhecimento no aparelho, quando disponível) */
    private static final int REQ_AUDIO = 4201;
    private SpeechRecognizer recognizer;
    private String pendingVoiceLang;

    private void callDictation(String method, String textArg) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String arg = "";
            if (textArg != null) {
                try {
                    arg = "(" + JSONObject.quote(textArg) + ")";
                } catch (Exception ignored) {
                    arg = "(\"\")";
                }
            }
            webView.evaluateJavascript(
                    "window.VellumDictation&&window.VellumDictation." + method + arg, null);
        });
    }

    private void destroyRecognizer() {
        if (recognizer != null) {
            try {
                recognizer.destroy();
            } catch (Exception ignored) {
            }
            recognizer = null;
        }
    }

    private void startListeningInternal(String lang) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            pendingVoiceLang = lang;
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_AUDIO);
            callDictation("onPermissionPending", null);
            return;
        }
        destroyRecognizer();
        boolean onDevice = false;
        try {
            if (Build.VERSION.SDK_INT >= 31
                    && SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
                recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
                onDevice = true;
            }
        } catch (Exception ignored) {
            onDevice = false;
        }
        if (!onDevice) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
        }
        recognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle params) { callDictation("onReady", null); }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float rmsdB) { }
            @Override public void onBufferReceived(byte[] buffer) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onError(int error) {
                runOnUiThread(() -> {
                    if (webView != null) {
                        webView.evaluateJavascript(
                                "window.VellumDictation&&window.VellumDictation.onError(" + error + ")", null);
                    }
                });
            }
            @Override public void onResults(Bundle results) {
                ArrayList<String> m = results == null ? null
                        : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                callDictation("onFinal", m == null || m.isEmpty() ? "" : m.get(0));
            }
            @Override public void onPartialResults(Bundle results) {
                ArrayList<String> m = results == null ? null
                        : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (m != null && !m.isEmpty()) callDictation("onPartial", m.get(0));
            }
            @Override public void onEvent(int eventType, Bundle params) { }
        });
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra("android.speech.extra.PREFER_OFFLINE", true);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        try {
            recognizer.startListening(intent);
        } catch (Exception e) {
            webView.evaluateJavascript(
                    "window.VellumDictation&&window.VellumDictation.onError(5)", null);
        }
    }

    private class VoiceBridge {
        /* "ondevice:33" | "online:33" | "none:33" (nível:SDK) */
        @JavascriptInterface
        public String supportInfo() {
            try {
                boolean onDev = Build.VERSION.SDK_INT >= 31
                        && SpeechRecognizer.isOnDeviceRecognitionAvailable(MainActivity.this);
                boolean any = SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
                return (onDev ? "ondevice" : any ? "online" : "none")
                        + ":" + Build.VERSION.SDK_INT;
            } catch (Exception e) {
                return "none:" + Build.VERSION.SDK_INT;
            }
        }

        @JavascriptInterface
        public void startDictation(String lang) {
            String l = lang == null || lang.isEmpty() ? "pt-BR" : lang;
            runOnUiThread(() -> startListeningInternal(l));
        }

        @JavascriptInterface
        public void stopDictation() {
            runOnUiThread(() -> {
                if (recognizer != null) {
                    try {
                        recognizer.stopListening();
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_AUDIO) return;
        boolean granted = grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (granted && pendingVoiceLang != null) {
            String lang = pendingVoiceLang;
            pendingVoiceLang = null;
            startListeningInternal(lang);
        } else {
            pendingVoiceLang = null;
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "window.VellumDictation&&window.VellumDictation.onError(9)", null);
                }
            });
        }
    }

    @JavascriptInterface
    public void retry() {
        runOnUiThread(() -> {
            showingOffline = false;
            if (webView != null) {
                webView.loadUrl(HOME);
            }
        });
    }

    /* Salva um arquivo (EPUB/backup) gerado no cliente, em Downloads. */
    @JavascriptInterface
    public void saveFile(String base64, String filename, String mime) {
        new Thread(() -> {
            String safe = sanitizeFilename(filename);
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                String type = mime == null || mime.isEmpty()
                        ? "application/octet-stream" : mime;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    values.put(MediaStore.Downloads.MIME_TYPE, type);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        throw new IOException("insert failed");
                    }
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        out.write(data);
                    }
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) {
                        dir = new File(getFilesDir(), "Download");
                    }
                    if (!dir.exists()) {
                        dir.mkdirs();
                    }
                    try (FileOutputStream out = new FileOutputStream(new File(dir, safe))) {
                        out.write(data);
                    }
                }
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Salvo em Downloads: " + safe, Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                Log.e(TAG, "Falha ao salvar arquivo", e);
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Não foi possível salvar o arquivo", Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    private String sanitizeFilename(String name) {
        String clean = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        return clean.isEmpty() ? "arquivo" : clean;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF0B0A10);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setUseWideViewPort(true); /* respeita o viewport responsivo da página */
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);

        android.app.ActivityManager am =
                (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
        lowRamDevice = am != null && am.isLowRamDevice();
        if (lowRamDevice) {
            // Aparelho fraco: evita pré-rasterizar fora da tela (poupa RAM)
            // e a página ganha .perf-low via onPageFinished.
            settings.setOffscreenPreRaster(false);
        }

        CookieManager.getInstance().setAcceptCookie(true);
        webView.addJavascriptInterface(this, "VellumApp");
        webView.addJavascriptInterface(new VoiceBridge(), "VellumVoice");

        webView.setWebViewClient(new AppClient());
        webView.setWebChromeClient(new AppChromeClient());

        setContentView(webView);
        webView.loadUrl(HOME);
    }

    /* ---------------- file chooser ---------------- */

    private class AppChromeClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (fileCallback != null) {
                fileCallback.onReceiveValue(null);
            }
            fileCallback = callback;

            String[] types = params == null ? null : params.getAcceptTypes();
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (types == null || types.length == 0
                    || (types.length == 1 && "*/*".equals(types[0]))) {
                intent.setType("*/*");
            } else {
                intent.setType(types[0]);
                if (types.length > 1) {
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, types);
                }
            }
            try {
                startActivityForResult(Intent.createChooser(intent, "Escolher arquivo"), REQ_FILE);
                return true;
            } catch (Exception e) {
                fileCallback = null;
                return false;
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_FILE || fileCallback == null) {
            return;
        }
        Uri[] results = null;
        if (resultCode == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                int count = data.getClipData().getItemCount();
                results = new Uri[count];
                for (int i = 0; i < count; i++) {
                    results[i] = data.getClipData().getItemAt(i).getUri();
                }
            } else if (data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
        }
        fileCallback.onReceiveValue(results);
        fileCallback = null;
    }

    /* ---------------- assets embutidos (offline) ---------------- */

    private class AppClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view,
                                                          WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null || !HOST.equals(uri.getHost())) {
                return null;
            }
            if (!"GET".equalsIgnoreCase(request.getMethod())) {
                return null;
            }
            String path = uri.getPath();
            if (path == null || path.isEmpty() || "/".equals(path)) {
                path = "/index.html";
            }
            if (path.contains("..")) {
                return emptyResponse(404, "Not Found");
            }
            try {
                InputStream in = getAssets().open("www" + path);
                return new WebResourceResponse(mimeFor(path), "UTF-8", in);
            } catch (IOException e) {
                return null;
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request,
                                      WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request.isForMainFrame() && !showingOffline) {
                Log.e(TAG, "Erro ao carregar: " + error.getDescription());
                showingOffline = true;
                view.loadUrl(OFFLINE);
            }
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            if (url.startsWith(HOME)) {
                showingOffline = false;
                if (lowRamDevice) {
                    view.evaluateJavascript(
                            "document.documentElement.classList.add('perf-low')", null);
                }
            }
        }
    }

    private WebResourceResponse emptyResponse(int code, String reason) {
        WebResourceResponse response = new WebResourceResponse(
                "text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
        response.setStatusCodeAndReasonPhrase(code, reason);
        return response;
    }

    private String mimeFor(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    /* ---------------- lifecycle ---------------- */

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        if (webView != null) {
            webView.onResume();
        }
        super.onResume();
    }

    @Override
    protected void onDestroy() {
        destroyRecognizer();
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
        }
        super.onDestroy();
    }
}
