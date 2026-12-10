function lcs(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  // walk back to recover one answer
  const out = [];
  let i = m, j = n;
  while (i && j) {
    if (a[i - 1] === b[j - 1]) { out.push(a[i - 1]); i--; j--; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return out.reverse().join("");
}

function lcsLen(a, b) {
  const memo = new Map();                 // top-down: remember each (i, j)
  const go = (i, j) => {
    if (i === a.length || j === b.length) return 0;
    const key = i * (b.length + 1) + j;
    if (!memo.has(key)) {
      memo.set(key, a[i] === b[j] ? 1 + go(i + 1, j + 1) : Math.max(go(i + 1, j), go(i, j + 1)));
    }
    return memo.get(key);
  };
  return go(0, 0);
}

console.log(lcs("ABCBDAB", "BDCABA"));      // BCBA
console.log(lcsLen("ABCBDAB", "BDCABA"));   // 4
