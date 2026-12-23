package il.pini.home;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * This box's line to the database. It owns one "home", and keeps a single open
 * connection over which every change arrives as it happens.
 * No Android classes here, so it can be run and tested on a computer.
 */
class Cloud {
    interface Store { String get(String key); void put(String key, String value); }
    interface Listener {
        void onState(JSONObject state);

        /** A press on the phone's remote. It comes straight over the channel and is stored nowhere. */
        void onPress(JSONObject press);
    }

    private static final int BEAT = 25_000, SILENCE = 60_000;
    private final String base;
    private final Store store;
    private JSONObject config;
    private volatile Socket socket;
    private String told = "";
    volatile boolean running = true;

    Cloud(String base, Store store) {
        this.base = base;
        this.store = store;
    }

    /** Runs until stopped. Each reconnect starts again from a full copy, so nothing is ever missed. */
    void listen(Listener listener) {
        long wait = 2_000;
        while (running) {
            long started = System.currentTimeMillis();
            try {
                follow(listener);
            } catch (Exception e) {
                System.err.println("cloud: " + e);
            }
            wait = System.currentTimeMillis() - started > 60_000 ? 2_000 : Math.min(wait * 2, 60_000);
            try {
                Thread.sleep(wait);
            } catch (InterruptedException e) {
                return;
            }
        }
    }

    void stop() {
        running = false;
        Socket open = socket;
        if (open != null) new Thread(() -> {
            try {
                open.close();
            } catch (IOException e) {
                // already closed
            }
        }).start();
    }

    private void follow(Listener listener) throws Exception {
        String topic = load(listener);
        try (Socket live = new Socket(config().getString("url").replaceFirst("http", "ws")
                + "/realtime/v1/websocket?vsn=1.0.0&apikey=" + config().getString("key"), SILENCE)) {
            socket = live;
            live.send(message("realtime:" + topic, "phx_join", new JSONObject().put("config", new JSONObject().put("private", false))));
            Thread beat = new Thread(() -> {
                try {
                    while (true) {
                        Thread.sleep(BEAT);
                        live.send(message("phoenix", "heartbeat", new JSONObject()));
                    }
                } catch (Exception e) {
                    // the connection is over, and so is this
                }
            }, "beat");
            beat.start();
            try {
                for (String text; running && (text = live.next()) != null; ) {
                    JSONObject got = new JSONObject(text), payload = got.getJSONObject("payload");
                    if (got.getString("topic").equals("phoenix")) continue;
                    switch (got.getString("event")) {
                        case "phx_reply":
                            if (!payload.getString("status").equals("ok")) throw new IOException("join: " + payload);
                            // joined: what changed on the way in is in the full copy
                            if (!load(listener).equals(topic)) return;
                            break;
                        case "broadcast":
                            JSONObject change = payload.getJSONObject("payload");
                            if (payload.getString("event").equals("press")) {
                                listener.onPress(change);
                                break;
                            }
                            if (!change.optBoolean("fetch")) tell(listener, change.getJSONObject("state"));
                            else if (!load(listener).equals(topic)) return;
                            break;
                        case "phx_error":
                        case "phx_close":
                            return;
                        default:
                    }
                }
            } finally {
                beat.interrupt();
            }
        }
    }

    private static String message(String topic, String event, JSONObject payload) throws Exception {
        return new JSONObject().put("topic", topic).put("event", event).put("payload", payload).put("ref", "1").toString();
    }

    /** A full copy. Returns the channel to listen on. */
    private String load(Listener listener) throws Exception {
        JSONObject home = (JSONObject) call("fetch_home", new JSONObject());
        tell(listener, home.getJSONObject("state"));
        return home.getString("topic");
    }

    private void tell(Listener listener, JSONObject state) {
        String text = state.toString();
        if (text.equals(told)) return;
        told = text;
        listener.onState(state);
    }

    /** Sends what the phone should know about this box, stamped with the server's clock. */
    void tv(JSONObject status) throws Exception {
        status.put("seen", new JSONObject().put("now", true));
        JSONArray changes = new JSONArray();
        for (Iterator<String> keys = status.keys(); keys.hasNext(); ) {
            String key = keys.next();
            changes.put(new JSONArray().put(new JSONArray().put(key)).put(status.get(key)));
        }
        call("change_home", new JSONObject().put("changes", changes));
    }

    /** A new six-digit code, good for five minutes, that lets one more phone in. */
    String pair() throws Exception {
        return (String) call("new_code", new JSONObject());
    }

    Object photo(String id) throws Exception {
        return call("get_photo", new JSONObject().put("id", id));
    }

    private Object call(String name, JSONObject args) throws Exception {
        return rpc(name, args.put("token", token()));
    }

    private synchronized String token() throws Exception {
        String token = store.get("token");
        if (token == null) store.put("token", token = (String) rpc("start_home", new JSONObject()));
        return token;
    }

    private Object rpc(String name, JSONObject args) throws Exception {
        HttpURLConnection http = open(config().getString("url") + "/rest/v1/rpc/" + name);
        http.setRequestProperty("apikey", config().getString("key"));
        http.setRequestProperty("content-type", "application/json");
        http.setDoOutput(true);
        try (OutputStream out = http.getOutputStream()) {
            out.write(args.toString().getBytes("UTF-8"));
        }
        String answer = finish(http);
        return answer.isEmpty() ? null : new JSONTokener(answer).nextValue();
    }

    /** The site says which database to use, so changing it never needs a new app on the box. */
    private synchronized JSONObject config() throws Exception {
        if (config != null) return config;
        try {
            String fresh = finish(open(base + "/config.json"));
            config = new JSONObject(fresh);
            store.put("config", fresh);
        } catch (IOException e) {
            if (store.get("config") == null) throw e;
            config = new JSONObject(store.get("config"));
        }
        return config;
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL(url).openConnection();
        http.setConnectTimeout(10_000);
        http.setReadTimeout(20_000);
        return http;
    }

    private static InputStream body(HttpURLConnection http) throws IOException {
        int status = http.getResponseCode();
        if (status / 100 != 2) throw new IOException("HTTP " + status + " " + http.getURL().getPath());
        return http.getInputStream();
    }

    private static String finish(HttpURLConnection http) throws IOException {
        try (InputStream in = body(http)) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int read; (read = in.read(buffer)) > 0; ) bytes.write(buffer, 0, read);
            return bytes.toString("UTF-8");
        } finally {
            http.disconnect();
        }
    }
}
