import java.util.Arrays;

class LCS {
    static String lcs(String a, String b) {
        int m = a.length(), n = b.length();
        int[][] dp = new int[m + 1][n + 1];
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                if (a.charAt(i - 1) == b.charAt(j - 1)) dp[i][j] = dp[i - 1][j - 1] + 1;
                else dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
            }
        }
        // walk back to recover one answer
        StringBuilder out = new StringBuilder();
        int i = m, j = n;
        while (i > 0 && j > 0) {
            if (a.charAt(i - 1) == b.charAt(j - 1)) { out.append(a.charAt(i - 1)); i--; j--; }
            else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
            else j--;
        }
        return out.reverse().toString();
    }

    static int lcsLen(String a, String b) {
        int[][] memo = new int[a.length()][b.length()];   // top-down: -1 means not solved yet
        for (int[] row : memo) Arrays.fill(row, -1);
        return go(a, b, 0, 0, memo);
    }

    static int go(String a, String b, int i, int j, int[][] memo) {
        if (i == a.length() || j == b.length()) return 0;
        if (memo[i][j] < 0) {
            memo[i][j] = a.charAt(i) == b.charAt(j)
                ? 1 + go(a, b, i + 1, j + 1, memo)
                : Math.max(go(a, b, i + 1, j, memo), go(a, b, i, j + 1, memo));
        }
        return memo[i][j];
    }

    public static void main(String[] args) {
        System.out.println(lcs("ABCBDAB", "BDCABA"));      // BCBA
        System.out.println(lcsLen("ABCBDAB", "BDCABA"));   // 4
    }
}
