package il.pini.home;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.media.session.MediaController;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import android.view.KeyEvent;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;
import org.json.JSONObject;

/**
 * Holds the one connection to the database, also while another app is on
 * screen. That is what makes the phone a remote in the middle of a film.
 */
public class HomeService extends Service {
    static final String TAG = "HomeScreen", BASE = "https://pini-tv-board.vercel.app";
    private static final String CHANNEL = "remote";
    private static final long BEAT = 60_000;

    /** Screens that want to hear about changes, and the last state for those that open later. */
    static final Set<Runnable> screens = new CopyOnWriteArraySet<>();
    static volatile String state;
    static volatile Cloud cloud;
    static volatile String foreground = "";
    private static HomeService self;

    private final Handler main = new Handler(Looper.getMainLooper());
    private Handler reports, keys;
    private Remote remote;
    private Set<String> known;
    private final Runnable status = () -> send(null);
    private final BroadcastReceiver power = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            report(null);
        }
    };

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    static Cloud cloud(Context context) {
        if (cloud == null) {
            cloud = new Cloud(BASE, store(context));
        }
        return cloud;
    }

    private static Cloud.Store store(Context context) {
        SharedPreferences saved = context.getSharedPreferences("cloud", MODE_PRIVATE);
        return new Cloud.Store() {
            @Override
            public String get(String key) {
                return saved.getString(key, null);
            }

            @Override
            public void put(String key, String value) {
                saved.edit().putString(key, value).commit();
            }
        };
    }

    @Override
    public void onCreate() {
        super.onCreate();
        self = this;
        getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL, "שלט", NotificationManager.IMPORTANCE_MIN));
        startForeground(1, new Notification.Builder(this, CHANNEL)
                .setContentTitle("המסך")
                .setContentText("מחובר לטלפון")
                .setSmallIcon(android.R.drawable.stat_notify_sync)
                .build());
        state = getSharedPreferences("cloud", MODE_PRIVATE).getString("state", null);
        HandlerThread thread = new HandlerThread("reports");
        thread.start();
        reports = new Handler(thread.getLooper());
        HandlerThread presses = new HandlerThread("keys");
        presses.start();
        keys = new Handler(presses.getLooper());
        remote = new Remote(store(this), getPackageCodePath());
        // in standby the box would leave the network within a minute, and the phone could turn it off but never on
        getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "home:remote").acquire();
        getSystemService(WifiManager.class).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "home:remote").acquire();
        IntentFilter screen = new IntentFilter(Intent.ACTION_SCREEN_ON);
        screen.addAction(Intent.ACTION_SCREEN_OFF);
        registerReceiver(power, screen);
        new Thread(() -> cloud(this).listen(new Cloud.Listener() {
            @Override
            public void onState(JSONObject next) {
                HomeService.this.onState(next);
            }

            @Override
            public void onPress(JSONObject press) {
                String action = press.optString("action"), value = press.optString("value");
                if (action.equals("key") || action.equals("text") || action.equals("attend") || action.equals("allow")) {
                    keys.post(() -> remote(action, value));
                } else {
                    main.post(() -> perform(action, value));
                }
            }
        }), "cloud").start();
        reports.post(this::reportApps);
        reports.post(this::beat);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        self = null;
        unregisterReceiver(power);
        reports.getLooper().quitSafely();
        keys.getLooper().quitSafely();
        remote.stop();
        if (cloud != null) cloud.stop();
        cloud = null;
        super.onDestroy();
    }

    private void onState(JSONObject next) {
        JSONObject notes = next.optJSONObject("notes");
        Set<String> ids = new HashSet<>();
        if (notes != null) for (Iterator<String> i = notes.keys(); i.hasNext(); ) ids.add(i.next());
        if (known != null) for (String id : ids) if (!known.contains(id)) arrived(id, notes.optJSONObject(id));
        known = ids;
        state = next.toString();
        getSharedPreferences("cloud", MODE_PRIVATE).edit().putString("state", state).apply();
        for (Runnable screen : screens) main.post(screen);
    }

    private void arrived(String id, JSONObject note) {
        if (!getSystemService(PowerManager.class).isInteractive()) return;
        String by = note.optString("by");
        main.post(() -> {
            ScreenDream.end();
            NoteCard.show(this, note.optString("text"), by.isEmpty() ? "עכשיו מהטלפון" : "עכשיו מ" + by);
        });
        try {
            report(new JSONObject().put("shown", id));
        } catch (Exception e) {
            Log.w(TAG, "shown: " + e);
        }
    }

    /* ---------- telling the phone what is going on ---------- */
    private void beat() {
        send(null);
        reports.postDelayed(this::beat, BEAT);
    }

    static void report(JSONObject extra) {
        HomeService service = self;
        if (service == null) return;
        if (extra == null) service.soon(300);
        else service.reports.post(() -> service.send(extra));
    }

    /** Many changes close together make one report. */
    private void soon(long delay) {
        reports.removeCallbacks(status);
        reports.postDelayed(status, delay);
    }

    private void send(JSONObject extra) {
        try {
            AudioManager audio = getSystemService(AudioManager.class);
            JSONObject now = extra == null ? new JSONObject() : extra;
            cloud(this).tv(now
                    .put("on", getSystemService(PowerManager.class).isInteractive())
                    .put("app", foreground)
                    .put("wakes", true)
                    .put("note", NoteCard.up())
                    .put("back", RemoteKeys.connected())
                    .put("remote", remote.status == null ? JSONObject.NULL : remote.status)
                    .put("playing", Playing.describe(this))
                    .put("muted", audio.isStreamMute(AudioManager.STREAM_MUSIC))
                    .put("max", audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC))
                    .put("volume", audio.getStreamVolume(AudioManager.STREAM_MUSIC)));
        } catch (Exception e) {
            Log.w(TAG, "report failed: " + e);
        }
    }

    private void reportApps() {
        try {
            send(new JSONObject().put("apps", Apps.list(this, 160, 90, false)));
        } catch (Exception e) {
            Log.w(TAG, "apps: " + e);
        }
        reports.postDelayed(this::reportApps, 6 * 3600_000L);
    }

    /* ---------- the remote ---------- */
    /** Presses and typing. Off the main thread, in order. */
    private void remote(String action, String value) {
        try {
            if (action.equals("key")) remote.press(value);
            else if (action.equals("text")) type(value);
            else remote.attend(action.equals("allow"));
        } catch (Exception e) {
            Log.w(TAG, action + ": " + e);
        }
        if (action.equals("attend") || action.equals("allow")) soon(100);
    }

    /** A key exists only for English letters. Anything else is pasted into the open field. */
    private void type(String text) throws Exception {
        if (text.matches("[ -~]+")) {
            remote.press("t " + text);
            return;
        }
        getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("", text));
        remote.press("k " + KeyEvent.KEYCODE_PASTE);
    }

    private void perform(String action, String value) {
        AudioManager audio = getSystemService(AudioManager.class);
        MediaController player = Playing.current(this);
        switch (action) {
            case "open":
                Apps.open(this, value);
                break;
            case "link": // "package address": a page or a search inside one app
                String[] link = value.split(" ", 2);
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(link[1])).setPackage(link[0]).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (RuntimeException e) {
                    Log.w(TAG, "link: " + e);
                }
                break;
            case "volume":
                audio.setStreamVolume(AudioManager.STREAM_MUSIC, Integer.parseInt(value), AudioManager.FLAG_SHOW_UI);
                break;
            case "mute":
                audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_TOGGLE_MUTE, AudioManager.FLAG_SHOW_UI);
                break;
            case "playPause":
                if (player != null && player.getPlaybackState().getState() == PlaybackState.STATE_PLAYING) player.getTransportControls().pause();
                else if (player != null) player.getTransportControls().play();
                else media(audio, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE);
                break;
            case "next":
                if (player != null) player.getTransportControls().skipToNext();
                else media(audio, KeyEvent.KEYCODE_MEDIA_NEXT);
                break;
            case "previous":
                if (player != null) player.getTransportControls().skipToPrevious();
                else media(audio, KeyEvent.KEYCODE_MEDIA_PREVIOUS);
                break;
            case "seek":
                if (player != null) player.getTransportControls().seekTo(Long.parseLong(value));
                break;
            case "jump": // so many milliseconds on, or back when negative
                if (player != null && Playing.seeks(player)) player.getTransportControls().seekTo(Math.max(0, Playing.at(player) + Long.parseLong(value)));
                else keys.post(() -> remote("key", "k " + (value.startsWith("-") ? KeyEvent.KEYCODE_MEDIA_REWIND : KeyEvent.KEYCODE_MEDIA_FAST_FORWARD)));
                break;
            case "home":
                startActivity(new Intent(this, HomeActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                break;
            case "back":
                RemoteKeys.back();
                break;
            case "dismiss":
                NoteCard.dismiss();
                break;
            default:
                Log.w(TAG, "unknown action " + action);
        }
        soon(500);
    }

    private static void media(AudioManager audio, int key) {
        for (int press : new int[] { KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP }) audio.dispatchMediaKeyEvent(new KeyEvent(press, key));
    }

    static void start(Context context) {
        context.startForegroundService(new Intent(context, HomeService.class));
    }
}
