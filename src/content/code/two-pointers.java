import java.util.Arrays;

class TwoPointers {
    // a is sorted. Returns indices {L, R} or null. O(n) time, O(1) space.
    static int[] pairWithSum(int[] a, int target) {
        int L = 0, R = a.length - 1;
        while (L < R) {
            int s = a[L] + a[R];
            if (s == target) return new int[]{L, R};
            if (s < target) L++;   // a[L] is too small for any partner
            else R--;              // a[R] is too big for any partner
        }
        return null;
    }

    public static void main(String[] args) {
        int[] a = {1, 3, 4, 6, 8, 11, 14, 17};
        System.out.println(Arrays.toString(pairWithSum(a, 19)));   // [4, 5]
    }
}
