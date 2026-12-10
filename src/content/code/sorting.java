import java.util.Arrays;

class Sorting {
    static int[] mergeSort(int[] a) {
        if (a.length <= 1) return a;
        int mid = a.length / 2;
        int[] left = mergeSort(Arrays.copyOfRange(a, 0, mid));
        int[] right = mergeSort(Arrays.copyOfRange(a, mid, a.length));
        int[] out = new int[a.length];
        int i = 0, j = 0, k = 0;
        while (i < left.length && j < right.length) {
            if (left[i] <= right[j]) out[k++] = left[i++];   // <= keeps it stable
            else out[k++] = right[j++];
        }
        while (i < left.length) out[k++] = left[i++];
        while (j < right.length) out[k++] = right[j++];
        return out;
    }

    static void quickSort(int[] a, int lo, int hi) {
        if (lo >= hi) return;
        int pivot = a[hi], i = lo;
        for (int j = lo; j < hi; j++) {
            if (a[j] < pivot) {
                swap(a, i, j);
                i++;
            }
        }
        swap(a, i, hi);                                     // pivot lands in its final place
        quickSort(a, lo, i - 1);
        quickSort(a, i + 1, hi);
    }

    static void swap(int[] a, int i, int j) { int t = a[i]; a[i] = a[j]; a[j] = t; }

    public static void main(String[] args) {
        System.out.println(Arrays.toString(mergeSort(new int[]{5, 2, 9, 1, 5, 6})));   // [1, 2, 5, 5, 6, 9]
        int[] b = {5, 2, 9, 1, 5, 6};
        quickSort(b, 0, b.length - 1);
        System.out.println(Arrays.toString(b));                                       // [1, 2, 5, 5, 6, 9]
    }
}
