package il.pini.home;

import android.service.dreams.DreamService;

/** The clock and the notes, as the box's screensaver. */
public class ScreenDream extends DreamService {
    private Screen screen;

    @Override
    public void onAttachedToWindow() {
        super.onAttachedToWindow();
        setFullscreen(true);
        HomeService.start(this);
        screen = new Screen(this, "?dream");
        setContentView(screen.web);
    }

    @Override
    public void onDetachedFromWindow() {
        screen.close();
        super.onDetachedFromWindow();
    }
}
