function nQueens(n) {
  const cols = new Set(), diag = new Set(), anti = new Set();
  const board = new Array(n).fill(-1), out = [];

  function solve(row) {
    if (row === n) { out.push([...board]); return; }
    for (let c = 0; c < n; c++) {
      if (cols.has(c) || diag.has(row - c) || anti.has(row + c)) continue;   // attacked: prune
      cols.add(c); diag.add(row - c); anti.add(row + c);
      board[row] = c;
      solve(row + 1);
      cols.delete(c); diag.delete(row - c); anti.delete(row + c);
    }
  }

  solve(0);
  return out;
}

function subsets(items) {
  const out = [], cur = [];
  function go(i) {
    if (i === items.length) { out.push([...cur]); return; }
    cur.push(items[i]); go(i + 1);   // take it
    cur.pop();          go(i + 1);   // leave it
  }
  go(0);
  return out;
}

console.log(nQueens(8).length);        // 92
console.log(subsets([1, 2, 3]).length); // 8
