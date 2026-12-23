package il.pini.home;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.URI;
import java.security.SecureRandom;
import java.util.Base64;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** A small WebSocket: text messages out and in, which is all the live channel needs. */
class Socket implements AutoCloseable {
    interface Dialer { java.net.Socket dial(String host, int port) throws IOException; }
    static Dialer dialer = (host, port) -> {
        java.net.Socket plain = new java.net.Socket();
        plain.connect(new java.net.InetSocketAddress(host, port), 10_000);
        return plain;
    };

    private static final int TEXT = 1, CLOSE = 8, PING = 9, PONG = 10;
    private final SecureRandom random = new SecureRandom();
    private final SSLSocket socket;
    private final DataInputStream in;
    private final OutputStream out;

    Socket(String url, int silence) throws IOException {
        URI at = URI.create(url);
        SSLSocket tls = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault())
                .createSocket(dialer.dial(at.getHost(), 443), at.getHost(), 443, true);
        // A bare socket does not check that the certificate belongs to this host unless told to
        SSLParameters check = tls.getSSLParameters();
        check.setEndpointIdentificationAlgorithm("HTTPS");
        tls.setSSLParameters(check);
        tls.setSoTimeout(silence);
        tls.startHandshake();
        socket = tls;
        in = new DataInputStream(new java.io.BufferedInputStream(tls.getInputStream()));
        out = tls.getOutputStream();
        byte[] key = new byte[16];
        random.nextBytes(key);
        out.write(("GET " + at.getRawPath() + "?" + at.getRawQuery() + " HTTP/1.1\r\nHost: " + at.getHost()
                + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: "
                + Base64.getEncoder().encodeToString(key) + "\r\n\r\n").getBytes("US-ASCII"));
        String status = line();
        if (!status.contains(" 101")) {
            close();
            throw new IOException("socket: " + status);
        }
        while (!line().isEmpty()) { /* the rest of the headers */ }
    }

    private String line() throws IOException {
        StringBuilder text = new StringBuilder();
        for (int c; (c = in.readUnsignedByte()) != '\n'; ) if (c != '\r') text.append((char) c);
        return text.toString();
    }

    void send(String text) throws IOException {
        frame(TEXT, text.getBytes("UTF-8"));
    }

    private synchronized void frame(int kind, byte[] data) throws IOException {
        ByteArrayOutputStream frame = new ByteArrayOutputStream();
        frame.write(0x80 | kind);
        if (data.length < 126) {
            frame.write(0x80 | data.length);
        } else {
            frame.write(0x80 | 126);
            frame.write(data.length >> 8);
            frame.write(data.length);
        }
        byte[] mask = new byte[4];
        random.nextBytes(mask);
        frame.write(mask);
        for (int i = 0; i < data.length; i++) frame.write(data[i] ^ mask[i % 4]);
        out.write(frame.toByteArray());
        out.flush();
    }

    /** The next whole message, or null once the server closed. */
    String next() throws IOException {
        ByteArrayOutputStream message = new ByteArrayOutputStream();
        while (true) {
            int head = in.readUnsignedByte(), kind = head & 15;
            long size = in.readUnsignedByte() & 127;
            if (size == 126) size = in.readUnsignedShort();
            else if (size == 127) size = in.readLong();
            if (size > 4_000_000) throw new IOException("message too big");
            byte[] data = new byte[(int) size];
            in.readFully(data);
            if (kind == CLOSE) return null;
            if (kind == PING) frame(PONG, data);
            if (kind >= CLOSE) continue;
            message.write(data);
            if ((head & 0x80) != 0) return message.toString("UTF-8");
        }
    }

    @Override
    public void close() throws IOException {
        socket.close();
    }
}
