// Écriture mathématique unique (v2.5.1) : tout texte affiché, dans la page comme sur les canvas, est composé
// comme dans un livre. Les chaînes du jeu restent telles quelles (le moteur, le serveur et les tests s'en servent) ;
// seule leur APPARENCE change ici : repérage des formules → arbre → KaTeX (page) ou dessin (canvas).

const SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '−', 'ⁿ': 'n', 'ˣ': 'x', 'ᵏ': 'k', 'ᵖ': 'p', 'ᵗ': 't', 'ʸ': 'y', 'ⁱ': 'i' };
const SUB = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₙ': 'n', 'ₖ': 'k', '₊': '+', '₋': '−' };
const VULGAR = { '½': ['1', '2'], '⅓': ['1', '3'], '⅔': ['2', '3'], '¼': ['1', '4'], '¾': ['3', '4'] };
const SETS = { 'ℕ': 'N', 'ℤ': 'Z', 'ℚ': 'Q', 'ℝ': 'R', 'ℂ': 'C' };
const TEX = { '−': '-', '-': '-', '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ', '≈': '\\approx ', '±': '\\pm ', '×': '\\times ', '÷': '\\div ', '·': '\\cdot ', '*': '\\cdot ', '→': '\\to ', '↦': '\\mapsto ', '⇒': '\\Rightarrow ', '⇔': '\\Leftrightarrow ', '∘': '\\circ ', '∈': '\\in ', '∉': '\\notin ', '⊂': '\\subset ', '∪': '\\cup ', '∩': '\\cap ', '∖': '\\setminus ', '∅': '\\varnothing ', '∞': '\\infty ', '∫': '\\int ', 'Σ': '\\sum ', '∑': '\\sum ', '∏': '\\prod ', '∂': '\\partial ', 'Δ': '\\Delta ', '∀': '\\forall ', '∃': '\\exists ', 'π': '\\pi ', 'ρ': '\\rho ', 'α': '\\alpha ', 'β': '\\beta ', 'θ': '\\theta ', 'λ': '\\lambda ', 'ε': '\\varepsilon ', 'φ': '\\varphi ', 'ℓ': '\\ell ', '′': "'", '…': '\\dots ', '{': '\\{', '}': '\\}', '%': '\\%', '#': '\\#', '&': '\\&', '$': '\\$', '~': '\\sim ' };
const FUNS = 'arcsin|arccos|arctan|sin|cos|tan|exp|ln|log|lim|max|min|Re|Im';
const FUN = new RegExp(`^(?:${FUNS})$`);
const STOP = new Set('a à an as at au be by ce de du en et il if in is it la le ne of on or ou sa se si so to un we vs'.split(' '));
const STRONG = new RegExp(`[√∛∜∫∑Σ∏∞ℝℂℕℤℚ${Object.keys(SUP).join('')}${Object.keys(SUB).join('')}½⅓⅔¼¾≤≥≠≈±×÷↦→⇒⇔∈∉⊂∪∩∖∘π∂Δ∅ρ∀∃θλ^·]|\\b(?:cbrt|abs)\\(|\\b1\\/[a-z]\\b|sqrt\\(|\\b(?:${FUNS})\\s*[(]|\\b(?:ln|sin|cos|exp)\\s+[a-z0-9]\\b|\\b[fghpqu]'*′*\\([^()]{0,12}\\)|[A-Za-z0-9)|]\\s*[=<>]\\s*[−+\\-]?\\s*[A-Za-z0-9(|√]|\\|[a-zA-Z]\\||\\bd\\/d[xt]\\b|[a-zA-Z]_[0-9{]|\\b\\d*[a-z]\\s*[−+]\\s*\\d`, 'u');

// ---------- 1. Repérage des formules dans une phrase ----------
const TOKEN = /(\s+)|(\d+(?:[.,]\d+)?)|([A-Za-zÀ-ÖØ-öø-ÿŒœ’']+)|(.)/gsu;
const INTERVAL = /[[\]]\s*(?:[−+-]?\s*)?(?:\d+|∞|[a-z]|π(?:\/\d)?)\s*[;,]\s*(?:[−+-]?\s*)?(?:\d+|∞|[a-z]|π(?:\/\d)?)\s*[[\]]/gu;

function tokens(s) {
  const out = [];
  const push = (part) => {
    for (const m of part.matchAll(TOKEN)) {
      const v = m[0];
      let k = m[1] ? 'S' : m[2] ? 'N' : 'Y';
      if (m[3]) k = FUN.test(v) ? 'F' : /^(?:[A-Za-z]'{0,2}|d[xytu]|sqrt|cbrt|abs)$/.test(v) ? 'V' : /^[a-z]{2}$/i.test(v) && !STOP.has(v.toLowerCase()) ? 'D' : 'W';
      else if (m[4] && /[.!?:;,«»"“”—–]/.test(v)) k = 'P';
      else if (m[4] && !/[\x20-\x7e√∛∜∫∑Σ∏∞ℝℂℕℤℚ½⅓⅔¼¾≤≥≠≈±×÷·−↦→⇒⇔∈∉⊂∪∩∖π∂Δ∅∘ρ∀∃θλαβεφℓ′…]/u.test(v) && !(v in SUP) && !(v in SUB)) k = 'W';
      out.push({ k, v });
    }
  };
  let last = 0;
  for (const m of s.matchAll(INTERVAL)) { push(s.slice(last, m.index)); out.push({ k: 'Y', v: m[0] }); last = m.index + m[0].length; }
  push(s.slice(last));
  // Deux lettres (« ax », « dx ») : mathématique seulement si collées à un opérateur
  out.forEach((t, i) => {
    if (t.k !== 'D') return;
    let j = i - 1; while (out[j]?.k === 'S') j--;
    let n = i + 1; while (out[n]?.k === 'S') n++;
    t.k = /[=↦→+−*/^·×(√∫]/u.test(out[j]?.v ?? '') || /^[\^=)]/.test(out[n]?.v ?? '') ? 'V' : 'W';
  });
  return out;
}

const isOp = (t) => !!t && (t.k === 'Y' || t.k === 'F') && !/^[)\]}]$/.test(t.v);

export function segments(s) {
  const toks = tokens(s), segs = [];
  let run = [], depth = 0;
  const text = (v) => { if (!v) return; const p = segs.at(-1); if (p && !p.math) p.v += v; else segs.push({ math: false, v }); };
  const flush = () => {
    let a = 0, b = run.length;
    const count = (re) => run.slice(a, b).reduce((n, t) => n + (re.test(t.v) ? 1 : 0), 0);
    for (let moved = true; moved && a < b;) {
      moved = false;
      const first = run[a], end = run[b - 1];
      let n = a + 1; while (run[n]?.k === 'S') n++;
      let p = b - 2; while (p >= a && run[p]?.k === 'S') p--;
      const alone = (t, other, i) => t.k === 'V' && run[i]?.k === 'S' && !(other && (other.k === 'Y' || other.k === 'F'));
      if (first.k === 'S' || (/^[·→]$/.test(first.v) && run[a + 1]?.k !== 'N') || alone(first, run[n], a + 1) || (first.v === '(' && count(/^\($/) > count(/^\)$/)) || /^[)\]}]$/.test(first.v) && first.v.length === 1 && !/[[\]]/.test(first.v)) { a++; moved = true; continue; }
      if (end.k === 'S' || /^[·→(−+=-]$/.test(end.v) || alone(end, isOp(run[p]) ? run[p] : null, b - 2) || (end.v === ')' && count(/^\)$/) > count(/^\($/))) { b--; moved = true; }
    }
    const body = run.slice(a, b).map((t) => t.v).join('');
    text(run.slice(0, a).map((t) => t.v).join(''));
    if (body && STRONG.test(body) && !/^[\s·→×.…-]*$/.test(body)) segs.push({ math: true, v: body });
    else text(body);
    text(run.slice(b).map((t) => t.v).join(''));
    run = []; depth = 0;
  };
  for (const [i, t] of toks.entries()) {
    if (t.v === '·' && toks[i - 1]?.k === 'S' && toks[i + 1]?.k === 'S') { flush(); text('·'); continue; }   // séparateur, pas un produit
    if (t.k === 'W' || (t.k === 'P' && (depth <= 0 || /[«»"“”.!?]/.test(t.v)))) { flush(); text(t.v); continue; }
    if (/^[([{]$/.test(t.v)) depth++; else if (/^[)\]}]$/.test(t.v)) depth--;
    run.push(t);
  }
  flush();
  return segs;
}

// ---------- 2. Analyse d'une formule ----------
export function parse(src) {
  let i = 0;
  const peek = () => src[i];
  const spaces = () => { while (/\s/.test(src[i] ?? '')) i++; };
  const eat = (re) => { re.lastIndex = i; const m = re.exec(src); if (m) i = re.lastIndex; return m?.[0]; };
  const bare = (n) => (n?.t === 'group' && n.open === '(' ? n.body : n);   // (a+b) devient a+b sous une racine, un exposant, une fraction
  const row = (close) => {
    const items = [];
    while (i < src.length && peek() !== close) {
      if (/\s/.test(peek())) { spaces(); continue; }
      let node = postfix(atom());
      while (src[i] === '/' && items.at(-1)?.s !== '/' && /[^\s/]/.test(src[i + 1] ?? '')) { i++; node = { t: 'frac', a: bare(node), b: bare(postfix(atom())) }; }
      items.push(node);
    }
    return { t: 'row', items };
  };
  const arg = () => { spaces(); if (peek() === '{') { i++; const r = row('}'); i++; return r; } if (/[−+-]/.test(peek() ?? '')) { const s = src[i++]; return { t: 'row', items: [{ t: 'sym', s }, bare(atom())] }; } return bare(atom()); };
  const atom = () => {
    const c = peek();
    let m;
    if (c === undefined) return { t: 'row', items: [] };
    if ((m = eat(/\d+(?:[.,]\d+)?/y))) return { t: 'num', s: m };
    const index = /^([⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)√/u.exec(src.slice(i));
    if (index) { i += index[0].length; return { t: 'sqrt', index: { t: 'num', s: [...index[1]].map((x) => SUP[x]).join('') }, a: arg() }; }
    if (c === '√' || c === '∛' || c === '∜') { i++; return { t: 'sqrt', index: c === '√' ? null : { t: 'num', s: c === '∛' ? '3' : '4' }, a: arg() }; }
    if (eat(/sqrt(?=\()/y)) return { t: 'sqrt', index: null, a: arg() };
    if (eat(/cbrt(?=\()/y)) return { t: 'sqrt', index: { t: 'num', s: '3' }, a: arg() };
    if (eat(/abs(?=\()/y)) return { t: 'row', items: [{ t: 'sym', s: '|' }, arg(), { t: 'sym', s: '|' }] };
    if ((m = eat(new RegExp(`(?:${FUNS})(?![A-Za-z])`, 'y')))) return { t: 'fun', s: m };
    if ((m = eat(/d[xytu](?![A-Za-z])/y))) return { t: 'row', items: [{ t: 'var', s: m[0] }, { t: 'var', s: m[1] }] };
    if ((m = eat(/[A-Za-zÀ-ÖØ-öø-ÿ]{3,}/y))) return { t: 'text', s: m };
    i++;
    if (/[A-Za-z]/.test(c)) return { t: 'var', s: c };
    if (c === '(') { const body = row(')'); const closed = src[i] === ')'; if (closed) i++; return { t: 'group', open: '(', close: closed ? ')' : '', body }; }
    if (c in VULGAR) return { t: 'frac', a: { t: 'num', s: VULGAR[c][0] }, b: { t: 'num', s: VULGAR[c][1] } };
    if (c in SETS) return { t: 'set', s: SETS[c] };
    return { t: 'sym', s: c };
  };
  const postfix = (base) => {
    let node = base;
    for (;;) {
      let sup = null, sub = null;
      if (peek() === '^') { i++; sup = arg(); }
      else if (peek() === '_') { i++; sub = arg(); }
      else if (peek() in SUP && !/^[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+√/u.test(src.slice(i))) { let s = ''; while (peek() in SUP) s += SUP[src[i++]]; sup = parse(s); }
      else if (peek() in SUB) { let s = ''; while (peek() in SUB) s += SUB[src[i++]]; sub = parse(s); }
      else return node;
      node = node.t === 'script' && ((sup && !node.sup) || (sub && !node.sub)) ? { ...node, sup: sup ?? node.sup, sub: sub ?? node.sub } : { t: 'script', base: node, sup, sub };
    }
  };
  const out = { t: 'row', items: [] };
  while (i < src.length) { out.items.push(...row().items); }
  return out;
}

export function toTex(n) {
  switch (n.t) {
    case 'row': return n.items.map(toTex).join('');
    case 'num': return n.s.replace(',', '{,}');
    case 'var': return `${n.s} `;
    case 'fun': return n.s === 'Re' || n.s === 'Im' ? `\\operatorname{${n.s}}` : `\\${n.s} `;
    case 'set': return `\\mathbb{${n.s}}`;
    case 'text': return `\\text{ ${n.s} }`;
    case 'sym': return n.s === '\\' ? '\\setminus ' : TEX[n.s] ?? (n.s === '^' || n.s === '_' ? '' : n.s);
    case 'sqrt': if (n.a.t === 'row' && !n.a.items.length) return '\\surd ';
      return `\\sqrt${n.index ? `[${toTex(n.index)}]` : ''}{${toTex(n.a)}}`;
    case 'frac': return `\\frac{${toTex(n.a)}}{${toTex(n.b)}}`;
    case 'group': return n.close ? `\\left(${toTex(n.body)}\\right)` : `(${toTex(n.body)}`;
    case 'script': return `{${toTex(n.base)}}${n.sub ? `_{${toTex(n.sub)}}` : ''}${n.sup ? `^{${toTex(n.sup)}}` : ''}`;
    default: return '';
  }
}

// Formule → TeX ; les intervalles « [0 ; +∞[ » restent des crochets
export const tex = (s) => toTex(parse(s));

// ---------- 3. Page : chaque nœud texte contenant des maths est composé avec KaTeX ----------
const QUICK = new RegExp(`${STRONG.source}|\\\\[a-zA-Z]{2,}|[A-Za-z]\\^`, 'u');
const SKIP = '.katex,mx-t,script,style,textarea,input,select,option,title,noscript,canvas,svg,[data-nomath]';
const render = (t) => window.katex.renderToString(t, { throwOnError: true, strict: false, output: 'html' });

function composeNode(node) {
  const s = node.nodeValue;
  if (!s || !QUICK.test(s) || !node.parentElement || node.parentElement.closest(SKIP) || /https?:\/\/|www\.|\S@\S+\.\w/.test(s)) return;
  const rawTex = /\\[a-zA-Z]{2,}/.test(s) && !/[A-Za-zÀ-ÿ]{3,}/.test(s.replace(/\\[a-zA-Z]+/g, ''));
  const segs = rawTex ? [{ math: true, v: s.trim(), raw: true }] : segments(s);
  if (!segs.some((x) => x.math)) return;
  const span = document.createElement('mx-t');   // balise propre : les styles « … span » ne la visent pas
  for (const g of segs) {
    if (!g.math) { span.append(g.v); continue; }
    const m = document.createElement('mx-f');
    m.setAttribute('role', 'math'); m.setAttribute('aria-label', g.v);
    try { m.innerHTML = render(g.raw ? g.v : tex(g.v)); span.append(m); } catch { span.append(g.v); }
  }
  node.replaceWith(span);
}

function compose(root) {
  if (root.nodeType === 3) return composeNode(root);
  if (root.nodeType !== 1) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (walker.nextNode()) list.push(walker.currentNode);
  list.forEach(composeNode);
}

// ---------- 4. Canvas : même arbre, dessiné avec les polices de KaTeX ----------
const UNI = { '-': '−', '*': '·', '\\': '∖', "'": '′' };
const FAMILY = { main: 'KaTeX_Main', math: 'KaTeX_Math', ams: 'KaTeX_AMS' };

function box(g, n, px, bold, M) {
  const glyph = (s, kind = 'main', pad = 0) => {
    const font = `${kind === 'math' ? 'italic ' : ''}${bold ? 'bold ' : ''}${px}px ${FAMILY[kind]}, serif`;
    g.font = font;
    const w = M.call(g, s).width;
    return { w: w + 2 * pad, asc: px * 0.75, desc: px * 0.22, draw: (x, y, paint) => { g.font = font; paint(s, x + pad, y); } };
  };
  const line = (parts) => ({
    w: parts.reduce((a, p) => a + p.w, 0), asc: Math.max(px * 0.7, ...parts.map((p) => p.asc)), desc: Math.max(px * 0.2, ...parts.map((p) => p.desc)),
    draw: (x, y, paint) => { for (const p of parts) { p.draw(x, y, paint); x += p.w; } },
  });
  const sub = (m, k = 0.72) => box(g, m, px * k, bold, M);
  switch (n.t) {
    case 'row': return line(n.items.map((m, i) => {
      const op = m.t === 'sym' && /[=<>≤≥≠≈→↦⇒⇔∈∉⊂∘+−\-∪∩×·±∖*]/u.test(m.s) && i > 0;
      return op ? glyph(UNI[m.s] ?? m.s, 'main', px * 0.18) : box(g, m, px, bold, M);
    }));
    case 'num': return glyph(n.s);
    case 'var': return glyph(n.s, 'math');
    case 'fun': { const b = glyph(n.s); return { ...b, w: b.w + px * 0.15 }; }
    case 'text': return glyph(` ${n.s} `);
    case 'set': return glyph(n.s, 'ams');
    case 'sym': return glyph(UNI[n.s] ?? n.s);
    case 'group': return line([glyph('('), box(g, n.body, px, bold, M), ...(n.close ? [glyph(')')] : [])]);
    case 'script': {
      const b = box(g, n.base, px, bold, M), up = n.sup && sub(n.sup), dn = n.sub && sub(n.sub);
      const rise = b.asc - px * 0.35, fall = px * 0.18;
      return {
        w: b.w + Math.max(up?.w ?? 0, dn?.w ?? 0), asc: Math.max(b.asc, up ? rise + up.asc : 0), desc: Math.max(b.desc, dn ? fall + dn.desc : 0),
        draw: (x, y, paint) => { b.draw(x, y, paint); up?.draw(x + b.w, y - rise, paint); dn?.draw(x + b.w, y + fall, paint); },
      };
    }
    case 'frac': {
      const a = sub(n.a, 0.76), b = sub(n.b, 0.76), w = Math.max(a.w, b.w) + px * 0.2, axis = px * 0.27, gap = px * 0.12;
      return {
        w, asc: axis + gap + a.desc + a.asc, desc: Math.max(0, gap + b.asc + b.desc - axis),
        draw: (x, y, paint) => {
          a.draw(x + (w - a.w) / 2, y - axis - gap - a.desc, paint); b.draw(x + (w - b.w) / 2, y - axis + gap + b.asc, paint);
          g.fillRect(x, y - axis - px * 0.03, w, Math.max(1, px * 0.06));
        },
      };
    }
    case 'sqrt': {
      const a = box(g, n.a, px, bold, M), k = n.index && sub(n.index, 0.55), lead = px * 0.55, top = a.asc + px * 0.16;
      return {
        w: lead + a.w + px * 0.1, asc: top + px * 0.06, desc: a.desc,
        draw: (x, y, paint) => {
          a.draw(x + lead, y, paint);
          g.save(); g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(1, px * 0.06); g.lineJoin = 'round'; g.beginPath();
          g.moveTo(x, y - px * 0.25); g.lineTo(x + lead * 0.3, y - px * 0.34); g.lineTo(x + lead * 0.55, y + a.desc * 0.6); g.lineTo(x + lead * 0.95, y - top); g.lineTo(x + lead + a.w + px * 0.06, y - top); g.stroke(); g.restore();
          k?.draw(x, y - px * 0.45, paint);
        },
      };
    }
    default: return glyph('');
  }
}

function patchCanvas() {
  const P = window.CanvasRenderingContext2D?.prototype;
  if (!P || P.mathPatched) return;
  P.mathPatched = true;
  const F = P.fillText, S = P.strokeText, M = P.measureText;
  const cache = new Map();
  const cut = (s) => {
    let v = cache.get(s);
    if (v === undefined) {
      v = null;
      if (QUICK.test(s)) { const sg = segments(s); if (sg.some((x) => x.math)) v = sg.map((x) => (x.math ? { tree: parse(x.v) } : { s: x.v })); }
      if (cache.size > 2000) cache.clear();
      cache.set(s, v);
    }
    return v;
  };
  const build = (g, segs) => {
    const font = g.font, px = parseFloat(/([\d.]+)px/.exec(font)?.[1] ?? '16'), bold = /\b(bold|[6-9]00)\b/.test(font);
    const parts = segs.map((x) => {
      if (x.tree) return box(g, x.tree, px * 1.06, bold, M);
      g.font = font;
      return { w: M.call(g, x.s).width, draw: (a, b, paint) => { g.font = font; paint(x.s, a, b); } };
    });
    g.font = font;
    return { font, px, parts, w: parts.reduce((a, p) => a + p.w, 0) };
  };
  const draw = (native) => function (text, x, y, max) {
    const segs = typeof text === 'string' ? cut(text) : null;
    if (!segs) return max === undefined ? native.call(this, text, x, y) : native.call(this, text, x, y, max);
    this.save();
    const b = build(this, segs), k = max !== undefined && b.w > max ? max / b.w : 1, align = this.textAlign;
    const dy = this.textBaseline === 'middle' ? b.px * 0.32 : this.textBaseline === 'top' ? b.px * 0.8 : 0;
    const left = align === 'center' ? -b.w / 2 : align === 'right' || align === 'end' ? -b.w : 0;
    this.textAlign = 'left'; this.textBaseline = 'alphabetic';
    this.translate(x, y + dy); this.scale(k, 1);
    let cx = left;
    const paint = (s, a, c) => native.call(this, s, a, c);
    for (const p of b.parts) { p.draw(cx, 0, paint); cx += p.w; }
    this.restore();
    return undefined;
  };
  P.fillText = draw(F);
  P.strokeText = draw(S);
  P.measureText = function (text) {
    const segs = typeof text === 'string' ? cut(text) : null;
    if (!segs) return M.call(this, text);
    this.save(); const { w } = build(this, segs); this.restore();
    return { width: w };
  };
}

export function installMaths() {
  patchCanvas();
  document.fonts?.load('16px KaTeX_Main'); document.fonts?.load('italic 16px KaTeX_Math'); document.fonts?.load('16px KaTeX_AMS'); document.fonts?.load('bold 16px KaTeX_Main');
  const start = () => {
    if (!window.katex) return;
    compose(document.body);
    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'characterData') composeNode(m.target);
        else m.addedNodes.forEach((n) => { if (n.isConnected) compose(n); });
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  };
  if (window.katex) start(); else window.addEventListener('DOMContentLoaded', start, { once: true });
}
