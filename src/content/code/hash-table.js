// A tiny chained hash map (JavaScript's built-in Map does this for you).
class ChainedHashMap {
  constructor(size = 8) {
    this.buckets = Array.from({ length: size }, () => []);
    this.count = 0;
  }

  #index(key) {
    let h = 0;
    for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h % this.buckets.length;
  }

  put(key, value) {
    const bucket = this.buckets[this.#index(key)];
    for (const pair of bucket) {
      if (pair[0] === key) { pair[1] = value; return; }
    }
    bucket.push([key, value]);
    this.count++;
    if (this.count / this.buckets.length > 0.75) this.#resize();
  }

  get(key) {
    for (const [k, v] of this.buckets[this.#index(key)]) {
      if (k === key) return v;
    }
    return undefined;
  }

  #resize() {
    const old = this.buckets;
    this.buckets = Array.from({ length: old.length * 2 }, () => []);
    this.count = 0;
    for (const bucket of old) for (const [k, v] of bucket) this.put(k, v);
  }
}

const m = new ChainedHashMap();
for (let i = 0; i < 20; i++) m.put("key" + i, i);
console.log(m.get("key7"), m.buckets.length);   // 7 32
