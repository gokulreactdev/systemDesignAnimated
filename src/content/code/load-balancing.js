class Balancer {
  constructor(servers) {
    this.active = new Map(servers.map(s => [s, 0]));   // requests in progress
    this.healthy = new Set(servers);
  }

  leastConnections() {
    let best = null;
    for (const s of this.healthy) {
      if (best === null || this.active.get(s) < this.active.get(best)) best = s;
    }
    return best;
  }

  twoChoices() {
    const pool = [...this.healthy];
    if (pool.length < 2) return pool[0] ?? null;        // nothing to compare
    const i = Math.floor(Math.random() * pool.length);
    let j = Math.floor(Math.random() * (pool.length - 1));
    if (j >= i) j++;                                    // two different servers
    const a = pool[i], b = pool[j];
    return this.active.get(a) <= this.active.get(b) ? a : b;
  }

  start(server) { this.active.set(server, this.active.get(server) + 1); }
  finish(server) { this.active.set(server, this.active.get(server) - 1); }
  healthCheckFailed(server) { this.healthy.delete(server); }
}

const lb = new Balancer(["s1", "s2", "s3"]);
lb.start("s1"); lb.start("s1"); lb.start("s2");
console.log(lb.leastConnections());   // s3
lb.healthCheckFailed("s3");
console.log(lb.leastConnections());   // s2
