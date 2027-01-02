import test from 'node:test';
import assert from 'node:assert/strict';
import { segments, tex } from '../src/maths.js';

const math = (s) => segments(s).filter((x) => x.math).map((x) => tex(x.v).replace(/ /g, ''));

test('Maths : les formules d’une phrase sont repérées et composées', () => {
  assert.deepEqual(math('√(x²) = |x| sur ℝ : jamais x.'), ['\\sqrt{{x}^{2}}=|x|', '\\mathbb{R}']);
  assert.deepEqual(math('g(x) = (x^2-1)/(x-1)'), ['g\\left(x\\right)=\\frac{{x}^{2}-1}{x-1}']);
  assert.deepEqual(math('u_{k+1}/u_k → 1'), ['\\frac{{u}_{k+1}}{{u}_{k}}\\to1']);
  assert.deepEqual(math('Σ 1/kᵖ converge ssi p > 1.'), ['\\sum\\frac{1}{{k}^{p}}', 'p>1']);
});
test('Maths : la prose, les compteurs et les dates restent du texte', () => {
  for (const s of ['Réponse juste', 'Nouvelles missions dans 19 h 19 min.', 'Bronze · 3ᵉ · 47 XP', 'Vitesse (0,1 s)', 'il y a un trou', 'OmniMath · duel de domaines'])
    assert.deepEqual(math(s), [], s);
});
test('Maths : rien ne se perd au découpage', () => {
  for (const s of ['Pour tout x : e^(ln x) = x, si x > 0.', 'Le domaine devient {x : |g(x)| < ρ}. Fin !', 'Série ×0 (record 1) · Précision : 2/5 · +1 XP'])
    assert.equal(segments(s).map((x) => x.v).join(''), s);
});
