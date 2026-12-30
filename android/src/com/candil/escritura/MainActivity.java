package com.candil.escritura;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.accounts.AccountManagerCallback;
import android.accounts.AccountManagerFuture;
import android.app.Activity;
import android.graphics.Rect;
import android.view.KeyEvent;
import android.view.View;
import android.content.ContentValues;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.WindowManager;
import java.util.ArrayList;
import java.util.Locale;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import java.io.FileOutputStream;
import android.webkit.*;
import android.view.inputmethod.InputMethodManager;
import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import org.json.JSONObject;
import android.widget.Toast;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final int SAVE = 1, OPEN = 2, ACCOUNT = 4, UNLOCK = 6;
    private static final String DRIVE = "oauth2:https://www.googleapis.com/auth/drive.file";
    private WebView web;
    private static int restarts;
    private byte[] pending;
    private ValueCallback<Uri[]> chooser;
    private TextToSpeech tts;
    private boolean ttsReady;
    private String[] waiting;
    private SpeechRecognizer ears;
    private boolean listening;
    private String language = "es-ES";

    private String shared = "";
    private PermissionRequest micRequest;

    private void receive(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        if (Intent.ACTION_SEND.equals(i.getAction())) {
            CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (t != null) shared = "text:" + t;
        } else if ("com.candil.escritura.NOTE".equals(i.getAction())) shared = "note:";
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        receive(i);
        js("window.candilShared&&window.candilShared()");
    }

    /* Atajo «Nota rápida» al mantener pulsado el icono (Android 7.1 o posterior) */
    private void shortcut() {
        if (Build.VERSION.SDK_INT < 25) return;
        try {
            Class<?> builder = Class.forName("android.content.pm.ShortcutInfo$Builder");
            Object b = builder.getConstructor(Context.class, String.class).newInstance(this, "nota");
            builder.getMethod("setShortLabel", CharSequence.class).invoke(b, "Nota rápida");
            builder.getMethod("setIntent", Intent.class).invoke(b, new Intent(this, MainActivity.class).setAction("com.candil.escritura.NOTE"));
            Object info = builder.getMethod("build").invoke(b);
            Class<?> manager = Class.forName("android.content.pm.ShortcutManager");
            Object m = getSystemService(manager);
            manager.getMethod("setDynamicShortcuts", java.util.List.class).invoke(m, java.util.Collections.singletonList(info));
        } catch (Exception e) { android.util.Log.w("candil", "atajo", e); }
    }

    private void js(final String code) {
        if (web == null) return;
        runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript(code, null); } });
    }

    /* Entrar con Google usando las cuentas del teléfono */
    private SharedPreferences google() { return getSharedPreferences("google", MODE_PRIVATE); }

    private void answer(String token, String error) { js("window.candilToken&&window.candilToken(" + JSONObject.quote(token) + "," + JSONObject.quote(error) + ")"); }

    private void token(final boolean interactive) {
        String name = google().getString("account", null);
        if (name == null) {
            if (!interactive) { answer("", "sin cuenta"); return; }
            try { startActivityForResult(AccountManager.newChooseAccountIntent(null, null, new String[]{"com.google"}, null, null, null, null), ACCOUNT); }
            catch (Exception e) { answer("", "este teléfono no tiene cuentas de Google"); }
            return;
        }
        AccountManager m = AccountManager.get(this);
        // el anterior pudo caducar: se descarta para que Google entregue uno nuevo
        String old = google().getString("token", null);
        if (old != null) m.invalidateAuthToken("com.google", old);
        AccountManagerCallback<Bundle> done = new AccountManagerCallback<Bundle>() {
            public void run(AccountManagerFuture<Bundle> f) {
                try {
                    String t = f.getResult().getString(AccountManager.KEY_AUTHTOKEN);
                    if (t == null) { answer("", "hace falta volver a dar permiso"); return; }
                    google().edit().putString("token", t).apply();
                    answer(t, "");
                } catch (android.accounts.OperationCanceledException e) {
                    google().edit().remove("account").apply();
                    answer("", "cancelado");
                } catch (Exception e) {
                    if (interactive) google().edit().remove("account").apply();
                    answer("", String.valueOf(e.getMessage()));
                }
            }
        };
        Account account = new Account(name, "com.google");
        try {
            if (interactive) m.getAuthToken(account, DRIVE, null, this, done, null);
            else m.getAuthToken(account, DRIVE, null, false, done, null);
        } catch (Exception e) {
            answer("", String.valueOf(e.getMessage()));
        }
    }

    /* Lectura en voz alta con las voces del teléfono */
    private void say(String id, String text, String lang, float rate, float pitch) {
        tts.setLanguage(Locale.forLanguageTag(lang));
        tts.setSpeechRate(rate);
        tts.setPitch(pitch);
        if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) spoke(id, false);
    }

    private void spoke(String id, boolean ok) { js("window.candilSpoke(" + JSONObject.quote(id) + "," + ok + ")"); }

    /* Dictado: el reconocedor escucha una frase cada vez, así que se relanza mientras siga activo */
    private void heard(String text, boolean done, String error) {
        js("window.candilHeard(" + JSONObject.quote(text) + "," + done + "," + (error == null ? "null" : JSONObject.quote(error)) + ")");
    }

    private void hear() {
        if (!listening) return;
        if (ears != null) ears.destroy();
        ears = SpeechRecognizer.createSpeechRecognizer(this);
        ears.setRecognitionListener(new RecognitionListener() {
            private String first(Bundle b) {
                ArrayList<String> list = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                return list == null || list.isEmpty() ? "" : list.get(0);
            }
            public void onResults(Bundle b) { heard(first(b), true, null); hear(); }
            public void onPartialResults(Bundle b) { heard(first(b), false, null); }
            public void onError(int code) {
                if (!listening) return;
                if (code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || code == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) {
                    web.postDelayed(new Runnable() { public void run() { hear(); } }, 300);
                } else {
                    listening = false;
                    heard("", true, code == SpeechRecognizer.ERROR_NETWORK || code == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ? "El dictado necesita conexión" : "El dictado se detuvo (error " + code + ")");
                }
            }
            public void onReadyForSpeech(Bundle b) {}
            public void onBeginningOfSpeech() {}
            public void onRmsChanged(float v) {}
            public void onBufferReceived(byte[] b) {}
            public void onEndOfSpeech() {}
            public void onEvent(int t, Bundle b) {}
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        ears.startListening(i);
    }

    private void deaf() {
        listening = false;
        if (ears != null) { ears.destroy(); ears = null; }
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (request == 5) {
            if (micRequest != null) { if (ok) micRequest.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else micRequest.deny(); micRequest = null; }
            return;
        }
        if (ok) hear();
        else if (listening) { listening = false; heard("", true, "Sin permiso para usar el micrófono"); }
    }

    @Override
    protected void onPause() {
        super.onPause();
        js("window.candilPause&&candilPause(true)");
        if (listening && checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { deaf(); heard("", true, "Dictado detenido"); }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) js("window.candilPause&&candilPause(false)");
    }

    @Override
    protected void onDestroy() {
        deaf();
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // «atrás» con el teclado abierto: se atiende antes de que el teclado se lo quede
        web = new WebView(this) {
            @Override
            public boolean onKeyPreIme(int code, KeyEvent event) {
                if (code == KeyEvent.KEYCODE_BACK && keyboardShown()) {
                    if (event.getAction() == KeyEvent.ACTION_UP) { keyboard(false); onBackPressed(); }
                    return true;
                }
                return super.onKeyPreIme(code, event);
            }
        };
        web.setBackgroundColor(0xff0e1526);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "CandilAndroid");
        web.setWebViewClient(new WebViewClient() {
            // Android puede matar el motor web (poca memoria o fallo): sin esto se cierra toda la app
            public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail detail) {
                ((android.view.ViewGroup) v.getParent()).removeView(v);
                v.destroy();
                web = null;
                if (++restarts <= 3) recreate(); else finish();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest r) {
                runOnUiThread(new Runnable() { public void run() {
                    for (String what : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(what)) {
                        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) r.grant(new String[]{what});
                        else { micRequest = r; requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 5); }
                        return;
                    }
                    r.deny();
                } });
            }
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                startActivityForResult(i, OPEN);
                return true;
            }
        });
        setContentView(web);
        receive(getIntent());
        shortcut();
        web.loadUrl("file:///android_asset/index.html");
    }

    private class Bridge {
        @JavascriptInterface
        public void setTextZoom(final int percent) {
            runOnUiThread(new Runnable() { public void run() { web.getSettings().setTextZoom(percent); } });
        }

        @JavascriptInterface
        public boolean hasDeviceLock() {
            return ((android.app.KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardSecure();
        }

        @JavascriptInterface
        public void unlockDevice() {
            Intent i = ((android.app.KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE)).createConfirmDeviceCredentialIntent("Candil", "Desbloquea para escribir");
            if (i != null) startActivityForResult(i, UNLOCK);
        }

        @JavascriptInterface
        public String takeShared() { String s = shared; shared = ""; return s; }

        @JavascriptInterface
        public void googleToken(final boolean interactive) {
            runOnUiThread(new Runnable() { public void run() { token(interactive); } });
        }

        @JavascriptInterface
        public void googleSignOut() { google().edit().clear().apply(); }

        @JavascriptInterface
        public void speak(final String id, final String text, final String lang, final double rate, final double pitch) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (ttsReady) { say(id, text, lang, (float) rate, (float) pitch); return; }
                    waiting = new String[]{id, text, lang, String.valueOf(rate), String.valueOf(pitch)};
                    if (tts != null) return;
                    tts = new TextToSpeech(MainActivity.this, new TextToSpeech.OnInitListener() {
                        public void onInit(int status) {
                            if (status != TextToSpeech.SUCCESS) { if (waiting != null) spoke(waiting[0], false); tts = null; return; }
                            ttsReady = true;
                            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                                public void onStart(String u) {}
                                public void onDone(String u) { spoke(u, true); }
                                public void onError(String u) { spoke(u, false); }
                            });
                            if (waiting != null) say(waiting[0], waiting[1], waiting[2], Float.parseFloat(waiting[3]), Float.parseFloat(waiting[4]));
                            waiting = null;
                        }
                    });
                }
            });
        }

        @JavascriptInterface
        public void stopSpeaking() {
            runOnUiThread(new Runnable() { public void run() { waiting = null; if (tts != null) tts.stop(); } });
        }

        @JavascriptInterface
        public void listen(final String lang) {
            runOnUiThread(new Runnable() {
                public void run() {
                    language = lang;
                    listening = true;
                    if (!SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) { listening = false; heard("", true, "Este teléfono no tiene reconocimiento de voz"); return; }
                    if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 3);
                    else hear();
                }
            });
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(new Runnable() { public void run() { deaf(); } });
        }

        @JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        // Copia diaria en Descargas/Candil (Android 10 o posterior): sobrevive aunque se desinstale la app
        @JavascriptInterface
        public void backupFile(String name, String text) {
            if (Build.VERSION.SDK_INT < 29) return;
            try {
                SharedPreferences prefs = getSharedPreferences("copias", MODE_PRIVATE);
                String known = prefs.getString(name, null);
                Uri uri = known == null ? null : Uri.parse(known);
                OutputStream out = null;
                if (uri != null) try { out = getContentResolver().openOutputStream(uri, "wt"); } catch (Exception e) { uri = null; }
                if (out == null) {
                    ContentValues v = new ContentValues();
                    v.put("_display_name", name);
                    v.put("mime_type", "application/octet-stream");
                    v.put("relative_path", "Download/Candil");
                    uri = getContentResolver().insert(Uri.parse("content://media/external/downloads"), v);
                    out = getContentResolver().openOutputStream(uri, "wt");
                    prefs.edit().putString(name, uri.toString()).apply();
                }
                out.write(text.getBytes("UTF-8"));
                out.close();
            } catch (Exception e) {
                android.util.Log.w("Candil", "copia", e);
            }
        }

        @JavascriptInterface
        public void printPdf(final String name, String base64) {
            final byte[] data = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(new Runnable() {
                public void run() {
                    PrintManager manager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                    manager.print(name, new PrintDocumentAdapter() {
                        @Override
                        public void onLayout(PrintAttributes a, PrintAttributes b, CancellationSignal cancel, LayoutResultCallback cb, Bundle extras) {
                            if (cancel.isCanceled()) cb.onLayoutCancelled();
                            else cb.onLayoutFinished(new PrintDocumentInfo.Builder(name).setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), !a.equals(b));
                        }
                        @Override
                        public void onWrite(PageRange[] pages, ParcelFileDescriptor out, CancellationSignal cancel, WriteResultCallback cb) {
                            try (FileOutputStream stream = new FileOutputStream(out.getFileDescriptor())) {
                                stream.write(data);
                                cb.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
                            } catch (Exception e) {
                                cb.onWriteFailed("No se pudo imprimir");
                            }
                        }
                    }, null);
                }
            });
        }

        @JavascriptInterface
        public void fullscreen(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    getWindow().getDecorView().setSystemUiVisibility(on ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : View.SYSTEM_UI_FLAG_VISIBLE);
                }
            });
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(new Runnable() { public void run() { finish(); } });
        }

        @JavascriptInterface
        public void hideKeyboard() { keyboard(false); }

        @JavascriptInterface
        public void showKeyboard() { keyboard(true); }

        @JavascriptInterface
        public void openUrl(String url) {
            if (url.startsWith("https://accounts.google.com/") || url.startsWith("https://www.google.com/")) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        }

        // Peticiones a Google Drive (solo a los servidores de Google)
        @JavascriptInterface
        public void http(final int id, final String method, final String address, final String headers, final String body) {
            new Thread(new Runnable() {
                public void run() {
                    int status = 0;
                    String text = "";
                    try {
                        if (!address.startsWith("https://www.googleapis.com/") && !address.startsWith("https://oauth2.googleapis.com/")) throw new Exception("destino no permitido");
                        HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
                        c.setConnectTimeout(20000);
                        c.setReadTimeout(60000);
                        if (method.equals("PATCH")) {
                            c.setRequestMethod("POST");
                            c.setRequestProperty("X-HTTP-Method-Override", "PATCH");
                        } else c.setRequestMethod(method);
                        JSONObject h = new JSONObject(headers);
                        for (Iterator<String> k = h.keys(); k.hasNext(); ) { String name = k.next(); c.setRequestProperty(name, h.getString(name)); }
                        if (body.length() > 0) {
                            c.setDoOutput(true);
                            OutputStream out = c.getOutputStream();
                            out.write(body.getBytes("UTF-8"));
                            out.close();
                        }
                        status = c.getResponseCode();
                        InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream();
                        ByteArrayOutputStream buf = new ByteArrayOutputStream();
                        byte[] chunk = new byte[8192];
                        for (int len; in != null && (len = in.read(chunk)) > 0; ) buf.write(chunk, 0, len);
                        text = buf.toString("UTF-8");
                    } catch (Exception e) {
                        status = 0;
                    }
                    final String js = "window.candilHttp(" + id + "," + status + "," + JSONObject.quote(text) + ")";
                    runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript(js, null); } });
                }
            }).start();
        }

        @JavascriptInterface
        public void saveFile(final String name, final String mime, String base64) {
            final byte[] data = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(new Runnable() {
                public void run() {
                    pending = data;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(mime.split(";")[0]);
                    i.putExtra(Intent.EXTRA_TITLE, name);
                    startActivityForResult(i, SAVE);
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == UNLOCK) {
            if (result == RESULT_OK) js("window.candilUnlocked&&candilUnlocked()");
            return;
        }
        if (request == ACCOUNT) {
            String name = result == RESULT_OK && data != null ? data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME) : null;
            if (name == null) { answer("", "cancelado"); return; }
            google().edit().putString("account", name).apply();
            token(true);
            return;
        }
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == OPEN && chooser != null) {
            chooser.onReceiveValue(uri == null ? null : new Uri[]{uri});
            chooser = null;
        } else if (request == SAVE && uri != null && pending != null) {
            try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                out.write(pending);
                Toast.makeText(this, "Archivo guardado", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "No se pudo guardar el archivo", Toast.LENGTH_LONG).show();
            }
            pending = null;
        }
    }

    private boolean keyboardShown() {
        Rect visible = new Rect();
        web.getRootView().getWindowVisibleDisplayFrame(visible);
        return web.getRootView().getHeight() - visible.bottom > 160 * getResources().getDisplayMetrics().density;
    }

    private void keyboard(final boolean show) {
        runOnUiThread(new Runnable() {
            public void run() {
                InputMethodManager m = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (show) m.showSoftInput(web, 0);
                else m.hideSoftInputFromWindow(web.getWindowToken(), 0);
            }
        });
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.candilBack&&window.candilBack()", new ValueCallback<String>() {
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) MainActivity.super.onBackPressed();
            }
        });
    }
}
