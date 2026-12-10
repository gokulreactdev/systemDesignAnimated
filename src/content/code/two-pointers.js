// a is sorted. Returns indices [L, R] or null. O(n) time, O(1) space.
function pairWithSum(a, target) {
  let L = 0, R = a.length - 1;
  while (L < R) {
    const s = a[L] + a[R];
    if (s === target) return [L, R];
    if (s < target) L++;   // a[L] is too small for any partner
    else R--;              // a[R] is too big for any partner
  }
  return null;
}

console.log(pairWithSum([1, 3, 4, 6, 8, 11, 14, 17], 19)); // [ 4, 5 ]
