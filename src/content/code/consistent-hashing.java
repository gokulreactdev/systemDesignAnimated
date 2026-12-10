import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.TreeMap;

class HashRing {
    private final int vnodes;
    private final TreeMap<Long, String> ring = new TreeMap<>();   // sorted position -> server

    HashRing(int vnodes) { this.vnodes = vnodes; }

    // First 8 bytes of MD5 as a number: a position on the ring.
    static long h(String s) {
        try {
            byte[] d = MessageDigest.getInstance("MD5").digest(s.getBytes(StandardCharsets.UTF_8));
            long v = 0;
            for (int i = 0; i < 8; i++) v = (v << 8) | (d[i] & 0xff);
            return v;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    void add(String server) {
        for (int i = 0; i < vnodes; i++) ring.put(h(server + "#" + i), server);
    }

    void remove(String server) {
        for (int i = 0; i < vnodes; i++) ring.remove(h(server + "#" + i));
    }

    String get(String key) {
        Map.Entry<Long, String> e = ring.ceilingEntry(h(key));   // first server clockwise
        return (e != null ? e : ring.firstEntry()).getValue();   // past the end: wrap around
    }

    public static void main(String[] args) {
        HashRing ring = new HashRing(100);
        for (String s : new String[]{"db1", "db2", "db3"}) ring.add(s);
        System.out.println(ring.get("user:42"));   // one of db1, db2, db3, the same every time
    }
}
