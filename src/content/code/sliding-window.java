import java.util.HashMap;
import java.util.Map;

class SlidingWindow {
    static int longestUnique(String s) {
        Map<Character, Integer> seen = new HashMap<>();   // char -> last index where it appeared
        int left = 0, best = 0;
        for (int right = 0; right < s.length(); right++) {
            char ch = s.charAt(right);
            Integer last = seen.get(ch);
            if (last != null && last >= left) {
                left = last + 1;                          // jump past the repeat
            }
            seen.put(ch, right);
            best = Math.max(best, right - left + 1);
        }
        return best;
    }

    public static void main(String[] args) {
        System.out.println(longestUnique("abcabcbb"));   // 3 ("abc")
    }
}
