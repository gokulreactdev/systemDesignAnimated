import { createHash } from "node:crypto";

// First 8 hex digits of MD5: a position on a ring of 2^32 slots.
const h = s => parseInt(createHash("md5").update(s).digest("hex").slice(0, 8), 16);

class HashRing {
  constructor(vnodes = 100) {
    this.vnodes = vnodes;
    this.points = [];            // sorted hash positions
    this.owner = new Map();      // position -> server
  }

  // index of the first point >= p (binary search)
  #firstAtOrAfter(p) {
    let lo = 0, hi = this.points.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.points[mid] < p) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  add(server) {
    for (let i = 0; i < this.vnodes; i++) {
      const p = h(`${server}#${i}`);
      this.points.splice(this.#firstAtOrAfter(p), 0, p);
      this.owner.set(p, server);
    }
  }

  remove(server) {
    for (let i = 0; i < this.vnodes; i++) {
      const p = h(`${server}#${i}`);
      this.points.splice(this.#firstAtOrAfter(p), 1);
      this.owner.delete(p);
    }
  }

  get(key) {
    const i = this.#firstAtOrAfter(h(key)) % this.points.length;
    return this.owner.get(this.points[i]);   // first server clockwise
  }
}

const ring = new HashRing();
for (const s of ["db1", "db2", "db3"]) ring.add(s);
console.log(ring.get("user:42"));   // one of db1, db2, db3, the same every time
