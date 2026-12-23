package il.pini.home;

import android.content.Context;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.File;
import java.nio.file.Files;

/**
 * The page from the site, used by both the home screen and the screensaver.
 * It lives on the site so its design can change without a new app on the box;
 * a clock kept in the app stands in while there is no network.
 */
final class Screen {
    final WebView web;
    private final Context context;
    private final String page;
    private final Runnable changed;
    private volatile boolean ready;

    Screen(Context context, String query) {
        this.context = context;
        page = HomeService.BASE + "/tv/" + query;
        web = new WebView(context);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setBackgroundColor(0xFF060C18);
        web.addJavascriptInterface(this, "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                ready = false;
                view.loadUrl("file:///android_asset/offline.html");
                view.postDelayed(() -> view.loadUrl(page), 20_000);
            }
        });
        changed = () -> {
            if (ready && HomeService.state != null) call("state(" + HomeService.state + ")");
        };
        HomeService.screens.add(changed);
        web.loadUrl(page);
    }

    void call(String js) {
        web.evaluateJavascript("window.screenApi && screenApi." + js, null);
    }

    void close() {
        HomeService.screens.remove(changed);
        web.destroy();
    }

    @JavascriptInterface
    public void ready() {
        ready = true;
        web.post(changed);
    }

    @JavascriptInterface
    public String state() {
        return HomeService.state;
    }

    @JavascriptInterface
    public String apps() {
        return Apps.list(context, 320, 180, true).toString();
    }

    @JavascriptInterface
    public void open(String id) {
        Apps.open(context, id);
    }

    @JavascriptInterface
    public String pair() {
        try {
            return HomeService.cloud(context).pair();
        } catch (Exception e) {
            Log.w(HomeService.TAG, "pair: " + e);
            return "";
        }
    }

    /** Each picture is fetched once and then kept on the box. */
    @JavascriptInterface
    public String photo(String id) {
        if (!id.matches("[A-Za-z0-9_-]+")) return null;
        try {
            File file = new File(context.getCacheDir(), "photo-" + id);
            if (!file.exists()) {
                Object picture = HomeService.cloud(context).photo(id);
                if (!(picture instanceof String)) return null;
                File part = new File(file.getPath() + ".part");
                Files.write(part.toPath(), ((String) picture).getBytes("UTF-8"));
                part.renameTo(file);
            }
            return new String(Files.readAllBytes(file.toPath()), "UTF-8");
        } catch (Exception e) {
            Log.w(HomeService.TAG, "photo: " + e);
            return null;
        }
    }
}
