import java.util.*;

class Traversal {
    static final Map<String, List<String>> graph = Map.of(
        "A", List.of("B", "C", "H"), "B", List.of("A", "D"), "C", List.of("A", "D", "E", "H"),
        "D", List.of("B", "C", "F", "G"), "E", List.of("C", "G", "I"), "F", List.of("D", "G"),
        "G", List.of("D", "E", "F", "I"), "H", List.of("A", "C"), "I", List.of("E", "G"));

    static List<String> bfs(String start) {
        Set<String> seen = new HashSet<>(Set.of(start));
        List<String> order = new ArrayList<>();
        Deque<String> q = new ArrayDeque<>(List.of(start));
        while (!q.isEmpty()) {
            String node = q.poll();
            order.add(node);
            for (String nb : graph.get(node)) {
                if (seen.add(nb)) q.offer(nb);   // add() is false if already seen: mark when enqueued
            }
        }
        return order;
    }

    static List<String> dfs(String node, Set<String> seen) {   // LinkedHashSet keeps visit order
        seen.add(node);
        for (String nb : graph.get(node)) {
            if (!seen.contains(nb)) dfs(nb, seen);
        }
        return new ArrayList<>(seen);
    }

    public static void main(String[] args) {
        System.out.println(bfs("A"));                         // [A, B, C, H, D, E, F, G, I]
        System.out.println(dfs("A", new LinkedHashSet<>()));  // [A, B, D, C, E, G, F, I, H]
    }
}
