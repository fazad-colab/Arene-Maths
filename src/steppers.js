// Curseurs des réglages : valeur affichée, boutons − et + (les évènements du curseur d'origine sont rejoués).
export function steppers(root) {
  root.querySelectorAll('input[type=range]').forEach((r) => {
    if (r.closest('.stp')) return;
    const box = document.createElement('div'); box.className = 'stp';
    const val = document.createElement('b'), less = document.createElement('button'), more = document.createElement('button');
    less.type = more.type = 'button'; less.textContent = '−'; more.textContent = '+';
    less.setAttribute('aria-label', '−'); more.setAttribute('aria-label', '+');
    for (const e of [val, less, more]) e.dataset.nomath = '';
    r.replaceWith(box); box.append(val, less, r, more);
    const show = () => { val.textContent = r.value; };
    const move = (d) => { if (d > 0) r.stepUp(); else r.stepDown(); show(); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); };
    less.onclick = () => move(-1); more.onclick = () => move(1);
    r.addEventListener('input', show); show();
  });
}
