package il.pini.home;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import android.view.KeyEvent;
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
    private static final long BEAT = 60_000, STALE = 10_000;

    /** Screens that want to hear about changes, and the last state for those that open later. */
    static final Set<Runnable> screens = new CopyOnWriteArraySet<>();
    static volatile String state;
    static volatile Cloud cloud;
    static volatile String foreground = "";
    private static HomeService self;

    private final Handler main = new Handler(Looper.getMainLooper());
    private Handler reports;
    private String lastCommand;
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
            SharedPreferences saved = context.getSharedPreferences("cloud", MODE_PRIVATE);
            cloud = new Cloud(BASE, new Cloud.Store() {
                @Override
                public String get(String key) {
                    return saved.getString(key, null);
                }

                @Override
                public void put(String key, String value) {
                    saved.edit().putString(key, value).commit();
                }
            });
        }
        return cloud;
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
        IntentFilter screen = new IntentFilter(Intent.ACTION_SCREEN_ON);
        screen.addAction(Intent.ACTION_SCREEN_OFF);
        registerReceiver(power, screen);
        new Thread(() -> cloud(this).listen(this::onState), "cloud").start();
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
        if (cloud != null) cloud.stop();
        cloud = null;
        super.onDestroy();
    }

    private void onState(JSONObject next) {
        JSONObject command = next.optJSONObject("command");
        if (command != null) {
            String id = command.optString("id");
            // The first one seen was meant for an earlier session, and an old one for an earlier moment.
            boolean fresh = lastCommand != null && !lastCommand.equals(id)
                    && Math.abs(System.currentTimeMillis() - command.optLong("at")) < STALE;
            lastCommand = id;
            if (fresh) main.post(() -> perform(command.optString("action"), command.optString("value")));
        } else if (lastCommand == null) {
            lastCommand = "";
        }
        state = next.toString();
        getSharedPreferences("cloud", MODE_PRIVATE).edit().putString("state", state).apply();
        for (Runnable screen : screens) main.post(screen);
    }

    /* ---------- telling the phone what is going on ---------- */
    private void beat() {
        send(null);
        reports.postDelayed(this::beat, BEAT);
    }

    static void report(JSONObject extra) {
        HomeService service = self;
        if (service != null) service.reports.post(() -> service.send(extra));
    }

    private void send(JSONObject extra) {
        try {
            AudioManager audio = getSystemService(AudioManager.class);
            int max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            JSONObject status = extra == null ? new JSONObject() : extra;
            cloud(this).tv(status
                    .put("on", getSystemService(PowerManager.class).isInteractive())
                    .put("app", foreground)
                    .put("back", RemoteKeys.connected())
                    .put("volume", Math.round(audio.getStreamVolume(AudioManager.STREAM_MUSIC) * 100f / max)));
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
    private void perform(String action, String value) {
        AudioManager audio = getSystemService(AudioManager.class);
        switch (action) {
            case "open":
                Apps.open(this, value);
                break;
            case "volume":
                int max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                audio.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(Integer.parseInt(value) * max / 100f), AudioManager.FLAG_SHOW_UI);
                break;
            case "playPause":
                for (int press : new int[] { KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP }) {
                    audio.dispatchMediaKeyEvent(new KeyEvent(press, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE));
                }
                break;
            case "home":
                startActivity(new Intent(this, HomeActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                break;
            case "back":
                RemoteKeys.back();
                break;
            default:
                Log.w(TAG, "unknown action " + action);
        }
        reports.postDelayed(() -> send(null), 400);
    }

    static void start(Context context) {
        context.startForegroundService(new Intent(context, HomeService.class));
    }
}
