// Hand-drawn "Leinwand" (canvas) layer: marker sketches drawn stroke by stroke, synced to word timings.
// window.renderAt(t) updates the drawing for time t (deterministic).
import rough from 'roughjs';

const PRM = new URLSearchParams(location.search); const EP = PRM.get('ep') || '';
const TL = await (await fetch(PRM.get('tl') || './work/timeline.json')).json();
await document.fonts.load('700 40px Caveat');
const NS = 'http://www.w3.org/2000/svg';
const svg = document.getElementById('svg'), board = document.getElementById('board');
const PORTRAIT = PRM.get('portrait') === '1';   // tall board for the PIP layout: 960x1080
const BH = PORTRAIT ? 1080 : 720;
if (PORTRAIT) { document.getElementById('stage').style.height = '1170px'; board.style.height = BH + 'px'; svg.setAttribute('height', BH); svg.setAttribute('viewBox', `0 0 960 ${BH}`); }
const rc = rough.svg(svg);
const INK = '#1d2433', RED = '#d4142a', BLUE = '#1f5fbf', GREEN = '#178a3a', YEL = '#ffd23c';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => 1 - Math.pow(1 - clamp(x), 3);
const back = x => { x = clamp(x); const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

const SC = {};
for (const s of TL.scenes) { const g = document.createElementNS(NS, 'g'); svg.appendChild(g); SC[s.name] = { g, items: [], s }; }
const penLayer = document.createElementNS(NS, 'g'); svg.appendChild(penLayer);
let CUR = null, seed = 1;
const wt = (tok, nth = 0, off = 0) => {
  const hits = TL.words.filter(w => w.scene === CUR.s.name && w.w.toLowerCase().includes(tok.toLowerCase()));
  const w = hits[Math.min(nth, hits.length - 1)];
  if (!w) console.error('token not found', CUR.s.name, tok);
  return (w ? w.t0 : CUR.s.start + 1) + off;
};
const o = (x = {}) => ({ stroke: INK, strokeWidth: 3.2, roughness: 1.3, bowing: 1.1, seed: seed++, ...x });

function draw(node, t0, dur = 0.9, color = null) {
  CUR.g.appendChild(node);
  const paths = [...node.querySelectorAll('path')];
  const lens = paths.map(p => (p.getAttribute('fill') && p.getAttribute('fill') !== 'none') ? 0 : p.getTotalLength());
  paths.forEach((p, i) => { if (lens[i]) { p.style.strokeDasharray = `${lens[i]} ${lens[i]}`; p.style.strokeDashoffset = lens[i]; } else p.style.opacity = 0; });
  CUR.items.push({ kind: 'paths', node, paths, lens, total: lens.reduce((a, b) => a + b, 0) || 1, t0, dur, color: color || INK });
  return node;
}
function text(str, x, y, size, color, t0, dur = null, anchor = 'start', rot = 0) {
  const tx = document.createElementNS(NS, 'text');
  tx.setAttribute('x', x); tx.setAttribute('y', y); tx.setAttribute('font-size', size); tx.setAttribute('fill', color); tx.setAttribute('text-anchor', anchor);
  tx.textContent = str;
  const g = document.createElementNS(NS, 'g'); if (rot) g.setAttribute('transform', `rotate(${rot} ${x} ${y})`);
  g.appendChild(tx); CUR.g.appendChild(g);
  const bb = tx.getBBox();
  const cid = 'c' + (seed++); const cp = document.createElementNS(NS, 'clipPath'); cp.id = cid;
  const r = document.createElementNS(NS, 'rect'); r.setAttribute('x', bb.x - 4); r.setAttribute('y', bb.y - 10); r.setAttribute('height', bb.height + 20); r.setAttribute('width', 0);
  cp.appendChild(r); g.appendChild(cp); tx.setAttribute('clip-path', `url(#${cid})`);
  CUR.items.push({ kind: 'text', node: g, tx, r, bb, t0, dur: dur ?? Math.min(1.4, 0.25 + str.length * 0.045), color });
  return g;
}
const rocket = (x, y, h, extra = {}) => {   // nose at (x,y), height h
  const w = h * 0.22, b = y + h;
  return `M ${x} ${y} C ${x + w * 0.6} ${y + h * 0.12} ${x + w / 2} ${y + h * 0.25} ${x + w / 2} ${y + h * 0.3} L ${x + w / 2} ${b - h * 0.08} L ${x + w} ${b} L ${x - w} ${b} L ${x - w / 2} ${b - h * 0.08} L ${x - w / 2} ${y + h * 0.3} C ${x - w / 2} ${y + h * 0.25} ${x - w * 0.6} ${y + h * 0.12} ${x} ${y} Z`;
};
const arrow = (x1, y1, x2, y2, t0, col = INK) => {
  draw(rc.line(x1, y1, x2, y2, o({ stroke: col })), t0, 0.45, col);
  const a = Math.atan2(y2 - y1, x2 - x1), L = 22;
  draw(rc.linearPath([[x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45)], [x2, y2], [x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45)]], o({ stroke: col })), t0 + 0.4, 0.25, col);
};
const check = (x, y, s, t0, col = GREEN) => draw(rc.linearPath([[x, y], [x + s * 0.35, y + s * 0.4], [x + s, y - s * 0.5]], o({ stroke: col, strokeWidth: 6 })), t0, 0.5, col);
const cross = (x, y, s, t0, col = RED, w = 6) => { draw(rc.line(x, y, x + s, y + s, o({ stroke: col, strokeWidth: w })), t0, 0.3, col); draw(rc.line(x + s, y, x, y + s, o({ stroke: col, strokeWidth: w })), t0 + 0.3, 0.3, col); };
const sat = (x, y, s, t0, col = INK) => { draw(rc.rectangle(x - s * 0.3, y - s * 0.3, s * 0.6, s * 0.6, o({ stroke: col, strokeWidth: 2.4 })), t0, 0.25, col); draw(rc.rectangle(x - s * 1.3, y - s * 0.18, s * 0.9, s * 0.36, o({ stroke: col, strokeWidth: 2, fill: '#9cc2ff', fillStyle: 'hachure', hachureGap: 5 })), t0 + 0.2, 0.25, col); draw(rc.rectangle(x + s * 0.4, y - s * 0.18, s * 0.9, s * 0.36, o({ stroke: col, strokeWidth: 2, fill: '#9cc2ff', fillStyle: 'hachure', hachureGap: 5 })), t0 + 0.35, 0.25, col); };
const highlight = (x, y, w, h, t0) => draw(rc.rectangle(x, y, w, h, { stroke: 'none', fill: YEL, fillStyle: 'zigzag', hachureGap: 7, fillWeight: 14, roughness: 1.6, seed: seed++ }), t0, 0.5, YEL);

// ------------------------------------------------------------------ scenes
// ---- OpenMoji picture icons (CC BY-SA 4.0, openmoji.org), inlined SVG, pop-in animation
const ICON_LOADS = [];
function icon(code, x, y, size, t0, rot = 0) {
  const g = document.createElementNS(NS, 'g'); g.style.opacity = 0; CUR.g.appendChild(g);
  ICON_LOADS.push(fetch(`./node_modules/openmoji/color/svg/${code}.svg`).then(r => r.text()).then(txt => {
    const doc = new DOMParser().parseFromString(txt, 'image/svg+xml'); const root = doc.documentElement;
    for (const ch of [...root.childNodes]) g.appendChild(document.importNode(ch, true));
  }));
  CUR.items.push({ kind: 'icon', node: g, x, y, size, rot, t0, dur: 0.35 });
  return g;
}
// ---- mannequin figure (faceless, generic – never a likeness of a real person): man in suit or woman in blazer.
// x,y = feet; s = scale (1 → ~215 px tall); talk = [t0, t1] → right forearm gestures while the quote runs
function person(x, y, s, opt, t0) {
  const { f = false, suit = f ? '#2f6f8f' : '#2b3a67', tie = RED, label = '', talk = null, lab = INK } = opt || {};
  const SK = '#f1d2b6', G = document.createElementNS(NS, 'g'); G.setAttribute('transform', `translate(${x} ${y}) scale(${s})`); CUR.g.appendChild(G);
  const put = (n, dt, d, col = INK, parent = G) => { draw(n, t0 + dt, d, col); parent.appendChild(n); return n; };
  const fo = (fill, extra = {}) => o({ fill, fillStyle: 'solid', strokeWidth: 2.4, roughness: 0.9, ...extra });
  if (f) {
    put(rc.linearPath([[-12, -32], [-12, -2]], o({ stroke: SK, strokeWidth: 8, roughness: 0.5 })), 0.0, 0.2, SK);
    put(rc.linearPath([[12, -32], [12, -2]], o({ stroke: SK, strokeWidth: 8, roughness: 0.5 })), 0.05, 0.2, SK);
    put(rc.polygon([[-30, -72], [30, -72], [36, -30], [-36, -30]], fo('#1d2433')), 0.1, 0.3);
    put(rc.polygon([[-34, -142], [34, -142], [30, -70], [-30, -70]], fo(suit)), 0.3, 0.4);
    put(rc.polygon([[-11, -142], [11, -142], [0, -116]], fo('#ffffff')), 0.6, 0.15);
  } else {
    put(rc.polygon([[-25, -62], [25, -62], [21, 0], [4, 0], [0, -38], [-4, 0], [-21, 0]], fo('#1d2433')), 0.0, 0.35);
    put(rc.polygon([[-38, -142], [38, -142], [31, -58], [-31, -58]], fo(suit)), 0.3, 0.4);
    put(rc.polygon([[-12, -142], [12, -142], [0, -110]], fo('#ffffff')), 0.6, 0.15);
    put(rc.polygon([[-4, -139], [4, -139], [6, -102], [0, -92], [-6, -102]], fo(tie)), 0.7, 0.15, tie);
  }
  put(rc.rectangle(-7, -160, 14, 20, fo(SK)), 0.75, 0.1, SK);
  put(rc.ellipse(0, -180, 42, 50, fo(SK)), 0.8, 0.25, SK);
  if (f) put(rc.path('M -23 -176 Q -27 -214 0 -208 Q 27 -214 23 -176 L 27 -150 L 15 -152 L 17 -184 Q 0 -196 -17 -184 L -15 -152 L -27 -150 Z', fo('#6b4a2b')), 0.95, 0.3, '#6b4a2b');
  else put(rc.path('M -21 -184 Q 0 -214 21 -184 L 20 -192 Q 0 -206 -20 -192 Z', fo('#3a2a20')), 0.95, 0.25, '#3a2a20');
  put(rc.linearPath([[-36, -136], [-46, -98], [-40, -64]], o({ stroke: suit, strokeWidth: 10, roughness: 0.6 })), 1.05, 0.25, suit);
  put(rc.circle(-40, -62, 12, fo(SK)), 1.1, 0.1, SK);
  put(rc.linearPath([[36, -136], [47, -100]], o({ stroke: suit, strokeWidth: 10, roughness: 0.6 })), 1.15, 0.15, suit);
  const FA = document.createElementNS(NS, 'g'); G.appendChild(FA);
  put(rc.linearPath([[47, -100], [62, -128]], o({ stroke: suit, strokeWidth: 10, roughness: 0.6 })), 1.25, 0.15, suit, FA);
  put(rc.circle(64, -132, 13, fo(SK)), 1.3, 0.1, SK, FA);
  if (talk) CUR.items.push({ kind: 'sway', node: FA, px: 47, py: -100, amp: 16, t0: talk[0], t1: talk[1] });
  if (label) text(label, x, y + 34 * Math.max(s, 0.8), 34, lab, t0 + 1.2, 0.4, 'middle');
  return G;
}
if (EP === 'shenzhen_en') {
const seat = (x, y, label, col, t0, below = true) => { draw(rc.circle(x, y, 70, o({ stroke: col, strokeWidth: 4 })), t0, 0.35, col); text(label, x, below ? y + 75 : y - 50, 44, col, t0 + 0.15, 0.4, 'middle'); };
const stamp = (txt, cx, cy, w, col, t0, rot = -7) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 45, w, 90, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 20, 56, col, t0 + 0.2, 0.45, 'middle', rot); };

CUR = SC.hook;
draw(rc.circle(480, 290, 300, o({ fill: '#c9b38a', fillStyle: 'hachure', hachureGap: 9 })), wt('Trump', 0, -0.3), 0.7);
seat(480, 95, 'Trump', BLUE, wt('Trump'), false); seat(290, 410, 'Xi', RED, wt('Xi')); seat(670, 410, 'Putin', RED, wt('Putin'));
text('SHENZHEN', 480, 305, 60, RED, wt('Shenzhen', 0, -0.2), 0.6, 'middle');
highlight(250, 590, 460, 80, wt('lost', 0, -0.3));
text('Trump lost?', 480, 655, 80, INK, wt('lost', 0, -0.2), 0.6, 'middle');
text('let’s decode →', 700, 700, 40, BLUE, wt('decode'), 0.6);

icon('1F1FA-1F1F8', 480, 95, 62, wt('Trump', 0, 0.1)); icon('1F1E8-1F1F3', 290, 410, 62, wt('Xi', 0, 0.1)); icon('1F1F7-1F1FA', 670, 410, 62, wt('Putin', 0, 0.1));
icon('1F4F1', 820, 520, 150, wt('Viral', 0, -0.1), -10); icon('1F525', 905, 430, 90, wt('Viral', 0, 0.2));
icon('1F50E', 905, 630, 80, wt('decode', 0, 0.2));
CUR = SC.before;
draw(rc.rectangle(60, 60, 200, 170, o()), wt('earlier', 0, -0.4), 0.5); draw(rc.rectangle(60, 60, 200, 45, o({ stroke: RED, fill: RED, fillStyle: 'hachure', hachureGap: 6 })), wt('earlier', 0, -0.1), 0.3, RED);
text('Nov 18', 75, 185, 64, INK, wt('earlier'));
seat(380, 170, 'Xi', RED, wt('Xi')); seat(600, 170, 'Putin', RED, wt('Putin'));
draw(rc.line(415, 170, 565, 170, o({ stroke: RED, strokeWidth: 5 })), wt('Putin', 0, 0.3), 0.4, RED);
text('LEAD → multipolar world', 60, 360, 56, RED, wt('lead', 0, -0.2));
draw(rc.path('M 300 560 L 400 430 L 450 480 L 520 400 L 640 560 Z', o({ fill: '#b7c7a6', fillStyle: 'hachure', hachureGap: 8 })), wt('mountain', 0, -0.5), 0.7);
text('“steady as a mountain”', 300, 610, 46, INK, wt('mountain', 0, -0.1));
text('Nov 19: Trump arrives →', 470, 690, 46, BLUE, wt('American', 0, -0.4));

icon('1F1E8-1F1F3', 380, 170, 62, wt('Xi', 0, 0.1)); icon('1F1F7-1F1FA', 600, 170, 62, wt('Putin', 0, 0.1));
icon('1F91D', 490, 285, 120, wt('Putin', 0, 0.5)); icon('1F3D4', 800, 470, 170, wt('mountain', 0, -0.3));
icon('1F6EC', 405, 668, 80, wt('American', 0, -0.5));
CUR = SC.summit;
draw(rc.rectangle(60, 50, 330, 400, o({ fill: '#ffffff', fillStyle: 'solid' })), wt('three-way', 0, -0.2), 0.6);
text('Declaration', 90, 110, 48, INK, wt('four-point', 0, -0.3));
for (let i = 0; i < 4; i++) { text(`${i + 1}.`, 90, 180 + i * 70, 40, INK, wt('four-point') + i * 0.15, 0.2); draw(rc.line(130, 170 + i * 70, 360, 170 + i * 70, o({ strokeWidth: 2 })), wt('four-point') + i * 0.15, 0.3); }
text('nuclear risk', 450, 110, 50, INK, wt('nuclear', 0, -0.2)); check(760, 85, 46, wt('nuclear', 0, 0.4));
text('“no winners in a nuclear war”', 450, 170, 34, '#555', wt('won', 0, -0.4));
[['Ukraine', 'Ukraine', 250], ['Iran', 'Iran', 330], ['arsenal cuts', 'arsenals', 410]].forEach(([lab, tok, y]) => { text(lab, 450, y, 50, INK, wt(tok, 0, -0.2)); cross(760, y - 40, 44, wt(tok, 0, 0.2)); });
text('Putin: no direct talks with Kyiv', 60, 540, 46, RED, wt('Kyiv', 0, -0.6));
highlight(60, 590, 470, 95, wt('twelve', 0, -0.3));
text('Trump: “12 / 10”', 75, 665, 76, BLUE, wt('twelve', 0, -0.2));

icon('1F4C3', 340, 90, 80, wt('four-point', 0, -0.2), 8); icon('2622', 890, 95, 78, wt('nuclear', 0, 0.1));
icon('1F1FA-1F1E6', 890, 236, 78, wt('Ukraine', 0, 0.1)); icon('1F1EE-1F1F7', 890, 316, 78, wt('Iran', 0, 0.1));
icon('1F1F7-1F1FA', 885, 520, 72, wt('Kyiv', 0, -0.3)); icon('1F3C6', 650, 630, 130, wt('twelve', 0, 0.1));
CUR = SC.iran;
text('IRAN', 60, 110, 90, INK, wt('Iran', 0, -0.2));
text('UN Security Council · Sept 17', 60, 190, 46, BLUE, wt('September', 0, -0.2));
draw(rc.path('M 200 480 A 280 200 0 0 1 760 480', o({ strokeWidth: 6 })), wt('Beijing'), 0.6);
text('China', 230, 420, 54, RED, wt('China')); text('Russia', 600, 420, 54, RED, wt('Russia'));
text('US draft: monitor Iran sanctions', 120, 560, 46, INK, wt('Security', 0, -0.2));
draw(rc.line(110, 545, 760, 540, o({ stroke: RED, strokeWidth: 6 })), wt('sanctions', 0, 0.2), 0.4, RED);
stamp('VETO', 770, 110, 250, RED, TL.events.veto - 0.1, -9);

icon('1F1EE-1F1F7', 340, 72, 110, wt('Iran', 0, 0.1)); icon('1F1FA-1F1F3', 600, 160, 90, wt('September', 0, 0.2));
icon('1F1E8-1F1F3', 285, 335, 90, wt('China', 0, -0.1)); icon('1F1F7-1F1FA', 655, 335, 90, wt('Russia', 0, -0.1));
icon('1F1FA-1F1F8', 72, 545, 70, wt('Security', 0, -0.3));
CUR = SC.claims;
text('VIRAL CLAIM:', 60, 90, 56, RED, wt('viral', 0, -0.2));
text('“Xi greeted Trump at the airport”', 60, 170, 50, INK, wt('airport', 0, -0.8));
draw(rc.circle(820, 120, 120, o({ stroke: BLUE, strokeWidth: 5 })), wt('found', 0, -0.3), 0.4, BLUE); draw(rc.line(862, 162, 930, 230, o({ stroke: BLUE, strokeWidth: 9 })), wt('found'), 0.3, BLUE);
stamp('NO REPORT FOUND', 480, 280, 560, '#e0a100', wt('report', 0, -0.1), -5);
text('“A new G3 runs the world”?', 60, 440, 52, INK, wt('G3', 0, -0.4));
draw(rc.line(55, 425, 690, 420, o({ stroke: RED, strokeWidth: 6 })), wt('say', 0, 0.1), 0.4, RED);
highlight(60, 540, 520, 90, wt('risk', 0, -0.3));
text('= risk management', 75, 610, 70, INK, wt('risk', 0, -0.2));
text('(Chinese analysts)', 610, 610, 38, '#555', wt('risk', 0, 0.6));

icon('1F4F1', 480, 68, 90, wt('viral', 0, 0.1), -10); icon('1F525', 548, 58, 70, wt('viral', 0, 0.3));
icon('1F6EC', 115, 268, 84, wt('airport', 0, -0.2)); icon('1F30F', 815, 430, 130, wt('G3', 0, -0.2));
icon('1F6E1', 880, 560, 110, wt('risk', 0, 0.2));
CUR = SC.verdict;
text('Did Trump fail?', 60, 95, 64, INK, wt('fail', 0, -0.5));
draw(rc.line(480, 245, 480, 480, o({ strokeWidth: 6 })), wt('optics', 0, -0.4), 0.4); draw(rc.polygon([[430, 520], [530, 520], [480, 475]], o()), wt('optics', 0, -0.2), 0.3);
draw(rc.line(220, 270, 740, 220, o({ strokeWidth: 6 })), wt('optics', 0, -0.1), 0.4);
draw(rc.path('M 140 290 Q 220 400 300 290', o({ stroke: RED })), wt('optics'), 0.4, RED); text('OPTICS', 220, 450, 40, RED, wt('optics', 0, 0.2), null, 'middle'); text('→ Beijing', 220, 515, 52, RED, wt('Beijing'), null, 'middle');
draw(rc.path('M 660 240 Q 740 350 820 240', o({ stroke: BLUE })), wt('substance'), 0.4, BLUE); text('SUBSTANCE', 740, 400, 40, BLUE, wt('substance', 0, 0.2), null, 'middle'); text('→ nobody (yet)', 740, 465, 48, BLUE, wt('nobody'), null, 'middle');
highlight(60, 600, 840, 85, wt('three', 0, -0.4));
text('No G3 – but no deal without all 3', 75, 665, 60, INK, wt('three', 0, -0.3));

icon('1F1E8-1F1F3', 220, 300, 80, wt('Beijing', 0, 0.1)); icon('2753', 740, 252, 80, wt('nobody', 0, 0.1));
icon('1F1FA-1F1F8', 700, 552, 64, wt('three', 0, 0.1)); icon('1F1E8-1F1F3', 770, 552, 64, wt('three', 0, 0.2)); icon('1F1F7-1F1FA', 840, 552, 64, wt('three', 0, 0.3));
CUR = SC.cta;
highlight(150, 170, 660, 120, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 270, 130, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 225, 760, 210, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 460, 58, INK, wt('Sources'), 1.0, 'middle');
text('THE DECODER', 480, 600, 64, BLUE, wt('Decoder', 0, -0.2), 0.8, 'middle');
icon('1F50E', 150, 445, 90, wt('Sources', 0, -0.2)); icon('270D', 800, 600, 90, wt('Decoder', 0, 0.1));

} else if (EP === 'regpk_de') {
// portrait board 960x1080; keep bx>720 && by<240 free (anchor picture-in-picture)
const ORG = '#e0a100';
const stamp = (txt, cx, cy, w, col, t0, rot = -7, fs = 60) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 48, w, 96, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 22, fs, col, t0 + 0.2, 0.45, 'middle', rot); };
const tab = (t0) => { draw(rc.path('M 50 40 L 300 40 L 330 85 L 50 85 Z', o({ stroke: ORG, fill: '#f3d27a', fillStyle: 'solid' })), t0, 0.4, ORG); text('AKTE · REGPK', 70, 75, 34, INK, t0 + 0.2, 0.4); };
const bubble = (x, y, w, h, col, t0, tail = 'left') => { draw(rc.rectangle(x, y, w, h, o({ stroke: col, strokeWidth: 4, fill: '#fffdf7', fillStyle: 'solid' })), t0, 0.4, col);
  const tx = tail === 'left' ? x + 40 : x + w - 70; draw(rc.linearPath([[tx, y + h], [tx + 10, y + h + 34], [tx + 34, y + h]], o({ stroke: col, strokeWidth: 4 })), t0 + 0.3, 0.2, col); };
const frage = (n, lab, col, t0) => { draw(rc.circle(105, 175, 80, o({ stroke: col, strokeWidth: 5 })), t0, 0.3, col); text(String(n), 105, 195, 56, col, t0 + 0.1, 0.2, 'middle'); text(lab, 165, 195, 60, col, t0 + 0.2, 0.5); };

CUR = SC.hook; tab(wt('Dreimal', 0, -0.5));
icon('1F3A4', 150, 270, 150, wt('Journalisten', 0, -0.3)); text('Regierungs-', 250, 250, 60, INK, wt('Bundesregierung', 0, -0.3)); text('pressekonferenz', 250, 315, 60, INK, wt('Fragen', 0, -0.3));
text('3× pro Woche', 250, 380, 44, '#555', wt('Fragen', 0, 0.2));
person(680, 445, 0.75, { f: true, label: '' }, wt('Journalisten', 0, -0.2)); person(810, 445, 0.75, { suit: '#5a5a5a', tie: BLUE, label: '' }, wt('Journalisten', 0, 0.2));
bubble(70, 470, 820, 120, GREEN, wt('Moskau', 0, -0.5)); icon('1F1F7-1F1FA', 140, 530, 80, wt('Moskau', 0, -0.2)); text('Moskau → klare Worte', 210, 550, 60, GREEN, wt('klare', 0, -0.2));
bubble(70, 680, 820, 120, RED, wt('allem', 0, -0.3)); text('alles andere → ?', 210, 760, 60, RED, wt('anderen', 0, -0.3)); icon('1F910', 820, 740, 100, wt('Schweigen', 0, -0.2));
highlight(170, 900, 620, 90, wt('Decoder-Akte', 0, -0.3)); text('die Decoder-Akte', 480, 965, 66, INK, wt('Decoder-Akte', 0, -0.2), 0.6, 'middle');

CUR = SC.kuba; tab(wt('Frage', 0, -0.6));
frage(1, 'Russland', GREEN, wt('Frage', 0, -0.2)); icon('1F1F7-1F1FA', 520, 175, 80, wt('Russland', 0, -0.1));
bubble(70, 250, 820, 110, GREEN, wt('Aggressor', 0, -0.4)); text('„Aggressor · keine Normalisierung', 95, 300, 44, GREEN, wt('Aggressor', 0, -0.2)); text('· mehr Druck“', 95, 345, 44, GREEN, TL.events.druck - 0.4);
draw(rc.line(80, 420, 880, 420, o({ strokeWidth: 2 })), wt('Frage', 1, -0.4), 0.3);
draw(rc.circle(105, 495, 80, o({ stroke: RED, strokeWidth: 5 })), wt('Frage', 1, -0.2), 0.3, RED); text('2', 105, 515, 56, RED, wt('Frage', 1, -0.1), 0.2, 'middle'); text('Kuba', 165, 515, 60, RED, wt('Kuba', 0, -0.2));
icon('1F1FA-1F1F8', 380, 495, 80, wt('USA', 0, -0.2)); arrow(430, 495, 520, 495, wt('Ultimatum', 0, -0.3), RED); icon('1F1E8-1F1FA', 570, 495, 80, wt('Kuba', 1, -0.2));
text('Ultimatum (Berichte): Exil oder Invasion?', 80, 610, 42, INK, wt('Exil', 0, -0.4));
bubble(70, 660, 660, 120, RED, wt('vorgreifen', 0, -0.6), 'right'); text('„nicht vorgreifen“', 95, 712, 46, RED, wt('vorgreifen', 0, -0.3)); text('„im direkten Kontakt lösen“', 95, 760, 40, RED, wt('direkten', 0, -0.2));
person(830, 805, 0.95, { label: 'Regierungsseite', talk: [wt('vorgreifen', 0, -0.5), wt('lösen', 0, 0.4)] }, wt('Antwort:', 1, -0.6));
text('Völkerrechtswidrig?', 80, 960, 56, INK, wt('völkerrechtswidrig', 0, -0.4)); stamp('OFFEN', 660, 945, 230, ORG, wt('offen', 0, -0.2), -6, 60);

CUR = SC.leuna; tab(wt('Leuna', 0, -0.8));
frage(3, 'Leuna', ORG, wt('Frage', 0, -0.2)); icon('1F3ED', 470, 170, 100, wt('Leuna', 0, 0));
text('BMWE-Bericht: Abschaltungen', 80, 310, 50, INK, wt('Bericht', 0, -0.2)); text('ab Januar möglich', 80, 370, 50, RED, wt('Januar', 0, -0.2)); icon('26A1', 800, 330, 90, wt('Energiepreise', 0, -0.2));
bubble(70, 440, 650, 100, BLUE, TL.events.sorge - 1.2, 'right'); text('„durchaus in Sorge“', 95, 510, 54, BLUE, TL.events.sorge - 0.8);
person(830, 625, 1.0, { label: 'Regierung', talk: [TL.events.sorge - 1.0, TL.events.sorge + 1.2] }, TL.events.sorge - 2.2);
text('vorher geprüft?', 80, 730, 54, INK, wt('geprüft', 0, -0.6)); cross(560, 690, 50, wt('Keine', 0, -0.1)); text('keine Antwort', 630, 730, 44, RED, wt('Keine', 0, 0.1));
text('Bundeswehr betroffen?', 80, 870, 54, INK, wt('Bundeswehr', 0, -0.3)); icon('1F937', 680, 850, 90, wt('prüfen', 0, -0.5)); text('„prüfen“', 740, 950, 44, ORG, wt('prüfen', 0, -0.3), 0.4, 'middle');

CUR = SC.zelle; tab(wt('Frage', 0, -0.6));
frage(4, 'Geheimdienste', BLUE, wt('Frage', 0, -0.2));
person(115, 450, 0.85, { f: true, suit: '#1f5fbf', label: 'v. d. Leyen' }, wt('EU-Kommission', 0, -0.3)); icon('1F1EA-1F1FA', 240, 270, 70, wt('EU-Kommission', 0, 0)); icon('1F575', 240, 360, 80, wt('Geheimdienstzelle', 0, -0.3));
text('Zelle bei von der Leyen', 300, 315, 50, INK, wt('Leyen', 0, -0.4)); text('6 Staaten · auch DE (Berichte)', 300, 370, 40, '#555', wt('sechs', 0, -0.2));
bubble(70, 520, 650, 120, BLUE, wt('Hille', 0, -0.3), 'right'); icon('1F3DB', 140, 580, 80, wt('Gremien', 0, -0.3)); text('„nur in den Gremien', 200, 575, 46, BLUE, wt('Nachrichtendiensten', 0, -0.2)); text('des Bundestages“', 200, 625, 46, BLUE, wt('Bundestages', 0, -0.3));
person(830, 730, 1.0, { label: 'Hille', talk: [wt('Nachrichtendiensten', 0, -0.3), wt('Bundestages', 0, 0.6)] }, wt('Vize-Sprecher', 0, -0.4));
text('Innenministerium: „Pläne“', 80, 780, 54, INK, TL.events.plaene - 0.6); text('Einheit arbeitet längst?', 80, 850, 54, RED, wt('längst', 0, -0.6));
stamp('WIDERSPRUCH?', 480, 985, 480, ORG, wt('arbeitet', 1, 0), -4, 62);

CUR = SC.bnd; tab(wt('Frage', 0, -0.6));
frage(5, 'BND', RED, wt('Frage', 0, -0.2)); text('(RegPK 7.12.)', 330, 195, 38, '#555', wt('Woche', 0, -0.2));
icon('1F3AF', 140, 330, 110, wt('Einheit', 0, -0.2)); text('BND-Einheit (WDR):', 220, 310, 46, INK, wt('BND', 0, -0.2)); text('Ziele in Russland', 220, 365, 50, RED, wt('Ziele', 0, -0.2));
text('Koordinaten', 80, 470, 52, INK, wt('Koordinaten', 0, -0.2)); arrow(390, 455, 560, 455, wt('Koordinaten', 0, 0.2), RED); icon('1F1FA-1F1E6', 620, 450, 80, wt('Ukraine', 0, -0.2));
bubble(70, 540, 660, 120, BLUE, wt('Kornelius', 0, -0.3), 'right'); text('„Mitwirkung an Angriffen', 95, 595, 46, BLUE, wt('Mitwirkung', 0, -0.2)); text('sieht das Gesetz nicht vor“', 95, 643, 46, BLUE, wt('Gesetz', 0, -0.2));
person(830, 770, 1.05, { label: 'Kornelius', talk: [wt('Mitwirkung', 0, -0.3), wt('Kriegspartei', 0, 0.5)] }, wt('Regierungssprecher', 0, -0.4));
text('Unterstützer ≠ Kriegspartei', 80, 790, 56, INK, wt('Unterstützer', 0, -0.2));
icon('1F4E2', 130, 900, 90, wt('Opposition', 0, -0.2)); text('Opposition: scharfe Kritik', 200, 915, 54, RED, wt('Kritik', 0, -0.4));

CUR = SC.klar; tab(wt('klar', 0, -0.6));
text('WAS KLAR WAR', 60, 180, 64, GREEN, wt('klar', 0, -0.3));
icon('1F4CB', 140, 350, 130, wt('Musterung', 0, -0.2)); text('Musterung:', 240, 340, 58, INK, wt('Musterung', 0, 0)); text('wieder Pflicht ab 18', 240, 410, 58, GREEN, wt('Pflicht', 0, -0.2)); check(820, 330, 60, wt('achtzehn', 0, -0.2));
icon('1F6A7', 140, 620, 120, wt('Organisation', 0, -0.3)); text('Organisation dafür:', 240, 610, 52, INK, wt('Organisation', 0, -0.1)); text('muss neu aufgebaut werden', 240, 675, 52, ORG, TL.words.find(w => w.scene === 'klar' && w.w.startsWith('aufgebaut')).t0 - 0.5);

CUR = SC.verdict; tab(wt('Belegt', 0, -0.4));
text('BELEGT', 60, 180, 64, INK, wt('Belegt', 0, -0.2));
check(70, 260, 44, wt('Russland', 0, -0.2)); text('Moskau: klare Worte', 140, 275, 54, GREEN, wt('Russland', 0, 0));
[['Kuba', 'Kuba'], ['Leuna', 'Leuna'], ['Geheimdienste', 'Geheimdiensten'], ['BND', 'BND']].forEach(([lab, tok], i) => { text(lab, 80 + (i % 2) * 400, 400 + Math.floor(i / 2) * 70, 52, RED, wt(tok, 0, -0.1)); });
text('ausweichen · vertagen · Gremien', 80, 600, 50, '#555', wt('ausweichen', 0, -0.2));
text('Diplomatie', 230, 760, 62, INK, wt('Diplomatie', 0, -0.2), 0.5, 'middle'); text('oder', 480, 760, 44, '#555', wt('oder', 0, 0), 0.2, 'middle'); text('Muster?', 720, 760, 62, RED, wt('Muster', 0, -0.2), 0.5, 'middle');
highlight(170, 880, 620, 100, wt('entscheidest', 0, -0.4)); text('DU ENTSCHEIDEST', 480, 955, 72, BLUE, wt('entscheidest', 0, -0.3), 0.6, 'middle');

CUR = SC.cta;
highlight(150, 340, 660, 130, wt('Prüf', 0, -0.3));
text('PRÜF MICH!', 480, 445, 136, RED, wt('Prüf', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 400, 780, 230, o({ stroke: RED, strokeWidth: 5 })), wt('Prüf', 0, 0.5), 0.6, RED);
text('Quellen ↓ in der Beschreibung', 480, 680, 60, INK, wt('Quellen', 0, -0.1), 1.0, 'middle');
text('DER DECODER', 480, 840, 70, BLUE, wt('Prüf', 0, 0.9), 0.8, 'middle');
icon('1F50E', 140, 665, 90, wt('Quellen', 0, -0.2)); icon('270D', 810, 840, 90, wt('Prüf', 0, 1.2));
} else if (EP === 'file_hormuz_en') {
// portrait board 960x1080; keep bx>720 && by<240 free (anchor picture-in-picture)
const ORG = '#e0a100';
const stamp = (txt, cx, cy, w, col, t0, rot = -7, fs = 60) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 48, w, 96, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 22, fs, col, t0 + 0.2, 0.45, 'middle', rot); };
const dashed = (x1, y1, x2, y2, t0, col = INK, w = 4) => { const n = Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 0.55) / n; draw(rc.line(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b, o({ stroke: col, strokeWidth: w })), t0 + i * 0.02, 0.07, col); } };
const tab = (t0) => { draw(rc.path('M 50 40 L 300 40 L 330 85 L 50 85 Z', o({ stroke: ORG, fill: '#f3d27a', fillStyle: 'solid' })), t0, 0.4, ORG); text('FILE #3 · HORMUZ', 66, 75, 32, INK, t0 + 0.2, 0.4); };

CUR = SC.hook; tab(wt('Seven', 0, -0.5));
for (let i = 0; i < 7; i++) { const x = 120 + (i % 4) * 160, y = 220 + Math.floor(i / 4) * 150; icon('1F6A2', x, y, 110, wt('tankers', 0, -0.6 + i * 0.08)); text('?', x + 45, y - 35, 50, RED, TL.events.name - 0.2 + i * 0.06, 0.15, 'middle'); }
text('Iran: 7 tankers hit mines', 80, 520, 58, ORG, wt('mines', 0, -0.3));
text('ship names: 0', 80, 600, 62, RED, TL.events.name - 0.1);
icon('1F1FA-1F1F8', 130, 720, 90, wt('US', 0, -0.2)); text('US: “never happened”', 200, 740, 58, BLUE, wt('never', 0, -0.3));
highlight(140, 830, 680, 90, wt('lying', 0, -0.3)); text('somebody is lying', 480, 895, 68, INK, wt('lying', 0, -0.2), 0.6, 'middle');
text('the invisible mines', 480, 1020, 56, '#555', wt('invisible', 0, -0.3), 0.6, 'middle');

CUR = SC.official; tab(wt('official', 0, -0.5));
text('THE OFFICIAL STORY', 60, 170, 56, '#555', wt('official', 0, -0.2));
icon('1F1EE-1F1F7', 120, 300, 90, wt('Iran', 0, -0.3)); icon('1F6E2', 230, 300, 90, wt('oil', 0, -0.3));
dashed(80, 400, 880, 400, wt('blockades', 0, -0.3), BLUE, 6); text('US blockade · since July', 470, 450, 42, BLUE, wt('July', 0, -0.2));
text('Mon: “breaking the blockade', 80, 560, 54, RED, wt('Monday', 0, -0.2)); text('has begun”', 80, 625, 54, RED, wt('begun', 0, -0.3));
icon('1F6F3', 120, 730, 90, wt('threatens', 0, -0.2)); text('threat to US warships', 190, 745, 50, INK, wt('threatens', 0, 0));
icon('1F4B8', 120, 880, 90, wt('oil', 1, -0.2)); text('oil money: dry by', 190, 880, 50, INK, wt('dry', 0, -0.3)); text('end of December?', 190, 940, 50, RED, wt('month', 0, -0.4));

CUR = SC.mines; tab(wt('mines', 0, -0.6));
text('THE MINES', 60, 170, 64, ORG, wt('mines', 0, -0.2));
text('since Dec 13: IRGC reports', 80, 260, 48, INK, wt('December', 0, -0.2));
for (let i = 0; i < 5; i++) { icon('1F6A2', 130 + i * 150, 360, 100, wt('tanker', 0, -0.2 + i * 0.12)); icon('1F525', 160 + i * 150, 330, 60, wt('Burning', 0, -0.3 + i * 0.08)); }
icon('1F6E9', 820, 480, 80, wt('escort', 0, -0.2)); text('“under US air escort”', 360, 480, 44, INK, wt('escort', 0, -0.4));
[['names', 'names'], ['flags', 'flags'], ['photos', 'photos']].forEach(([lab, tok], i) => { cross(90 + i * 280, 550, 50, wt(tok, 0, -0.1)); text(lab, 160 + i * 280, 590, 54, INK, wt(tok, 0, -0.2)); });
draw(rc.line(80, 680, 880, 680, o({ strokeWidth: 2 })), wt('Central', 0, -0.4), 0.3);
icon('1F1FA-1F1F8', 120, 780, 90, wt('Central', 0, -0.2)); text('CENTCOM: no ship hit a mine', 190, 770, 48, BLUE, wt('Central', 0, 0)); text('in recognized lanes', 190, 830, 48, BLUE, wt('lanes', 0, -0.3));
stamp('NONE', 480, 960, 260, RED, TL.events.none - 0.2, -6, 72);

CUR = SC.projectiles; tab(wt('logged', 0, -0.6));
text('INDEPENDENTLY LOGGED', 60, 170, 58, GREEN, wt('logged', 0, -0.2));
text('JMIC: 3 tankers struck', 80, 280, 60, INK, wt('three', 0, -0.3)); text('since early December', 80, 340, 46, '#555', wt('early', 0, -0.2));
for (let i = 0; i < 3; i++) icon('1F6A2', 160 + i * 170, 450, 110, wt('struck', 0, -0.2 + i * 0.1));
arrow(80, 600, 260, 470, wt('projectiles', 0, -0.4), RED); arrow(560, 620, 420, 480, wt('projectiles', 0, -0.2), RED); icon('1F4A5', 330, 470, 120, wt('projectiles', 0, 0));
text('Dec 7: unidentified projectiles', 80, 680, 50, RED, wt('seventh', 0, -0.3)); stamp('NOT MINES', 760, 600, 280, ORG, wt('Not', 0, -0.1), -6, 50);
draw(rc.line(80, 760, 880, 760, o({ strokeWidth: 2 })), wt('late', 0, -0.4), 0.3);
icon('1F6A4', 130, 860, 90, wt('drone', 0, -0.2)); text('Nov 29: US destroys Iranian', 200, 860, 46, INK, wt('destroyed', 0, -0.2)); text('drone boat laying mines', 200, 915, 46, RED, wt('laying', 0, -0.3));

CUR = SC.ghosts; tab(wt('ghosts', 0, -0.6));
text('THE GHOSTS', 60, 170, 64, '#555', wt('ghosts', 0, -0.3));
icon('1F47B', 150, 320, 160, wt('ghosts', 0, 0));
text('fake positions', 280, 300, 54, INK, wt('fake', 0, -0.3)); text('fake flags (“Iraqi”)', 280, 370, 54, INK, wt('Iraqi', 0, -0.4));
icon('1F4E1', 130, 560, 100, wt('signaled', 0, -0.4)); text('tanker with no history:', 210, 550, 50, INK, wt('history', 0, -0.4)); text('“slipped the blockade”', 210, 610, 50, ORG, wt('slipped', 0, -0.3));
icon('1F6A2', 480, 820, 160, wt('Trackers', 0, -0.4)); cross(380, 720, 200, TL.events.ghost - 0.2, RED, 9);
stamp('DOES NOT EXIST', 480, 990, 460, RED, TL.events.ghost, -4, 56);

CUR = SC.cables; tab(wt('threat', 0, -0.6));
text('THE REAL THREAT', 60, 170, 64, RED, wt('threat', 0, -0.2));
icon('1F1EE-1F1F7', 120, 290, 90, wt('security', 0, -0.2)); text('Iran’s security chief:', 190, 300, 50, INK, wt('security', 0, 0));
icon('1F5A5', 200, 460, 140, wt('data', 0, -0.3)); text('US-linked', 320, 440, 50, INK, wt('AI', 0, -0.2)); text('AI data centers', 320, 500, 56, RED, wt('centers', 0, -0.3));
draw(rc.path('M 80 650 Q 240 600 400 650 T 720 650 T 900 640', o({ stroke: BLUE, strokeWidth: 6 })), wt('undersea', 0, -0.2), 0.8, BLUE); icon('1F30A', 160, 720, 80, wt('cables', 0, -0.3)); text('undersea cables', 240, 735, 54, BLUE, wt('cables', 0, -0.1));
draw(rc.line(80, 810, 880, 810, o({ strokeWidth: 2 })), wt('already', 0, -0.4), 0.3);
text('already hit in 2026:', 80, 890, 50, '#555', wt('already', 0, -0.2)); text('Amazon & Oracle sites', 80, 960, 60, RED, wt('Amazon', 0, -0.2));

CUR = SC.theories; tab(wt('lying', 0, -0.6));
text('WHO’S LYING?', 60, 170, 70, INK, wt('lying', 0, -0.3));
draw(rc.line(480, 230, 480, 760, o({ strokeWidth: 3 })), wt('Theory', 0, -0.2), 0.4);
text('THEORY 1', 60, 290, 54, ORG, wt('one', 0, -0.2)); icon('1F4F0', 150, 410, 110, wt('headlines', 0, -0.3)); text('war by headline', 60, 530, 44, INK, wt('headlines', 0, -0.1)); text('insurers scared,', 60, 600, 40, '#555', wt('insurers', 0, -0.2)); text('oil price up', 60, 650, 40, '#555', wt('oil', 0, -0.2));
text('THEORY 2', 510, 290, 54, BLUE, wt('two', 0, -0.2)); icon('1F648', 640, 410, 110, wt('hiding', 0, -0.3)); text('US hiding damage', 510, 530, 44, INK, wt('damage', 0, -0.3));
highlight(140, 840, 680, 95, wt('information', 0, -0.3)); text('information war', 480, 910, 74, RED, wt('information', 0, -0.2), 0.6, 'middle');

CUR = SC.verdict; tab(wt('proven', 0, -0.8));
text('PROVEN', 60, 180, 64, GREEN, wt('proven', 0, -0.3));
[['3 tankers struck', 'three'], ['a blockade', 'blockade'], ['a threat', 'threat']].forEach(([lab, tok], i) => { check(70, 270 + i * 85, 44, wt(tok, 0, -0.2)); text(lab, 140, 280 + i * 85, 52, INK, wt(tok, 0, -0.1)); });
text('NOT PROVEN', 60, 590, 64, RED, wt('Not', 0, -0.2));
[['a single mine hit', 'mine'], ['a single named ship', 'named']].forEach(([lab, tok], i) => { cross(70, 640 + i * 85, 40, wt(tok, 0, -0.2)); text(lab, 140, 675 + i * 85, 52, INK, wt(tok, 0, -0.1)); });
stamp('FILE OPEN', 480, 970, 420, RED, wt('open', 0, -0.4), -5, 76);

CUR = SC.cta;
highlight(150, 340, 660, 130, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 445, 136, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 400, 780, 230, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 680, 60, INK, wt('Sources', 0, -0.1), 1.0, 'middle');
text('THE DECODER', 480, 840, 70, BLUE, wt('Verify', 0, 0.9), 0.8, 'middle');
icon('1F50E', 150, 665, 90, wt('Sources', 0, -0.2)); icon('270D', 810, 840, 90, wt('Verify', 0, 1.2));
} else if (EP === 'file_g20_en') {
// portrait board 960x1080; keep bx>720 && by<240 free (anchor picture-in-picture)
const ORG = '#e0a100';
const stamp = (txt, cx, cy, w, col, t0, rot = -7, fs = 60) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 48, w, 96, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 22, fs, col, t0 + 0.2, 0.45, 'middle', rot); };
const tab = (t0) => { draw(rc.path('M 50 40 L 300 40 L 330 85 L 50 85 Z', o({ stroke: ORG, fill: '#f3d27a', fillStyle: 'solid' })), t0, 0.4, ORG); text('FILE #2 · DORAL G20', 66, 75, 30, INK, t0 + 0.2, 0.4); };
const chair = (x, y, code, lab, col, t0, out = false) => { draw(rc.rectangle(x - 70, y - 70, 140, 140, o({ stroke: col, strokeWidth: 5, fill: '#fffdf7', fillStyle: 'solid' })), t0, 0.35, col); icon(code, x, y - 5, 90, t0 + 0.15); text(lab, x, y + 115, 40, col, t0 + 0.25, 0.4, 'middle'); if (out) cross(x - 55, y - 55, 110, t0 + 0.6, RED, 8); };

CUR = SC.hook; tab(wt('most', 0, -0.5));
icon('26F3', 200, 300, 220, wt('golf', 0, -0.4)); text('G20', 380, 300, 140, INK, wt('summit', 0, -0.3), 0.6);
text('at the president’s own resort', 80, 470, 52, RED, wt('resort', 0, -0.3));
chair(220, 660, '1F1F7-1F1FA', 'Russia: IN', GREEN, wt('Russia', 0, -0.2));
chair(650, 660, '1F1FF-1F1E6', 'founding member: OUT', RED, wt('founding', 0, -0.2), true);
highlight(260, 920, 440, 85, wt('File', 0, -0.3)); text('the Doral file', 480, 985, 64, INK, wt('File', 0, -0.1), 0.6, 'middle');

CUR = SC.official; tab(wt('official', 0, -0.5));
text('THE OFFICIAL STORY', 60, 170, 56, '#555', wt('official', 0, -0.2));
text('20 economies · Miami', 80, 280, 62, INK, wt('twenty', 0, -0.2));
[['1F4C8', 'trade', 'trade'], ['26A1', 'energy', 'energy'], ['1F916', 'AI', 'AI']].forEach(([c, lab, tok], i) => { icon(c, 150 + i * 260, 410, 100, wt(tok, 0, -0.2)); text(lab, 150 + i * 260, 510, 46, INK, wt(tok, 0, 0), 0.3, 'middle'); });
draw(rc.line(80, 580, 880, 580, o({ strokeWidth: 2 })), wt('China', 0, -0.4), 0.3);
icon('1F1FA-1F1F8', 130, 680, 90, wt('US', 0, -0.2)); icon('1F91D', 250, 680, 90, wt('extend', 0, -0.3)); icon('1F1E8-1F1F3', 370, 680, 90, wt('China', 0, -0.2)); text('truce extension (expected)', 440, 695, 40, INK, wt('truce', 0, -0.2));
text('deals:', 80, 860, 52, INK, wt('deals', 0, -0.3)); icon('1F1FB-1F1F3', 290, 845, 90, wt('Vietnam', 0, -0.2)); icon('1F1EE-1F1F3', 420, 845, 90, wt('India', 0, -0.2));

CUR = SC.money; tab(wt('follow', 0, -0.6));
text('FOLLOW THE MONEY', 60, 170, 64, GREEN, wt('follow', 0, -0.2));
icon('1F3E8', 140, 320, 130, wt('venue', 0, -0.2)); text('Trump National Doral', 230, 310, 54, INK, wt('Doral', 0, -0.3)); text('owned by the president', 230, 370, 46, RED, wt('owned', 0, -0.2));
text('White House: “at cost, no profit”', 80, 490, 48, BLUE, wt('White', 0, -0.2));
icon('1F4D2', 120, 590, 90, wt('rates', 0, -0.3)); text('rates:', 190, 605, 50, INK, wt('rates', 0, -0.1)); stamp('UNDISCLOSED', 560, 590, 330, RED, wt('disclosed', 0, -0.3), -5, 46);
for (let i = 0; i < 5; i++) icon('1F6CF', 130 + i * 90, 730, 80, TL.events.rooms - 0.3 + i * 0.12);
text('5 rooms per delegation', 590, 745, 40, INK, TL.events.rooms + 0.3);
text('2019: Doral G7 plan →', 80, 900, 50, '#555', wt('2019', 0, -0.2)); stamp('DROPPED', 760, 890, 250, ORG, wt('backed', 0, -0.2), -6, 50);

CUR = SC.guests; tab(wt('guest', 0, -0.6));
text('THE GUEST LIST', 60, 170, 64, INK, wt('guest', 0, -0.2));
chair(170, 360, '1F1F7-1F1FA', 'Putin · video', GREEN, wt('Putin', 0, -0.2)); text('invited by Trump', 170, 525, 36, RED, TL.events.invite, 0.4, 'middle');
chair(480, 360, '1F1FA-1F1E6', 'Zelenskyy', RED, wt('Zelenskyy', 0, -0.2), true);
chair(170, 720, '1F1FF-1F1E6', 'South Africa', RED, wt('South', 0, -0.2), true); text('“white farmers” claims —', 80, 900, 40, INK, wt('white', 0, -0.2)); text('Pretoria rejects', 80, 945, 40, BLUE, wt('Pretoria', 0, -0.2));
chair(600, 720, '1F1F8-1F1E6', 'MBS cancels', ORG, wt('Saudi', 0, -0.2)); icon('1F680', 760, 640, 70, wt('Houthi', 0, -0.2), 40); text('after Houthi strike on Riyadh', 600, 1000, 40, ORG, wt('Riyadh', 0, -0.4), 0.5, 'middle');

CUR = SC.fog; tab(wt('fog', 0, -0.6));
text('THE FOG', 60, 175, 72, '#555', wt('fog', 0, -0.3));
icon('1F4F1', 130, 340, 140, wt('viral', 0, -0.3), -8); text('“your friend Putin” quote', 230, 320, 50, INK, wt('quote', 0, -0.2)); text('slamming Trump at the G20', 230, 375, 42, '#555', wt('slamming', 0, -0.2));
stamp('NEVER SAID', 560, 490, 380, RED, wt('Never', 0, -0.1), -5, 62);
draw(rc.rectangle(80, 620, 380, 240, o({ strokeWidth: 5, fill: '#1d2433', fillStyle: 'solid' })), wt('video', 0, -0.3), 0.4); icon('1F4F9', 270, 740, 110, wt('video', 0, 0));
text('Nigeria’s president', 500, 700, 48, INK, wt('Nigeria', 0, -0.2)); text('“at the summit”', 500, 760, 48, INK, wt('summit', 0, -0.2));
stamp('FROM 2023', 560, 940, 340, RED, wt('2023', 0, -0.4), -4, 62);

CUR = SC.theories; tab(wt('theory', 0, -0.6));
text('TWO READINGS', 60, 170, 64, INK, wt('theory', 0, -0.3));
draw(rc.line(480, 230, 480, 760, o({ strokeWidth: 3 })), wt('Critics', 0, -0.2), 0.4);
text('CRITICS', 70, 290, 54, RED, wt('Critics', 0, -0.2)); icon('1F3AA', 150, 420, 120, wt('showroom', 0, -0.3)); text('summit as', 80, 540, 46, INK, wt('showroom', 0, -0.1)); text('showroom', 80, 590, 46, INK, wt('showroom', 0, 0.2)); icon('1F381', 150, 680, 90, wt('reward', 0, -0.3)); text('guest list = reward?', 60, 760, 40, RED, wt('reward', 0, 0));
text('SUPPORTERS', 510, 290, 54, BLUE, wt('Supporters', 0, -0.2)); icon('1F91D', 640, 420, 120, wt('deals', 0, -0.3)); text('own stage,', 520, 540, 46, INK, wt('stage', 0, -0.2)); text('fast deals', 520, 590, 46, INK, wt('fast', 0, -0.2));
icon('1F4F0', 120, 900, 90, wt('NPR', 0, -0.3)); text('NPR: “Trump puts himself', 190, 890, 46, INK, wt('headline', 0, -0.2)); text('at the center”', 190, 945, 46, INK, wt('center', 0, -0.3));

CUR = SC.verdict; tab(wt('proven', 0, -0.8));
text('PROVEN', 60, 180, 64, GREEN, wt('proven', 0, -0.3));
[['the venue', 'venue'], ['the invitations', 'invitations'], ['the exclusions', 'exclusions']].forEach(([lab, tok], i) => { check(70, 270 + i * 85, 44, wt(tok, 0, -0.2)); text(lab, 140, 280 + i * 85, 50, INK, wt(tok, 0, -0.1)); });
text('NOT PROVEN', 60, 590, 64, RED, wt('Not', 0, -0.2));
cross(70, 640, 40, wt('profited', 0, -0.3)); text('that anyone profited', 140, 675, 50, INK, wt('profited', 0, -0.1));
icon('1F512', 160, 830, 110, TL.events.closed - 0.3); text('books: closed', 250, 850, 64, RED, TL.events.closed);
stamp('FILE OPEN', 480, 990, 420, RED, wt('open', 0, -0.4), -5, 76);

CUR = SC.cta;
highlight(150, 340, 660, 130, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 445, 136, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 400, 780, 230, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 680, 60, INK, wt('Sources', 0, -0.1), 1.0, 'middle');
text('THE DECODER', 480, 840, 70, BLUE, wt('Verify', 0, 0.9), 0.8, 'middle');
icon('1F50E', 150, 665, 90, wt('Sources', 0, -0.2)); icon('270D', 810, 840, 90, wt('Verify', 0, 1.2));
} else if (EP === 'file_baric_en') {
// portrait board 960x1080; keep bx>720 && by<240 free (anchor picture-in-picture)
const ORG = '#e0a100';
const stamp = (txt, cx, cy, w, col, t0, rot = -7, fs = 60) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 48, w, 96, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 22, fs, col, t0 + 0.2, 0.45, 'middle', rot); };
const dashed = (x1, y1, x2, y2, t0, col = INK, w = 4) => { const n = Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 0.55) / n; draw(rc.line(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b, o({ stroke: col, strokeWidth: w })), t0 + i * 0.02, 0.07, col); } };
const tab = (t0) => { draw(rc.path('M 50 40 L 300 40 L 330 85 L 50 85 Z', o({ stroke: ORG, fill: '#f3d27a', fillStyle: 'solid' })), t0, 0.4, ORG); text('FILE #1 · BARIČ', 70, 75, 34, INK, t0 + 0.2, 0.4); };
const box = (x, y, w, h, lab, col, t0, fs = 40) => { draw(rc.rectangle(x, y, w, h, o({ stroke: col, strokeWidth: 4 })), t0, 0.35, col); text(lab, x + w / 2, y + h / 2 + fs * 0.35, fs, col, t0 + 0.15, 0.4, 'middle'); };

CUR = SC.hook; tab(wt('Three', 0, -0.5));
icon('1F570', 140, 230, 130, wt('Three', 0, -0.1)); text('3:00 a.m.', 230, 250, 76, INK, wt('morning', 0, -0.3));
icon('1F4A3', 140, 400, 120, wt('hundred', 0, -0.3)); text('~100 t explosives', 230, 420, 64, RED, wt('tons', 0, -0.2));
icon('1F692', 140, 580, 120, wt('Firefighters', 0, -0.3)); text('firefighters told:', 230, 570, 50, INK, wt('Firefighters', 0, 0)); text('“no risk”', 230, 640, 72, BLUE, wt('risk', 0, -0.3));
stamp('1 FIREFIGHTER KILLED', 480, 800, 680, RED, wt('dead', 0, -0.3), -4, 58);
highlight(240, 930, 480, 85, wt('file', 0, -0.4)); text('the Barič file', 480, 995, 66, INK, wt('file', 0, -0.2), 0.6, 'middle');

CUR = SC.official; tab(wt('official', 0, -0.5));
text('THE OFFICIAL STORY', 60, 170, 56, '#555', wt('official', 0, -0.2));
draw(rc.rectangle(90, 260, 330, 230, o({ fill: '#c9b38a', fillStyle: 'hachure', hachureGap: 9 })), wt('building', 0, -0.3), 0.6);
text('T3', 255, 370, 80, INK, wt('T3', 0, -0.2), 0.4, 'middle'); text('explosives dryer', 255, 440, 38, '#555', wt('dried', 0, -0.3), 0.4, 'middle');
icon('1F525', 255, 230, 90, wt('fire', 0, -0.2)); icon('1F4A5', 300, 330, 260, TL.events.blast - 0.1);
text('14+ dead', 500, 330, 78, RED, wt('fourteen', 0, -0.3)); text('1,700+ treated', 500, 420, 62, RED, wt('hundred', 0, -0.3));
draw(rc.line(80, 580, 880, 580, o({ strokeWidth: 2 })), wt('Two', 0, -0.4), 0.3);
icon('26A0', 130, 690, 100, wt('detonations', 0, -0.3)); text('Dec 14: still detonating', 200, 700, 58, INK, wt('detonations', 0, -0.1)); text('rescuers kept out', 200, 770, 52, RED, wt('rescuers', 0, -0.2));

CUR = SC.odd; tab(wt('details', 0, -0.6));
text('DOESN’T ADD UP', 60, 170, 64, RED, wt('details', 0, -0.2));
[['“this section can’t explode”', 'Staff'], ['“we did not know what was in there”', 'rescue'], ['intel warning before the blast?', 'acting'], ['→ organized-crime prosecutor', 'case']].forEach(([lab, tok], i) => {
  const y = 300 + i * 170; draw(rc.circle(110, y - 15, 80, o({ stroke: RED, strokeWidth: 4 })), wt(tok, 0, -0.3), 0.3, RED); text(String(i + 1), 110, y + 5, 54, RED, wt(tok, 0, -0.2), 0.2, 'middle');
  text(lab, 175, y + 5, 50, INK, wt(tok, 0, -0.1)); });
icon('1F6A8', 860, 600, 90, TL.events.warning - 0.2); icon('2696', 860, 770, 90, wt('organized', 0, -0.2));

CUR = SC.chain; tab(wt('Follow', 0, -0.6));
text('FOLLOW THE SUPPLY CHAIN', 60, 170, 52, INK, wt('Follow', 0, -0.2));
icon('1F3ED', 140, 320, 120, wt('Prva', 0, -0.3)); text('Prva Iskra', 140, 420, 44, INK, wt('Prva', 0, 0), 0.4, 'middle'); text('explosives', 140, 460, 34, '#555', wt('explosives', 0, 0), 0.4, 'middle');
arrow(220, 300, 400, 260, wt('Krušik', 0, -0.3), INK); arrow(220, 340, 400, 400, wt('Sloboda', 0, -0.3), INK);
box(410, 220, 230, 80, 'Krušik', INK, wt('Krušik', 0, -0.1)); box(410, 360, 230, 80, 'Sloboda', INK, wt('Sloboda', 0, -0.1));
arrow(650, 330, 790, 330, wt('shells', 0, -0.2), RED); icon('1F1FA-1F1E6', 850, 330, 90, wt('Ukraine', 0, -0.2)); text('shells?', 720, 300, 34, RED, wt('shells', 0, 0), 0.3, 'middle');
draw(rc.line(80, 540, 880, 540, o({ strokeWidth: 2 })), wt('May', 0, -0.4), 0.3);
icon('1F1F7-1F1FA', 130, 640, 100, wt('Russian', 0, -0.3)); text('May 2025: Russian SVR', 200, 630, 50, RED, wt('Russian', 0, -0.1)); text('accuses exactly these firms', 200, 690, 46, INK, wt('accused', 0, -0.1));
text('June 2025: Serbia halts arms exports', 80, 810, 48, BLUE, wt('halted', 0, -0.4));
icon('1F4A5', 120, 930, 80, wt('Krušik', 1, -0.2)); icon('1F4A5', 200, 930, 80, wt('explosions', 0, -0.3)); text('Krušik: 2 blasts in 2025', 260, 950, 50, RED, wt('explosions', 0, -0.1));

CUR = SC.second; tab(wt('same', 0, -0.6));
text('SAME MORNING', 60, 170, 64, INK, wt('morning', 0, -0.3));
icon('1F4CD', 200, 330, 100, wt('same', 0, 0)); text('Barič · 3 a.m.', 200, 430, 46, RED, wt('same', 0, 0.2), 0.4, 'middle');
icon('1F4CD', 640, 330, 100, TL.events.tervo - 0.2); text('Kragujevac · ~9:45', 640, 430, 46, ORG, TL.events.tervo, 0.4, 'middle');
dashed(260, 330, 580, 330, TL.events.tervo - 0.4, RED, 5); text('?', 420, 310, 60, RED, TL.events.tervo + 0.2, 0.2, 'middle');
icon('1F525', 130, 570, 100, wt('Zastava', 0, -0.2)); text('Zastava TERVO', 200, 570, 58, INK, wt('Zastava', 0, 0)); text('armored vehicles (state-owned)', 200, 630, 42, '#555', wt('armored', 0, -0.2));
text('official: old paint shop · no injuries', 80, 760, 46, BLUE, wt('Officially', 0, -0.1));
highlight(160, 850, 640, 90, wt('Coincidence', 0, -0.3)); text('coincidence?', 480, 915, 74, INK, wt('Coincidence', 0, -0.2), 0.6, 'middle');

CUR = SC.theories; tab(wt('theories', 0, -0.6));
text('TWO THEORIES', 60, 170, 64, INK, wt('theories', 0, -0.3));
draw(rc.line(480, 220, 480, 880, o({ strokeWidth: 3 })), wt('collide', 0, -0.2), 0.4);
text('THEORY 1', 60, 290, 54, RED, wt('One', 0, -0.2)); icon('1F1F7-1F1FA', 120, 390, 100, wt('Moscow', 0, -0.2)); text('sabotage', 200, 380, 46, INK, wt('sabotage', 0, -0.2)); text('campaign', 200, 430, 46, INK, wt('campaign', 0, -0.2));
text('EU arson & bombs', 60, 560, 40, INK, wt('Arson', 0, -0.2)); text('≈ ×2', 60, 630, 72, RED, wt('doubled', 0, -0.2));
icon('1F575', 110, 760, 90, wt('attaché', 0, -0.3)); text('attaché,', 170, 760, 40, INK, wt('attaché', 0, -0.1)); text('alleged GRU', 170, 805, 40, INK, wt('intelligence', 0, -0.2)); text('(unconfirmed)', 170, 850, 34, ORG, wt('ties', 0, 0));
text('THEORY 2', 520, 290, 54, BLUE, wt('Two', 0, -0.2)); icon('1F3ED', 580, 400, 100, wt('homegrown', 0, -0.2)); text('safety', 660, 390, 46, INK, wt('safety', 0, -0.2)); text('failure', 660, 440, 46, INK, wt('failure', 0, -0.2));
icon('1F648', 580, 620, 110, wt('covering', 0, -0.2)); text('cover-up?', 660, 640, 52, BLUE, wt('covering', 0, 0));
stamp('BOTH UNPROVEN', 480, 980, 480, ORG, wt('up.', 0, 0.2), -4, 52);

CUR = SC.verdict; tab(wt('proven', 0, -0.8));
text('PROVEN', 60, 180, 64, GREEN, wt('proven', 0, -0.3));
[['a deadly blast', 'deadly'], ['a warning nobody explained', 'warning'], ['a supply chain Moscow targeted', 'supply']].forEach(([lab, tok], i) => { check(70, 270 + i * 85, 44, wt(tok, 0, -0.2)); text(lab, 140, 280 + i * 85, 48, INK, wt(tok, 0, -0.1)); });
text('NOT PROVEN', 60, 590, 64, RED, wt('Not', 0, -0.2));
[['sabotage', 'sabotage'], ['who did it', 'who']].forEach(([lab, tok], i) => { cross(70, 640 + i * 85, 40, wt(tok, 0, -0.2)); text(lab, 140, 675 + i * 85, 48, INK, wt(tok, 0, -0.1)); });
text('Moscow: denies everything', 560, 720, 40, BLUE, wt('denies', 0, -0.2), 0.5, 'middle');
stamp('FILE OPEN', 480, 960, 420, RED, wt('open', 0, -0.4), -5, 76);

CUR = SC.cta;
highlight(150, 340, 660, 130, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 445, 136, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 400, 780, 230, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 680, 60, INK, wt('Sources', 0, -0.1), 1.0, 'middle');
text('THE DECODER', 480, 840, 70, BLUE, wt('Verify', 0, 0.9), 0.8, 'middle');
icon('1F50E', 150, 665, 90, wt('Sources', 0, -0.2)); icon('270D', 810, 840, 90, wt('Verify', 0, 1.2));
} else if (EP === 'dots_en') {
// portrait board 960x1080; keep bx>720 && by<240 free (anchor picture-in-picture)
const ORG = '#e0a100';
const stamp = (txt, cx, cy, w, col, t0, rot = -7, fs = 60) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 48, w, 96, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 22, fs, col, t0 + 0.2, 0.45, 'middle', rot); };
const dashed = (x1, y1, x2, y2, t0, col = INK, w = 4) => { const n = Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 0.55) / n; draw(rc.line(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b, o({ stroke: col, strokeWidth: w })), t0 + i * 0.02, 0.07, col); } };
const dot = (x, y, r, code, lab, sub, col, t0) => { draw(rc.circle(x, y, 2 * r, o({ stroke: col, strokeWidth: 6, fill: '#fffdf7', fillStyle: 'solid' })), t0, 0.4, col); icon(code, x, y - 10, r * 1.05, t0 + 0.15); text(lab, x, y + r + 50, 50, col, t0 + 0.2, 0.4, 'middle'); if (sub) text(sub, x, y + r + 95, 38, '#555', t0 + 0.4, 0.4, 'middle'); };
const DOTS = [[230, 330, '1F3CC', 'G20 · Miami', 'Putin at the table'], [710, 520, '1F4A5', 'Serbia', 'factory blast'], [260, 780, '1F6A2', 'Iran', 'blockade']];

CUR = SC.hook;
text('ONE WEEKEND', 60, 105, 76, RED, wt('weekend', 0, -0.5));
dot(230, 330, 95, '1F1F7-1F1FA', 'Putin seated', 'G20 · Miami', BLUE, wt('Putin', 0, -0.2));
dot(710, 520, 95, '1F4A5', 'Factory blows up', 'Serbia', RED, wt('blows', 0, -0.3));
dot(260, 780, 95, '1F6A2', 'Iran moves', 'the blockade', ORG, wt('Iran', 0, -0.2));
dashed(320, 360, 620, 490, wt('Coincidence', 0, -0.4), RED, 5); dashed(620, 570, 350, 750, wt('Coincidence', 0, -0.1), RED, 5); dashed(235, 545, 255, 680, wt('Coincidence', 0, 0.2), RED, 5);
text('?', 470, 410, 70, RED, wt('Coincidence', 0, 0.3), 0.2, 'middle'); text('?', 500, 690, 70, RED, wt('Coincidence', 0, 0.5), 0.2, 'middle'); text('?', 195, 630, 70, RED, wt('Coincidence', 0, 0.7), 0.2, 'middle');
highlight(400, 920, 520, 90, wt('connect', 0, -0.3)); text('connect the dots', 660, 985, 64, INK, wt('connect', 0, -0.2), 0.7, 'middle');

CUR = SC.g20;
text('DOT 1 · MIAMI', 60, 105, 70, BLUE, wt('Dot', 0, -0.3));
icon('26F3', 120, 230, 110, wt('resort', 0, -0.5)); text('G20 at Trump National Doral', 190, 225, 48, INK, wt('G20', 0, -0.1)); text('the President’s own resort', 190, 280, 44, RED, wt('resort', 0, -0.2));
draw(rc.rectangle(70, 350, 380, 250, o({ strokeWidth: 5, fill: '#1d2433', fillStyle: 'solid' })), wt('video', 0, -0.4), 0.5);
icon('1F1F7-1F1FA', 260, 460, 120, wt('video', 0, -0.1)); text('Putin · on screen', 260, 650, 44, INK, wt('video', 0, 0.1), 0.5, 'middle'); text('invited by Trump', 260, 700, 40, RED, wt('invitation', 0, -0.2), 0.5, 'middle');
icon('1F1FA-1F1E6', 560, 420, 90, wt('Zelenskyy', 0, -0.3)); text('Zelenskyy', 620, 430, 46, INK, wt('Zelenskyy', 0, -0.1)); cross(820, 395, 50, wt('invited', 1, -0.1));
icon('1F1FF-1F1E6', 560, 560, 90, wt('South', 0, -0.3)); text('South Africa', 620, 570, 46, INK, wt('South', 0, -0.1)); cross(860, 535, 50, wt('shut', 0, 0));
draw(rc.line(80, 770, 880, 770, o({ strokeWidth: 2 })), wt('claims', 0, -0.5), 0.3);
text('Putin: “no invasion”', 80, 850, 56, RED, wt('invasion', 0, -0.6)); icon('1F1EA-1F1FA', 130, 960, 90, wt('European', 0, -0.2)); text('Europe pushes back', 200, 980, 58, BLUE, wt('European', 0, 0));

CUR = SC.serbia;
text('DOT 2 · SERBIA', 60, 105, 70, RED, wt('Dot', 0, -0.3)); text('Sat · 3 a.m. · Barič', 60, 170, 46, '#555', wt('Saturday', 0, -0.2));
icon('1F3ED', 190, 330, 170, wt('Prva', 0, -0.3)); text('Prva Iskra', 190, 470, 50, INK, wt('Prva', 0, 0.1), 0.5, 'middle'); text('explosives plant', 190, 515, 38, '#555', wt('Belgrade', 0, 0), 0.5, 'middle');
icon('1F4A5', 230, 300, 230, TL.events.blast - 0.1);
text('13+ dead', 440, 320, 72, RED, wt('thirteen', 0, -0.2)); text('1,700+ injured', 440, 400, 64, RED, wt('hundred', 0, -0.3));
draw(rc.line(80, 580, 880, 580, o({ strokeWidth: 2 })), wt('Russia', 0, -0.4), 0.3);
icon('1F1F7-1F1FA', 120, 660, 80, wt('Russia', 0, -0.2)); text('Moscow accused Serbian firms:', 180, 675, 42, INK, wt('accused', 0, -0.2)); text('“shells routed to Ukraine”', 180, 730, 46, INK, wt('routing', 0, -0.1));
text('TNT', 120, 880, 64, INK, wt('Wall', 0, -0.2)); arrow(230, 860, 400, 860, wt('Wall', 0, 0.2), RED); text('shells', 420, 880, 64, INK, wt('explosives', 0, 0)); arrow(600, 860, 740, 860, wt('ended', 0, -0.2), RED); icon('1F1FA-1F1E6', 820, 850, 90, wt('ammunition', 0, -0.2));
text('per Wall Street Journal (Serbian officials)', 80, 980, 38, BLUE, wt('Journal', 0, 0));

CUR = SC.sabotage;
text('HOURS LATER', 60, 105, 70, INK, wt('Hours', 0, -0.3));
icon('1F525', 120, 230, 110, TL.events.second - 0.2); text('2nd fire: Kragujevac', 190, 225, 52, RED, TL.events.second); text('armored-vehicle factory', 190, 280, 44, '#555', wt('armored', 0, -0.2));
highlight(60, 340, 560, 100, wt('Sabotage', 0, -0.3)); text('SABOTAGE?', 80, 420, 90, INK, wt('Sabotage', 0, -0.2), 0.6);
stamp('NOT RULED OUT', 760, 400, 300, ORG, wt('ruled', 0, -0.1), -6, 44);
icon('1F6A8', 120, 530, 80, wt('warning', 0, -0.6)); text('intel had a warning?', 180, 550, 52, INK, wt('warning', 0, -0.4));
draw(rc.line(80, 620, 880, 620, o({ strokeWidth: 2 })), wt('Across', 0, -0.4), 0.3);
text('Europe · arson & explosive plots', 80, 690, 44, INK, wt('Across', 0, 0));
[['arson', 7, 14, 'arson'], ['bombs', 4, 11, 'bomb']].forEach(([lab, a, b, tok], i) => { const x = 160 + i * 380;
  draw(rc.rectangle(x, 960 - a * 12, 70, a * 12, o({ fill: '#9aa3b5', fillStyle: 'hachure', hachureGap: 6 })), wt(tok, 0, -0.1), 0.3);
  draw(rc.rectangle(x + 100, 960 - b * 12, 70, b * 12, o({ stroke: RED, fill: RED, fillStyle: 'hachure', hachureGap: 6 })), wt('doubled', 0, -0.2 + i * 0.2), 0.4, RED);
  text(`${lab} ${a}→${b}`, x + 85, 1010, 40, INK, wt('doubled', 0, 0.2 + i * 0.2), 0.4, 'middle'); });
text('Moscow: denies', 700, 760, 44, BLUE, wt('denies', 0, -0.2), 0.4, 'middle');

CUR = SC.iran;
text('DOT 3 · THE GULF', 60, 105, 70, ORG, wt('Dot', 0, -0.3));
icon('1F1EE-1F1F7', 120, 260, 100, wt('Iran', 0, -0.2)); text('“blockade-breaking', 190, 250, 56, RED, TL.events.begun - 0.8); text('has begun”', 190, 315, 56, RED, TL.events.begun - 0.1);
dashed(60, 420, 900, 420, wt('blockade', 0, -0.2), BLUE, 6); text('US blockade', 640, 470, 44, BLUE, wt('blockade', 0, 0.2));
icon('2693', 120, 560, 90, wt('threatens', 0, -0.2)); text('threat to US warships', 190, 580, 52, INK, wt('threatens', 0, 0));
icon('1F6A2', 120, 700, 90, wt('tankers', 0, -0.3)); text('4 tankers “hit mines”', 190, 720, 52, INK, wt('tankers', 0, -0.1)); stamp('IRAN CLAIM', 760, 800, 280, ORG, wt('mines', 0, 0.2), -6, 44);
icon('1F6E2', 120, 900, 90, wt('oil', 0, -0.2)); text('oil money gone', 190, 905, 54, RED, wt('oil', 0, 0)); text('by end of December?', 190, 965, 46, '#555', wt('end', 0, -0.2));

CUR = SC.fog;
text('THE FOG', 60, 105, 76, '#555', wt('fog', 0, -0.4));
icon('1F4F1', 130, 300, 140, wt('viral', 0, -0.3), -8); text('“friend Putin” takedown', 230, 280, 52, INK, wt('quote', 0, -0.2)); text('at the G20', 230, 335, 46, '#555', wt('G20', 0, -0.2));
stamp('NEVER SAID', 560, 450, 380, RED, wt('Never', 0, -0.1), -5, 62);
draw(rc.rectangle(80, 600, 380, 240, o({ strokeWidth: 5, fill: '#1d2433', fillStyle: 'solid' })), wt('video', 0, -0.3), 0.4); icon('1F4F9', 270, 720, 110, wt('video', 0, 0));
text('Nigeria’s president', 500, 680, 48, INK, wt('Nigeria', 0, -0.2)); text('“at the summit”', 500, 740, 48, INK, wt('summit', 0, -0.2));
stamp('FROM 2023', 560, 920, 340, RED, wt('old', 0, -0.4), -4, 62);

CUR = SC.verdict;
text('CONNECTED?', 60, 105, 76, INK, wt('connected', 0, -0.4));
[[200, 330, '1F1F7-1F1FA', 'Putin got a seat', 'seat'], [560, 330, '1F4A5', 'Serbia got a blast', 'blast'], [380, 560, '1F1EE-1F1F7', 'Iran got desperate', 'desperate']].forEach(([x, y, c, lab, tok]) => {
  draw(rc.circle(x, y, 150, o({ stroke: GREEN, strokeWidth: 5 })), wt(tok, 0, -0.5), 0.3, GREEN); icon(c, x, y, 90, wt(tok, 0, -0.3)); text(lab, x, y + 115, 40, GREEN, wt(tok, 0, -0.1), 0.4, 'middle'); });
dashed(280, 330, 480, 330, wt('hidden', 0, 0), RED, 5); dashed(255, 465, 325, 505, wt('hidden', 0, 0.2), RED, 5); dashed(505, 465, 435, 505, wt('hidden', 0, 0.4), RED, 5);
stamp('HIDDEN HAND: NOT PROVEN', 480, 790, 760, RED, wt('proven', 0, -0.3), -3, 58);
text('coincidence', 230, 920, 54, INK, wt('Coincidence', 0, -0.2), 0.5, 'middle'); text('or', 480, 920, 40, '#555', wt('or', 1, 0), 0.2, 'middle'); text('coordination?', 720, 920, 54, INK, wt('coordination', 0, -0.2), 0.5, 'middle');
text('YOU DECIDE', 480, 1030, 90, BLUE, wt('decide', 0, -0.4), 0.7, 'middle');

CUR = SC.cta;
highlight(150, 340, 660, 130, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 445, 136, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 400, 780, 230, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 680, 60, INK, wt('Sources', 0, -0.1), 1.0, 'middle');
text('THE DECODER', 480, 840, 70, BLUE, wt('Verify', 0, 0.9), 0.8, 'middle');
icon('1F50E', 150, 665, 90, wt('Sources', 0, -0.2)); icon('270D', 810, 840, 90, wt('Verify', 0, 1.2));
} else if (EP === 'wlfi_en') {
// portrait board 960x1080; keep bx>720 && by<240 free (anchor picture-in-picture sits there)
const ORG = '#e0a100';
const stamp = (txt, cx, cy, w, col, t0, rot = -7, fs = 60) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 48, w, 96, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 22, fs, col, t0 + 0.2, 0.45, 'middle', rot); };
const dashed = (x1, y1, x2, y2, t0, col = INK, w = 4) => { const n = Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 0.55) / n; draw(rc.line(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b, o({ stroke: col, strokeWidth: w })), t0 + i * 0.02, 0.07, col); } };

CUR = SC.hook;
text('ONE NIGHT', 60, 105, 76, RED, wt('night', 0, -0.4));
draw(rc.linearPath([[90, 250], [90, 680], [890, 680]], o({ strokeWidth: 4 })), wt('Over', 0, -0.3), 0.4);
draw(rc.linearPath([[100, 430], [260, 380], [420, 440], [560, 400], [640, 420], [720, 650]], o({ stroke: RED, strokeWidth: 7 })), wt('fifty', 0, -0.3), 1.3, RED);
text('−50%', 150, 620, 120, RED, wt('percent', 0, 0), 0.6);
icon('1FA99', 170, 830, 150, wt('WLFI', 0, -0.3));
text('$WLFI', 280, 820, 76, INK, wt('WLFI', 0, -0.1)); text('the Trump family’s token', 280, 880, 46, '#555', wt('Trump', 0, -0.1));
stamp('RECORD LOW', 480, 1000, 460, RED, wt('record', 0, -0.1), -4, 62);
CUR = SC.history;
text('THE SEQUENCE', 60, 105, 70, INK, wt('October', 0, -0.4));
draw(rc.line(80, 640, 890, 640, o({ strokeWidth: 5 })), wt('October', 0, -0.1), 0.6);
draw(rc.rectangle(165, 610, 70, 30, o({ fill: GREEN, fillStyle: 'hachure', hachureGap: 6, stroke: GREEN })), wt('one', 0, -0.2), 0.3, GREEN);
text('$0.015', 200, 585, 54, GREEN, wt('half', 0, -0.3), 0.5, 'middle');
text('Oct 2024', 200, 710, 54, INK, wt('October', 0, 0.1), 0.5, 'middle'); text('sale opens', 200, 760, 42, '#555', wt('sale', 0, 0), 0.4, 'middle');
icon('1F4E2', 120, 360, 110, wt('promoted', 0, -0.2), -10); text('promoted by', 190, 350, 46, BLUE, wt('promoted', 0, 0)); text('Donald Trump', 190, 405, 58, BLUE, wt('Donald', 0, 0));
arrow(260, 600, 640, 440, wt('spikes', 0, -0.4), GREEN);
draw(rc.rectangle(665, 360, 70, 280, o({ fill: GREEN, fillStyle: 'hachure', hachureGap: 6, stroke: GREEN })), wt('spikes', 0, -0.1), 0.5, GREEN);
text('> $0.30', 700, 335, 60, GREEN, wt('thirty', 0, -0.2), 0.5, 'middle');
text('Sept 2025', 700, 710, 54, INK, wt('September', 0, 0), 0.5, 'middle'); text('trading starts', 700, 760, 42, '#555', wt('trading', 0, 0), 0.5, 'middle');
text('×20', 480, 930, 120, GREEN, wt('thirty', 0, 0.4), 0.6, 'middle'); icon('1F4C8', 640, 900, 100, wt('thirty', 0, 0.7));
CUR = SC.loan;
text('APRIL 2026', 60, 105, 70, INK, wt('April', 0, -0.3));
icon('1FA99', 170, 330, 170, wt('billion', 0, -0.5)); text('5 billion', 170, 480, 54, INK, wt('billion', 0, -0.2), 0.4, 'middle'); text('own WLFI', 170, 530, 44, '#555', wt('own', 0, 0), 0.4, 'middle');
draw(rc.rectangle(570, 260, 320, 150, o({ stroke: BLUE, strokeWidth: 5 })), wt('Dolomite', 0, -0.3), 0.5, BLUE);
text('DOLOMITE', 730, 355, 58, BLUE, wt('Dolomite', 0, 0), 0.5, 'middle');
arrow(560, 390, 290, 390, wt('seventy', 0, -0.2), GREEN); text('$75M', 425, 460, 70, GREEN, wt('seventy', 0, 0), 0.5, 'middle'); icon('1F4B5', 425, 530, 80, wt('million', 0, 0));
arrow(290, 290, 560, 290, wt('against', 0, -0.1), INK); text('collateral', 425, 270, 38, '#555', wt('against', 0, 0.2), 0.4, 'middle');
draw(rc.line(80, 640, 880, 640, o({ strokeWidth: 2 })), wt('co-founded', 0, -0.8), 0.3);
highlight(60, 690, 840, 200, wt('co-founded', 0, -0.4));
text('Dolomite co-founded by', 80, 770, 62, INK, wt('co-founded', 0, -0.2)); text('World Liberty’s own CTO', 80, 860, 62, RED, wt('own', 1, -0.1));
icon('1F517', 840, 980, 90, wt('CTO', 0, 0));
CUR = SC.night;
text('THIS WEEK', 60, 105, 70, INK, wt('week', 0, -0.4));
draw(rc.linearPath([[90, 280], [260, 300], [420, 330], [560, 360], [660, 385]], o({ stroke: RED, strokeWidth: 6 })), wt('slides', 0, -0.2), 0.9, RED);
dashed(80, 410, 890, 410, wt('liquidation', 0, -0.2), RED, 5); text('liquidation line ≈ $0.021', 470, 460, 38, RED, wt('liquidation', 0, 0.3));
icon('1F48E', 120, 560, 90, wt('twelve', 0, -0.3)); text('~12,121 ETH sold', 190, 575, 56, INK, wt('twelve', 0, -0.1));
text('−$19M loss', 190, 645, 62, RED, wt('loss', 0, -0.2)); text('→ loan topped up', 520, 645, 44, BLUE, wt('shore', 0, -0.1));
text('panic → liquidations →', 80, 760, 48, INK, wt('panics', 0, -0.2)); text('more selling', 80, 815, 48, INK, wt('liquidations', 0, 0.2));
const sp = []; for (let a = 0; a < 6 * Math.PI; a += 0.15) { const r = 8 + a * 9; sp.push([740 + r * Math.cos(a), 850 + r * Math.sin(a)]); }
draw(rc.curve(sp.reverse(), o({ stroke: RED, strokeWidth: 5 })), TL.events.spiral - 1.2, 1.4, RED);
text('−53% in 24h', 80, 920, 60, RED, wt('falls', 0, -0.2)); text('DEATH SPIRAL', 80, 1020, 78, RED, TL.events.spiral - 0.1, 0.7);
CUR = SC.usd1;
text('USD1 · their own stablecoin', 60, 105, 56, INK, wt('USD1', 0, -0.3));
draw(rc.circle(260, 420, 300, o({ stroke: GREEN, strokeWidth: 6, fill: '#e7f5ea', fillStyle: 'solid' })), wt('stablecoin', 0, -0.2), 0.6, GREEN);
text('USD1', 260, 410, 78, GREEN, wt('stablecoin', 0, 0.2), 0.5, 'middle'); text('= $1.00', 260, 475, 46, GREEN, wt('stablecoin', 0, 0.5), 0.4, 'middle');
draw(rc.linearPath([[470, 340], [600, 340], [680, 560], [760, 350], [890, 340]], o({ stroke: RED, strokeWidth: 6 })), TL.events.cents - 0.6, 1.4, RED);
text('$0.94', 680, 630, 76, RED, TL.events.cents, 0.5, 'middle'); text('recovers', 800, 310, 40, GREEN, wt('recovers', 0, -0.1), 0.4, 'middle');
highlight(60, 760, 840, 170, wt('reserves', 0, -0.6));
text('World Liberty:', 80, 830, 52, INK, wt('World', 0, -0.2)); text('“reserves were not touched”', 80, 905, 58, BLUE, wt('reserves', 0, -0.2)); icon('1F3E6', 860, 1010, 90, wt('touched', 0, 0));
CUR = SC.sun;
text('Justin Sun', 60, 110, 76, INK, wt('Justin', 0, -0.3)); text('once a top backer', 60, 180, 44, GREEN, wt('backer', 0, -0.3));
highlight(55, 230, 620, 95, wt('fraud', 0, -0.4)); text('“investor fraud”', 70, 302, 72, RED, wt('fraud', 0, -0.2));
stamp('ALLEGATION', 760, 345, 270, ORG, TL.events.fraud + 0.5, -6, 50);
icon('1F9CA', 110, 470, 90, wt('frozen', 0, -0.2)); text('tokens frozen since 2025', 180, 490, 52, INK, wt('frozen', 0, 0));
icon('2696', 110, 600, 90, wt('suing', 0, -0.2)); text('Sun sues · wants delisting', 180, 620, 52, INK, wt('suing', 0, 0));
text('WLF countersues: defamation', 180, 710, 52, BLUE, wt('countersued', 0, -0.2));
draw(rc.line(80, 790, 880, 790, o({ strokeWidth: 2 })), wt('evidence', 0, -1.2), 0.3);
text('Sun’s evidence, tx level:', 80, 880, 52, '#555', wt('transaction', 0, -0.4)); text('none posted', 80, 970, 72, INK, wt('evidence', 0, -0.1));
CUR = SC.verdict;
text('THE PATTERN', 60, 110, 70, INK, wt('So', 0, -0.2));
[['1F3DB', 'pushed by a President’s family', 'pushed'], ['1F517', 'loan on a protocol tied to its CTO', 'loan'], ['1F4E2', 'a backer crying fraud', 'backer']].forEach(([c, lab, tok], i) => {
  icon(c, 110, 280 + i * 105, 80, wt(tok, 0, -0.3)); text(lab, 175, 300 + i * 105, 50, INK, wt(tok, 0, -0.1)); });
text('bad luck?', 80, 670, 56, INK, wt('luck', 0, -0.3)); text('bad design?', 360, 670, 56, INK, wt('design', 0, -0.3)); text('worse?', 700, 670, 56, RED, wt('worse', 0, -0.3));
stamp('NOTHING PROVEN', 480, 820, 560, RED, wt('proven', 0, -0.3), -4, 64);
text('YOU DECIDE', 480, 1010, 96, BLUE, wt('decide', 0, -0.4), 0.7, 'middle');
CUR = SC.cta;
highlight(150, 340, 660, 130, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 445, 136, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 400, 780, 230, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 680, 60, INK, wt('Sources', 0, -0.1), 1.0, 'middle');
text('THE DECODER', 480, 840, 70, BLUE, wt('Verify', 0, 0.9), 0.8, 'middle');
icon('1F50E', 150, 665, 90, wt('Sources', 0, -0.2)); icon('270D', 810, 840, 90, wt('Verify', 0, 1.2));
} else if (EP === 'bluff_en') {
const ORG = '#e0a100', FELT = '#2f7d4f';
const stamp = (txt, cx, cy, w, col, t0, rot = -7, fs = 60) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 48, w, 96, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 22, fs, col, t0 + 0.2, 0.45, 'middle', rot); };
const seat = (x, y, flag, label, col, t0, ly) => { draw(rc.circle(x, y, 130, o({ stroke: col, strokeWidth: 5, fill: '#fffdf7', fillStyle: 'solid' })), t0, 0.35, col); icon(flag, x, y, 84, t0 + 0.15); text(label, x, ly, 44, col, t0 + 0.25, 0.4, 'middle'); };
const dashed = (x1, y1, x2, y2, t0, col = INK, w = 4) => { const n = Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 0.55) / n; draw(rc.line(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b, o({ stroke: col, strokeWidth: w })), t0 + i * 0.025, 0.08, col); } };

CUR = SC.hook;
text('VIRAL THREAD', 60, 95, 66, RED, wt('viral', 0, -0.2)); icon('1F4F1', 560, 70, 84, wt('viral', 0, 0.1), -10); icon('1F525', 630, 58, 64, wt('viral', 0, 0.3));
draw(rc.ellipse(480, 470, 720, 420, o({ fill: FELT, fillStyle: 'hachure', hachureGap: 8, stroke: '#1f5a37', strokeWidth: 6 })), wt('Xi', 0, -0.5), 0.8, '#1f5a37');
seat(480, 270, '1F1E8-1F1F3', 'Xi · the house', RED, wt('Xi', 0, -0.1), 195);
seat(170, 470, '1F1F7-1F1FA', 'Putin', RED, wt('Putin', 0, -0.1), 382);
seat(790, 470, '1F1EE-1F1F7', 'Iran · watching', ORG, wt('Iran', 0, -0.1), 382);
seat(480, 670, '1F1FA-1F1F8', 'Trump', BLUE, wt('Trump', 0, -0.1), 790);
icon('1F0CF', 420, 470, 90, wt('bluff', 0, -0.3), -12); icon('1FA99', 545, 470, 80, wt('bluff', 0, 0));
highlight(150, 840, 660, 90, wt('bluff', 0, 0.1)); text('bluff called?', 480, 908, 78, INK, wt('bluff', 0, 0.2), 0.6, 'middle');
text('Prof. Robert Pape · U Chicago', 480, 990, 44, '#555', wt('Pape', 0, -0.5), 0.8, 'middle');
text('facts', 300, 1060, 50, GREEN, wt('facts', 0, -0.1), 0.4, 'middle'); text('vs.', 480, 1060, 40, '#555', wt('facts', 0, 0.2), 0.2, 'middle'); text('poker talk', 650, 1060, 50, RED, wt('poker', 0, -0.1), 0.5, 'middle');

CUR = SC.table;
text('SHENZHEN · Nov 19', 60, 95, 62, INK, wt('Xi', 0, -0.6));
icon('1F1E8-1F1F3', 200, 290, 170, wt('hosted', 0, -0.2)); text('Xi hosts', 200, 430, 50, RED, wt('hosted', 0, 0), 0.4, 'middle');
arrow(320, 290, 640, 290, wt('warned', 0, -0.2), RED); icon('26A0', 480, 240, 70, wt('warned', 0, 0.1));
icon('1F1F9-1F1FC', 760, 290, 150, wt('Taiwan', 0, -0.2)); text('Taiwan', 760, 430, 50, INK, wt('Taiwan', 0, 0), 0.4, 'middle');
text('“do the right thing”', 480, 530, 54, RED, wt('Taiwan', 0, 0.4), 0.7, 'middle');
draw(rc.line(80, 600, 880, 600, o({ strokeWidth: 2 })), wt('deal', 0, -0.4), 0.3);
icon('1F1EE-1F1F7', 130, 700, 100, wt('Iran', 0, -0.2)); text('deal on Iran', 210, 720, 64, INK, wt('Iran', 0, -0.1)); cross(760, 670, 70, wt('Iran', 0, 0.3));
icon('1F1FA-1F1E6', 130, 870, 100, wt('Ukraine', 0, -0.2)); text('deal on Ukraine', 210, 890, 64, INK, wt('Ukraine', 0, -0.1)); cross(760, 840, 70, wt('Ukraine', 0, 0.3));

CUR = SC.putin;
text('Crimean Bridge · Nov 16–17', 60, 95, 54, INK, wt('Crimean', 0, -0.6));
draw(rc.line(60, 250, 900, 250, o({ strokeWidth: 7 })), wt('Ukraine', 0, -0.2), 0.5);
for (let i = 0; i < 6; i++) draw(rc.path(`M ${80 + i * 140} 250 Q ${150 + i * 140} 170 ${220 + i * 140} 250`, o({ strokeWidth: 3 })), wt('Ukraine', 0, 0.1 + i * 0.06), 0.15);
for (let i = 0; i < 7; i++) draw(rc.line(80 + i * 140, 250, 80 + i * 140, 330, o({ strokeWidth: 4 })), wt('hit', 0, -0.2 + i * 0.04), 0.1);
draw(rc.path('M 40 345 Q 260 325 480 345 T 920 345', o({ stroke: BLUE, strokeWidth: 3 })), wt('hit', 0, 0), 0.4, BLUE);
icon('1F4A5', 520, 225, 150, wt('Bridge', 0, -0.1)); icon('1F1FA-1F1E6', 110, 165, 70, wt('Ukraine', 0, 0));
icon('1F680', 120, 450, 90, wt('missiles', 0, -0.2), 30); text('→ Kyiv bridges hit', 190, 470, 58, RED, wt('missiles', 0, 0)); icon('1F309', 790, 450, 90, wt('Kyiv', 0, 0));
draw(rc.line(80, 540, 880, 540, o({ strokeWidth: 2 })), wt('Moscow', 0, -0.4), 0.3);
text('Moscow’s old demand:', 60, 620, 50, '#555', wt('revived', 0, -0.2));
highlight(60, 650, 620, 110, wt('NATO', 0, -0.2)); text('NATO → 1997', 80, 735, 96, INK, wt('NATO', 0, -0.1), 0.8);
icon('1F1F7-1F1FA', 820, 700, 110, wt('demand', 0, 0));
for (let i = 0; i < 16; i++) { const x = 120 + (i % 8) * 100, y = 860 + Math.floor(i / 8) * 100; draw(rc.circle(x, y, 64, o({ stroke: BLUE, strokeWidth: 4 })), wt('sixteen', 0, -0.4 + i * 0.05), 0.15, BLUE); }
text('16 member states affected', 480, 1060, 50, BLUE, wt('member', 0, -0.2), 0.6, 'middle');

CUR = SC.iran;
icon('1F1EE-1F1F7', 100, 80, 90, wt('Iran', 0, -0.1)); text('Kharg Island', 170, 100, 66, INK, wt('Kharg', 0, -0.3));
for (let i = 0; i < 14; i++) icon('1F6A2', 120 + (i % 7) * 120, 220 + Math.floor(i / 7) * 120, 96, wt('tankers', 0, -0.6 + i * 0.07));
text('14+', 880, 440, 54, RED, wt('tankers', 0, 0.5), 0.3, 'middle');
dashed(60, 520, 900, 520, wt('blockade', 0, -0.3), RED, 6); text('US blockade', 640, 575, 46, RED, wt('blockade', 0, 0));
arrow(300, 410, 300, 500, wt('broken', 0, -0.3), ORG); text('“must be broken”', 60, 640, 54, ORG, wt('broken', 0, -0.1));
icon('1F6F0', 120, 760, 100, wt('analysts', 0, -0.2)); text('analysts: no major', 200, 760, 52, INK, wt('analysts', 0, 0)); text('new loading', 200, 820, 52, INK, wt('loading', 0, -0.2));
icon('1F4E1', 120, 960, 90, wt('tracking', 0, -0.2)); text('“tanker” on a tracking site', 190, 975, 46, INK, wt('tracking', 0, 0));
stamp('FAKE', 760, 920, 230, RED, TL.events.fake - 0.1, -10, 70);

CUR = SC.money;
icon('1F4B8', 160, 230, 150, wt('blockade', 0, 0));
text('$32M', 280, 290, 170, RED, TL.events.day - 1.2, 0.8);
text('per day · estimate', 290, 370, 50, '#555', TL.events.day - 0.2, 0.5);
text('≈ $1 billion a month', 290, 460, 54, INK, TL.events.day + 0.4, 0.7);
draw(rc.line(80, 560, 880, 560, o({ strokeWidth: 2 })), wt('Congress', 0, -0.4), 0.3);
icon('1F3DB', 200, 740, 190, wt('Congress', 0, -0.2));
draw(rc.rectangle(420, 640, 300, 260, o()), wt('fund', 0, -0.2), 0.4); draw(rc.rectangle(420, 640, 300, 70, o({ stroke: RED, fill: RED, fillStyle: 'hachure', hachureGap: 6 })), wt('fund', 0, 0), 0.3, RED);
text('DEC 11', 570, 830, 90, INK, wt('December', 0, -0.2), 0.6, 'middle');
text('government funding deadline', 480, 990, 50, BLUE, wt('government', 0, -0.2), 0.8, 'middle');

CUR = SC.spin;
text('THE SPIN', 60, 95, 66, RED, wt('spin', 0, -0.3));
text('“Trump lost a third', 60, 210, 58, INK, wt('third', 0, -0.8)); text('of US power in the Gulf”', 60, 280, 58, INK, wt('power', 0, -0.2)); icon('1F4C9', 840, 220, 100, wt('Gulf', 0, 0));
stamp('PAPE’S ESTIMATE', 480, 400, 560, ORG, wt('estimate', 0, -0.2), -4, 58);
draw(rc.line(80, 500, 880, 500, o({ strokeWidth: 2 })), wt('dirty', 0, -0.6), 0.3);
icon('2622', 120, 590, 100, wt('dirty', 0, -0.3)); text('dirty bomb plot?', 200, 610, 64, INK, wt('dirty', 0, -0.1));
icon('1F575', 120, 720, 90, wt('Anonymous', 0, -0.2)); text('anonymous intel', 200, 740, 54, '#555', wt('Anonymous', 0, 0));
text('Iran: denies', 200, 830, 54, INK, wt('denies', 0, -0.3)); text('White House: “not credible”', 200, 910, 54, BLUE, wt('White', 0, -0.1));
stamp('UNCONFIRMED', 480, 1020, 460, ORG, wt('credible', 0, 0.3), -4, 58);

CUR = SC.verdict;
icon('1F1FA-1F1F8', 480, 330, 150, wt('pressure', 0, -0.3));
icon('1F1E8-1F1F3', 150, 150, 100, wt('three', 0, -0.3)); arrow(210, 190, 390, 290, wt('three', 0, -0.1), RED);
icon('1F1F7-1F1FA', 810, 150, 100, wt('sides', 0, -0.3)); arrow(750, 190, 570, 290, wt('sides', 0, -0.1), RED);
icon('1F1EE-1F1F7', 480, 560, 90, wt('once', 0, -0.3)); arrow(480, 510, 480, 420, wt('once', 0, -0.1), RED);
text('pressure: REAL', 640, 520, 50, GREEN, wt('real', 0, 0)); 
text('called bluff?', 60, 700, 56, INK, wt('Called', 0, -0.2)); text('long game?', 560, 700, 56, INK, wt('long', 0, -0.2)); icon('1F0CF', 470, 680, 70, wt('Called', 0, 0.3), 10);
highlight(160, 730, 640, 85, wt('interpretation', 0, -0.4)); text('= interpretation', 480, 795, 64, INK, wt('interpretation', 0, -0.2), 0.7, 'middle');
icon('1F441', 110, 880, 70, wt('Watch', 0, -0.2)); text('tankers', 170, 900, 54, INK, wt('tankers', 0, -0.3));
icon('1F441', 520, 880, 70, wt('Watch', 1, -0.2)); text('Dec 11', 580, 900, 54, INK, wt('December', 0, -0.3));
text('YOU DECIDE', 480, 1040, 90, BLUE, wt('decide', 0, -0.4), 0.7, 'middle');

CUR = SC.cta;
highlight(150, 340, 660, 130, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 445, 136, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 400, 780, 230, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 680, 60, INK, wt('Sources', 0, -0.1), 1.0, 'middle');
text('THE DECODER', 480, 840, 70, BLUE, wt('Verify', 0, 0.9), 0.8, 'middle');
icon('1F50E', 150, 665, 90, wt('Sources', 0, -0.2)); icon('270D', 810, 840, 90, wt('Verify', 0, 1.2));
} else if (EP === 'kushner_en') {
const ORG = '#e0a100';
const stamp = (txt, cx, cy, w, col, t0, rot = -7, fs = 56) => { const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`); CUR.g.appendChild(st);
  const n = rc.rectangle(cx - w / 2, cy - 45, w, 90, o({ stroke: col, strokeWidth: 7 })); st.appendChild(n); draw(n, t0, 0.35, col); st.appendChild(CUR.g.lastChild);
  text(txt, cx, cy + 20, fs, col, t0 + 0.2, 0.45, 'middle', rot); };
const node = (x, y, label, col, t0) => { draw(rc.circle(x, y, 120, o({ stroke: col, strokeWidth: 4 })), t0, 0.35, col); text(label, x, y + 105, 40, col, t0 + 0.15, 0.4, 'middle'); };
const dashed = (x1, y, x2, t0, col = INK) => { for (let x = x1; x < x2 - 10; x += 34) draw(rc.line(x, y, Math.min(x + 18, x2), y, o({ stroke: col, strokeWidth: 3 })), t0 + (x - x1) / 400, 0.1, col); };

CUR = SC.hook;
text('VIRAL CLAIM', 60, 85, 58, RED, wt('viral', 0, -0.2));
icon('1F4F1', 470, 62, 80, wt('viral', 0, 0.1), -10); icon('1F525', 535, 52, 60, wt('viral', 0, 0.3));
node(125, 230, 'Kushner', BLUE, wt('Kushner', 0, -0.1)); icon('1F1FA-1F1F8', 125, 230, 70, wt('Kushner', 0, 0.1));
node(360, 230, 'hitman?', RED, wt('hitman', 0, -0.1)); icon('1F575', 360, 230, 80, wt('hitman', 0, 0.1));
node(600, 230, 'Kirk case', INK, wt('Kirk', 0, -0.1)); icon('2696', 600, 230, 80, wt('Kirk', 0, 0.1));
node(840, 230, 'Egypt jets', ORG, wt('Egypt', 0, -0.1)); icon('2708', 840, 230, 80, wt('Egypt', 0, 0.1));
dashed(190, 230, 295, wt('hitman', 0, 0.2)); dashed(425, 230, 535, wt('Kirk', 0, 0.2)); dashed(665, 230, 775, wt('Egypt', 0, 0.2));
text('?', 242, 205, 44, RED, wt('hitman', 0, 0.5), 0.2, 'middle'); text('?', 480, 205, 44, RED, wt('Kirk', 0, 0.5), 0.2, 'middle'); text('?', 720, 205, 44, RED, wt('Egypt', 0, 0.5), 0.2, 'middle');
text('documented', 170, 485, 54, GREEN, wt('documented', 0, -0.2)); icon('2705', 110, 467, 64, wt('documented', 0, 0));
text('alleged', 170, 570, 54, ORG, wt('alleged', 0, -0.2)); icon('26A0', 110, 552, 64, wt('alleged', 0, 0));
text('unanswered', 170, 655, 54, BLUE, wt('answered', 0, -0.4)); icon('2753', 110, 637, 64, wt('answered', 0, -0.2));
icon('1F50E', 760, 560, 170, wt('lay', 0, 0), -8);

CUR = SC.book;
draw(rc.rectangle(60, 50, 230, 300, o({ fill: '#e9dcc0', fillStyle: 'hachure', hachureGap: 9 })), wt('book', 0, -0.4), 0.6);
text('Princes', 175, 140, 46, INK, wt('book', 0, -0.1), 0.5, 'middle'); text('& Thieves', 175, 190, 46, INK, wt('book', 0, 0.2), 0.5, 'middle');
text('— M. Cole', 175, 300, 36, '#555', wt('Cole', 0, 0), 0.5, 'middle'); icon('1F4D6', 175, 245, 60, wt('book', 0, 0.4));
draw(rc.rectangle(360, 60, 300, 110, o({ stroke: BLUE, strokeWidth: 4 })), wt('Dubai', 0, -0.3), 0.5, BLUE);
text('Dubai account', 510, 128, 46, BLUE, wt('Dubai', 0, -0.1), 0.5, 'middle'); icon('1F3E6', 720, 112, 80, wt('Dubai', 0, 0.2)); icon('1F4B0', 820, 112, 70, wt('money', 0, 0));
arrow(440, 180, 420, 250, wt('warlord', 0, -0.4)); text('warlord', 360, 300, 42, INK, wt('warlord', 0, -0.1));
arrow(510, 180, 600, 250, wt('mercenary', 0, -0.4)); text('mercenary', 560, 300, 42, INK, wt('mercenary', 0, -0.1));
arrow(600, 175, 800, 250, wt('hit', 0, -0.5), RED); text('“hit man”', 760, 300, 42, RED, wt('hit', 0, -0.1)); text('unnamed', 770, 345, 32, '#555', wt('man', 0, 0.3));
stamp('ALLEGATION', 470, 410, 380, ORG, wt('hit', 0, 0.6), -4, 50);
highlight(60, 500, 840, 80, wt('categorically', 0, -0.4));
text('Kushner: “categorically false”', 75, 560, 56, RED, wt('categorically', 0, -0.3));
icon('2696', 880, 540, 80, wt('sue', 0, -0.1));
text('Cole: stands by it', 75, 660, 56, BLUE, wt('stands', 0, -0.3)); icon('270D', 560, 640, 70, wt('stands', 0, 0.2));

CUR = SC.rashad;
icon('1F1EA-1F1EC', 120, 110, 110, wt('Egypt', 0, -0.1));
text('Hassan Rashad', 200, 105, 64, INK, wt('Rashad', 0, -0.4));
text('Egypt’s intelligence chief', 200, 160, 40, '#555', wt('intelligence', 0, -0.1));
draw(rc.rectangle(60, 230, 230, 110, o()), wt('August', 0, -0.3), 0.4); draw(rc.rectangle(60, 230, 230, 34, o({ stroke: RED, fill: RED, fillStyle: 'hachure', hachureGap: 6 })), wt('August', 0, -0.1), 0.3, RED);
text('Aug 2026', 175, 320, 48, INK, wt('August'), 0.5, 'middle');
draw(rc.ellipse(600, 400, 420, 190, o({ fill: '#c9b38a', fillStyle: 'hachure', hachureGap: 9 })), wt('table', 0, -0.3), 0.6);
icon('1F1FA-1F1F8', 430, 270, 70, wt('Kushner', 0, -0.1)); text('Kushner', 430, 240, 38, BLUE, wt('Kushner', 0, 0), 0.4, 'middle');
icon('1F5E3', 770, 270, 70, wt('Hamas', 0, -0.1)); text('Hamas', 770, 240, 38, INK, wt('Hamas', 0, 0), 0.4, 'middle');
icon('1F1EA-1F1EC', 600, 525, 70, wt('Rashad', 0, 1.2)); text('Rashad', 600, 600, 38, ORG, wt('table', 0, 0.2), 0.4, 'middle');
text('Gaza ceasefire', 600, 410, 44, INK, wt('Gaza', 0, -0.2), 0.6, 'middle'); icon('1F54A', 470, 400, 60, wt('ceasefire', 0, 0));
text('official talks', 60, 690, 42, GREEN, wt('Hamas', 0, 0.1)); text('· how close?', 320, 690, 42, BLUE, wt('Gaza', 0, 0.1));

CUR = SC.plane;
text('Provo, Utah · Sept 10', 60, 80, 50, INK, wt('Provo', 0, -0.3)); icon('2708', 620, 62, 80, wt('Egyptian', 0, 0)); text('SU-BTT', 680, 80, 44, ORG, wt('military', 0, 0));
draw(rc.line(70, 200, 900, 200, o({ strokeWidth: 5 })), wt('Flight', 0, -0.3), 0.6);
draw(rc.line(220, 180, 220, 220, o({ stroke: ORG, strokeWidth: 6 })), TL.events.clock - 0.3, 0.2, ORG);
text('7:08 AM', 220, 265, 48, ORG, TL.events.clock - 0.1, 0.5, 'middle'); text('jet departs', 220, 160, 34, ORG, TL.events.clock + 0.2, 0.4, 'middle');
draw(rc.line(700, 180, 700, 220, o({ stroke: RED, strokeWidth: 6 })), wt('shooting', 0, -0.4), 0.2, RED);
text('midday', 700, 265, 48, RED, wt('shooting', 0, -0.2), 0.4, 'middle'); text('shooting', 700, 160, 34, RED, wt('shooting', 0, 0), 0.4, 'middle');
draw(rc.path('M 240 290 Q 460 340 680 290', o({ stroke: BLUE })), wt('hours', 0, -0.2), 0.5, BLUE); text('hours before', 460, 345, 40, BLUE, wt('hours', 0, 0), 0.4, 'middle');
icon('1F570', 860, 120, 70, TL.events.clock);
text('Owens: jets crossed Erika Kirk’s path', 60, 420, 42, INK, wt('Candace', 0, -0.2));
draw(rc.circle(140, 515, 110, o()), wt('analysis', 0, -0.2), 0.4);
draw(rc.path('M 140 515 L 140 460 A 55 55 0 1 1 92 543 Z', o({ stroke: RED, fill: RED, fillStyle: 'hachure', hachureGap: 6 })), wt('two', 0, -0.1), 0.5, RED);
text('~2/3 don’t hold', 220, 530, 46, RED, wt('thirds', 0, -0.1)); text('Erika Kirk: rejects it', 560, 530, 38, BLUE, wt('rejects', 0, -0.2));
highlight(55, 600, 860, 85, wt('Still', 0, -0.3));
text('OPEN: why was the jet in Provo?', 70, 665, 56, INK, wt('Still', 0, -0.1)); icon('2753', 890, 640, 70, wt('why', 0, 0));

CUR = SC.case;
icon('2696', 130, 120, 120, wt('Robinson', 0, -0.2));
text('Utah v. Robinson', 220, 110, 62, INK, wt('Robinson', 0, -0.4));
text('aggravated murder · pleads not guilty', 60, 230, 42, INK, wt('aggravated', 0, -0.2));
icon('1F4C5', 140, 345, 100, wt('Trial', 0, -0.1)); text('Trial: June 2028', 220, 365, 60, BLUE, wt('Trial', 0, -0.1));
text('Link to …', 60, 480, 48, '#555', wt('found', 0, -0.4));
[['Egypt', 'Egypt', 120], ['Kushner', 'Kushner', 400], ['the book', 'book', 680]].forEach(([lab, tok, x]) => { text(lab, x, 570, 50, INK, wt(tok, 0, -0.2)); });
highlight(55, 610, 860, 80, wt('nothing', 0, -0.2));
text('none found in reporting', 70, 670, 56, INK, wt('nothing', 0, -0.1));

CUR = SC.verdict;
[['1F4D6', 'book', 130], ['1F575', 'spy chief', 365], ['2708', 'plane', 600], ['2696', 'trial', 835]].forEach(([c, lab, x], i) => {
  icon(c, x, 140, 100, wt('piece', 0, -0.2 + i * 0.2)); text(lab, x, 240, 38, INK, wt('piece', 0, i * 0.2), 0.3, 'middle');
  check(x - 25, 300, 50, wt('real', 0, -0.1 + i * 0.15)); });
[245, 480, 715].forEach((x, i) => { dashed(x - 45, 140, x + 45, wt('links', 0, i * 0.15), RED); text('?', x, 115, 46, RED, wt('links', 0, 0.3 + i * 0.15), 0.2, 'middle'); });
stamp('NOT PROVEN', 480, 420, 470, RED, TL.events.snap - 0.2, -5, 58);
text('coincidence', 70, 580, 56, INK, wt('Coincidence', 0, -0.2)); text('or', 445, 580, 44, '#555', wt('or', 0, 0)); text('connection?', 520, 580, 56, INK, wt('connection', 0, -0.2));
highlight(200, 625, 560, 75, wt('decide', 0, -0.3));
text('YOU DECIDE – on evidence', 480, 680, 54, BLUE, wt('decide', 0, -0.2), 0.8, 'middle');
icon('1F914', 870, 560, 90, wt('Coincidence', 0, 0.3));

CUR = SC.cta;
highlight(150, 170, 660, 120, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 270, 130, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 225, 760, 210, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 460, 58, INK, wt('source'), 1.0, 'middle');
text('THE DECODER', 480, 600, 64, BLUE, wt('Verify', 0, 0.9), 0.8, 'middle');
icon('1F50E', 150, 445, 90, wt('source', 0, -0.2)); icon('270D', 800, 600, 90, wt('Verify', 0, 1.2));
} else if (EP === 'airspace_en') {

const jet = (x, y, ang, sz, t0, col = RED) => {   // top-view jet, nose pointing to ang (rad)
  const P = [[0, -1], [0.12, -0.55], [0.12, -0.15], [0.75, 0.25], [0.75, 0.38], [0.12, 0.2], [0.1, 0.62], [0.35, 0.8], [0.35, 0.9], [0, 0.82], [-0.35, 0.9], [-0.35, 0.8], [-0.1, 0.62], [-0.12, 0.2], [-0.75, 0.38], [-0.75, 0.25], [-0.12, -0.15], [-0.12, -0.55]];
  const c = Math.cos(ang + Math.PI / 2), s_ = Math.sin(ang + Math.PI / 2);
  draw(rc.polygon(P.map(([px, py]) => [x + (px * c - py * s_) * sz, y + (px * s_ + py * c) * sz]), o({ stroke: col, strokeWidth: 2.4, fill: col, fillStyle: 'hachure', hachureGap: 4 })), t0, 0.5, col);
};
const ship = (x, y, w, t0, col = INK) => draw(rc.polygon([[x, y], [x + w, y], [x + w * 0.85, y + w * 0.28], [x + w * 0.12, y + w * 0.28]], o({ stroke: col, strokeWidth: 2.2 })), t0, 0.22, col);
const LAND = { stroke: '#2e5e3a', fill: '#cfe3c4', fillStyle: 'hachure', hachureGap: 7 };

CUR = SC.hook;
draw(rc.circle(200, 230, 260, o()), wt('4:07'), 0.8);
draw(rc.line(200, 230, 200, 125, o({ strokeWidth: 5 })), wt('4:07', 0, 0.5), 0.3); draw(rc.line(200, 230, 260, 210, o({ strokeWidth: 5 })), wt('4:07', 0, 0.7), 0.3);
text('4:07', 120, 440, 110, RED, wt('4:07', 0, 0.2));
text('a.m. · Japan', 105, 500, 46, INK, wt('Japan'));
draw(rc.path('M 560 120 q 40 -30 90 -10 t 90 20 t 60 60', o({ stroke: '#888', strokeWidth: 2 })), wt('asleep'), 0.6, '#888');
text('Zzz', 740, 120, 60, '#888', wt('asleep', 0, 0.3));
draw(rc.path('M 470 520 Q 520 380 640 330 Q 760 290 880 330 Q 820 420 700 470 Q 600 520 470 520 Z', o(LAND)), wt("Japan's", 0, -0.4), 0.8, '#2e5e3a');
text('JAPAN', 620, 450, 50, '#2e5e3a', wt("Japan's", 0, -0.1));
draw(rc.path('M 440 560 Q 520 300 700 270 Q 860 250 920 300', o({ stroke: RED, strokeLineDash: [12, 9] })), wt('airspace', 0, -0.2), 0.6, RED);
jet(560, 240, 2.2, 34, wt('Russian')); jet(640, 200, 2.2, 34, wt('military'));
text("didn't turn back!", 400, 650, 64, RED, wt('turn', 0, -0.1));

CUR = SC.route;
// map: Korea, Japan (Kyushu/Honshu), Taiwan, Yonaguni
draw(rc.path('M 170 40 Q 230 60 240 140 Q 250 230 210 300 Q 170 320 150 260 Q 130 160 170 40 Z', o(LAND)), SC.route.s.start + 0.1, 0.7, '#2e5e3a');
draw(rc.path('M 330 330 Q 380 290 420 300 Q 440 360 400 410 Q 350 420 330 330 Z', o(LAND)), SC.route.s.start + 0.4, 0.6, '#2e5e3a');
draw(rc.path('M 420 290 Q 520 230 640 170 Q 760 110 860 40 L 880 70 Q 790 150 660 220 Q 540 280 440 320 Z', o(LAND)), SC.route.s.start + 0.6, 0.7, '#2e5e3a');
draw(rc.ellipse(170, 600, 70, 150, o(LAND)), SC.route.s.start + 0.9, 0.5, '#2e5e3a');
text('Korea', 110, 340, 36, '#2e5e3a', SC.route.s.start + 0.5); text('Japan', 640, 290, 40, '#2e5e3a', SC.route.s.start + 0.8); text('Taiwan', 60, 700, 38, '#2e5e3a', SC.route.s.start + 1.0);
draw(rc.circle(330, 250, 14, o({ stroke: RED, fill: RED, fillStyle: 'solid' })), wt('Okinoshima'), 0.3, RED);
text('Okinoshima · 3 min', 345, 225, 40, RED, wt('Okinoshima', 0, 0.1));
draw(rc.path('M 560 40 Q 430 120 330 250', o({ stroke: RED, strokeWidth: 4, strokeLineDash: [14, 9] })), wt('Three', 0, 0), 0.8, RED);
jet(470, 330, -0.6, 22, wt('fighter'), BLUE); jet(510, 360, -0.6, 22, wt('fighter', 0, 0.2), BLUE);
text('radio warning', 520, 410, 36, BLUE, wt('warnings', 0, -0.2));
draw(rc.path('M 330 250 Q 290 280 285 330', o({ stroke: RED, strokeWidth: 4, strokeLineDash: [14, 9] })), wt('Tsushima', 0, -0.3), 0.5, RED);
text('Tsushima', 200, 395, 34, INK, wt('Tsushima'));
jet(120, 210, 0.8, 18, wt('Korea'), BLUE); text('S. Korea: jets ↑', 20, 180, 32, BLUE, wt('also', 0, 0));
draw(rc.path('M 285 330 Q 300 450 245 560', o({ stroke: RED, strokeWidth: 4, strokeLineDash: [14, 9] })), wt('gap', 0, -0.3), 0.6, RED);
draw(rc.circle(265, 585, 12, o({ fill: INK, fillStyle: 'solid' })), wt('Yonaguni', 0, -0.2), 0.2); text('Yonaguni', 280, 595, 32, INK, wt('Yonaguni'));
draw(rc.path('M 245 560 Q 225 620 250 660', o({ stroke: RED, strokeWidth: 4, strokeLineDash: [14, 9] })), wt('coast', 0, -0.4), 0.5, RED);
text('Taiwan tracks', 20, 520, 34, INK, wt('tracks', 0, -0.1));
arrow(255, 665, 640, 650, wt('Pacific', 0, -0.4), RED); text('Pacific', 650, 665, 48, BLUE, wt('Pacific'));
text('Moscow: …', 600, 560, 56, INK, wt('Moscow')); draw(rc.line(640, 520, 860, 520, o({ stroke: '#888' })), wt('Silence'), 0.3, '#888');

CUR = SC.china;
text('100+', 60, 160, 130, RED, wt('100'));
for (let i = 0; i < 18; i++) ship(330 + (i % 6) * 95, 70 + Math.floor(i / 6) * 60, 70, wt('warships') + i * 0.07);
text('vessels in the W. Pacific', 330, 290, 46, INK, wt('Western', 0, -0.2));
text('no announcement', 330, 340, 40, RED, wt('announcement', 0, -0.3));
draw(rc.ellipse(230, 560, 300, 70, o({ fill: '#555c6a', fillStyle: 'hachure', hachureGap: 6 })), wt('submarine', 0, -0.2), 0.6);
draw(rc.rectangle(215, 500, 50, 30, o()), wt('submarine', 0, 0.2), 0.3);
draw(rc.path('M 240 495 Q 260 380 340 380', o({ stroke: RED, strokeLineDash: [10, 8] })), TL.events.rakete, 0.6, RED);
draw(rc.path(rocket(340, 350, 70), o({ stroke: RED })), TL.events.rakete + 0.4, 0.4, RED);
text('ICBM?', 400, 420, 70, RED, TL.events.rakete + 0.5);
text('“says one official”', 420, 480, 38, INK, wt('official', 0, -0.3));
{ const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', 'rotate(-8 710 600)'); CUR.g.appendChild(st);
  const n = rc.rectangle(560, 560, 300, 80, o({ stroke: '#e0a100', strokeWidth: 6 })); st.appendChild(n); draw(n, wt('not', 0, -0.1), 0.4, '#e0a100'); st.appendChild(CUR.g.lastChild);
  text('UNCONFIRMED', 710, 620, 58, '#e0a100', wt('not', 0, 0.2), 0.5, 'middle', -8); }

CUR = SC.timing;
draw(rc.rectangle(60, 60, 220, 220, o()), wt('timing'), 0.6); draw(rc.rectangle(60, 60, 220, 55, o({ stroke: RED, fill: RED, fillStyle: 'hachure', hachureGap: 6 })), wt('timing', 0, 0.4), 0.4, RED);
text('Nov 19', 80, 220, 78, INK, wt('November', 0, -0.2));
draw(rc.circle(640, 330, 260, o({ fill: '#c9b38a', fillStyle: 'hachure', hachureGap: 9 })), wt('hours'), 0.7);
[['Trump', 640, 150], ['Xi', 820, 400], ['Putin', 460, 400]].forEach(([n, x, y], i) => { draw(rc.circle(x, y, 60, o({ stroke: BLUE })), wt(n === 'Xi' ? 'Xi' : n), 0.3, BLUE); text(n, x, y + (y < 300 ? -45 : 75), 44, BLUE, wt(n === 'Xi' ? 'Xi' : n, 0, 0.1), 0.4, 'middle'); });
text('Shenzhen', 640, 340, 48, RED, wt('Shenzhen'), 0.6, 'middle');
draw(rc.circle(640, 560, 60, o({ stroke: '#888', strokeLineDash: [8, 8] })), wt('Europe', 0, -0.2), 0.4, '#888');
text('Europe?', 640, 650, 50, '#888', wt('Europe'), 0.5, 'middle'); cross(615, 535, 50, wt('table'), RED, 5);

CUR = SC.decode;
text('“Cyberattacks!”', 60, 140, 80, INK, wt('cyberattacks', 0, -0.3));
draw(rc.circle(780, 160, 150, o({ stroke: BLUE, strokeWidth: 5 })), wt('checked', 0, -0.3), 0.5, BLUE); draw(rc.line(835, 215, 910, 290, o({ stroke: BLUE, strokeWidth: 9 })), wt('checked'), 0.3, BLUE);
text('Officials: technical failure', 60, 330, 58, BLUE, wt('officials'));
text('≠ attack', 60, 410, 70, RED, wt('attack', 1));
highlight(60, 520, 560, 80, wt('story', 0, -0.3));
text('story ≠ analysis', 70, 585, 72, INK, wt('story', 0, -0.2));

CUR = SC.fazit;
text('Russia', 60, 170, 64, RED, wt('Russia')); text('China', 60, 330, 64, RED, wt('China'));
[['Washington', 160], ['Tokyo', 300], ['Taipei', 440]].forEach(([n, y]) => { arrow(330, 240, 580, y - 15, wt(n, 0, -0.3)); text(n, 600, y, 56, BLUE, wt(n)); });
draw(rc.path('M 300 200 q 15 40 0 80', o({ stroke: RED })), wt('showing'), 0.3, RED); draw(rc.path('M 320 185 q 25 55 0 110', o({ stroke: RED })), wt('showing', 0, 0.15), 0.3, RED);
highlight(60, 560, 840, 90, wt('leverage', 0, -0.5));
text('= leverage', 80, 630, 76, INK, wt('leverage', 0, -0.4));
text('no secret plan', 60, 520, 46, '#888', wt('secret', 0, -0.2));

CUR = SC.cta;
highlight(150, 170, 660, 120, wt('Verify', 0, -0.3));
text('VERIFY ME!', 480, 270, 130, RED, wt('Verify', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 225, 760, 210, o({ stroke: RED, strokeWidth: 5 })), wt('Verify', 0, 0.5), 0.6, RED);
text('Sources ↓ in the description', 480, 460, 58, INK, wt('Sources'), 1.0, 'middle');
text('Next: after Shenzhen', 480, 600, 54, BLUE, wt('Shenzhen', 0, -0.2), 0.9, 'middle');

} else if (EP === 'luftraum') {

const jet = (x, y, ang, sz, t0, col = RED) => {   // top-view jet, nose pointing to ang (rad)
  const P = [[0, -1], [0.12, -0.55], [0.12, -0.15], [0.75, 0.25], [0.75, 0.38], [0.12, 0.2], [0.1, 0.62], [0.35, 0.8], [0.35, 0.9], [0, 0.82], [-0.35, 0.9], [-0.35, 0.8], [-0.1, 0.62], [-0.12, 0.2], [-0.75, 0.38], [-0.75, 0.25], [-0.12, -0.15], [-0.12, -0.55]];
  const c = Math.cos(ang + Math.PI / 2), s_ = Math.sin(ang + Math.PI / 2);
  draw(rc.polygon(P.map(([px, py]) => [x + (px * c - py * s_) * sz, y + (px * s_ + py * c) * sz]), o({ stroke: col, strokeWidth: 2.4, fill: col, fillStyle: 'hachure', hachureGap: 4 })), t0, 0.5, col);
};
const ship = (x, y, w, t0, col = INK) => draw(rc.polygon([[x, y], [x + w, y], [x + w * 0.85, y + w * 0.28], [x + w * 0.12, y + w * 0.28]], o({ stroke: col, strokeWidth: 2.2 })), t0, 0.22, col);
const LAND = { stroke: '#2e5e3a', fill: '#cfe3c4', fillStyle: 'hachure', hachureGap: 7 };

CUR = SC.hook;
draw(rc.circle(200, 230, 260, o()), wt('4:07'), 0.8);
draw(rc.line(200, 230, 200, 125, o({ strokeWidth: 5 })), wt('4:07', 0, 0.5), 0.3); draw(rc.line(200, 230, 260, 210, o({ strokeWidth: 5 })), wt('4:07', 0, 0.7), 0.3);
text('4:07', 120, 440, 110, RED, wt('4:07', 0, 0.2));
text('Uhr · Japan', 105, 500, 46, INK, wt('japanische'));
draw(rc.path('M 560 120 q 40 -30 90 -10 t 90 20 t 60 60', o({ stroke: '#888', strokeWidth: 2 })), wt('geschlafen'), 0.6, '#888');
text('Zzz', 740, 120, 60, '#888', wt('geschlafen', 0, 0.3));
draw(rc.path('M 470 520 Q 520 380 640 330 Q 760 290 880 330 Q 820 420 700 470 Q 600 520 470 520 Z', o(LAND)), wt('Japans', 0, -0.4), 0.8, '#2e5e3a');
text('JAPAN', 620, 450, 50, '#2e5e3a', wt('Japans', 0, -0.1));
draw(rc.path('M 440 560 Q 520 300 700 270 Q 860 250 920 300', o({ stroke: RED, strokeLineDash: [12, 9] })), wt('Luftraum', 0, -0.2), 0.6, RED);
jet(560, 240, 2.2, 34, wt('russische')); jet(640, 200, 2.2, 34, wt('Militärflugzeuge'));
text('nicht umgekehrt!', 420, 650, 64, RED, wt('nicht', 0, -0.1));

CUR = SC.route;
// map: Korea, Japan (Kyushu/Honshu), Taiwan, Yonaguni
draw(rc.path('M 170 40 Q 230 60 240 140 Q 250 230 210 300 Q 170 320 150 260 Q 130 160 170 40 Z', o(LAND)), SC.route.s.start + 0.1, 0.7, '#2e5e3a');
draw(rc.path('M 330 330 Q 380 290 420 300 Q 440 360 400 410 Q 350 420 330 330 Z', o(LAND)), SC.route.s.start + 0.4, 0.6, '#2e5e3a');
draw(rc.path('M 420 290 Q 520 230 640 170 Q 760 110 860 40 L 880 70 Q 790 150 660 220 Q 540 280 440 320 Z', o(LAND)), SC.route.s.start + 0.6, 0.7, '#2e5e3a');
draw(rc.ellipse(170, 600, 70, 150, o(LAND)), SC.route.s.start + 0.9, 0.5, '#2e5e3a');
text('Korea', 110, 340, 36, '#2e5e3a', SC.route.s.start + 0.5); text('Japan', 640, 290, 40, '#2e5e3a', SC.route.s.start + 0.8); text('Taiwan', 60, 700, 38, '#2e5e3a', SC.route.s.start + 1.0);
draw(rc.circle(330, 250, 14, o({ stroke: RED, fill: RED, fillStyle: 'solid' })), wt('Okinoshima'), 0.3, RED);
text('Okinoshima · 3 min', 345, 225, 40, RED, wt('Okinoshima', 0, 0.1));
draw(rc.path('M 560 40 Q 430 120 330 250', o({ stroke: RED, strokeWidth: 4, strokeLineDash: [14, 9] })), wt('Drei', 0, 0), 0.8, RED);
jet(470, 330, -0.6, 22, wt('Abfangjäger'), BLUE); jet(510, 360, -0.6, 22, wt('Abfangjäger', 0, 0.2), BLUE);
text('Funkwarnung', 520, 410, 36, BLUE, wt('Warnungen', 0, -0.2));
draw(rc.path('M 330 250 Q 290 280 285 330', o({ stroke: RED, strokeWidth: 4, strokeLineDash: [14, 9] })), wt('Tsushima', 0, -0.3), 0.5, RED);
text('Tsushima', 200, 395, 34, INK, wt('Tsushima'));
jet(120, 210, 0.8, 18, wt('Südkorea'), BLUE); text('Südkorea: Jets ↑', 20, 180, 32, BLUE, wt('Jets', 0, -0.3));
draw(rc.path('M 285 330 Q 300 450 245 560', o({ stroke: RED, strokeWidth: 4, strokeLineDash: [14, 9] })), wt('Lücke', 0, -0.3), 0.6, RED);
draw(rc.circle(265, 585, 12, o({ fill: INK, fillStyle: 'solid' })), wt('Yonaguni', 0, -0.2), 0.2); text('Yonaguni', 280, 595, 32, INK, wt('Yonaguni'));
draw(rc.path('M 245 560 Q 225 620 250 660', o({ stroke: RED, strokeWidth: 4, strokeLineDash: [14, 9] })), wt('Ostküste', 0, -0.4), 0.5, RED);
text('Taiwan ortet', 20, 520, 34, INK, wt('ortet', 0, -0.1));
arrow(255, 665, 640, 650, wt('Pazifik', 0, -0.4), RED); text('Pazifik', 650, 665, 48, BLUE, wt('Pazifik'));
text('Moskau: …', 600, 560, 56, INK, wt('Moskau')); draw(rc.line(640, 520, 860, 520, o({ stroke: '#888' })), wt('Schweigt'), 0.3, '#888');

CUR = SC.china;
text('100+', 60, 160, 130, RED, wt('100'));
for (let i = 0; i < 18; i++) ship(330 + (i % 6) * 95, 70 + Math.floor(i / 6) * 60, 70, wt('Kriegs') + i * 0.07);
text('Schiffe im Westpazifik', 330, 290, 46, INK, wt('Westpazifik', 0, -0.2));
text('ohne Ankündigung', 330, 340, 40, RED, wt('Ankündigung', 0, -0.3));
draw(rc.ellipse(230, 560, 300, 70, o({ fill: '#555c6a', fillStyle: 'hachure', hachureGap: 6 })), wt('U-Boot', 0, -0.2), 0.6);
draw(rc.rectangle(215, 500, 50, 30, o()), wt('U-Boot', 0, 0.2), 0.3);
draw(rc.path('M 240 495 Q 260 380 340 380', o({ stroke: RED, strokeLineDash: [10, 8] })), TL.events.rakete, 0.6, RED);
draw(rc.path(rocket(340, 350, 70), o({ stroke: RED })), TL.events.rakete + 0.4, 0.4, RED);
text('ICBM?', 400, 420, 70, RED, TL.events.rakete + 0.5);
text('„sagt ein Beamter“', 420, 480, 38, INK, wt('Beamter', 0, -0.3));
{ const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', 'rotate(-8 710 600)'); CUR.g.appendChild(st);
  const n = rc.rectangle(560, 560, 300, 80, o({ stroke: '#e0a100', strokeWidth: 6 })); st.appendChild(n); draw(n, wt('nicht', 0, -0.1), 0.4, '#e0a100'); st.appendChild(CUR.g.lastChild);
  text('UNBESTÄTIGT', 710, 620, 58, '#e0a100', wt('nicht', 0, 0.2), 0.5, 'middle', -8); }

CUR = SC.timing;
draw(rc.rectangle(60, 60, 220, 220, o()), wt('Zeitpunkt'), 0.6); draw(rc.rectangle(60, 60, 220, 55, o({ stroke: RED, fill: RED, fillStyle: 'hachure', hachureGap: 6 })), wt('Zeitpunkt', 0, 0.4), 0.4, RED);
text('19.11.', 75, 220, 80, INK, wt('19. November', 0, -0.2));
draw(rc.circle(640, 330, 260, o({ fill: '#c9b38a', fillStyle: 'hachure', hachureGap: 9 })), wt('Stunden'), 0.7);
[['Trump', 640, 150], ['Xi', 820, 400], ['Putin', 460, 400]].forEach(([n, x, y], i) => { draw(rc.circle(x, y, 60, o({ stroke: BLUE })), wt(n === 'Xi' ? 'Xi' : n), 0.3, BLUE); text(n, x, y + (y < 300 ? -45 : 75), 44, BLUE, wt(n === 'Xi' ? 'Xi' : n, 0, 0.1), 0.4, 'middle'); });
text('Shenzhen', 640, 340, 48, RED, wt('Shenzhen'), 0.6, 'middle');
draw(rc.circle(640, 560, 60, o({ stroke: '#888', strokeLineDash: [8, 8] })), wt('Europa', 0, -0.2), 0.4, '#888');
text('Europa?', 640, 650, 50, '#888', wt('Europa'), 0.5, 'middle'); cross(615, 535, 50, wt('Tisch'), RED, 5);

CUR = SC.decode;
text('„Cyberangriffe!“', 60, 140, 80, INK, wt('Cyberangriffe', 0, -0.3));
draw(rc.circle(780, 160, 150, o({ stroke: BLUE, strokeWidth: 5 })), wt('geprüft', 0, -0.3), 0.5, BLUE); draw(rc.line(835, 215, 910, 290, o({ stroke: BLUE, strokeWidth: 9 })), wt('geprüft'), 0.3, BLUE);
text('Behörden: technischer Fehler', 60, 330, 58, BLUE, wt('Behörden'));
text('≠ Angriff', 60, 410, 70, RED, wt('Angriff'));
highlight(60, 520, 560, 80, wt('Geschichte', 0, -0.3));
text('Geschichte ≠ Analyse', 70, 585, 72, INK, wt('Geschichte', 0, -0.2));

CUR = SC.fazit;
text('Russland', 60, 170, 64, RED, wt('Russland')); text('China', 60, 330, 64, RED, wt('China'));
[['Washington', 160], ['Tokio', 300], ['Taipeh', 440]].forEach(([n, y]) => { arrow(330, 240, 580, y - 15, wt(n, 0, -0.3)); text(n, 600, y, 56, BLUE, wt(n)); });
draw(rc.path('M 300 200 q 15 40 0 80', o({ stroke: RED })), wt('zeigen'), 0.3, RED); draw(rc.path('M 320 185 q 25 55 0 110', o({ stroke: RED })), wt('zeigen', 0, 0.15), 0.3, RED);
highlight(60, 560, 840, 90, wt('Verhandlungsposition', 0, -0.5));
text('= Verhandlungsposition', 80, 630, 76, INK, wt('Verhandlungsposition', 0, -0.4));
text('kein geheimer Plan', 60, 520, 46, '#888', wt('geheimer', 0, -0.2));

CUR = SC.cta;
highlight(150, 170, 660, 120, wt('Prüf', 0, -0.3));
text('PRÜF MICH!', 480, 270, 130, RED, wt('Prüf', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 225, 760, 210, o({ stroke: RED, strokeWidth: 5 })), wt('mich', 0, 0.2), 0.6, RED);
text('Quellen ↓ in der Beschreibung', 480, 460, 58, INK, wt('Quellen'), 1.0, 'middle');
text('Nächste Folge: nach Shenzhen', 480, 600, 54, BLUE, wt('Shenzhen', 0, -0.2), 0.9, 'middle');

} else {
CUR = SC.hook;
draw(rc.circle(170, 200, 210, o()), wt('48'), 0.8); draw(rc.linearPath([[170, 200], [170, 125]], o({ stroke: RED })), wt('48', 0, 0.6), 0.3, RED); draw(rc.linearPath([[170, 200], [225, 230]], o()), wt('48', 0, 0.8), 0.3);
text('48 h', 95, 370, 96, RED, wt('48', 0, 0.3));
draw(rc.path(rocket(450, 110, 220), o({ fill: '#dfe4ea', fillStyle: 'hachure', hachureGap: 8 })), wt('Raumschiff'), 1.0);
for (const y of [115, 330]) draw(rc.line(530, y, 530, 400, o()), wt('Raumschiff', 0, 0.6), 0.4);
draw(rc.line(530, 400, 600, 400, o()), wt('Raumschiff', 0, 0.9), 0.2);
draw(rc.line(490, 230, 560, 230, o({ stroke: BLUE, strokeWidth: 5 })), wt('Stäbchen'), 0.3, BLUE); draw(rc.line(490, 262, 560, 262, o({ stroke: BLUE, strokeWidth: 5 })), wt('Stäbchen', 0, 0.15), 0.3, BLUE);
text('gefangen', 395, 455, 54, GREEN, wt('gefangen')); check(560, 430, 50, wt('gefangen', 0, 0.6));
[[700, 150], [800, 130], [880, 200], [730, 250], [840, 290], [770, 340]].forEach(([x, y], i) => sat(x, y, 26, wt('40') + i * 0.12));
cross(680, 110, 240, wt('Minuten'), RED, 7);
text('−40', 760, 420, 80, RED, wt('Minuten', 0, 0.5));
highlight(140, 560, 690, 70, wt('Himmel', 0, -0.3));
text('WEM GEHÖRT DER HIMMEL?', 480, 615, 78, RED, wt('Himmel', 0, -0.2), 1.0, 'middle');
draw(rc.path('M 150 650 Q 300 680 480 655 T 820 650', o({ stroke: RED, strokeWidth: 4 })), wt('gehört', 0, 0.4), 0.5, RED);

CUR = SC.starship;
text('TEXAS · 14.11.', 40, 80, 52, BLUE, wt('Freitag'));
draw(rc.path('M 900 120 Q 780 40 640 130 T 470 200', o({ stroke: BLUE, strokeLineDash: [14, 10] })), wt('Orbit', 0, -0.2), 0.9, BLUE);
text('Orbit', 800, 80, 48, BLUE, wt('Orbit', 0, 0.3));
draw(rc.line(560, 230, 560, 650, o({ strokeWidth: 4 })), wt('Armen'), 0.4); draw(rc.line(620, 230, 620, 650, o({ strokeWidth: 4 })), wt('Armen', 0, 0.2), 0.4);
draw(rc.linearPath([[560, 650], [620, 600], [560, 550], [620, 500], [560, 450], [620, 400], [560, 350], [620, 300], [560, 250]], o({ strokeWidth: 2 })), wt('Armen', 0, 0.4), 0.8);
draw(rc.line(560, 330, 440, 330, o({ stroke: RED, strokeWidth: 6 })), wt('Startturms', 0, -0.2), 0.3, RED); draw(rc.line(560, 370, 440, 370, o({ stroke: RED, strokeWidth: 6 })), wt('Startturms'), 0.3, RED);
draw(rc.path(rocket(470, 205, 300), o({ fill: '#dfe4ea', fillStyle: 'hachure', hachureGap: 8 })), wt('Starship'), 1.1);
check(690, 330, 80, wt('Startturms', 0, 0.5));
text('22 h im All', 680, 460, 60, INK, wt('22'));
text('+26 Starlink', 680, 540, 50, BLUE, wt('26'));
[[860, 500], [910, 560]].forEach(([x, y], i) => sat(x, y, 18, wt('26', 0, 0.5 + i * 0.2), BLUE));
draw(rc.path('M 40 640 q 30 -18 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0', o({ stroke: BLUE })), wt('Booster'), 0.7, BLUE);
draw(rc.path('M 40 680 q 30 -18 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0', o({ stroke: BLUE })), wt('Booster', 0, 0.3), 0.7, BLUE);
draw(rc.rectangle(140, 560, 44, 110, o()), wt('Meer'), 0.5).setAttribute('transform', 'rotate(28 162 615)');
text('Booster → Meer', 40, 540, 46, INK, wt('Booster', 0, 0.2));
text('Signal: eindeutig!', 640, 650, 56, RED, wt('Signal'));

CUR = SC.vulcan;
text('FLORIDA · 15.11.', 40, 80, 52, BLUE, wt('Florida'));
draw(rc.path(rocket(170, 140, 360), o({ fill: '#f2b56b', fillStyle: 'hachure', hachureGap: 9 })), wt('Vulcan'), 1.1);
draw(rc.rectangle(105, 330, 22, 150, o()), wt('Vulcan', 0, 0.7), 0.4); draw(rc.rectangle(213, 330, 22, 150, o()), wt('Vulcan', 0, 0.9), 0.4);
draw(rc.path('M 140 505 Q 170 590 200 505', o({ stroke: '#e07a10', fill: '#ffcf70', fillStyle: 'hachure' })), wt('ULA'), 0.5, '#e07a10');
text('ULA = Boeing + Lockheed', 320, 150, 50, INK, wt('Boeing', 0, -0.3));
for (let i = 0; i < 40; i++) { const cx = 330 + (i % 8) * 64, cy = 200 + Math.floor(i / 8) * 56; draw(rc.rectangle(cx, cy, 42, 36, o({ strokeWidth: 2.2, roughness: 1.6 })), wt('40') + i * 0.035, 0.18); }
text('40 Satelliten', 330, 505, 46, INK, wt('Satelliten'));
const an = TL.events.anomaly;
draw(rc.polygon([[170, 80], [195, 135], [255, 115], [215, 165], [270, 205], [205, 205], [195, 265], [165, 210], [105, 235], [140, 180], [90, 140], [150, 140]], o({ stroke: RED, fill: '#ffb3a0', fillStyle: 'cross-hatch', hachureGap: 8 })), an, 0.5, RED);
text('ANOMALIE!', 40, 600, 66, RED, an + 0.3, 0.7);
cross(320, 190, 510, wt('verloren'), RED, 9);
draw(rc.rectangle(330, 600, 580, 46, o()), wt('400', 0, -0.2), 0.5);
draw(rc.rectangle(333, 603, 72, 40, { stroke: 'none', fill: '#ff9a30', fillStyle: 'hachure', hachureGap: 6, seed: seed++ }), wt('400'), 0.5, '#ff9a30');
text('398 / 3.236', 330, 700, 52, INK, wt('3.200', 0, -0.4));

CUR = SC.connect;
[[70, 120], [170, 70], [260, 140]].forEach(([x, y], i) => draw(rc.circle(x, y, 18, o({ fill: INK, fillStyle: 'solid' })), wt('verbinde') + i * 0.15, 0.2));
draw(rc.linearPath([[70, 120], [170, 70], [260, 140]], o({ stroke: RED })), wt('Punkte'), 0.6, RED);
const box = (x, y, w, label, t0, col = INK, fill = null) => { draw(rc.rectangle(x, y, w, 100, o({ stroke: col, ...(fill ? { fill, fillStyle: 'hachure', hachureGap: 7 } : {}) })), t0, 0.6, col); text(label, x + w / 2, y + 66, 50, col, t0 + 0.3, 0.6, 'middle'); };
box(40, 230, 250, 'Satelliten', wt('Satelliten', 0, -0.2));
arrow(300, 280, 360, 280, wt('Internet', 0, -0.2)); box(370, 230, 240, 'Internet', wt('Internet'));
arrow(620, 280, 680, 280, wt('entscheidet', 0, -0.4)); box(690, 230, 230, 'MACHT', wt('entscheidet'), RED, '#ffc2c2');
draw(rc.path('M 60 600 A 150 150 0 0 1 360 600', o({ strokeWidth: 5 })), wt('Ukraine'), 0.6);
draw(rc.path('M 300 520 A 150 150 0 0 1 360 600', o({ stroke: RED, strokeWidth: 9 })), wt('Starlink', 0, 0.2), 0.4, RED);
draw(rc.line(210, 600, 335, 540, o({ stroke: RED, strokeWidth: 5 })), wt('161'), 0.4, RED);
text('161 km/h → AUS', 400, 560, 60, RED, wt('161', 0, 0.2));
text('Europa: Alternative?', 400, 640, 50, BLUE, wt('Europa'));
text('größter Herausforderer:', 400, 705, 42, INK, wt('Herausforderer', 0, -0.2)); cross(830, 665, 40, wt('gescheitert'), RED, 6);

CUR = SC.genf;
text('GENF · HEUTE', 40, 80, 52, BLUE, wt('Genf'));
draw(rc.ellipse(230, 260, 300, 150, o({ fill: '#c9b38a', fillStyle: 'hachure', hachureGap: 9 })), wt('Vertreter'), 0.7);
for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; draw(rc.circle(230 + Math.cos(a) * 185, 260 + Math.sin(a) * 105, 20, o({ strokeWidth: 2 })), wt('128') + i * 0.04, 0.15); }
text('128 Staaten', 110, 420, 56, INK, wt('Staaten'));
draw(rc.rectangle(590, 200, 120, 50, o({ fill: '#555c6a', fillStyle: 'hachure', hachureGap: 6 })), wt('Killerroboter', 0, -0.3), 0.5);
for (const [x, y] of [[540, 180], [760, 180]]) { draw(rc.line(x + (x < 600 ? 20 : -20), y + 10, x < 600 ? 590 : 710, 215, o()), wt('Killerroboter'), 0.3); draw(rc.ellipse(x, y, 90, 22, o()), wt('Killerroboter', 0, 0.2), 0.3); }
draw(rc.circle(650, 270, 22, o({ stroke: RED, fill: RED, fillStyle: 'solid' })), wt('Killerroboter', 0, 0.5), 0.2, RED);
draw(rc.circle(650, 390, 90, o({ stroke: RED })), wt('Waffen'), 0.5, RED);
draw(rc.line(650, 330, 650, 450, o({ stroke: RED, strokeWidth: 2 })), wt('Waffen', 0, 0.4), 0.2, RED); draw(rc.line(590, 390, 710, 390, o({ stroke: RED, strokeWidth: 2 })), wt('Waffen', 0, 0.5), 0.2, RED);
text('entscheidet selbst', 520, 500, 46, RED, wt('selbst', 0, -0.2));
draw(rc.circle(85, 560, 40, o()), wt('menschliche', 0, -0.3), 0.3); draw(rc.linearPath([[85, 580], [85, 640], [60, 690]], o()), wt('menschliche', 0, -0.1), 0.3); draw(rc.line(85, 640, 110, 690, o()), wt('menschliche'), 0.2); draw(rc.line(55, 605, 115, 605, o()), wt('menschliche', 0, 0.1), 0.2);
text('menschliche Kontrolle', 140, 640, 54, INK, wt('menschliche', 0, 0.1));
draw(rc.line(135, 625, 560, 615, o({ stroke: RED, strokeWidth: 6 })), wt('streichen'), 0.4, RED);
{ const st = document.createElementNS(NS, 'g'); st.setAttribute('transform', 'rotate(-8 740 640)'); CUR.g.appendChild(st);
  const n = rc.rectangle(600, 600, 290, 80, o({ stroke: '#e0a100', strokeWidth: 6 })); st.appendChild(n); draw(n, wt('nicht', 0, -0.1), 0.4, '#e0a100'); st.appendChild(CUR.g.lastChild);
  text('UNBESTÄTIGT', 745, 660, 58, '#e0a100', wt('nicht', 0, 0.2), 0.5, 'middle', -8); }

CUR = SC.verdict;
text('Verschwörung?', 60, 150, 84, INK, wt('Verschwörung'));
draw(rc.line(50, 120, 520, 125, o({ stroke: RED, strokeWidth: 7 })), wt('Nein'), 0.35, RED);
text('NEIN.', 600, 150, 90, RED, wt('Nein', 0, 0.1));
text('Physik + Geld', 60, 340, 92, BLUE, wt('Physik'));
text('= Kontrolle', 540, 340, 92, RED, wt('kontrolliert', 0, -0.2));
draw(rc.ellipse(720, 310, 400, 130, o({ stroke: RED })), wt('Infrastruktur'), 0.6, RED);
draw(rc.circle(170, 560, 110, o({ stroke: '#b8860b', strokeWidth: 6 })), wt('Schlüssel', 0, -0.3), 0.5, '#b8860b');
draw(rc.line(225, 560, 430, 560, o({ stroke: '#b8860b', strokeWidth: 8 })), wt('Schlüssel'), 0.4, '#b8860b');
draw(rc.linearPath([[380, 560], [380, 605], [410, 605], [410, 560]], o({ stroke: '#b8860b', strokeWidth: 6 })), wt('Schlüssel', 0, 0.3), 0.3, '#b8860b');
highlight(520, 530, 330, 80, wt('Firma', 0, -0.4));
text('1 Firma?', 540, 595, 90, INK, wt('Firma', 0, -0.2));

CUR = SC.cta;
highlight(150, 170, 660, 120, wt('Prüf', 0, -0.3));
text('PRÜF MICH!', 480, 270, 130, RED, wt('Prüf', 0, -0.1), 0.7, 'middle');
draw(rc.ellipse(480, 225, 760, 210, o({ stroke: RED, strokeWidth: 5 })), wt('mich', 0, 0.2), 0.6, RED);
text('Quellen ↓ in der Beschreibung', 480, 460, 58, INK, wt('Quellen'), 1.0, 'middle');
draw(rc.rectangle(230, 540, 60, 60, o({ stroke: BLUE })), wt('Folg', 0, -0.2), 0.4, BLUE); check(240, 575, 50, wt('Folg', 0, 0.3), GREEN);
text('Folgen – morgen geht’s weiter', 310, 595, 54, BLUE, wt('Folg', 0, 0.1));

}
// ------------------------------------------------------------------ pen
const pen = document.createElementNS(NS, 'g');
pen.innerHTML = `<g transform="rotate(-35)"><rect x="-7" y="-150" width="22" height="120" rx="6" fill="#2a2f3a"/><rect x="-7" y="-150" width="22" height="34" rx="6" class="cap"/><path d="M -7 -30 L 15 -30 L 6 -4 L 2 -4 Z" fill="#d9dde3"/><path d="M 2 -4 L 6 -4 L 4 2 Z" class="tip"/></g>`;
penLayer.appendChild(pen);
const penCap = pen.querySelector('.cap'), penTip = pen.querySelector('.tip');

function sceneAt(t) { let s = TL.scenes[0]; for (const x of TL.scenes) if (t >= x.start - 0.05) s = x; return s; }
const toSvg = (el, x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; const m = el.getCTM(); const r = svg.getCTM(); return p.matrixTransform(m).matrixTransform(r.inverse()); };

window.renderAt = (t) => {
  const s = sceneAt(t);
  // board drop-in at start, gentle sway, page "flip" at scene changes
  const t0 = TL.scenes[0].start;
  const drop = back((t - t0 + 0.2) / 0.7);
  const ls = t - s.start, flip = s !== TL.scenes[0] ? clamp(ls / 0.35) : 1;
  board.style.transform = `translateY(${(1 - drop) * -(BH + 100)}px) rotate(${Math.sin(t * 0.5) * 0.35 - 0.6}deg) scaleY(${0.92 + 0.08 * ease(flip)})`;
  let penPos = null, penCol = INK, latest = -1, penKind = null;
  for (const k in SC) {
    const sc = SC[k]; const vis = sc.s === s; sc.g.style.display = vis ? '' : 'none'; if (!vis) continue;
    for (const it of sc.items) {
      const p = clamp((t - it.t0) / it.dur);
      if (it.kind === 'sway') { const on = t >= it.t0 && t <= it.t1; const k = on ? Math.min(1, (t - it.t0) / 0.3, (it.t1 - t) / 0.3) : 0;
        it.node.setAttribute('transform', `rotate(${(Math.sin((t - it.t0) * 6.5) * it.amp - 12) * k} ${it.px} ${it.py})`); continue; }
      if (it.kind === 'icon') {
        const sc = p > 0 ? back(p) : 0; it.node.style.opacity = p > 0 ? 1 : 0;
        it.node.setAttribute('transform', `translate(${it.x} ${it.y}) rotate(${it.rot}) scale(${it.size / 72 * sc}) translate(-36 -36)`);
        continue;
      }
      if (it.kind === 'paths') {
        let L = p * it.total, cur = null;
        it.paths.forEach((pa, i) => {
          if (!it.lens[i]) { pa.style.opacity = p > 0.6 ? Math.min(1, (p - 0.6) / 0.4) : 0; return; }
          const v = clamp(L, 0, it.lens[i]); L -= it.lens[i];
          pa.style.strokeDashoffset = it.lens[i] - v;
          if (v > 0 && v < it.lens[i]) cur = [pa, v];
        });
        if (p > 0 && p < 1 && cur && it.t0 >= latest) { const pt = cur[0].getPointAtLength(cur[1]); penPos = toSvg(cur[0], pt.x, pt.y); penCol = it.color; latest = it.t0; penKind = 'draw'; }
      } else {
        it.r.setAttribute('width', (it.bb.width + 8) * p);
        if (p > 0 && p < 1 && it.t0 >= latest) { penPos = toSvg(it.tx, it.bb.x + it.bb.width * p, it.bb.y + it.bb.height * 0.72); penCol = it.color; latest = it.t0; penKind = 'write'; }
      }
    }
  }
  if (penPos) { pen.style.display = ''; pen.setAttribute('transform', `translate(${penPos.x} ${penPos.y})`); penCap.setAttribute('fill', penCol); penTip.setAttribute('fill', penCol); }
  else pen.style.display = 'none';
  return penPos ? { x: penPos.x, y: penPos.y, k: penKind } : null;
};
await Promise.all(ICON_LOADS);
window.READY = true;
