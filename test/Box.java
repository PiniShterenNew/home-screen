package il.pini.home;
import com.sun.net.httpserver.*; import java.net.*; import java.util.*; import java.util.concurrent.*; import org.json.*;
/** Runs the box's real connection code on a computer, with a small door for the test. */
public class Box {
    public static void main(String[] a) throws Exception {
        String proxy = System.getenv("HTTPS_PROXY");
        if (proxy != null) {
            String[] px = proxy.replaceAll("https?://","").replace("/","").split(":");
            il.pini.home.Socket.dialer = (host, port) -> { java.net.Socket s = new java.net.Socket(px[0], Integer.parseInt(px[1])); s.getOutputStream().write(("CONNECT "+host+":"+port+" HTTP/1.1\r\nHost: "+host+"\r\n\r\n").getBytes()); String h=""; while(!h.endsWith("\r\n\r\n")) h+=(char)s.getInputStream().read(); if(!h.contains(" 200")) throw new java.io.IOException(h); return s; };
        }
        Map<String,String> kept = new ConcurrentHashMap<>();
        Cloud cloud = new Cloud(a.length > 0 ? a[0] : "http://127.0.0.1:5720", new Cloud.Store(){ public String get(String k){return kept.get(k);} public void put(String k,String v){kept.put(k,v);} });
        String[] state = {null}; int[] events = {0}; List<String> presses = Collections.synchronizedList(new ArrayList<>());
        new Thread(() -> cloud.listen(new Cloud.Listener() { public void onState(JSONObject s) { state[0] = s.toString(); events[0]++; } public void onPress(JSONObject p) { presses.add((p.optString("action") + " " + p.optString("value")).trim()); } })).start();
        HttpServer http = HttpServer.create(new InetSocketAddress("127.0.0.1", 5721), 0);
        http.setExecutor(Executors.newCachedThreadPool());
        http.createContext("/", x -> {
            String p = x.getRequestURI().getPath(), out;
            try {
                if (p.equals("/state")) out = String.valueOf(state[0]);
                else if (p.equals("/events")) out = "" + events[0];
                else if (p.equals("/presses")) { out = new JSONArray(presses).toString(); presses.clear(); }
                else if (p.equals("/pair")) out = cloud.pair();
                else if (p.startsWith("/photo/")) out = String.valueOf(cloud.photo(p.substring(7)));
                else { cloud.tv(new JSONObject(new String(x.getRequestBody().readAllBytes(), "UTF-8"))); out = "ok"; }
            } catch (Exception e) { out = "ERR " + e; }
            byte[] b = out.getBytes("UTF-8"); x.sendResponseHeaders(200, b.length); x.getResponseBody().write(b); x.close();
        });
        http.start();
    }
}
