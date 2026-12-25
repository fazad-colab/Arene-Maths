# MATHEMATICAL ARENA — THE BOOK

*A manga in words, to understand the game the way you follow a season of anime.*
*An OmniMath project — created by Fazad Nassur.*

> **How to read this book?** Each episode has three parts: a **scene** (the story), a **sheet** (the rule of the game, in plain words) and a **law** (the real mathematics behind it). Nothing in the game is magic: if something happens, it is because a theorem allows it.

---

## The characters

- **Ada, the Function** — the heroine. An orange stick figure. In her hand: a weapon shaped like an equation, `= f( · )`. She *is* a function: her strength depends on where she is defined.
- **Robot Chérif** 🤖 — the mentor and sheriff of the Arena. He checks every weapon, every move, every match. He does not cheat, and he lets no one cheat.
- **Σ (Sigma), the Summer** — the rival. He attacks slowly: he adds up, term after term, until you crack… or until he diverges all by himself.
- **The Eulers** — a swarm of numbers `e^{iπ}` that charge as a group. They are all worth −1, and they all fall together if you touch one of them.
- **The Five Worlds** — ℕ, ℤ, ℚ, ℝ, ℂ. Five kingdoms, five ways of counting, five rules of survival.

---

# VOLUME 1 — THE RULES OF THE WORLD

## Episode 1 — “I am a function”

**SCENE.** *A black sky gridded with blue lines. An orange silhouette falls from the sky and lands, bending her knees.*

> **Ada:** Where am I?
> **Robot Chérif:** In the Arena. Here you have no muscles: you have a **shape**, `g(x)`, and a **domain**, `D`. All you are is the set of points where you exist.
> **Ada:** And if points are taken away from me?
> **Robot Chérif:** Then you shrink. The smaller your domain, the less life you have.

**SHEET.**
- Every fighter is a triple **(g, D, S)**: a shape `g`, a domain of existence `D` (a union of intervals of ℝ) and a working set `S` (ℝ at the start).
- Its life is the **measure** of its domain: **200 HP × μ(D)**. A full domain (all of ℝ) is worth 200 HP. Every removed point, every opened hole lowers the measure.
- You win when the opponent’s domain is used up (under 1 HP).

**LAW.** The measure used accounts for infinite intervals: μ(]a, b[) = (arctan b − arctan a)/π. So all of ℝ is worth exactly 1, a small hole costs almost nothing, while an infinite piece costs a lot.

## Episode 2 — “The duel of cards”

**SCENE.** *Σ throws a glowing card: `√x`. Ada sees it rushing at her.*

> **Ada:** It is going to cut me in two!
> **Robot Chérif:** It applies `√` to your shape: your shape becomes `√g(x)`. But `√` only exists for **non-negative** values. Every `x` where `g(x) < 0` leaves your domain.
> **Ada:** Then I must change `g` before it hits!

**SHEET.**
- Playing a **card** `f` means replacing the target’s shape: **g ← f∘g** (we compose). The engine immediately recomputes the domain.
- Cards have an **energy cost ⚡**. Maximum energy: 10. You regain 3 per turn.
- Every card is **dual-use**: you can attack with it, but also use it on yourself to transform or defend. `x²` makes `√` harmless: √(x²) = |x|, defined everywhere.
- **Rupture**: if you play a card whose condition is violated against a fundamental rule, the move is void and you lose **16 HP**. Math mistakes are paid for.
- **Fall**: if your starting point is no longer in your domain, you fall (−10 HP) and then climb back along the sequence x₀ ± 1/n that converges to the edge.
- **Riposte**: if you take 10 HP or more, your next action costs 1 ⚡ less.
- **Roles**: Analyst, Algebraist, Set-theorist, or All-rounder (no discount, no weakness). Cards of your family cost 1 ⚡ less.

**LAW.** `1/y` requires y ≠ 0 (each zero becomes a hole), `ln y` requires y > 0, `√y` requires y ≥ 0 in ℝ. Reciprocal cards (ln ↔ exp, x³ ↔ ∛x) undo each other… unless the function is not injective: x² loses the sign, and **no one can recover it**.

## Episode 3 — “The five kingdoms”

**SCENE.** *Ada walks through a crystal door. The ground changes: big whole numbers float, motionless.*

> **Robot Chérif:** Welcome to ℕ, the kingdom of whole numbers. Here, `3 − 5` does not exist.
> **Ada:** Am I protected?
> **Robot Chérif:** Protected **and** locked in. A shield of ℕ, ℤ or ℚ expels every move that leaves the set… but you cannot play anything that leaves it either.

**SHEET.**
- **Shield ℕ ℤ ℚ**: protects, but becomes a prison for its bearer.
- **Deploy ℝ**: lifts the shield, √2 and π exist, but you become vulnerable again to `√`, `ln`, `exp`.
- **Deploy ℂ**: x² + 1 = 0 becomes solvable (x = ±i), sign conditions disappear. **The price: ℂ has no total order.** No more “g > a” thresholds, neither for you nor against you.
- To come back from ℂ to ℝ: `|z|`, `Re` or `Im`.

**LAW.** ℕ is not closed under subtraction. ℤ is not closed under division. ℚ is not complete (√2 ∉ ℚ). ℝ is not algebraically closed (√−1 ∉ ℝ). ℂ is algebraically closed but has no order compatible with its operations.

## Episode 4 — “Σ attacks on a slow burn”

**SCENE.** *Σ sits down, smiles, and throws a single small card. Nothing happens. Then, every turn, a shadow nibbles at Ada’s domain.*

> **Σ:** I do not hit hard. I hit **always**. Term after term.
> **Ada:** And if your sum is infinite?
> **Robot Chérif:** It all depends on whether it **converges**.

**SHEET.**
- **Geometric series** Σ a·qᵏ: converges if and only if |q| < 1 (sum a/(1−q)). Otherwise the term does not even tend to 0.
- **Riemann series** Σ 1/kᵖ: converges if and only if p > 1. **Trap**: p = 1 (the harmonic series) has a term that tends to 0 and yet **diverges**.
- A **convergent** series deals less damage (×½) and comes back less on its caster; a **divergent** series hits at full force but bites you back.
- **Criteria**: d’Alembert (ℓ < 1 converges, ℓ > 1 diverges, ℓ = 1 is inconclusive), Cauchy (k-th root), series–integral (settles the Riemann cases). A criterion **measures** the pressure of a series so you can defuse it in time.
- **Power series** Σ (y/ρ)ᵏ: converge for |y| < ρ. The domain becomes {x : |g(x)| < ρ}.

**LAW.** A term that tends to 0 is *necessary* but not *sufficient*. That is the lesson of the harmonic series, and the reason the game does not let you guess: it makes you prove.

---

# VOLUME 2 — BATTLE: FIGHTING THE NUMBERS

## Episode 5 — “Cancel a number”

**SCENE.** *A wave of glowing pellets sweeps toward Ada: `−9`, `x²−3`, `Σ 2ᵏ`, `3 + 4i`. Chérif shouts from the radar.*

> **Robot Chérif:** Every number has a **mass**. If it touches you, it takes life away. To destroy it, you must **cancel it**: bring it back to **0** with an operation that truly exists.
> **Ada:** `−9`… do I add 9 to it?
> **Robot Chérif:** You have no “+9”. But you have `|x|`, `√x` and `−1`. Look.
> *(Ada: |−9| = 9, √9 = 3, 3 − 1 = 2, 2 − 1 = 1, 1 − 1 = 0. The number bursts.)*

**SHEET.**
- **Real-time** mode, solo or a team of 3 roles (algebra, analysis, sets). AI allies act within range.
- **Waves**: each class has its waves, then a **boss**. Your life bar is your “base” (100). An enemy that touches you costs its mass (×1.5 for a boss).
- **Skills**: `+1 −1 +5 −5 ×2 ÷2 −x 1/x x² √x |x| eˣ ln d/dx ∫ ×x Σ? S₅ z̄ Re Im ×i dep.` — each unlocked by the class, each with **its exact condition**. A move that violates a condition fails, breaks your combo, and tells you why.
- **Combos**: a chain of moves made within 2.5 s that kills multiplies the score and refunds energy (+ chain length − 1).
- **Swarm** (the Eulers): touching one of them touches all those of the same value.
- **Stars** by remaining life: ≥ 80 → ⭐⭐⭐, ≥ 50 → ⭐⭐, otherwise ⭐.
- **💡 Hint**: the engine searches for the shortest solution and shows you the **next** key.

**LAW.** A polynomial of degree d dies after d + 1 differentiations. A pole 1/x is lifted by multiplying by x (limit 1, then −1 → 0). A convergent series gives its sum; a divergent one is **truncated** (partial sum S₅). A complex enemy can only be touched, from ℝ, by `Re`, `Im` or `|z|`.

## Episode 6 — “Piercing from one world to another”

**SCENE.** *Ada runs. Suddenly the horizon trembles: an immense circle surrounds the ground, marked with a huge ℝ. Chérif puts a hand on a glowing button.*

> **Robot Chérif:** You think you are in *the* world. You are in **a** world. There are five, and each one is a space of its own.
> **Ada:** Can I see them?
> **Robot Chérif:** One at a time. The one you are in is the only one visible. To change, **pierce**.
> *(Ada presses ⇥. Five symbols open: ℕ ℤ ℚ ℝ ℂ. She touches ℂ. The world turns inside out like a glove.)*

**SHEET.**
- The five **sets** are **separate spaces**, each immense, filling the whole screen. Only the one you are in is drawn; the radar shows only that one.
- **⇥ Pierce**: you choose the set to go to (ℕ ℤ ℚ ℝ ℂ). Cost **2 ⚡**, cooldown **3 s**, **1 s of invulnerability** on arrival. The small number next to a symbol tells you how many enemies wait there; ✓ marks where you are.
- You can **only aim inside your set**. Enemies in other sets are **frozen** until you go there.
- **Every move must stay inside the set** you are in: otherwise it is **expelled**, with an explanation.
  - In **ℕ**: 2 − 5 = −3 is expelled.
  - In **ℤ**: 3 ÷ 2 = 1.5 is expelled.
  - In **ℚ**: e and π are expelled.
  - In **ℝ**: √(−4) is expelled.
  - In **ℂ**: everything passes, but no more order.
- Each wave leaves **garrisons** in the other worlds: you must go and get them to finish the wave.
- The accessible worlds depend on your class: ℕ in Grade 6, up to ℤ in Grade 7, ℚ in Grade 8, ℝ from Grade 9 to Grade 12, ℂ from Year 1.

**LAW.** The inclusions ℕ ⊂ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ are strict. Changing set changes what “exists” means: an operation is legal in ℂ and illegal in ℝ (the root of a negative number). That is exactly the permeability of sets.

## Episode 7 — “The controls”

**SCENE.** *Training. Ada runs in circles, a yellow cone in front of her.*

> **Robot Chérif:** Left hand: the stick that **moves**. Right hand: the stick that **turns and aims**.

**SHEET.**
- **Left stick**: move, with smoothed acceleration (no jerks).
- **Right stick**: aim. The **yellow cone** shows the direction; the camera looks ahead that way. If you do not touch the right stick, you look where you run.
- **Tabs ＋ ∫ ℂ ★**: skill families (algebra, analysis, sets, your forged weapons).
- **⇥**: pierce. **🎯**: change target. **💡**: hint. **⏸**: pause.
- **⚙ Button settings**: pick a block (movement stick, aim stick, ⇥/🎯, skills); drag it with your finger or set **X/Y position, size, transparency** and, for the sticks, the **sensitivity**. Everything is remembered.
- **Radar** (top left): your position, the aimed direction and the enemies of your set.
- On a keyboard: WASD/ZQSD move, arrows aim, 1–9 skills, Space choose the set, Tab target, Esc pause.

## Episode 8 — “Classes, ranks and bosses”

**SHEET.**
- **Ten classes**: Grade 6, 7, 8, 9, 10, 11, 12, Year 1, Year 2, Year 3. The higher the class, the more complex the skills, worlds and enemies become.
- **Ranks** (by experience): 🥉 Bronze, 🥈 Silver, 🥇 Gold, 💠 Platinum, 💎 Diamond, 🏵️ Master, 🔥 Legend, 👑 Leadership.
- **Bosses**: each class ends with a multi-**phase** boss. In Year 1 there is *ℝ³*: to destroy it you must **reduce** it, dimension by dimension (ℝ³ → ℝ² → ℝ → {0}), through **linear dependence** — and it is true: if a vector is a combination of the others, it is useless, and the dimension drops by 1. In Year 3, the boss is assembled from Euler’s formula `e^{iπ} + 1 = 0`.

---

# VOLUME 3 — THE FORGE AND ROBOT CHÉRIF

## Episode 9 — “Make your weapon”

**SCENE.** *An anvil in a corner of the Arena, sparks shaped like symbols. Chérif holds a red stamp.*

> **Robot Chérif:** You do not want to play with other people’s weapons? Then **forge** one. But everything you forge goes through my scanner.
> **Ada:** And if I make an invincible weapon?
> **Robot Chérif:** It will be very expensive. And maybe someone else will turn it against you.

**SHEET.** From the menu: **⚒ The Forge**. Two workshops.

**Clash workshop — a function f(x).** You write, for example, `sqrt(x)`, `1/(x-1)` or `ln(x)`. In Clash it becomes **g ← f∘g**: the engine recomputes the target’s domain. Robot Chérif:
1. **Reads** the expression (maximum size 40 nodes, 80 characters);
2. **Refuses** the identity (f(g)=g changes nothing) and any function defined nowhere;
3. **Measures** its power against a standard shape (g = x on ℝ): HP removed, HP that **you** would lose playing it on yourself, sets where a ℕ/ℤ/ℚ shield expels it, effect against an opponent in ℂ;
4. **Sets its price**: writing cost + **power surcharge** ⌊damage/40⌋ (at most 6). The stronger the weapon, the more it costs. If the total exceeds 10 ⚡, it is refused: you could never cast it;
5. **Classifies** the weapon: 🟢 light, 🟡 medium, 🟠 heavy, 🔴 master;
6. **Seals** the weapon: a fingerprint is computed from its name, formula, cost and power. If someone edits the weapon in the device’s storage, the seal no longer matches: the weapon is no longer recognized.

**Battle workshop — a chain.** You assemble up to **4 skills** of your class into one gesture. Robot Chérif:
1. **Forbids** `×0` (cancelling anyone in one gesture would be power without law);
2. **Forbids** chains that cancel themselves out (+1 then −1, −x then −x, 1/x then 1/x…);
3. **Tests** the chain on 40 enemies from **each** accessible set: how many it cancels, where it fails and at which step, with the sentence of the violated law;
4. **Sets its price**: step costs + 1 per step + a surcharge based on its cancellation rate, and a matching cooldown;
5. **Seals** the chain, which then appears in the **★** tab in Battle.

### The weaknesses Chérif reports

> **Robot Chérif:** Here is what my scanner spots. Listen carefully, it is your survival.

- **Undefined** on part of ℝ: an opponent can push you into those zones.
- **Pole** (a hole opens, continuity is lost).
- **Leaves ℝ** for some x: refused without ℂ; with ℂ, no more order.
- **Not injective**: information is lost, the reciprocal cannot undo it.
- **Constant**: it crushes everything, but it is irreversible for you too.
- **Explodes** (values > 10⁶): unstable.
- **Expelled by a shield** ℕ/ℤ/ℚ: an opponent who locks themselves in neutralizes the weapon.
- **Self-damage**: played on yourself, it costs you HP.
- **Less effective against ℂ**, where sign conditions disappear.

### The limits to know

- Maximum size, minimum level (a weapon using `ln` only exists from high school), maximum cost 10 ⚡.
- Disabled when a teacher turns off “free expression”.
- The Forge creates **no law**: the weapon goes through the same engine as the cards. It bypasses nothing.

### ⚠ The master card can turn against you

> **Robot Chérif:** Last thing, the most important. In **Clash**, **every function you play becomes readable by the opponent**.
> **Ada:** Can they copy it?
> **Robot Chérif:** They copy it, they pay the same price as you — and they send it back at you. Your strongest weapon, **the master card**, is the one that will hurt you most if it changes hands.

Concretely: after a function is played, it appears in the **📋** list of the other side, which can replay it at the same cost. Chérif’s report already tells you how many HP it removes from a standard shape: **that is what you risk taking**. Keep your master card for the right moment, or protect yourself in advance (a shield that expels it, ℂ, or a domain that is not fragile to it).

In **Battle**, nobody copies your forged skills. In **Clash**, the rule is the same for everyone, the AI included.

## Episode 10 — “The sheriff of the Arena”

**SCENE.** *A soft alarm. A light turns red on Chérif’s shoulder.*

> **Robot Chérif:** A number that should not exist. My radar saw it.

**SHEET.** Robot Chérif **audits** matches using invariants the game cannot violate:
- **Battle**: life between 0 and the maximum, energy between 0 and 10, score ≤ theoretical maximum, no more enemies destroyed than spawned, hero inside the space, cooldowns ≤ their base value. At the end of a match you see: *“Robot Chérif found no anomaly”* or the list of anomalies.
- **Clash**: energy between 0 and 10, HP never above 200, no abnormally large shape, no illegitimate HP bonus.
- **Weapons**: the seal is rechecked at every load, and the **cost is recomputed by the engine** at every move: you cannot play a strong weapon at a low price by cheating on the cost.

**THE TRUTH ABOUT CHEATING.** Today, the game runs **on your device**: a very determined user who edits the code can bypass everything. Today’s Chérif is therefore an **honest safeguard**, not a vault. When the game becomes **public**, its verification functions — pure, deterministic, already written — will **also** run on the server: the server will redo every move, every cost, every score. That is where the fight against cheating becomes truly reliable — and that is what **Ranked mode** does (episode 11): unranked matches stay on your device, ranked matches are replayed by the server.

## Episode 11 — “The court of matches”

**SCENE.** *An immense room, screens everywhere. Chérif wears a tiny robe and holds a gavel. Ada puts her match on the counter like a math notebook to be graded.*

> **Robot Chérif:** You say you won? I do not believe you. I **redo** your match.
> **Ada:** All of it? Move by move?
> **Robot Chérif:** Exactly. Same seed, same inputs, same engine. If your score comes out the same, you are right. Otherwise… *(he raises the gavel)*

**SHEET.** From the menu: **🏆 Ranked**. You need a Robot Chérif server (type its address, or OmniMath will build it in later).
- **Anonymous identity**: no e-mail, no password, just a nickname.
- **Imposed seed**: the server chooses your match. You cannot “pick” an easy one.
- **Ranked Battle**: solo, no 💡 hints, certified weapons only. **Ranked Clash**: against the AI, no free expression — only your certified weapons (and functions the opponent already played) are allowed.
- **Certification**: the server recomputes a weapon’s cost and signs it with a secret key. The phone’s own seal could be imitated.
- **Replay**: at the end, your phone sends the seed and the list of your moves (not your score). The server replays everything with the same engine and records only what it computed itself.
- **Verdicts**: ✅ *verified* (points on the ranking) · 🕵 *under review* (robot-like behavior: off the ranking) · ⛔ *rejected* (the replay does not match).
- **Points**: won Battle = score + 100 per star; lost Battle = score ÷ 4. Won Clash = 200 + remaining HP + 40 per level (+100 on hard).

**LAW.** A deterministic computation is a proof: same inputs, same outputs. The server does not need to trust you, it checks. It is the same idea as in mathematics: you do not believe the statement, you recheck the proof.

### What the server sees… and what it does not

- It checks: weapon costs, legality of every move, final score, duration (you cannot play faster than real time), rhythm (more than 9 casts per second, metronome rhythm, reactions under a quarter of a second).
- It **cannot** tell with certainty a very good player from a robot playing legal moves at a human rhythm. It flags, it does not convict on a single clue: doubtful cases go to review.
- Five rejected matches in a row suspend the account for 24 hours.
- Sent to the server: an anonymous id, your nickname, your ranked matches. Nothing else.

---

# VOLUME 4 — SURVIVAL GUIDE

## Game modes

- **⚔️ Battle**: real time against numbers (solo or team).
- **🏁 Clash**: turn-based team duel (it used to be the “free mode”). Solo (1 vs 1), Duo (2 vs 2), Team (3 vs 3), with complementary roles: the Analyst handles limits, derivatives and series; the Algebraist handles sets and transformation; the Set-theorist handles domains and existence conditions.
- **📖 Campaign**: 20 stages per class.
- **🧩 Law path** and **puzzles**: one law at a time, with the “Show me” proof.
- **Daily challenge**: three trials (attack/defense combat, Lightning Domain, Lightning Series) and a streak of consecutive days.
- **💃 Emotes and dances**: express yourself without speaking; allies and opponents dance too.

## Ten tips from Ada

1. **Read the domain before attacking.** A good move removes a lot; an illegal move costs you 16 HP.
2. `x²` then `√`: √(x²) = |x|, the combination that protects.
3. **ln(eˣ) = x** on all of ℝ; **e^{ln y} = y** only for y > 0.
4. A shield of ℚ, ℤ or ℕ protects you **and** locks you in.
5. ℂ is an emergency exit, never a hiding place: no more order, no more thresholds.
6. Against a series, **measure the pressure** before suffering it (criterion).
7. In Battle, **look for the zero first**, then work backwards: `|x|` for the sign, `√` for the size, `−1` to finish.
8. **Pierce** when your world is empty: the garrisons wait, frozen.
9. Forge **light and precise** weapons: master weapons cost a lot and turn against you.
10. Read Chérif’s report **in full**, especially the weaknesses.

## Small glossary

- **Domain D**: the set of x where the shape exists. **Measure μ**: its size, which sets the life.
- **Composition f∘g**: apply g, then f.
- **Injective**: two different x give two different values.
- **Reciprocal**: the function that undoes f, when it exists.
- **Pole**: a point where the value blows up (1/x at 0).
- **Convergent/divergent series**: an infinite sum that has, or does not have, a finite value.
- **Membrane / set**: the border between two worlds of numbers.
- **Surcharge**: the extra energy set by Chérif for a powerful weapon.
- **Seal**: the fingerprint proving a weapon has not been modified.


---

# ANNEXES — THE LAWS IN TABLES

*Automatically generated from the game code: what you read here is exactly what the engine applies.*

## Annex A — The five worlds

| World | Law |
|---|---|
| ℕ | ℕ is not closed under subtraction: 3 − 5 ∉ ℕ. |
| ℤ | ℤ is not closed under division: 1 ÷ 2 ∉ ℤ. |
| ℚ | ℚ is not complete: √2, e and π are not in it. |
| ℝ | ℝ is not algebraically closed: √(−1) ∉ ℝ. |
| ℂ | ℂ is algebraically closed, but has no total order. |

| Class | Starting world | Maximum world |
|---|---|---|
| Grade 6 | ℕ | ℕ |
| Grade 7 | ℤ | ℤ |
| Grade 8 | ℚ | ℚ |
| Grade 9 | ℝ | ℝ |
| Grade 10 | ℝ | ℝ |
| Grade 11 | ℝ | ℝ |
| Grade 12 | ℝ | ℝ |
| Year 1 | ℝ | ℂ |
| Year 2 | ℝ | ℂ |
| Year 3 | ℝ | ℂ |

## Annex B — Battle skills

| Symbol | Name | Family | Class | Cost ⚡ | Law |
|---|---|---|---|---|---|
| +1 | Plus one | Algebra | Grade 6 | 0 | Translation: x ↦ x + 1. |
| −1 | Minus one | Algebra | Grade 6 | 0 | Translation: x ↦ x − 1. |
| +5 | Plus five | Algebra | Grade 6 | 0 | Translation: x ↦ x + 5. |
| −5 | Minus five | Algebra | Grade 6 | 0 | Translation: x ↦ x − 5. |
| ×0 | Annihilator | Algebra | Grade 7 | 6 | Zero is absorbing: x × 0 = 0. Powerful but very expensive in energy. |
| ×2 | Double | Algebra | Grade 8 | 0 | Scaling by 2: a bijection of ℝ. |
| ÷2 | Half | Algebra | Grade 8 | 0 | Scaling by ½: a bijection of ℝ. |
| −x | Opposite | Algebra | Grade 7 | 0 | Opposite: x + (−x) = 0. Symmetry about 0. |
| 1/x | Inverse | Algebra | Grade 8 | 0 | 1/y exists for y ≠ 0; it is its own inverse: 1/(1/y) = y. |
| x² | Square | Algebra | Grade 9 | 0 | x² is non-negative and erases the sign: (−3)² = 3². |
| √x | Root | Algebra | Grade 9 | 0 | In ℝ, √y requires y ≥ 0; √(x²) = ∣x∣. In ℂ, √(−a) = i√a. |
| ∣x∣ | Absolute value | Sets | Grade 9 | 0 | ∣z∣ is a real ≥ 0, even for z ∈ ℂ: it brings you out of ℂ into ℝ. |
| eˣ | Exponential | Analysis | Grade 10 | 0 | eˣ > 0 for all x: it never vanishes. It makes the enemy grow! |
| ln | Logarithm | Analysis | Grade 10 | 0 | ln y requires y > 0; ln 1 = 0: an enemy of value 1 is annulled. ln is the inverse of exp. |
| d/dx | Differentiate | Analysis | Grade 11 | 0 | Differentiating lowers the degree by 1; the derivative of a constant is 0. A degree-d polynomial dies after d + 1 derivations. |
| ∫ | Antiderivative | Analysis | Grade 11 | 0 | Integrating raises the degree by 1: it is the inverse of differentiating, so it makes the enemy grow. |
| ×x | Remove the pole | Analysis | Grade 12 | 1 | x · (1/x) = 1 for x ≠ 0: multiplying by x removes the pole of 1/x at 0 and leaves the limit 1. |
| Σ? | Test | Analysis | Grade 12 | 1 | A test (d’Alembert, Riemann, geometric) decides: if the series converges its sum is a number; otherwise it diverges. |
| S₅ | Truncate | Analysis | Grade 12 | 1 | A divergent series has no sum, but its partial sum S₅ (first 5 terms) is a finite number. |
| z̄ | Conjugate | Sets | Year 1 | 0 | z̄ = a − bi; z + z̄ = 2a is real, z·z̄ = ∣z∣². |
| Re | Real part | Sets | Year 1 | 1 | Re(a + bi) = a. It projects ℂ onto ℝ: a purely imaginary bi is annulled. |
| Im | Imaginary part | Sets | Year 1 | 1 | Im(a + bi) = b: a pure real a (b = 0) is annulled. |
| ×i | Rotate ×i | Sets | Year 1 | 1 | Multiplying by i rotates by 90°: (a + bi)·i = −b + ai. Four rotations bring you back (i⁴ = 1). |
| dép. | Dependence | Sets | Year 1 | 2 | If a vector is a linear combination of the others it adds nothing: the dimension of the span drops by 1. ℝ³ → ℝ² → ℝ → {0}. |

## Annex C — Clash cards

| Card | Cost ⚡ | Level | Law |
|---|---|---|---|
| Square | 1 | Middle school | x ↦ x² is defined on ℝ but not injective: the sign is lost. It makes √ safe: √(x²) = ∣x∣. |
| Inverse | 1 | Middle school | 1/y is defined for y ≠ 0. Every zero of g becomes a hole (zero measure but continuity lost). |
| Square root | 2 | Middle school | In ℝ, √y needs y ≥ 0. In ℂ (principal branch) there is no condition, but order disappears. |
| Absolute value | 1 | Middle school | ∣z∣ is a real number ≥ 0 for every z ∈ ℂ: it validly brings ℂ back to ℝ. |
| Translation | 1 | Middle school | Translation is a bijection of ℝ: it moves singularities without creating any. |
| Scaling | 1 | Middle school | x ↦ ax is a bijection of ℝ if a ≠ 0. |
| Threshold | 2 | Middle school | Keeping {x : g(x) > a} needs a total order. ℝ has one, ℂ has none compatible with its operations. |
| Shield ℕ ℤ ℚ | 2 | Middle school | A shield S expels any move whose result leaves S: ℕ is not closed under subtraction, ℤ under division, ℚ under √2. It is also a prison: you can no longer play anything that leaves S. |
| Deploy ℝ | 1 | Middle school | ℝ completes ℚ: √2 and π exist. Leaving ℕ, ℤ or ℚ lifts the shield, but you become vulnerable to √, ln and exp again. |
| Cube | 1 | Middle school | x ↦ x³ is a strictly increasing bijection of ℝ: it keeps injectivity and sign. Its inverse ∛ exists on all of ℝ. |
| Power 4 | 1 | Middle school | x⁴ ≥ 0 and even: it makes the fourth root safe, but ⁴√(x⁴) = ∣x∣, not x; injectivity is lost as for x². |
| Cube root | 2 | Middle school | Odd root: ∛y exists for every real y (no condition) and ∛(x³) = x. Contrast with √(x²) = ∣x∣. |
| Fourth root | 2 | High school | Even root: ⁴√y needs y ≥ 0, like √. ⁴√(y⁴) = ∣y∣. |
| Sine | 1 | High school | sin is defined on ℝ, bounded by [−1, 1], periodic hence barely injective. Bounded × infinitesimal tends to 0 (squeeze). |
| Factor | 2 | Middle school | Multiplying removes nothing; dividing by h removes the zeros of h (holes). (p/q)·q simplifies to p, but the hole at q = 0 stays in D until it is repaired. |
| Repair a hole | 3 | High school | If g has a finite limit ℓ at a hole a, extend by continuity: g(a) := ℓ. The limit must be proved with a valid method; a pole (infinite limit) or an oscillation cannot be repaired. |
| Exponential | 1 | High school | exp is defined on ℝ with values in ]0,+∞[: any later “> 0” condition (ln) is satisfied. |
| Logarithm | 2 | High school | ln y is defined for y > 0. ln(e^y) = y on ℝ, but e^{ln y} = y only for y > 0. |
| Derivative | 3 | High school | g′ exists where g is differentiable: ∣·∣ is not at 0, √ is not at 0 (vertical tangent). |
| Primitive | 3 | High school | A primitive needs continuity on an interval: a hole makes it fail (∫ dx/x on [−1,1] diverges). It sometimes leaves the set: x ↦ x²/2 no longer has integer coefficients. |
| Inverse function | 4 | High school | g⁻¹ exists if g is a bijection from D onto its image: the new domain is g(D). ln⁻¹ = exp gives back all of ℝ; x² is not injective on ℝ; in ℂ the logarithm is multivalued. |
| Geometric series | 3 | High school | Σ a·qᵏ converges iff ∣q∣ < 1, with sum a/(1−q). For q ≥ 1 the term does not tend to 0: gross divergence. |
| Riemann series | 3 | Year 1 | Σ 1/kᵖ converges iff p > 1. Trap: for p = 1 (harmonic) the term tends to 0 and yet the series diverges. |
| Deploy ℂ | 3 | Year 1 | ℂ solves x²+1 = 0 and lifts sign conditions, but has no total order: no more thresholds or comparisons. |
| Real part | 1 | Year 1 | Re: ℂ → ℝ, ℝ-linear. Brings a complex number back into ℝ. |
| Imaginary part | 1 | Year 1 | Im: ℂ → ℝ. Careful: Im is zero on ℝ, so the form g becomes 0. |
| d’Alembert test | 2 | Year 1 | If u_{k+1}/u_k → ℓ: ℓ < 1 converges, ℓ > 1 diverges, ℓ = 1 is inconclusive (all Riemann series fall here). |
| Cauchy test | 2 | Year 2 | If ᵏ√∣u_k∣ → ℓ: ℓ < 1 converges, ℓ > 1 diverges, ℓ = 1 is inconclusive. |
| Series–integral | 2 | Year 2 | For positive decreasing u_k = f(k): Σ u_k and ∫₁^∞ f(t)dt have the same nature. Settles Riemann series where d’Alembert fails. |
| Power series Σ(y/ρ)ᵏ | 3 | Year 2 | Σ (y/ρ)ᵏ has radius of convergence ρ: it converges iff ∣y∣ < ρ, with sum 1/(1−y/ρ). The domain becomes {x : ∣g(x)∣ < ρ}. |
| Power series Σ(y/ρ)ᵏ/k | 3 | Year 2 | Radius ρ, sum −ln(1−y/ρ). At the edge: y = −ρ converges (alternating harmonic), y = +ρ diverges (harmonic). In ℂ the engine keeps only the open disc. |


---

*End of season 1. The sequel is written with you: forge, pierce, prove.*
