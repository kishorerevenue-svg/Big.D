// 🗣 (29 Dec, the owner: "Telugu mistakes, no clarity" in the YouTube voice) text made ready for a Telugu voice that can't
// read digits, commas or English letters well: numbers become Telugu words (Indian way: వేలు, లక్షలు, కోట్లు),
// "బి." initials lose the dot (no stop after the letter), symbols become words. Used by every free-voice reading.
const ONES = ["", "ఒకటి", "రెండు", "మూడు", "నాలుగు", "ఐదు", "ఆరు", "ఏడు", "ఎనిమిది", "తొమ్మిది", "పది", "పదకొండు", "పన్నెండు", "పదమూడు",
  "పద్నాలుగు", "పదిహేను", "పదహారు", "పదిహేడు", "పద్దెనిమిది", "పంతొమ్మిది"];
const TENS = ["", "", "ఇరవై", "ముప్పై", "నలభై", "యాభై", "అరవై", "డెబ్బై", "ఎనభై", "తొంభై"];
const ONE_ADJ = { 1: "ఒక", 2: "రెండు", 3: "మూడు", 4: "నాలుగు", 5: "ఐదు", 6: "ఆరు", 7: "ఏడు", 8: "ఎనిమిది", 9: "తొమ్మిది" };
function below100(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""); }
const adj = n => n < 10 ? ONE_ADJ[n] : below100(n);
function words(n) {
  n = Math.floor(n);
  if (n === 0) return "సున్నా";
  if (n >= 1e12) return String(n);
  const parts = [];
  const crore = Math.floor(n / 1e7), lakh = Math.floor(n / 1e5) % 100, thou = Math.floor(n / 1000) % 100, hund = Math.floor(n / 100) % 10, rest = n % 100;
  const more = (after) => after > 0;
  if (crore) parts.push(crore === 1 ? (more(n % 1e7) ? "ఒక కోటి" : "ఒక కోటి") : (crore >= 100 ? words(crore) : adj(crore)) + (more(n % 1e7) ? " కోట్ల" : " కోట్లు"));
  if (lakh) parts.push(lakh === 1 ? "ఒక లక్ష" : adj(lakh) + (more(n % 1e5) ? " లక్షల" : " లక్షలు"));
  if (thou) parts.push(thou === 1 ? "వెయ్యి" : adj(thou) + (more(n % 1000) ? " వేల" : " వేలు"));
  if (hund) parts.push(hund === 1 ? (rest ? "నూట" : "వంద") : ONE_ADJ[hund] + (rest ? " వందల" : " వందలు"));
  if (rest) parts.push(below100(rest));
  return parts.join(" ");
}
function prepare(text) {
  let t = String(text || "");
  t = t.replace(/(^|[\s(])([\u0C15-\u0C39][\u0C3E-\u0C4C]?)\.(?=\s*[\u0C00-\u0C7F])/g, "$1$2 ");          // బి. కోడూరు -> బి కోడూరు
  t = t.replace(/(\d+)\s*\/\s*(\d+)/g, "$1 కి $2");                                                       // 259/6
  t = t.replace(/(\d+)\s*-\s*(\d+)(?=\s|$|[^\d])/g, "$1 - $2");
  t = t.replace(/(\d+)\s*%/g, "$1 శాతం").replace(/₹\s*/g, "రూపాయలు ").replace(/&/g, " మరియు ");
  t = t.replace(/\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?/g, m => {
    const [a, b] = m.replace(/,/g, "").split(".");
    const w = words(Number(a));
    return b ? w + " పాయింట్ " + b.split("").map(d => d === "0" ? "సున్నా" : ONES[+d]).join(" ") : w;
  });
  return t.replace(/\s+/g, " ").trim();
}
module.exports = { prepare, words };
