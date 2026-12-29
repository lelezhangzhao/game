package xyz.makefuturable.xiyou;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import javax.net.ssl.HttpsURLConnection;
import android.view.WindowManager;
import android.webkit.ValueCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    // Capacitor debug logging otherwise includes bridge arguments (private download token).
    config = new com.getcapacitor.CapConfig.Builder(this).setLoggingEnabled(false)
        .setAndroidScheme("https").setAllowMixedContent(false).create();
    registerPlugin(TiangongPlugin.class);
    super.onCreate(savedInstanceState);
    // 游戏打开期间屏幕常亮（窗口不可见时自动失效，无需 WAKE_LOCK 权限）
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  }

  @CapacitorPlugin(name = "Tiangong", permissions = {
    @Permission(alias = "mic", strings = {Manifest.permission.RECORD_AUDIO})
  })
  public static class TiangongPlugin extends Plugin {
    private SpeechRecognizer recognizer;
    private PluginCall session;

    @PluginMethod
    public void microphone(PluginCall call) {
      if (getPermissionState("mic") == PermissionState.GRANTED) call.resolve();
      else requestPermissionForAlias("mic", call, "micResult");
    }

    @PermissionCallback
    private void micResult(PluginCall call) {
      if (getPermissionState("mic") == PermissionState.GRANTED) call.resolve();
      else call.reject("请允许麦克风权限");
    }

    private void releaseSpeech() {
      if (session != null) session.release(getBridge());
      session = null;
      if (recognizer != null) {
        recognizer.cancel();
        recognizer.destroy();
        recognizer = null;
      }
    }

    @PluginMethod(returnType = PluginMethod.RETURN_CALLBACK)
    public void listen(PluginCall call) {
      getActivity().runOnUiThread(() -> {
        releaseSpeech();
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
          call.reject("系统未提供语音识别，请手动输入");
          return;
        }
        session = call;
        call.setKeepAlive(true);
        try {
          recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
          recognizer.setRecognitionListener(new RecognitionListener() {
            private void result(Bundle bundle, boolean done) {
              if (session != call) return;
              ArrayList<String> words = bundle == null ? null : bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
              JSObject data = new JSObject();
              data.put("text", words == null || words.isEmpty() ? "" : words.get(0));
              data.put("done", done);
              call.setKeepAlive(!done);
              call.resolve(data);
              if (done) releaseSpeech();
            }
            public void onResults(Bundle results) { result(results, true); }
            public void onPartialResults(Bundle results) { result(results, false); }
            public void onError(int error) {
              if (session == call) {
                call.setKeepAlive(false);
                call.reject("系统识别失败，请重试或手动输入");
                releaseSpeech();
              }
            }
            public void onReadyForSpeech(Bundle params) {}
            public void onBeginningOfSpeech() {}
            public void onRmsChanged(float rms) {}
            public void onBufferReceived(byte[] buffer) {}
            public void onEndOfSpeech() {}
            public void onEvent(int event, Bundle params) {}
          });
          Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
          intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
          intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN");
          intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
          if (Build.VERSION.SDK_INT >= 33) {
            intent.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS,
                new ArrayList<>(call.getArray("words").<String>toList()));
          }
          recognizer.startListening(intent);
        } catch (Exception e) {
          call.setKeepAlive(false);
          call.reject("无法启动系统语音识别");
          releaseSpeech();
        }
      });
    }

    @PluginMethod
    public void stop(PluginCall call) {
      getActivity().runOnUiThread(() -> {
        if (session != null && session.getString("id", "").equals(call.getString("id"))) {
          if (call.getBoolean("cancel", true)) {
            session.setKeepAlive(false);
            session.resolve();
            releaseSpeech();
          } else recognizer.stopListening();
        }
        call.resolve();
      });
    }

    @Override protected void handleOnStop() {
      if (session != null) {
        session.setKeepAlive(false);
        session.reject("录音已取消");
        releaseSpeech();
      }
    }

    @Override protected void handleOnDestroy() { releaseSpeech(); }

    private File download(String url, String token, String sha) throws Exception {
      HttpsURLConnection connection = (HttpsURLConnection) new URL(url).openConnection();
      connection.setInstanceFollowRedirects(false);
      connection.setUseCaches(false);
      connection.setConnectTimeout(15000);
      connection.setReadTimeout(30000);
      connection.setRequestProperty("Authorization", "Bearer " + token);
      File cache = getContext().getCacheDir();
      File[] stale = cache.listFiles((dir, name) -> name.startsWith("xiyou-") && name.endsWith(".apk"));
      if (stale != null) {
        for (File file : stale) {
          if (file.lastModified() < System.currentTimeMillis() - 3600000L) file.delete();
        }
      }
      File apk = File.createTempFile("xiyou-", ".apk", cache);
      try {
        if (connection.getResponseCode() != 200) throw new IOException();
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = connection.getInputStream(); FileOutputStream out = new FileOutputStream(apk)) {
          byte[] buf = new byte[65536];
          int n, total = 0;
          while ((n = in.read(buf)) != -1) {
            if ((total += n) > 160 * 1024 * 1024) throw new IOException();
            digest.update(buf, 0, n);
            out.write(buf, 0, n);
          }
        }
        StringBuilder actual = new StringBuilder();
        for (byte b : digest.digest()) actual.append(String.format("%02x", b & 255));
        if (!sha.equalsIgnoreCase(actual.toString())) throw new IOException();
        PackageInfo info = getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
        if (info == null || !"xyz.makefuturable.xiyou.trial".equals(info.packageName)) throw new IOException();
        return apk;
      } catch (Exception e) {
        apk.delete();
        throw e;
      } finally { connection.disconnect(); }
    }

    @PluginMethod
    public void install(PluginCall call) {
      String url = call.getString("url", ""), token = call.getString("token", ""), sha = call.getString("sha256", "");
      if (!url.matches("https://makefuturable[.]xyz/(xiyou/)?api/v1/dev/builds/[A-Za-z0-9_-]+/download")
          || !token.matches("[A-Za-z0-9._-]+") || !sha.matches("[0-9a-fA-F]{64}")) {
        call.reject("安装包参数无效");
        return;
      }
      new Thread(() -> {
        try {
          File apk = download(url, token, sha);
          getActivity().runOnUiThread(() -> {
            try {
              Intent intent = new Intent(Intent.ACTION_VIEW);
              intent.setDataAndType(FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk),
                  "application/vnd.android.package-archive");
              intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
              getActivity().startActivity(intent);
              call.resolve();
            } catch (Exception e) {
              apk.delete();
              call.reject("无法打开系统安装确认页");
            }
          });
        } catch (Exception e) { call.reject("安装包下载或校验失败"); }
      }).start();
    }
  }

  private void notifyWeb(String js) {
    try {
      if (getBridge() != null && getBridge().getWebView() != null) {
        getBridge().getWebView().evaluateJavascript(js, null);
      }
    } catch (Exception ignored) {}
  }

  private void exitApp() { super.onBackPressed(); }

  @Override
  public void onPause() {
    notifyWeb("window.XY && XY.Native && XY.Native.onAppPause && XY.Native.onAppPause()");
    super.onPause();
  }

  @Override
  public void onResume() {
    super.onResume();
    notifyWeb("window.XY && XY.Native && XY.Native.onAppResume && XY.Native.onAppResume()");
  }

  @Override
  public void onBackPressed() {
    if (getBridge() == null || getBridge().getWebView() == null) {
      super.onBackPressed();
      return;
    }
    final MainActivity self = this;
    getBridge().getWebView().evaluateJavascript(
      "(function(){try{return (window.XY&&XY.Native&&XY.Native.onBack)?String(XY.Native.onBack()):'exit';}catch(e){return 'exit';}})()",
      new ValueCallback<String>() {
        @Override
        public void onReceiveValue(String v) {
          if (v == null || v.contains("exit")) self.exitApp();
        }
      });
  }
}
