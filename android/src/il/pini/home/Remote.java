package il.pini.home;

import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.ConnectException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Base64;
import javax.crypto.Cipher;

/**
 * Presses keys in any app. Only the shell user may do that, so this reaches the
 * box's own debugging port, once the owner allowed it on screen, and keeps the
 * small Keys program running there while the phone's remote is in use.
 */
class Remote {
    private static final int LINGER = 600_000, CNXN = 0x4e584e43, AUTH = 0x48545541, OPEN = 0x4e45504f, OKAY = 0x59414b4f, WRTE = 0x45545257, CLSE = 0x45534c43;
    private static final byte[] SHA1 = { 0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14 };
    private final Cloud.Store store;
    private final String apk;
    private Socket socket;
    private DataInputStream in;
    private OutputStream out;
    private int theirs;
    private volatile long used;
    /** "ready", "ask" when the owner has not allowed it yet, "off" when debugging is off, or null before the first try. */
    volatile String status;

    Remote(Cloud.Store store, String apk) {
        this.store = store;
        this.apk = apk;
    }

    /** Connects if needed. Without ask it never makes the television show a question. */
    synchronized void attend(boolean ask) throws Exception {
        used = System.currentTimeMillis();
        if (socket != null) return;
        Socket s = new Socket();
        try {
            s.setTcpNoDelay(true);
            s.connect(new InetSocketAddress("127.0.0.1", 5555), 3_000);
            s.setSoTimeout(8_000);
            in = new DataInputStream(s.getInputStream());
            out = s.getOutputStream();
            greet(s, ask);
            send(OPEN, 1, 0, ("exec:CLASSPATH=" + apk + " exec app_process / il.pini.home.Keys 2>&1\0").getBytes("UTF-8"));
            for (StringBuilder said = new StringBuilder(); said.indexOf("ready") < 0; ) {
                Packet p = read();
                if (p.kind == OKAY) theirs = p.a;
                if (p.kind == CLSE) throw new IOException("keys: " + said);
                if (p.kind != WRTE) continue;
                said.append(new String(p.data, "UTF-8"));
                send(OKAY, 1, theirs, new byte[0]);
            }
            s.setSoTimeout(0);
        } catch (Exception e) {
            if (e instanceof ConnectException) status = "off";
            s.close();
            throw e;
        }
        status = "ready";
        socket = s;
        new Thread(() -> follow(s), "keys-line").start();
        new Thread(() -> {
            try {
                while (System.currentTimeMillis() - used < LINGER) Thread.sleep(30_000);
                s.close();
            } catch (Exception e) {
                // closed already
            }
        }, "keys-rest").start();
    }

    private void greet(Socket s, boolean ask) throws Exception {
        send(CNXN, 0x01000000, 4096, "host::\0".getBytes("UTF-8"));
        boolean signed = false;
        for (Packet p = read(); p.kind != CNXN; p = read()) {
            if (p.kind != AUTH) throw new IOException("unexpected answer");
            if (!signed) {
                signed = true;
                Cipher rsa = Cipher.getInstance("RSA/ECB/PKCS1Padding");
                rsa.init(Cipher.ENCRYPT_MODE, key());
                rsa.update(SHA1);
                send(AUTH, 2, 0, rsa.doFinal(p.data));
            } else {
                status = "ask";
                if (!ask) throw new IOException("not allowed yet");
                s.setSoTimeout(90_000);
                send(AUTH, 3, 0, (store.get("adbPublic") + " home-screen\0").getBytes("UTF-8"));
                ask = false;
            }
        }
    }

    private void follow(Socket s) {
        try {
            for (Packet p = read(); p.kind != CLSE; p = read()) if (p.kind == WRTE) send(OKAY, 1, theirs, new byte[0]);
        } catch (IOException e) {
            // ended
        }
        synchronized (this) {
            if (socket == s) socket = null;
        }
        try {
            s.close();
        } catch (IOException e) {
            // closed already
        }
    }

    /** "k 19" a press, "h 19" a long one, "t words" typing in English. */
    void press(String line) throws Exception {
        attend(false);
        send(WRTE, 1, theirs, (line.replace('\n', ' ') + "\n").getBytes("UTF-8"));
    }

    synchronized void stop() {
        try {
            if (socket != null) socket.close();
        } catch (IOException e) {
            // closed already
        }
    }

    /* ---------- the line ---------- */
    private static class Packet {
        int kind, a;
        byte[] data;
    }

    private Packet read() throws IOException {
        byte[] head = new byte[24];
        in.readFully(head);
        ByteBuffer b = ByteBuffer.wrap(head).order(ByteOrder.LITTLE_ENDIAN);
        Packet p = new Packet();
        p.kind = b.getInt();
        p.a = b.getInt();
        p.data = new byte[b.getInt(12)];
        in.readFully(p.data);
        return p;
    }

    private void send(int kind, int a, int b, byte[] data) throws IOException {
        int sum = 0;
        for (byte x : data) sum += x & 255;
        byte[] all = ByteBuffer.allocate(24 + data.length).order(ByteOrder.LITTLE_ENDIAN)
                .putInt(kind).putInt(a).putInt(b).putInt(data.length).putInt(sum).putInt(~kind).put(data).array();
        synchronized (out) {
            out.write(all);
            out.flush();
        }
    }

    /* ---------- this app's key, made once ---------- */
    private PrivateKey key() throws Exception {
        if (store.get("adbKey") == null) {
            KeyPairGenerator maker = KeyPairGenerator.getInstance("RSA");
            maker.initialize(2048);
            KeyPair pair = maker.generateKeyPair();
            BigInteger n = ((RSAPublicKey) pair.getPublic()).getModulus(), word = BigInteger.ONE.shiftLeft(32);
            // the layout Android's debugging bridge expects of a public key
            ByteBuffer b = ByteBuffer.allocate(524).order(ByteOrder.LITTLE_ENDIAN);
            b.putInt(64).putInt(word.subtract(n.modInverse(word)).intValue());
            b.put(backwards(n)).put(backwards(BigInteger.ONE.shiftLeft(4096).mod(n))).putInt(65537);
            store.put("adbPublic", Base64.getEncoder().encodeToString(b.array()));
            store.put("adbKey", Base64.getEncoder().encodeToString(pair.getPrivate().getEncoded()));
        }
        return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(store.get("adbKey"))));
    }

    private static byte[] backwards(BigInteger n) {
        byte[] big = n.toByteArray(), out = new byte[256];
        for (int i = 0; i < 256 && i < big.length; i++) out[i] = big[big.length - 1 - i];
        return out;
    }
}
