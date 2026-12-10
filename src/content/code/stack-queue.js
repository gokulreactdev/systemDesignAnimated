function balanced(s) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];                       // push and pop at the end: O(1)
  for (const ch of s) {
    if ("([{".includes(ch)) stack.push(ch);
    else if (ch in pairs) {
      if (stack.length === 0 || stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}

// Array.shift() is O(n), so a queue keeps a moving head index instead.
class Queue {
  #items = [];
  #head = 0;
  enqueue(x) { this.#items.push(x); }
  dequeue() { return this.size > 0 ? this.#items[this.#head++] : undefined; }
  get size() { return this.#items.length - this.#head; }
}

const q = new Queue();
q.enqueue(4); q.enqueue(7);
console.log(q.dequeue());          // 4, first in first out
console.log(balanced("{[()]}"));   // true
