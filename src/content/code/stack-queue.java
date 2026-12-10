import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;

class StackQueue {
    static boolean balanced(String s) {
        Map<Character, Character> pairs = Map.of(')', '(', ']', '[', '}', '{');
        Deque<Character> stack = new ArrayDeque<>();   // push and pop at the front: O(1)
        for (char ch : s.toCharArray()) {
            if ("([{".indexOf(ch) >= 0) stack.push(ch);
            else if (pairs.containsKey(ch)) {
                if (stack.isEmpty()) return false;
                char open = stack.pop();               // unbox before comparing
                if (open != pairs.get(ch)) return false;
            }
        }
        return stack.isEmpty();
    }

    public static void main(String[] args) {
        Deque<Integer> q = new ArrayDeque<>();   // the same class works as a queue
        q.offer(4); q.offer(7);
        System.out.println(q.poll());            // 4, first in first out
        System.out.println(balanced("{[()]}"));  // true
    }
}
