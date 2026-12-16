// How the narrator should say the words that text-to-speech gets wrong.
// The captions show the written form; the voice reads the spoken form.
const SAY = [
  [/\bMedEvidence\b/g, 'Med Evidence'], [/\beGFR\b/g, 'e G F R'], [/\bSGLT2\b/g, 'S G L T two'], [/\bFDA\b/g, 'F D A'],
  [/\bFAERS\b/g, 'fairs'], [/\bWHO\b/g, 'W H O'], [/\bCKD\b/g, 'C K D'], [/\bGLP-1\b/g, 'G L P one'],
  [/\bDAPA-CKD\b/g, 'Dapa C K D'], [/\bEMPA-KIDNEY\b/g, 'Empa Kidney'], [/\bSTEP 1\b/g, 'Step one'], [/\bSELECT\b/g, 'Select'],
  [/\bevoke\b/gi, 'evoke'], [/\bNCT\b/g, 'N C T'], [/\bPubMed\b/g, 'Pub Med'], [/\bRxNorm\b/g, 'R X Norm'],
  [/\bAI\b/g, 'A I'], [/\bCTO\b/g, 'C T O'], [/\bmL\/min\b/g, 'millilitres per minute'], [/\bmg\b/g, 'milligrams'],
  [/\b2\.4 milligrams\b/g, 'two point four milligrams'], [/\bvs\b/g, 'versus'], [/\bOpus 5\.5\b/g, 'Opus five point five'],
  [/\bSonnet 5\.5\b/g, 'Sonnet five point five'], [/\bQ&A\b/g, 'Q and A'],
  [/—/g, ', '], [/·/g, ', '],
];

function speech(text) {
  let s = text;
  for (const [re, rep] of SAY) s = s.replace(re, rep);
  return s;
}

module.exports = { speech };
