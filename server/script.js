// 🔤 Wrong-script letters inside Telugu (17 Dec, the owner's video: a plan with "రై农లకు", "ಡಿಪಿಡಿಪಿ ಆಕ್ಟ್", "సంప్రదಿಸುತ್ತಿದ್ದಾರೆ",
// "అంశங்கள்"). The brains sometimes slip Kannada, Tamil or Hindi letters (and now and then a Chinese one) into Telugu.
// The Indian scripts keep the same letter order, so each slipped letter maps straight to its Telugu twin, with no AI.
// Only for Telugu text (Telugu letters are most of the Indian letters in it), so a Hindi or Tamil translation that was
// asked for is left alone. (A Chinese letter inside a Telugu word is left as it is: dropping it would make a wrong word.)
const INDIC_OTHER = /[\u0900-\u0BFF\u0C80-\u0D7F]/g;
// (31 Dec, the principal's Shorts check: a Short said "ఈన్‌అడు" for the paper ఈనాడు) names the brains keep misspelling
const SPELL = [[/ఈన్[\u200C\u200D]?అడు/g, "ఈనాడు"]];
function mendScript(text) {
  if (typeof text !== "string" || text.length < 2) return text;
  for (const [a, b] of SPELL) text = text.replace(a, b);
  const te = (text.match(/[\u0C00-\u0C7F]/g) || []).length;
  if (te < 12) return text;
  const other = (text.match(INDIC_OTHER) || []).length;
  if (!other || te < other * 1.5) return text;   // not mainly Telugu: a translation into another language — leave it
  const map = w => w.replace(INDIC_OTHER, c => /[\u0964\u0965]/.test(c) ? "." : String.fromCharCode(0x0C00 + (c.charCodeAt(0) & 0x7F)));
  // a word mixing Telugu with another Indian script is always mended; a whole word in Kannada / Tamil / Malayalam too
  // (Habit is Telugu + English); a whole Hindi word is kept (people do ask for Hindi words and translations)
  return text.replace(/[\u0900-\u0D7F\u200C\u200D]+/g, w => /[\u0C00-\u0C7F]/.test(w) || /[\u0B80-\u0BFF\u0C80-\u0D7F]/.test(w) ? map(w) : w);
}
module.exports = { mendScript };
