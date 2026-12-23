package il.pini.home;

import android.animation.ObjectAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.LinearInterpolator;
import java.util.ArrayDeque;
import java.util.Queue;

/** A new note, over whatever is on. The film waits behind it and goes on when the note leaves. */
class NoteCard extends View {
    private static final Queue<String[]> waiting = new ArrayDeque<>();
    private static NoteCard shown;
    private static Runnable resume;

    private final Paint shade = new Paint(), bar = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint words = new TextPaint(Paint.ANTI_ALIAS_FLAG), small = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final String text, by;
    private float left = 1;

    /** On the main thread. */
    static void show(Context context, String text, String by) {
        waiting.add(new String[] { text, by });
        if (shown == null) next(context);
    }

    static boolean up() {
        return shown != null;
    }

    static void dismiss() {
        if (shown != null) shown.leave();
    }

    private static void next(Context context) {
        String[] note = waiting.poll();
        if (note == null) {
            if (resume != null) resume.run();
            resume = null;
            return;
        }
        if (resume == null) resume = Playing.hush(context);
        NoteCard card = new NoteCard(context, note[0], note[1]);
        try {
            context.getSystemService(WindowManager.class).addView(card, new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                            | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.TRANSLUCENT));
        } catch (RuntimeException e) {
            Log.w(HomeService.TAG, "note card: " + e);
            next(context);
            return;
        }
        shown = card;
        HomeService.report(null);
        card.enter();
    }

    private NoteCard(Context context, String text, String by) {
        super(context);
        this.text = text;
        this.by = by;
        words.setTypeface(font(context, 600));
        words.setColor(Color.WHITE);
        words.setLetterSpacing(-0.02f);
        small.setTypeface(font(context, 500));
        setFocusableInTouchMode(true);
    }

    private static Typeface font(Context context, int weight) {
        return new Typeface.Builder(context.getAssets(), "heebo.ttf").setFontVariationSettings("'wght' " + weight).setWeight(weight).build();
    }

    private void enter() {
        requestFocus();
        setAlpha(0);
        animate().alpha(1).setDuration(260);
        long time = Math.min(25_000, 8_000 + text.length() * 90L);
        ObjectAnimator clock = ObjectAnimator.ofFloat(this, "left01", 1, 0).setDuration(time);
        clock.setInterpolator(new LinearInterpolator());
        clock.start();
        postDelayed(this::leave, time);
    }

    /** Called by the animator. */
    public void setLeft01(float value) {
        left = value;
        invalidate();
    }

    private void leave() {
        if (shown != this) return;
        shown = null;
        HomeService.report(null);
        animate().alpha(0).setDuration(200).withEndAction(() -> getContext().getSystemService(WindowManager.class).removeViewImmediate(this));
        next(getContext());
    }

    /** While the note is up every key belongs to it: OK or Back sends it away, the rest do nothing behind it. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        boolean closes = code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER || code == KeyEvent.KEYCODE_BACK || code == KeyEvent.KEYCODE_ESCAPE;
        if (closes && event.getAction() == KeyEvent.ACTION_UP) leave();
        return closes || (code != KeyEvent.KEYCODE_VOLUME_UP && code != KeyEvent.KEYCODE_VOLUME_DOWN);
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldW, int oldH) {
        shade.setShader(new LinearGradient(0, 0, w, 0, new int[] { 0xEB060C18, 0xFA060C18 }, null, Shader.TileMode.CLAMP));
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float u = getWidth() / 1920f, right = 1824;
        canvas.drawRect(0, 0, getWidth(), getHeight(), shade);
        canvas.save();
        canvas.scale(u, u);
        int width = 1500;
        StaticLayout lines = null;
        // the largest size at which the whole note fits
        for (int size = 168; size >= 48; size -= 12) {
            words.setTextSize(size);
            lines = StaticLayout.Builder.obtain(text, 0, text.length(), words, width).setLineSpacing(0, 1.02f)
                    .setBreakStrategy(Layout.BREAK_STRATEGY_BALANCED).setTextDirection(TextDirectionHeuristics.FIRSTSTRONG_RTL)
                    .setAlignment(TextDirectionHeuristics.FIRSTSTRONG_RTL.isRtl(text, 0, text.length()) ? Layout.Alignment.ALIGN_NORMAL : Layout.Alignment.ALIGN_OPPOSITE).build();
            if (lines.getHeight() <= 620) break;
        }
        float top = (1080 - lines.getHeight() - 90) / 2f;
        canvas.save();
        canvas.translate(right - width, top);
        lines.draw(canvas);
        canvas.restore();
        small.setTextAlign(Paint.Align.RIGHT);
        small.setTextSize(44);
        small.setColor(0xFFFFB84D);
        canvas.drawText(by, right, top + lines.getHeight() + 76, small);
        small.setTextAlign(Paint.Align.LEFT);
        small.setTextSize(32);
        small.setColor(0xFFD5DEE8);
        canvas.drawText("לחיצה על OK סוגרת", 96, 996, small);
        bar.setColor(0x38FFFFFF);
        canvas.drawRoundRect(right - 520, 982, right, 990, 4, 4, bar);
        bar.setColor(0xFFFFB84D);
        canvas.drawRoundRect(right - 520 * left, 982, right, 990, 4, 4, bar);
        canvas.restore();
    }
}
