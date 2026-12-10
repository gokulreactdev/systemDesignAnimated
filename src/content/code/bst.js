class Node {
  constructor(val) {
    this.val = val;
    this.left = this.right = null;
  }
}

function insert(node, v) {
  if (node === null) return new Node(v);
  if (v < node.val) node.left = insert(node.left, v);
  else if (v > node.val) node.right = insert(node.right, v);
  return node;
}

function search(node, v) {
  while (node && node.val !== v) node = v < node.val ? node.left : node.right;
  return node;
}

function inorder(node, out = []) {
  if (node) {
    inorder(node.left, out);
    out.push(node.val);
    inorder(node.right, out);
  }
  return out;
}

function levelOrder(root) {
  const out = [], q = root ? [root] : [];
  for (let i = 0; i < q.length; i++) {     // q[i] is the front of the queue
    const node = q[i];
    out.push(node.val);
    if (node.left) q.push(node.left);
    if (node.right) q.push(node.right);
  }
  return out;
}

let root = null;
for (const v of [8, 3, 10, 1, 6, 14, 4, 7, 13]) root = insert(root, v);
console.log(inorder(root).join(" "));      // 1 3 4 6 7 8 10 13 14
console.log(levelOrder(root).join(" "));   // 8 3 10 1 6 14 4 7 13
console.log(search(root, 6) !== null);     // true
