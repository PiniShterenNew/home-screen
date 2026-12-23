package il.pini.home;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.view.accessibility.AccessibilityEvent;

/** Android lets only an accessibility service press Back for the whole system, or see which app is open. */
public class RemoteKeys extends AccessibilityService {
    private static RemoteKeys service;

    static boolean connected() {
        return service != null;
    }

    static void back() {
        if (service != null) service.performGlobalAction(GLOBAL_ACTION_BACK);
    }

    @Override
    protected void onServiceConnected() {
        service = this;
        HomeService.report(null);
    }

    @Override
    public boolean onUnbind(Intent intent) {
        service = null;
        return false;
    }

    /** Only the name of the app in front is used, and only if it is one that can be opened from the home screen. */
    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        String id = String.valueOf(event.getPackageName());
        boolean app = getPackageManager().getLeanbackLaunchIntentForPackage(id) != null;
        if (!app || id.equals(HomeService.foreground) || id.equals(getPackageName())) return;
        HomeService.foreground = id;
        HomeService.report(null);
    }

    @Override
    public void onInterrupt() {}
}
