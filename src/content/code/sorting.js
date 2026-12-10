function mergeSort(a) {
  if (a.length <= 1) return a;
  const mid = Math.floor(a.length / 2);
  const left = mergeSort(a.slice(0, mid)), right = mergeSort(a.slice(mid));
  const out = [];
  let i = 0, j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) out.push(left[i++]);   // <= keeps it stable
    else out.push(right[j++]);
  }
  return out.concat(left.slice(i), right.slice(j));
}

function quickSort(a, lo = 0, hi = a.length - 1) {
  if (lo >= hi) return a;
  const pivot = a[hi];
  let i = lo;
  for (let j = lo; j < hi; j++) {
    if (a[j] < pivot) {
      [a[i], a[j]] = [a[j], a[i]];
      i++;
    }
  }
  [a[i], a[hi]] = [a[hi], a[i]];                   // pivot lands in its final place
  quickSort(a, lo, i - 1);
  quickSort(a, i + 1, hi);
  return a;
}

console.log(mergeSort([5, 2, 9, 1, 5, 6]).join(" ")); // 1 2 5 5 6 9
console.log(quickSort([5, 2, 9, 1, 5, 6]).join(" ")); // 1 2 5 5 6 9
