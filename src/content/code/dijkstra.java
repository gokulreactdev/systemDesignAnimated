import java.util.*;

class Dijkstra {
    record Edge(String to, int weight) {}
    record Entry(int dist, String node) {}

    // graph: node -> edges, with weights >= 0. Fills prev and returns the distances.
    static Map<String, Integer> dijkstra(Map<String, List<Edge>> graph, String start, Map<String, String> prev) {
        Map<String, Integer> dist = new HashMap<>();
        for (String node : graph.keySet()) dist.put(node, Integer.MAX_VALUE);
        dist.put(start, 0);
        PriorityQueue<Entry> pq = new PriorityQueue<>(Comparator.comparingInt(Entry::dist));
        pq.offer(new Entry(0, start));
        while (!pq.isEmpty()) {
            Entry e = pq.poll();
            int d = e.dist();
            String u = e.node();
            if (d > dist.get(u)) continue;                 // stale entry
            for (Edge edge : graph.get(u)) {
                if (d + edge.weight() < dist.get(edge.to())) {
                    dist.put(edge.to(), d + edge.weight());
                    prev.put(edge.to(), u);
                    pq.offer(new Entry(d + edge.weight(), edge.to()));
                }
            }
        }
        return dist;
    }

    static List<String> pathTo(Map<String, String> prev, String start, String target) {
        if (!target.equals(start) && !prev.containsKey(target)) return List.of();   // no route
        LinkedList<String> path = new LinkedList<>(List.of(target));
        while (!path.getFirst().equals(start)) path.addFirst(prev.get(path.getFirst()));
        return path;
    }

    public static void main(String[] args) {
        Map<String, List<Edge>> g = Map.of(
            "A", List.of(new Edge("B", 4), new Edge("C", 1)),
            "B", List.of(new Edge("D", 1)),
            "C", List.of(new Edge("B", 2), new Edge("D", 5)),
            "D", List.of());
        Map<String, String> prev = new HashMap<>();
        Map<String, Integer> dist = dijkstra(g, "A", prev);
        System.out.println(dist.get("D") + " " + pathTo(prev, "A", "D"));   // 4 [A, C, B, D]
    }
}
