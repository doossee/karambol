package io.github.doossee.racer;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Insets;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// The whole screen with the game in it. The game is the same page that a computer shows (public/); what a page cannot do on a phone it asks for
// here, see client/phone.js.
public final class Main extends Activity {
  // An address on localhost counts as safe, so the page may use the sensors. The server knows it too, see server.js.
  private static final String HOST = "karambol.localhost", HOME = "http://" + HOST + "/index.html";
  private static final Map<String, String> TEXTS = Map.of("html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "txt", "text/plain");
  private static final Map<String, String> THINGS = Map.of("png", "image/png", "jpg", "image/jpeg", "webp", "image/webp", "glb", "model/gltf-binary", "woff2", "font/woff2");
  // A page that the system ends within a minute of its start, and that so many times in a row, is not opened again.
  private static final int SOON = 60_000, ENOUGH = 3;
  private FrameLayout all;
  private WebView web;
  private boolean race, here;
  private long born;
  private int ends;
  private String address = HOME;

  @Override
  @SuppressWarnings("deprecation") // From Android 15 on the page always lies under the bars of the system.
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    getWindow().setDecorFitsSystemWindows(false);
    all = new FrameLayout(this);
    // The page ends above the keyboard, or that would cover the field one types in.
    all.setOnApplyWindowInsetsListener((v, in) -> {
      v.setPadding(0, 0, 0, in.getInsets(WindowInsets.Type.ime()).bottom);
      return new WindowInsets.Builder(in).setInsets(WindowInsets.Type.ime(), Insets.NONE).build();
    });
    setContentView(all);
    if (Build.VERSION.SDK_INT >= 33)
      getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
  }

  private void open() {
    try {
      web = new WebView(this);
    } catch (RuntimeException e) {
      // The browser inside the phone is switched off, or a newer one is just taking its place.
      giveUp();
      return;
    }
    born = SystemClock.elapsedRealtime();
    web.setBackgroundColor(getColor(R.color.ink));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setUseWideViewPort(true);
    s.setTextZoom(100);
    s.setMediaPlaybackRequiresUserGesture(false);
    web.setWebViewClient(new Files());
    web.addJavascriptInterface(new Hand(), "karambolHand");
    web.addOnLayoutChangeListener((v, l, t, r, b, l0, t0, r0, b0) -> edges());
    all.addView(web);
    // Or the buttons of a gamepad go nowhere.
    web.requestFocus();
    web.loadUrl(address);
  }

  private void close() {
    if (web == null)
      return;
    all.removeView(web);
    web.destroy();
    web = null;
  }

  private void giveUp() {
    Toast.makeText(this, R.string.fail, Toast.LENGTH_LONG).show();
    finish();
  }

  private void run(String script, ValueCallback<String> then) {
    if (web != null)
      web.evaluateJavascript(script, then);
  }

  // What the player does now. In a race the edges of the screen steer: a swipe from there neither calls the bars of the system nor leaves the
  // game. Elsewhere the back gesture works: the first swipe only shows the bars, the second one goes back.
  private void doing(boolean driving, boolean stay) {
    race = driving;
    web.setKeepScreenOn(stay);
    edges();
  }

  private void edges() {
    web.setSystemGestureExclusionRects(race ? List.of(new Rect(0, 0, web.getWidth(), web.getHeight())) : List.of());
  }

  // The page asks, see client/phone.js. This arrives on a thread of the browser.
  private final class Hand {
    @JavascriptInterface
    public void post(String text) {
      runOnUiThread(() -> {
        if (web != null)
          hand(text);
      });
    }
  }

  private void hand(String text) {
    try {
      JSONObject q = new JSONObject(text);
      switch (q.getString("k")) {
        case "near" -> new Thread(() -> {
          JSONArray found = new JSONArray(Nets.near());
          runOnUiThread(() -> run("karambolHear('near', " + found + ")", null));
        }).start();
        case "doing" -> doing(q.getBoolean("race"), q.getBoolean("stay"));
        default -> { }
      }
    } catch (JSONException e) {
      // Only a mistake in the page itself comes here.
    }
  }

  private void browse(Uri at) {
    try {
      startActivity(new Intent(Intent.ACTION_VIEW, at));
    } catch (ActivityNotFoundException e) {
      // A phone without a browser cannot show it.
    }
  }

  // The page closes what is open and says whether there was anything. From its menu this leads out of the game.
  private void back() {
    run("globalThis.karambolBack?.()", v -> {
      if (!"true".equals(v))
        moveTaskToBack(true);
    });
  }

  // Android 11 and 12, later ones call back() themselves.
  @Override
  @SuppressWarnings("deprecation")
  public void onBackPressed() {
    back();
  }

  @Override
  public void onWindowFocusChanged(boolean has) {
    super.onWindowFocusChanged(has);
    // The player reads a message or looks for a switch: the page itself does not notice that something lies on it.
    if (!has)
      run("globalThis.karambolAway?.()", null);
    WindowInsetsController bars = getWindow().getInsetsController();
    if (!has || bars == null)
      return;
    bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    bars.hide(WindowInsets.Type.systemBars());
  }

  @Override
  protected void onPause() {
    here = false;
    ends = 0;
    if (web != null)
      web.onPause();
    super.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    here = true;
    if (web == null)
      open();
    else
      web.onResume();
  }

  @Override
  protected void onDestroy() {
    close();
    super.onDestroy();
  }

  // Gives the page its files out of the app.
  private final class Files extends WebViewClient {
    @Override
    public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
      if (!HOST.equals(q.getUrl().getHost()))
        return null;
      String path = q.getUrl().getPath(), end = path.substring(path.lastIndexOf('.') + 1), text = TEXTS.get(end);
      try {
        return new WebResourceResponse(text != null ? text : THINGS.getOrDefault(end, "application/octet-stream"), text != null ? "utf-8" : null, getAssets().open("public" + path));
      } catch (IOException e) {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Map.of(), new ByteArrayInputStream(new byte[0]));
      }
    }

    // Only the page of the game lives here. The hand it is lent must not reach another one, so every link opens in the browser of the phone.
    @Override
    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
      Uri at = q.getUrl();
      if (HOST.equals(at.getHost()))
        return false;
      if ("http".equals(at.getScheme()) || "https".equals(at.getScheme()))
        browse(at);
      return true;
    }

    // The system may end the process of the page when memory is short. Out of sight the next page waits for the player to come back. The address
    // holds the code of the room, so they come back to it.
    @Override
    public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
      String last = v.getUrl();
      address = last != null && HOST.equals(Uri.parse(last).getHost()) ? last : HOME;
      close();
      if (!here)
        return true;
      ends = SystemClock.elapsedRealtime() - born < SOON ? ends + 1 : 1;
      if (ends >= ENOUGH)
        giveUp();
      else
        open();
      return true;
    }
  }
}
