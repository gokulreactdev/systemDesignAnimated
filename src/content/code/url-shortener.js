const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

function encode(n) {
  if (n === 0) return ALPHABET[0];
  const out = [];
  while (n > 0) {
    out.push(ALPHABET[n % 62]);
    n = Math.floor(n / 62);
  }
  return out.reverse().join("");
}

function decode(code) {
  let n = 0;
  for (const ch of code) n = n * 62 + ALPHABET.indexOf(ch);
  return n;
}

console.log(encode(1000004));           // 4c96
console.log(decode(encode(1000004)));   // 1000004
