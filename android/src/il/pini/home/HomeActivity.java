package il.pini.home;

import android.app.Activity;
import android.os.Bundle;

public class HomeActivity extends Activity {
    private Screen screen;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        HomeService.start(this);
        screen = new Screen(this, "");
        setContentView(screen.web);
        screen.web.requestFocus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        screen.web.onResume();
        screen.call("apps(JSON.parse(Native.apps()))");
        HomeService.foreground = "";
        HomeService.report(null);
    }

    @Override
    protected void onPause() {
        screen.web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        screen.close();
        super.onDestroy();
    }

    /** This is the home screen, so back only ever closes what lies on top of it. */
    @Override
    public void onBackPressed() {
        screen.call("back()");
    }
}
