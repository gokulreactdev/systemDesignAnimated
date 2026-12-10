const graph = {
  A: ["B", "C", "H"], B: ["A", "D"], C: ["A", "D", "E", "H"],
  D: ["B", "C", "F", "G"], E: ["C", "G", "I"], F: ["D", "G"],
  G: ["D", "E", "F", "I"], H: ["A", "C"], I: ["E", "G"],
};

function bfs(start) {
  const seen = new Set([start]), order = [], q = [start];
  for (let i = 0; i < q.length; i++) {     // q[i] is the front of the queue
    const node = q[i];
    order.push(node);
    for (const nb of graph[node]) {
      if (!seen.has(nb)) {
        seen.add(nb);                      // mark when enqueued
        q.push(nb);
      }
    }
  }
  return order;
}

function dfs(node, seen = new Set()) {     // a Set keeps insertion order
  seen.add(node);
  for (const nb of graph[node]) {
    if (!seen.has(nb)) dfs(nb, seen);
  }
  return [...seen];
}

console.log(bfs("A").join(" "));   // A B C H D E F G I
console.log(dfs("A").join(" "));   // A B D C E G F I H
