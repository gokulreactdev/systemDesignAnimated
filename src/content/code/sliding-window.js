function longestUnique(s) {
  const seen = new Map();   // char -> last index where it appeared
  let left = 0, best = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    if (seen.has(ch) && seen.get(ch) >= left) {
      left = seen.get(ch) + 1;          // jump past the repeat
    }
    seen.set(ch, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}

console.log(longestUnique("abcabcbb")); // 3 ("abc")
