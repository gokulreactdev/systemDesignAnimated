import java.util.*;

class Heaps {
    static List<Integer> kLargest(int[] nums, int k) {
        PriorityQueue<Integer> heap = new PriorityQueue<>();   // min-heap of the k largest so far
        for (int x : nums) {
            heap.offer(x);
            if (heap.size() > k) heap.poll();                  // drop the smallest
        }
        List<Integer> out = new ArrayList<>(heap);
        out.sort(Collections.reverseOrder());
        return out;
    }

    static List<Integer> mergeKSorted(int[][] lists) {
        // entries are {value, list, index}, ordered by value
        PriorityQueue<int[]> heap = new PriorityQueue<>(Comparator.comparingInt(e -> e[0]));
        for (int i = 0; i < lists.length; i++)
            if (lists[i].length > 0) heap.offer(new int[]{lists[i][0], i, 0});
        List<Integer> out = new ArrayList<>();
        while (!heap.isEmpty()) {
            int[] e = heap.poll();
            int i = e[1], j = e[2];
            out.add(e[0]);
            if (j + 1 < lists[i].length) heap.offer(new int[]{lists[i][j + 1], i, j + 1});
        }
        return out;
    }

    public static void main(String[] args) {
        System.out.println(kLargest(new int[]{9, 4, 7, 1, 8, 2, 6, 3}, 3));             // [9, 8, 7]
        System.out.println(mergeKSorted(new int[][]{{1, 4, 9}, {2, 3, 8}, {5, 7}}));     // [1, 2, 3, 4, 5, 7, 8, 9]
    }
}
