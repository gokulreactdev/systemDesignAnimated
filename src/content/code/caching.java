import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Function;

// LinkedHashMap in access order moves each read key to the end; the eldest entry is the LRU.
class LRUCache<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;

    LRUCache(int capacity) {
        super(16, 0.75f, true);              // true = order by access, not insertion
        this.capacity = capacity;
    }

    @Override
    protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;            // evict least recently used
    }

    // cache-aside: a miss (null) loads from the database and fills the cache
    static <K, V> V getProduct(LRUCache<K, V> cache, Function<K, V> db, K productId) {
        V item = cache.get(productId);
        if (item == null) {
            item = db.apply(productId);
            cache.put(productId, item);
        }
        return item;
    }

    public static void main(String[] args) {
        LRUCache<String, Integer> cache = new LRUCache<>(2);
        cache.put("a", 1); cache.put("b", 2);
        cache.get("a");                       // "a" is now the most recent
        cache.put("c", 3);                    // evicts "b"
        System.out.println(cache.keySet());   // [a, c]
    }
}
