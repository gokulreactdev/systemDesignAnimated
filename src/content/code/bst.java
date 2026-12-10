import java.util.*;

class BST {
    static class Node {
        int val;
        Node left, right;
        Node(int val) { this.val = val; }
    }

    static Node insert(Node node, int v) {
        if (node == null) return new Node(v);
        if (v < node.val) node.left = insert(node.left, v);
        else if (v > node.val) node.right = insert(node.right, v);
        return node;
    }

    static Node search(Node node, int v) {
        while (node != null && node.val != v) node = v < node.val ? node.left : node.right;
        return node;
    }

    static List<Integer> inorder(Node node, List<Integer> out) {
        if (node != null) {
            inorder(node.left, out);
            out.add(node.val);
            inorder(node.right, out);
        }
        return out;
    }

    static List<Integer> levelOrder(Node root) {
        List<Integer> out = new ArrayList<>();
        Deque<Node> q = new ArrayDeque<>();
        if (root != null) q.offer(root);
        while (!q.isEmpty()) {
            Node node = q.poll();
            out.add(node.val);
            if (node.left != null) q.offer(node.left);
            if (node.right != null) q.offer(node.right);
        }
        return out;
    }

    public static void main(String[] args) {
        Node root = null;
        for (int v : new int[]{8, 3, 10, 1, 6, 14, 4, 7, 13}) root = insert(root, v);
        System.out.println(inorder(root, new ArrayList<>()));   // [1, 3, 4, 6, 7, 8, 10, 13, 14]
        System.out.println(levelOrder(root));                   // [8, 3, 10, 1, 6, 14, 4, 7, 13]
        System.out.println(search(root, 6) != null);            // true
    }
}
