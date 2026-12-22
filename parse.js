// Turns the text of a museum label into best-guess fields.
(function (root) {
  const NATION = /\b(American|British|English|French|German|Italian|Spanish|Dutch|Flemish|Japanese|Chinese|Korean|Mexican|Canadian|Russian|Austrian|Belgian|Swiss|Swedish|Norwegian|Danish|Polish|Irish|Scottish|Indian|Brazilian|Argentine|Cuban|Nigerian|Ghanaian|South African|Australian|Czech|Hungarian|Greek|Turkish|Iranian|Israeli|Egyptian)\b/i;
  const RANGE = /\b1[4-9]\d\d\s*[–—-]\s*(1[4-9]\d\d|20\d\d|\d\d)\b/;
  const BORN = /\b(born|b\.)\s*(in\s+)?(\w+[ ,]+)?(1[89]\d\d|20\d\d)/i;
  const MEDIUM = /\b(oil|acrylic|watercolou?r|gouache|tempera|ink|graphite|charcoal|pastel|bronze|marble|wood|steel|canvas|linen|paper|panel|lithograph|etching|screenprint|woodcut|engraving|gelatin silver|photograph|inkjet|ceramic|porcelain|stoneware|earthenware|glass|textile|wool|silk|cotton|mixed media|collage|video|terracotta|plaster|alumin(i)?um)\b/i;
  const CREDIT = /\b(gift of|bequest|purchase[d]?\b|collection|fund\b|courtesy|loan|acquired|museum|accession|©)/i;
  const DATE = /(?:,\s*|\s+|^)((?:c\.|ca\.|circa)?\s*\b(?:1[4-9]\d\d|20\d\d)(?:\s*[–—\/-]\s*\d{2,4})?s?)\s*$/i;

  const isLife = l => BORN.test(l) || (NATION.test(l) && /\d{4}/.test(l) && !MEDIUM.test(l)) || (/^\(?[^a-z]*$/i.test(l) && RANGE.test(l));
  const tidyName = s => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\-'.])\p{L}/gu, c => c.toUpperCase()) : s);

  function parseLabel(text) {
    const lines = String(text || '').split('\n')
      .map(l => l.replace(/[|_~]+/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(l => (l.match(/[\p{L}\d]/gu) || []).length >= 3);
    const out = { title: '', artist: '', year: '', medium: '' };
    if (!lines.length) return out;

    // "Name (American, 1887–1986)" or "Name, American, 1887–1986" on one line
    let inline = -1;
    for (let i = 0; i < Math.min(lines.length, 4); i++) {
      const m = lines[i].match(/^([^(,]{3,60})\s*[(,](.*)$/);
      if (m && isLife(m[2]) && !NATION.test(m[1])) { inline = i; out.artist = tidyName(m[1].trim()); break; }
    }

    const short = lines.filter(l => l.length <= 90);
    out.medium = short.find(l => MEDIUM.test(l) && !CREDIT.test(l) && /( on |,| and |^(oil|bronze|marble|acrylic|watercolou?r|gelatin|lithograph|etching|screenprint|woodcut|ceramic|stoneware|porcelain|glass|ink)\b)/i.test(l)) || '';

    const skip = l => isLife(l) || l === out.medium || CREDIT.test(l) || l.length > 90;
    let rest;
    if (inline >= 0) rest = lines.slice(inline + 1);
    else {
      const life = lines.findIndex(isLife);
      const a = life > 0 ? life - 1 : lines.findIndex(l => !skip(l));
      if (a < 0) return out;
      out.artist = tidyName(lines[a]);
      rest = lines.slice(a + 1);
    }
    let title = rest.find(l => !skip(l)) || '';
    const d = title.match(DATE);
    if (d) { out.year = d[1].trim(); title = title.slice(0, d.index).trim(); }
    out.title = title.replace(/[,;:]$/, '');
    if (!out.year) {
      const y = rest.filter(l => !isLife(l) && !CREDIT.test(l) && l.length <= 40).map(l => l.match(DATE)).find(Boolean);
      if (y) out.year = y[1].trim();
    }
    return out;
  }
  root.parseLabel = parseLabel;
  if (typeof module !== 'undefined') module.exports = { parseLabel };
})(typeof window !== 'undefined' ? window : globalThis);
