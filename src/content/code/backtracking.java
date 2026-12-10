import java.util.*;

class Backtracking {
    static List<int[]> nQueens(int n) {
        List<int[]> out = new ArrayList<>();
        solve(0, n, new int[n], new boolean[n], new boolean[2 * n], new boolean[2 * n], out);
        return out;
    }

    // diag is indexed by row - c + n, anti by row + c, so both stay non-negative
    static void solve(int row, int n, int[] board, boolean[] cols, boolean[] diag, boolean[] anti, List<int[]> out) {
        if (row == n) { out.add(board.clone()); return; }
        for (int c = 0; c < n; c++) {
            if (cols[c] || diag[row - c + n] || anti[row + c]) continue;   // attacked: prune
            cols[c] = diag[row - c + n] = anti[row + c] = true;
            board[row] = c;
            solve(row + 1, n, board, cols, diag, anti, out);
            cols[c] = diag[row - c + n] = anti[row + c] = false;
        }
    }

    static List<List<Integer>> subsets(int[] items) {
        List<List<Integer>> out = new ArrayList<>();
        go(0, items, new ArrayList<>(), out);
        return out;
    }

    static void go(int i, int[] items, List<Integer> cur, List<List<Integer>> out) {
        if (i == items.length) { out.add(new ArrayList<>(cur)); return; }
        cur.add(items[i]); go(i + 1, items, cur, out);   // take it
        cur.remove(cur.size() - 1);
        go(i + 1, items, cur, out);                      // leave it
    }

    public static void main(String[] args) {
        System.out.println(nQueens(8).size());                  // 92
        System.out.println(subsets(new int[]{1, 2, 3}).size()); // 8
    }
}
