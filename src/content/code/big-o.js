const constant = a => a[0];                                // O(1)

function logarithmic(n) {                                  // O(log n): halve until nothing is left
  let steps = 0;
  while (n > 1) {
    n = Math.floor(n / 2);
    steps++;
  }
  return steps;
}

const linear = a => a.reduce((sum, x) => sum + x, 0);      // O(n)

const linearithmic = a => [...a].sort((x, y) => x - y);    // O(n log n)

const quadratic = a => a.flatMap(x => a.map(y => [x, y])); // O(n^2): every pair

function exponential(a) {                                  // O(2^n): every subset
  if (a.length === 0) return [[]];
  const rest = exponential(a.slice(1));
  return [...rest, ...rest.map(s => [a[0], ...s])];
}

console.log(logarithmic(1024));             // 10
console.log(quadratic([1, 2, 3]).length);   // 9
console.log(exponential([1, 2, 3]).length); // 8
