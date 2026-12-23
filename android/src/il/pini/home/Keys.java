package il.pini.home;

import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.lang.reflect.Method;

/**
 * Runs outside the app, as the shell user, which may press keys in any app.
 * Remote starts it and writes one press to a line: "k 19", "h 19" or "t words".
 */
public class Keys {
    private static Object manager;
    private static Method inject;

    public static void main(String[] args) throws Exception {
        manager = Class.forName("android.hardware.input.InputManager").getMethod("getInstance").invoke(null);
        inject = manager.getClass().getMethod("injectInputEvent", InputEvent.class, int.class);
        System.out.println("ready");
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        for (String line; (line = in.readLine()) != null; ) {
            try {
                String value = line.substring(2);
                switch (line.charAt(0)) {
                    case 'k':
                        key(Integer.parseInt(value), false);
                        break;
                    case 'h':
                        key(Integer.parseInt(value), true);
                        break;
                    case 't':
                        type(value);
                        break;
                    default:
                }
            } catch (Exception e) {
                System.out.println("failed " + e);
            }
        }
    }

    private static void key(int code, boolean held) throws Exception {
        long down = SystemClock.uptimeMillis();
        send(down, KeyEvent.ACTION_DOWN, code, 0, 0);
        if (held) {
            Thread.sleep(600);
            send(down, KeyEvent.ACTION_DOWN, code, 1, KeyEvent.FLAG_LONG_PRESS);
        }
        send(down, KeyEvent.ACTION_UP, code, 0, 0);
    }

    private static void send(long down, int action, int code, int repeat, int flags) throws Exception {
        send(new KeyEvent(down, SystemClock.uptimeMillis(), action, code, repeat, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, flags, InputDevice.SOURCE_KEYBOARD | InputDevice.SOURCE_DPAD));
    }

    private static void type(String text) throws Exception {
        for (KeyEvent key : KeyCharacterMap.load(KeyCharacterMap.VIRTUAL_KEYBOARD).getEvents(text.toCharArray())) send(key);
    }

    private static void send(KeyEvent event) throws Exception {
        inject.invoke(manager, event, 0);
    }
}
