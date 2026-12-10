import java.util.*;

class BigO {
    static int constant(int[] a) { return a[0]; }                 // O(1)

    static int logarithmic(int n) {                               // O(log n): halve until nothing is left
        int steps = 0;
        while (n > 1) {
            n /= 2;
            steps++;
        }
        return steps;
    }

    static long linear(int[] a) {                                 // O(n)
        long sum = 0;
        for (int x : a) sum += x;
        return sum;
    }

    static int[] linearithmic(int[] a) {                          // O(n log n)
        int[] b = a.clone();
        Arrays.sort(b);
        return b;
    }

    static List<int[]> quadratic(int[] a) {                       // O(n^2): every pair
        List<int[]> out = new ArrayList<>();
        for (int x : a)
            for (int y : a) out.add(new int[]{x, y});
        return out;
    }

    static List<List<Integer>> exponential(List<Integer> a) {     // O(2^n): every subset
        if (a.isEmpty()) return new ArrayList<>(List.of(List.of()));
        List<List<Integer>> rest = exponential(a.subList(1, a.size()));
        List<List<Integer>> out = new ArrayList<>(rest);
        for (List<Integer> s : rest) {
            List<Integer> withFirst = new ArrayList<>(List.of(a.get(0)));
            withFirst.addAll(s);
            out.add(withFirst);
        }
        return out;
    }

    public static void main(String[] args) {
        System.out.println(logarithmic(1024));                      // 10
        System.out.println(quadratic(new int[]{1, 2, 3}).size());   // 9
        System.out.println(exponential(List.of(1, 2, 3)).size());   // 8
    }
}
