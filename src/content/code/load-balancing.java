import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

class Balancer {
    private final Map<String, Integer> active = new HashMap<>();   // requests in progress
    private final Set<String> healthy = new LinkedHashSet<>();

    Balancer(List<String> servers) {
        for (String s : servers) { active.put(s, 0); healthy.add(s); }
    }

    String leastConnections() {
        return Collections.min(healthy, Comparator.comparingInt(active::get));
    }

    String twoChoices() {
        List<String> pool = new ArrayList<>(healthy);
        if (pool.size() < 2) return pool.isEmpty() ? null : pool.get(0);   // nothing to compare
        var rnd = ThreadLocalRandom.current();
        int i = rnd.nextInt(pool.size());
        int j = rnd.nextInt(pool.size() - 1);
        if (j >= i) j++;                                           // two different servers
        String a = pool.get(i), b = pool.get(j);
        return active.get(a) <= active.get(b) ? a : b;
    }

    void start(String server) { active.merge(server, 1, Integer::sum); }
    void finish(String server) { active.merge(server, -1, Integer::sum); }
    void healthCheckFailed(String server) { healthy.remove(server); }

    public static void main(String[] args) {
        Balancer lb = new Balancer(List.of("s1", "s2", "s3"));
        lb.start("s1"); lb.start("s1"); lb.start("s2");
        System.out.println(lb.leastConnections());   // s3
        lb.healthCheckFailed("s3");
        System.out.println(lb.leastConnections());   // s2
    }
}
