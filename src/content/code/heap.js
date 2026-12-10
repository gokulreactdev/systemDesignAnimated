// JavaScript has no built-in heap, so here is a small binary min-heap.
class MinHeap {
  constructor(less = (a, b) => a < b) { this.a = []; this.less = less; }
  get size() { return this.a.length; }
  peek() { return this.a[0]; }

  push(x) {                                   // O(log n): sift up
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }

  pop() {                                     // O(log n): sift down
    const a = this.a, top = a[0], last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function kLargest(nums, k) {
  const heap = new MinHeap();                 // min-heap of the k largest so far
  for (const x of nums) {
    heap.push(x);
    if (heap.size > k) heap.pop();            // drop the smallest
  }
  return heap.a.sort((x, y) => y - x);
}

function mergeKSorted(lists) {
  const heap = new MinHeap((x, y) => x[0] < y[0]);   // [value, list, index]
  lists.forEach((lst, i) => { if (lst.length) heap.push([lst[0], i, 0]); });
  const out = [];
  while (heap.size) {
    const [val, i, j] = heap.pop();
    out.push(val);
    if (j + 1 < lists[i].length) heap.push([lists[i][j + 1], i, j + 1]);
  }
  return out;
}

console.log(kLargest([9, 4, 7, 1, 8, 2, 6, 3], 3).join(" "));          // 9 8 7
console.log(mergeKSorted([[1, 4, 9], [2, 3, 8], [5, 7]]).join(" "));   // 1 2 3 4 5 7 8 9
