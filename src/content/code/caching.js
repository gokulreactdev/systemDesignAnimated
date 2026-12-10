// A Map remembers insertion order, so the first key is always the least recently used.
class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.data = new Map();                    // oldest first
  }

  get(key) {
    if (!this.data.has(key)) return undefined; // miss: caller loads from the database
    const value = this.data.get(key);
    this.data.delete(key);                     // move to the end:
    this.data.set(key, value);                 // now the most recently used
    return value;
  }

  put(key, value) {
    this.data.delete(key);
    this.data.set(key, value);
    if (this.data.size > this.capacity) {
      this.data.delete(this.data.keys().next().value);   // evict least recently used
    }
  }
}

async function getProduct(cache, db, productId) {         // cache-aside
  let item = cache.get(productId);
  if (item === undefined) {
    item = await db.load(productId);
    cache.put(productId, item);
  }
  return item;
}

const cache = new LRUCache(2);
cache.put("a", 1); cache.put("b", 2);
cache.get("a");                 // "a" is now the most recent
cache.put("c", 3);              // evicts "b"
console.log([...cache.data.keys()].join(" "));   // a c
