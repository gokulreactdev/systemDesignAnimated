class Base62 {
    static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

    static String encode(long n) {
        if (n == 0) return String.valueOf(ALPHABET.charAt(0));
        StringBuilder out = new StringBuilder();
        while (n > 0) {
            out.append(ALPHABET.charAt((int) (n % 62)));
            n /= 62;
        }
        return out.reverse().toString();
    }

    static long decode(String code) {
        long n = 0;
        for (char ch : code.toCharArray()) n = n * 62 + ALPHABET.indexOf(ch);
        return n;
    }

    public static void main(String[] args) {
        System.out.println(encode(1000004));           // 4c96
        System.out.println(decode(encode(1000004)));   // 1000004
    }
}
