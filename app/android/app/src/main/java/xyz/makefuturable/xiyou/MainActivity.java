package xyz.makefuturable.xiyou;

import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.ValueCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // 游戏打开期间屏幕常亮（窗口不可见时自动失效，无需 WAKE_LOCK 权限）
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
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
