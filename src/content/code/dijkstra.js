// A small binary heap of [distance, node] pairs, smallest distance on top.
class PQ {
  a = [];
  get size() { return this.a.length; }
  push(x) {
    const a = this.a;
    a.push(x);
    for (let i = a.length - 1, p; i > 0 && a[i][0] < a[(p = (i - 1) >> 1)][0]; i = p) [a[i], a[p]] = [a[p], a[i]];
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

// graph: { node: [[neighbor, weight], ...] } with weights >= 0
function dijkstra(graph, start) {
  const dist = {}, prev = {};
  for (const node in graph) dist[node] = Infinity;
  dist[start] = 0;
  const pq = new PQ();
  pq.push([0, start]);
  while (pq.size) {
    const [d, u] = pq.pop();
    if (d > dist[u]) continue;                  // stale entry
    for (const [v, w] of graph[u]) {
      if (d + w < dist[v]) {
        dist[v] = d + w;
        prev[v] = u;
        pq.push([dist[v], v]);
      }
    }
  }
  return { dist, prev };
}

function pathTo(prev, start, target) {
  if (target !== start && !(target in prev)) return null;   // no route
  const path = [target];
  while (path.at(-1) !== start) path.push(prev[path.at(-1)]);
  return path.reverse();
}

const g = {
  A: [["B", 4], ["C", 1]], B: [["D", 1]], C: [["B", 2], ["D", 5]], D: [],
};
const { dist, prev } = dijkstra(g, "A");
console.log(dist.D, pathTo(prev, "A", "D").join(" -> "));   // 4 A -> C -> B -> D
