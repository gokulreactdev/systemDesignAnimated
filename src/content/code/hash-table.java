import java.util.ArrayList;
import java.util.List;

// A tiny chained hash map (java.util.HashMap does this for you).
class ChainedHashMap<K, V> {
    private static class Entry<K, V> {
        final K key;
        V value;
        Entry(K key, V value) { this.key = key; this.value = value; }
    }

    private List<List<Entry<K, V>>> buckets = newBuckets(8);
    private int count = 0;

    private static <K, V> List<List<Entry<K, V>>> newBuckets(int n) {
        List<List<Entry<K, V>>> b = new ArrayList<>(n);
        for (int i = 0; i < n; i++) b.add(new ArrayList<>());
        return b;
    }

    private int index(K key) {
        return Math.floorMod(key.hashCode(), buckets.size());   // hashCode can be negative
    }

    public void put(K key, V value) {
        List<Entry<K, V>> bucket = buckets.get(index(key));
        for (Entry<K, V> e : bucket) {
            if (e.key.equals(key)) { e.value = value; return; }
        }
        bucket.add(new Entry<>(key, value));
        count++;
        if ((double) count / buckets.size() > 0.75) resize();
    }

    public V get(K key) {
        for (Entry<K, V> e : buckets.get(index(key))) {
            if (e.key.equals(key)) return e.value;
        }
        return null;
    }

    private void resize() {
        List<List<Entry<K, V>>> old = buckets;
        buckets = newBuckets(old.size() * 2);
        count = 0;
        for (List<Entry<K, V>> bucket : old)
            for (Entry<K, V> e : bucket) put(e.key, e.value);
    }

    public static void main(String[] args) {
        ChainedHashMap<String, Integer> m = new ChainedHashMap<>();
        for (int i = 0; i < 20; i++) m.put("key" + i, i);
        System.out.println(m.get("key7") + " " + m.buckets.size());   // 7 32
    }
}
