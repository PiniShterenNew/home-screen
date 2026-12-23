package il.pini.home;

import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.service.notification.NotificationListenerService;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * What plays on the box, in any app. Android shows the players only to an app
 * with access to notifications; the notifications themselves are never read.
 */
public class Playing extends NotificationListenerService {
    private static Playing self;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<MediaController> followed = new ArrayList<>();
    private String art = "", artOf = "";
    private final MediaController.Callback changes = new MediaController.Callback() {
        @Override public void onPlaybackStateChanged(PlaybackState state) { later(); }
        @Override public void onMetadataChanged(MediaMetadata metadata) { later(); }
    };
    private final MediaSessionManager.OnActiveSessionsChangedListener sessions = this::follow;
    private final Runnable tell = () -> HomeService.report(null);

    private void later() {
        main.removeCallbacks(tell);
        main.postDelayed(tell, 400);
    }

    @Override
    public void onListenerConnected() {
        self = this;
        getSystemService(MediaSessionManager.class).addOnActiveSessionsChangedListener(sessions, new ComponentName(this, Playing.class), main);
        follow(controllers(this));
    }

    @Override
    public void onListenerDisconnected() {
        self = null;
        getSystemService(MediaSessionManager.class).removeOnActiveSessionsChangedListener(sessions);
        follow(null);
    }

    private void follow(List<MediaController> next) {
        for (MediaController c : followed) c.unregisterCallback(changes);
        followed.clear();
        if (next != null) followed.addAll(next);
        for (MediaController c : followed) c.registerCallback(changes, main);
        later();
    }

    private static List<MediaController> controllers(Context context) {
        try {
            return context.getSystemService(MediaSessionManager.class).getActiveSessions(new ComponentName(context, Playing.class));
        } catch (SecurityException e) {
            return new ArrayList<>(); // access was not given
        }
    }

    private static boolean plays(MediaController c) {
        PlaybackState s = c.getPlaybackState();
        return s != null && (s.getState() == PlaybackState.STATE_PLAYING || s.getState() == PlaybackState.STATE_BUFFERING);
    }

    static boolean seeks(MediaController c) {
        return (c.getPlaybackState().getActions() & PlaybackState.ACTION_SEEK_TO) != 0;
    }

    /** Where it is now, in milliseconds. */
    static long at(MediaController c) {
        PlaybackState s = c.getPlaybackState();
        return s.getPosition() + (plays(c) ? (long) ((SystemClock.elapsedRealtime() - s.getLastPositionUpdateTime()) * s.getPlaybackSpeed()) : 0);
    }

    /** The player that plays, else the one belonging to the app on screen. */
    static MediaController current(Context context) {
        MediaController mine = null;
        for (MediaController c : controllers(context)) {
            if (plays(c)) return c;
            if (c.getPackageName().equals(HomeService.foreground)) mine = c;
        }
        return mine;
    }

    /** What the phone shows about it, or null. */
    static Object describe(Context context) throws Exception {
        MediaController c = current(context);
        PlaybackState s = c == null ? null : c.getPlaybackState();
        if (s == null || s.getState() == PlaybackState.STATE_NONE || s.getState() == PlaybackState.STATE_STOPPED) return JSONObject.NULL;
        JSONObject out = new JSONObject().put("app", c.getPackageName()).put("on", plays(c));
        JSONArray can = new JSONArray();
        if (seeks(c)) can.put("seek");
        if ((s.getActions() & PlaybackState.ACTION_SKIP_TO_NEXT) != 0) can.put("next");
        if ((s.getActions() & PlaybackState.ACTION_SKIP_TO_PREVIOUS) != 0) can.put("previous");
        out.put("can", can);
        MediaMetadata m = c.getMetadata();
        if (m != null) {
            String title = m.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE), by = m.getString(MediaMetadata.METADATA_KEY_ARTIST);
            if (title == null) title = m.getString(MediaMetadata.METADATA_KEY_TITLE);
            if (by == null) by = m.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE);
            if (title != null) out.put("title", title);
            if (by != null) out.put("by", by);
            long length = m.getLong(MediaMetadata.METADATA_KEY_DURATION);
            if (length > 0) out.put("length", length).put("at", Math.max(0, Math.min(length, at(c))));
            if (self != null && title != null) out.put("art", self.picture(title + by, m));
        }
        return out;
    }

    private synchronized String picture(String of, MediaMetadata m) {
        if (of.equals(artOf) && !art.isEmpty()) return art;
        Bitmap b = m.getBitmap(MediaMetadata.METADATA_KEY_ART);
        if (b == null) b = m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
        if (b == null) b = m.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
        artOf = of;
        if (b == null) return art = "";
        int side = 144, width = b.getWidth() > b.getHeight() ? side * b.getWidth() / b.getHeight() : side;
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        Bitmap.createScaledBitmap(b, width, width == side ? side * b.getHeight() / b.getWidth() : side, true).compress(Bitmap.CompressFormat.WEBP, 75, bytes);
        return art = "data:image/webp;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
    }

    /** Stops everything that plays. The returned action starts exactly that again. */
    static Runnable hush(Context context) {
        Handler main = new Handler(Looper.getMainLooper());
        AudioManager audio = context.getSystemService(AudioManager.class);
        List<MediaController> stopped = new ArrayList<>();
        for (MediaController c : controllers(context)) {
            if (!plays(c)) continue;
            c.getTransportControls().pause();
            stopped.add(c);
        }
        // Live channels cannot be paused, so whatever is still heard is muted instead
        boolean[] muted = { false };
        Runnable mute = () -> {
            boolean still = stopped.isEmpty();
            for (MediaController c : stopped) still |= plays(c);
            if (!still || !audio.isMusicActive() || audio.isStreamMute(AudioManager.STREAM_MUSIC)) return;
            muted[0] = true;
            audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, 0);
        };
        main.postDelayed(mute, 700);
        return () -> {
            main.removeCallbacks(mute);
            if (muted[0]) audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
            for (MediaController c : stopped) c.getTransportControls().play();
        };
    }
}
