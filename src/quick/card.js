// Carte de partage dessinée sur l'appareil (canvas) : le piège sans les réponses. Rien n'est envoyé à un serveur.
const wrap = (g, text, maxW) => {
  const out = []; let line = '';
  for (const w of String(text).split(' ')) {
    const next = line ? `${line} ${w}` : w;
    if (line && g.measureText(next).width > maxW) { out.push(line); line = w; } else line = next;
  }
  if (line) out.push(line);
  return out;
};
export function drawCard(canvas, { title, cat, question, name, time, points, cta, url, proof, art, tall = true }) {
  const W = 1080, H = tall ? 1920 : 1080; canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#16213a'); bg.addColorStop(1, '#0b101b');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const k = tall ? 1 : 0.56, Y = (v) => v * k;
  const line = (text, y, size, color, weight = 700) => { g.font = `${weight} ${size}px system-ui, sans-serif`; g.fillStyle = color; g.fillText(text, W / 2, y, W - 100); };
  line('∑∫  OmniMath', Y(150), 52, '#5ab0ff');
  line(title, Y(280), 78, '#e8edf7');
  line(cat, Y(380), 44, '#fbbf24', 600);
  const boxY = Y(470), boxH = Y(720);
  g.fillStyle = '#1a2133'; g.beginPath(); g.roundRect(60, boxY, W - 120, boxH, 40); g.fill();
  g.strokeStyle = '#2f3b58'; g.lineWidth = 4; g.stroke();
  if (art) {   // bande centrale de l'image : la question seule
    const w = W - 140, h = w * 370 / 1200;
    g.fillStyle = '#0f1420'; g.beginPath(); g.roundRect(70, boxY + 10, w, boxH - 20, 30); g.fill();
    g.drawImage(art, 0, 150, 1200, 370, 70, boxY + (boxH - h) / 2, w, h);
  } else {
  let size = tall ? 66 : 52, lines;
  do { g.font = `700 ${size}px system-ui, sans-serif`; lines = wrap(g, question, W - 220); size -= 4; } while (lines.length * (size * 1.4) > boxH - 60 && size > 28);
  g.fillStyle = '#fff'; lines.forEach((l, i) => g.fillText(l, W / 2, boxY + boxH / 2 + (i - (lines.length - 1) / 2) * size * 1.45));
  }
  line(`${name} — ${time}`, Y(1310), 56, '#4ade80');
  line(points, Y(1400), 46, '#93a0bd', 600);
  line(cta, Y(1580), 62, '#e8edf7');
  line(url, Y(1700), 36, '#5ab0ff', 500);
  if (proof) line(proof, Y(1770), 30, '#93a0bd', 500);
  return canvas;
}
