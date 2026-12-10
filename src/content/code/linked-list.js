class Node {
  constructor(val, next = null) {
    this.val = val;
    this.next = next;
  }
}

function reverse(head) {
  let prev = null, curr = head;
  while (curr) {
    const nxt = curr.next;   // 1. remember the rest
    curr.next = prev;        // 2. flip the arrow
    prev = curr;             // 3. step both forward
    curr = nxt;
  }
  return prev;
}

function reverseRecursive(head) {
  if (head === null || head.next === null) return head;
  const newHead = reverseRecursive(head.next);
  head.next.next = head;     // the node after me points back to me
  head.next = null;
  return newHead;
}

function toArray(head) {
  const out = [];
  for (let n = head; n; n = n.next) out.push(n.val);
  return out;
}

const list = new Node(1, new Node(2, new Node(3)));
console.log(toArray(reverse(list)).join(" -> "));   // 3 -> 2 -> 1
