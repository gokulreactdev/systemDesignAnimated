class LinkedList {
    static class Node {
        int val;
        Node next;
        Node(int val, Node next) { this.val = val; this.next = next; }
    }

    static Node reverse(Node head) {
        Node prev = null, curr = head;
        while (curr != null) {
            Node nxt = curr.next;   // 1. remember the rest
            curr.next = prev;       // 2. flip the arrow
            prev = curr;            // 3. step both forward
            curr = nxt;
        }
        return prev;
    }

    static Node reverseRecursive(Node head) {
        if (head == null || head.next == null) return head;
        Node newHead = reverseRecursive(head.next);
        head.next.next = head;      // the node after me points back to me
        head.next = null;
        return newHead;
    }

    public static void main(String[] args) {
        Node list = new Node(1, new Node(2, new Node(3, null)));
        StringBuilder sb = new StringBuilder();
        for (Node n = reverse(list); n != null; n = n.next) sb.append(n.val).append(n.next != null ? " -> " : "");
        System.out.println(sb);     // 3 -> 2 -> 1
    }
}
