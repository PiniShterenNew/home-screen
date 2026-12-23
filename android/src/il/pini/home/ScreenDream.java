package il.pini.home;

import android.service.dreams.DreamService;

/** The clock and the notes, as the box's screensaver. */
public class ScreenDream extends DreamService {
    private static ScreenDream self;
    private Screen screen;

    /** Nothing can be shown over a screensaver, so it ends when a note arrives. */
    static void end() {
        if (self != null) self.wakeUp();
    }

    @Override
    public void onAttachedToWindow() {
        super.onAttachedToWindow();
        setFullscreen(true);
        HomeService.start(this);
        self = this;
        screen = new Screen(this, "?dream");
        setContentView(screen.web);
    }

    @Override
    public void onDetachedFromWindow() {
        self = null;
        screen.close();
        super.onDetachedFromWindow();
    }
}
