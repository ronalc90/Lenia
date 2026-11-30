/**
 * Balance numbers of the session + research-tree loop (docs/CICLO.md). Same rules as balance.ts:
 * one commented constant per value, origin tags [ciclo §N] = docs/CICLO.md section, [owner] = the
 * owner's request, [plan] = the published route plan ("Rutas de mejora de Bioluma"), [bot] = tuned
 * with scripts/session-bot.ts, [measured] = CPU reference runs (scripts/world-check.ts), [design].
 *
 * Phase 1 keeps these in their own file so the new loop can be built and tuned without touching
 * balance.ts while other engineers edit it; Phase 2 re-exports them from balance.ts.
 *
 * Price rule (owner: "prices must be extremely clear", one rule, nothing hidden):
 *   price(level) = friendly( TREE_RING_START[ring] · factor^level )
 * factor ×2, ×1,5 for nodes with ≥ TREE_LONG_LEVELS levels, ×3 for "Placa más grande" and
 * "Incubadora". friendly(): whole numbers below 100, two significant digits above.
 */

// ───────────────────────────── Session clock ───────────────────────

/**
 * Length of a lab session without upgrades, seconds. [owner, 3rd request: "las partidas deben ser
 * más cortas… 15 segundos o así y cada vez ir aumentando" (docs/RITMO.md §3); was 120 (2nd play-test)]
 */
export const SESSION_BASE_SECONDS = 15;
/**
 * The amber warning starts this share of the session before the end, between SESSION_WARN_MIN and
 * SESSION_WARN_SECONDS (session.ts warnSeconds): 4 s of a 15 s run, 30 s of a 2:30 one. A fixed 30 s
 * would paint a 15 s run amber from its first second. [owner: "amber in the last 30 s"; RITMO §3.4]
 */
export const SESSION_WARN_SHARE = 0.25;
export const SESSION_WARN_MIN = 4;
export const SESSION_WARN_SECONDS = 30;
/** "¡Último minuto!" banner, seconds before the end (only in sessions longer than it + 5 s). [owner] */
export const SESSION_LAST_MINUTE = 60;
/**
 * Every second of the last N seconds ticks (sound hook, bouncing digits): a third of the session,
 * at least SESSION_COUNTDOWN_MIN, at most SESSION_COUNTDOWN (session.ts countdownSeconds). [design; RITMO §3.4]
 */
export const SESSION_COUNTDOWN = 10;
export const SESSION_COUNTDOWN_MIN = 3;
export const SESSION_COUNTDOWN_SHARE = 1 / 3;
/** Seconds of "¡Tiempo!" stamp on the frozen dish before the summary slides up. [design; RITMO: 1,6 → 1,2, runs are 15 s] */
export const SESSION_TIMESUP_HOLD = 1.2;
/** Seconds added to the clock by every Encargo completed during a session (before "Encargos con prisa"). [plan: 5; RITMO: 3, a fifth of run 1 was too much luck] */
export const SESSION_TIME_PER_ENCARGO = 3;
/**
 * Encargos extend the clock from this session on. Session 1's Encargos are silent (CLARIDAD §3.3) and
 * its tutorial steps (first seed, first creature, first species) turned a 15 s run into 35 s. [RITMO §3.3]
 */
export const ENCARGO_TIME_FROM_SESSION = 2;
/** Seconds added to the clock by every species registered for the first time ever during a session. [plan: base rule] */
export const SESSION_TIME_PER_SPECIES = 3;
/**
 * Session 1 pity: if no creature is stable after this many seconds of clock, the next seed is
 * guaranteed (a pure template). The very first seed of a new game is guaranteed anyway. [owner: "the
 * first session guarantees a creature"; RITMO: 45 → 8 s, two births at SESSION_SIM_PACE in a 15 s run]
 */
export const SESSION_PITY_AFTER = 8;
/** Free seeds at the start of every session (on top of "Esporas de regalo"). [plan: "20 💧 y 1 siembra gratis"] */
export const SESSION_BASE_FREE_SEEDS = 1;
/**
 * Sure seeds at the start of every session: the first drop always takes, so no session opens with a
 * dead minute (owner: "emocionante"; bot: without it session 2 often earned less than session 1,
 * which had the tutorial's sure seed). [owner; bot]
 */
export const SESSION_SURE_SEEDS = 1;
/**
 * Session 1: the first seeds always live (CLARIDAD F-03: at 24 % three taps in four fail, too many in
 * a row for a child; bot: session 1 earned a third of session 2, a ×3 jump that made the first nights
 * grow faster than ×2 a session). [owner; bot]
 */
export const FIRST_SESSION_SURE_SEEDS = 3;
/** Esencia at the start of every session (the dish is new, the wallet too). [plan] */
export const SESSION_START_ESSENCE = 20;
/**
 * "Recta final" window: the last quarter of a session, at most SPRINT_SECONDS (session.ts
 * sprintSeconds). [plan: last 30 s; RITMO §3.4: proportional, a 15 s run is not all sprint]
 */
export const SPRINT_SECONDS = 30;
export const SPRINT_SHARE = 0.25;
/** Summary history kept in the save (last N sessions, for "unas N sesiones" estimates and a graph). [design] */
export const SESSION_HISTORY = 30;
/** Sessions averaged for "te faltan X Datos — unas N sesiones". [owner] */
export const SESSION_AFFORD_WINDOW = 3;

// ───────────────────────────── Time-lapse (docs/RITMO.md §4) ───────

/** Simulation steps per real second at speed 1 (src/main.ts STEPS_PER_SEC). [main.ts] */
export const SIM_STEPS_PER_SEC = 30;
/** Steps a seed needs before the detector calls it stable (detector.ts: "age ≥ 400 steps"). [detect] */
export const STABLE_AGE_STEPS = 400;
/**
 * Time-lapse: during a session the dish runs this many times faster than SIM_STEPS_PER_SEC (45
 * steps/s). The update rule, dt, the detector and every gate stay exactly the same — only more steps
 * per real second — so a seed is stable in 400 / 45 ≈ 8,9 s instead of 13 s. Was ×3: creatures zipped
 * across the dish (owner, v0.014: "se mueve muy rápido"); the run's first seconds are carried by the
 * pre-incubated starter. ADR-027 (docs/RITMO.md §4). [owner]
 */
export const SESSION_SIM_PACE = 1.5;
/** Hard cap of the dish speed (pace × Incubadora): 120 steps/s, 2 steps per frame at 60 fps. [design; frame floor] */
export const SIM_PACE_MAX = 4;
/**
 * Nevera / starter creatures are pre-incubated: the integrator runs the dish this many steps under
 * the start card (or the end of the previous summary) so they are already stable when the clock
 * starts. They pay nothing until then (production only runs with the clock). [RITMO §4.2; ADR-027]
 * QA4 F-04: was 420 (stable at the clock's start, but a new species needs its behaviour read, ~1000
 * steps of history, and 800 stable steps: the starter registered at 17.8 s of clock, after a 15 s run
 * had ended, and the player's own first seeds, sown on its path along the glass, often fused with it
 * first). 1250 real steps (1000 for the behaviour + 850 stable, with a margin for the detector's
 * classification cadence): the starter has been watched long enough before the clock starts, so a new
 * world's starter registers under the start card / VELA's first lines and is never lost to a seed
 * (measured, tests/unit/first-species.test.ts). 32 frames of incubation at 40 steps a frame.
 */
export const PREINCUBATE_STEPS = 1250;
/**
 * Wall seconds the hidden incubation may run at most (ADR-027 amendment v0.024). QA-CLARIDAD-2 B1/B2: on a
 * slow device (software GL, ~5 fps) the pacer's floor of 2 steps a frame made the 1250 steps take ~2 min
 * (src/sim/incubate.test.ts models 138 s): the start card stayed on «La criatura se está despertando…» and
 * the tutorial's first seed never showed. After this long the culture is lit with the steps it got and the
 * run goes on; the detector keeps reading every 10th step, so the starter registers a little later on such
 * a device. Counted only while the incubation can run (not under a Momento's pause, not in a hidden tab).
 * A mid-range phone needs ~4.2 s for the 1250 steps and is never cut (same test). [QA-CLARIDAD-2; ADR-027]
 */
export const INCUBATE_MAX_S = 5;
/**
 * Dish seconds the run's clock may wait, at most, for its planted creatures (starter / Nevera) to come alive
 * (ADR-027 amendment v0.027, QA-3 §3). On a device the cap above cuts (software GL, ~5 fps: ~50 of the 1250 steps)
 * the plant is lit still forming («Naciendo…») although the start card said «Ya viva desde el principio»; it needs
 * STABLE_AGE_STEPS detector steps to live, i.e. 400 / (30 × 1.5) = 8.9 s of dish time from no incubation at all. Until
 * then the plant holds the nursery (no seed is sown into its path: in the reproduction its young swimmers and the
 * player's fused within seconds) and a clock already started waits; this covers the whole wake from zero steps, so
 * the run's clock always counts from a living plant. A device that finishes the incubation never waits.
 * [QA-3; STABLE_AGE_STEPS / (SIM_STEPS_PER_SEC × SESSION_SIM_PACE), rounded up]
 */
export const WAKE_HOLD_MAX_S = 10;
/**
 * Detector steps since it was planted that a starter / Nevera creature may stay waking ('born') and still hold the
 * nursery, the first seed and the clock (game.ts plantWaking, wakeHolding). Code review v0.027 #2: one the detector
 * kept calling 'born' held Sembrar on «Espera…» for good, so the run (its first seed starts the clock) never began.
 * Three times a seed's whole growing time: a plant lives within STABLE_AGE_STEPS plus the detector's cadence (under
 * the start card, or WAKE_HOLD_MAX_S into a cut incubation); one that has not by then never will. Past it the plant
 * holds nothing; lost later, it still gives back its sure seed. [review; 3 × STABLE_AGE_STEPS]
 */
export const PLANT_WAKE_MAX_STEPS = 3 * STABLE_AGE_STEPS;
/**
 * Seconds the start card's «¡Empezar!» may wait for the culture at most, counting down on the button
 * (QA-CLARIDAD-2 B1: «que nunca haya un botón gris sin una cuenta atrás visible»). The cap above plus the
 * 700 ms light-up, rounded up: normally the culture is lit first; this only covers a stalled readback.
 * [QA-CLARIDAD-2; INCUBATE_MAX_S + REVEAL.fadeMs]
 */
export const START_WAKE_MAX_S = 6;
/**
 * Notices that come within this many ms are one message (QA-CLARIDAD-2 C9: a new species met 7 requests at once:
 * 7 «+3 s · encargo» chips and «+189 · meta cumplida», the clock jumping 0:11 → 0:32 unexplained). They arrive in
 * the same game tick or the next report; a short window keeps the chip from lagging the clock. [QA-CLARIDAD-2]
 */
export const SESSION_NOTICE_GROUP_MS = 250;
/**
 * Pace ramp, seconds: once the pre-incubated culture is lit (docs/ARTE-PULIDO.md A-6, §7.3: it holds
 * still during the 700 ms light-up), the dish's time-lapse climbs from rest to SESSION_SIM_PACE over
 * this long, counted only while the dish steps (a start card that pauses it never hands over a dish
 * already at full speed). Owner bug: "la
 * criatura inicial corre a toda velocidad al empezar". Before the clock it pays nothing; after it, the
 * clock counts dish time, so a run is never shorter in dish life (session bot before/after: identical,
 * it models whole steps). src/sim/reveal.ts. [owner; ARTE-PULIDO §7.3]
 */
export const SESSION_PACE_RAMP_S = 1;
/**
 * Creatures every session starts with, alive (pure templates of the world's species, pre-incubated):
 * even run 1 has an Orbium paying from its first second. The Nevera node adds to it. [owner: "empezar
 * con criaturas ya vivas"; RITMO §4.2]
 */
export const STARTER_CREATURES = 1;

// ───────────────────────────── Feel: life and feedback timings (RITMO §4.4) ──
// Owner, 4th direction: "ajusta los tiempos de vida… a los tiempos de partida… experiencia súper
// fluida y animada". Seconds are real seconds at SESSION_SIM_PACE; ms are UI animation lengths.

/** A seed's drop + bloom animation (ring of light that opens where the finger lands). [design: < one tap] */
export const SEED_BLOOM_MS = 350;
/** "¡Viva!" pop when the detector calls a creature stable (scale 1 → 1,15 → 1 and a glow). [design] */
export const CREATURE_ALIVE_MS = 450;
/** A dead creature / dissolved seed fades out this long (the sim matter dissolves on its own). [design] */
export const DISSOLVE_MS = 600;
/** The night moves on: the celebration over the Tree (moon, stars, VELA), unless tapped away. [QA4 F-12] */
export const NIGHT_CELEBRATION_MS = 3200;
/**
 * @deprecated (ADR-030: in sessions the drops of light show it flowing; no 'income' pops there. The classic loop
 * keeps balance INCOME_POP_INTERVAL.) Floating "+N" income numbers of one creature, at most one per this many
 * seconds. [design: Esencia must be seen flowing from second 1]
 */
export const SESSION_INCOME_POP_INTERVAL = 0.8;
/** A fresh seed blocks its spot this long (balance RECENT_SEED_MEMORY 12 s was ~1 birth at 30 steps/s; one birth at pace 3 is 4,4 s). [design] */
export const SESSION_RECENT_SEED_MEMORY = 5;
/** The Spark stays on the dish this long in a session (balance GOLDEN_LIFE 12 s: most of a 15–20 s run). [design] */
export const SESSION_GOLDEN_LIFE = 8;
/**
 * @deprecated (ADR-030: replaced by RUN_CARD_MAX / RUN_QUIET_START_S; kept until ui.ts and moments drop it.)
 * Momentos (explainer cards) never open while a run shorter than this is on the clock: they wait for
 * the summary. A card in a 15 s run eats the run. Short toasts (≤ SESSION_TOAST_MAX_MS) still show. [design]
 */
export const MOMENT_MIN_RUN_SECONDS = 60;
/**
 * Longest toast in a running session. 2.5 s, not 1.5 s (QA-4 N12: «Logro: Nadadora» and «Aprendiste…» could not be
 * read): toasts come one at a time in their own slot and give way to VELA once read (ui/toastQueue), so a longer one
 * never stacks; a run of 15–45 s sees a handful. No economy effect (the session bot has no toasts). [QA-4; design]
 */
export const SESSION_TOAST_MAX_MS = 2500;

// ───────────────────────────── Interruptions (ADR-030; replaces MOMENT_MIN_RUN_SECONDS) ──

/** Pausing cards per running session from session 2: one, and only for an accident seen for the first time. [QA-CLARIDAD #25; design] */
export const RUN_CARD_MAX = 1;
/** No card in the first seconds of a run. [QA-CLARIDAD §6.9] */
export const RUN_QUIET_START_S = 5;
/** Collision warning horizon, seconds of dish time (game/contact.ts). [design: one swerve of the deflector plus a reaction] */
export const CONTACT_WARN_S = 2;

// ───────────────────────────── Luz: by hand first, then pipettes (ADR-030) ──

/**
 * A stable creature fills its own drop of light with its production; the drop holds at most this many
 * seconds of it and then waits (nothing made is ever lost: it is collected by hand, by a pipette, or swept
 * at "¡Tiempo!"). [owner: "la Esencia debería recogerse… al inicio a mano"; design (docs/CLARIDAD2.md
 * §2.2.2): one tap per creature every few seconds in a 15 s run; bot: capped production ≤ 10 % for the
 * planner in S1–S5]
 */
export const LIGHT_CAP_SECONDS = 4;
/** Gotas grandes: seconds a drop holds, by level (index = level). [design; bot] */
export const LIGHT_CAP_BY_LEVEL = [LIGHT_CAP_SECONDS, 6, 8, 10];
/** A drop is "ripe" (it pulses, "¡Lista!" the first time; the bot's sensible player taps it) at this share of its cap. [design] */
export const LIGHT_RIPE_SHARE = 0.75;
/** Touch radius of a drop in CSS px at any zoom: a 64 px target, above CLAUDE.md's 48 px. [design] */
export const LIGHT_TAP_RADIUS_PX = 32;
/** Collect pop (reduceMotion: a 120 ms fade). [design; RITMO §4.4] */
export const LIGHT_POP_MS = 150;
/** Most drops on the dish at once; past it the oldest loose drop is swept into the wallet (never lost). [design: overlay budget, 16 drops at 30 fps] */
export const LIGHT_DROPS_MAX = 24;
/** Pipeta: pipettes by level (index = level); Más pipetas adds PIPETTES_MORE_PER_LEVEL per level (→ 8). [owner: "más cositas"] */
export const PIPETTES_BY_LEVEL = [0, 1, 2, 3];
export const PIPETTES_MORE_PER_LEVEL = 1;
/** Seconds of one pipette trip (go, take, come back), by Pipetas rápidas level. [owner: "más rápidas"; bot] */
export const PIPETTE_CYCLE_S = [2.5, 2.0, 1.6, 1.3];
/** A pipette only goes for a drop holding at least this share of its cap (no sipping empty drops). [design] */
export const PIPETTE_MIN_SHARE = 0.5;
/** Pipetas con imán: a trip also takes every drop within this many kernel radii R of its target, by level. [design] */
export const PIPETTE_MAGNET_R = [0, 2, 4];
/** Session 1 tutorial: the clock starts by itself if VELA's line has not started it after this many seconds of dish (a fail-safe). [design] */
export const TUTORIAL_HOLD_MAX_S = 45;

// ───────────────────────────── Pulso: the tap (ADR-031, docs/MECANICAS.md §5) ──

/**
 * A tap on a STABLE creature (a "pulse") makes it flash and adds this many seconds of the dish's current Luz/s.
 * Scale-free, like Cookie Clicker's mouse upgrades (+1 % of CpS per click): a tap never goes stale as the
 * dish grows. 1/40 s: 5 taps a second at the base streak add ≈ +15 % of production (the drops' ×1,25 does
 * the rest). [owner: "dar muchos click debería ser emocionante"; design; bot]
 */
export const PULSE_SECONDS = 0.025;
/** …at least this much Luz (only with a stable creature): session 1 shows "+1", not "+0". [design: a child reads integers] */
export const PULSE_MIN = 1;
/** Pulso (3 levels): the pulse ×this by level, floor included ("Un toque ×1 → ×1,5 → ×2 → ×2,5"). [design; bot] */
export const PULSE_MULT_BY_LEVEL = [1, 1.5, 2, 2.5];
/** Hits counted per second, sliding 1 s window (human tapping tops out at ~7–10/s); more = juice only. [design: anti-autoclicker] */
export const TAP_HITS_MAX_PER_S = 10;
/** Swipe: a creature the finger crosses counts as one hit, again only after this many seconds. [design] */
export const SWEEP_REHIT_S = 0.3;

/** Streak: +this per hit in a row (a creature, a drop, a glimmer). [design] */
export const STREAK_STEP = 0.025;
/** Racha larga (2 levels): hits the streak can hold, by level: ×1,25 → ×1,5 → ×1,75. [design; bot: ≤ ×3 over idle at the end of the route] */
export const STREAK_HITS_BY_LEVEL = [10, 20, 30];
/** No hit for this long: the streak starts to drain (it is frozen while the dish is paused). [design: kids pause] */
export const STREAK_GRACE_S = 1.0;
/** …then it loses this many hits a second: never a reset, never a "fail" sound. [design] */
export const STREAK_DRAIN_PER_S = 8;
/** The Spark caught adds this many hits to the streak; a swimmer saved from a warned contact too. [design] */
export const SPARK_STREAK_HITS = 5;
export const SAVE_STREAK_HITS = 5;

/** ¡Chispazo!: every N-th hit of a streak pays ×CHISPAZO_MULT (Chispazo seguido: 10 → 8 → 6). Fixed, not random: it is seen coming. [owner, ADR-031; RITMO "a rhythm, not a lottery"] */
export const CHISPAZO_EVERY_BY_LEVEL = [10, 8, 6];
/** A Chispazo is worth this many pulses (× the streak). [design] */
export const CHISPAZO_MULT = 5;
/** Glimmers a Chispazo throws (from session MOTES_FROM_SESSION), each worth one pulse × streak and +1 hit; they live this long (s of dish). [design] */
export const CHISPAZO_MOTES = 5;
export const MOTES_FROM_SESSION = 2;
export const MOTE_LIFE_S = 2.5;
/** Glimmers land this far from the creature that threw them, in kernel radii R (≈ 40–60 px at the default zoom). [design: MECANICAS §3.2] */
export const MOTE_SPREAD_R: [number, number] = [1.4, 2.1];
/** Most glimmers on the dish at once (the oldest settles first). [design: overlay pool, MECANICAS §7.3] */
export const MOTES_MAX = 15;
/** A glimmer not caught settles as a loose drop worth this share of one pulse (light on screen is never taken away). [ADR-030 principle] */
export const MOTE_SETTLE_SHARE = 1;

// ───────────────────────────── Losses that give something back (ADR-031) ──

/** A seed that never became stable gives back this share of what it cost (Luz, or the free seed). Failing costs only time. [owner: "no castigar"] */
export const SEED_REFUND_SHARE = 1;
/** After this many failed seeds in a row, the next one is sure (a pure template). [design; bot: the Gotero still pays: fewer waits] */
export const SEED_FAIL_PITY = 2;
/** A STABLE creature that dies (glass, fusion, lost shape) adds this many seconds of its last Luz/s to its drop. Not for Goma / sterilise. [design: < LIGHT_CAP_SECONDS, a loss stays a loss] */
export const DEATH_BURST_SECONDS = 3;
/** The first time ever a cause is seen (faded, touch, glass, lost, runaway): its card and this many Datos ("aprendiste por qué"). [design: a failed experiment is data] */
export const FIRST_ACCIDENT_DATOS = 2;
/** «¡Salvada!»: a warned pair that has not touched this many seconds after its predicted contact, one of them steered. [design: MECANICAS §4] */
export const SAVE_GRACE_S = 1;

// ───────────────────────────── Seeds and room (sessions) ───────────

/**
 * Owner, 2nd play-test: "no castigar por crecer". In a session a seed has ONE price: this base,
 * × Gotas baratas, × a gentle step per seed already bought this session. Living creatures never
 * raise it (no crowding, no saturation): more creatures only mean more Esencia. [owner]
 */
export const SESSION_SEED_PRICE = 4;
/**
 * One seed price for the whole session ("Una semilla cuesta 4 de luz. Siempre."). Was 1.05: the friendly
 * rounding hid the first steps (4.2 → 4) and the sheet said "a bit more" while showing 4 (QA-CLARIDAD #21).
 * [owner, ADR-030; bot B2 before/after in docs/RITMO.md §8]
 */
export const SEED_PRICE_STEP = 1;
/** @deprecated (ADR-030: SEED_PRICE_STEP is 1; kept for the price plate until it drops the step.) …never more than ×this over the base. [design] */
export const SEED_PRICE_STEP_MAX = 3;
/**
 * The physical limit is room: creatures (alive, forming, or seeds not yet seen) the dish holds, by
 * dish size index (core/dish DISH_DIAMETERS Ø96 … Ø224). A full dish refuses a tap for free
 * ("Placa llena"). Measured on the CPU dish with glass deflection (Orbium, 8 runs × 1 200 steps, ESPECIES/DISH
 * notes): alive after the run ≈ 1,3 / 1,4 / 0,9 for 2 / 3 / 4 planted in Ø128, 1,6–1,8 for 2–5 in Ø160 and
 * Ø192 — more swimmers only collide more. Ø224 (GPU only) by area. Was [5, 7, 9, 12, 15] on a Ø96 base. [measured]
 */
export const DISH_CAPACITY = [3, 4, 5, 7];
/**
 * The Sembrar button's room opens again only once a safe spot has kept its room this long in a row (it closes at
 * once: never a seed inside the margin). Gremlin v0.028 #2: a swimmer crossing the only free spot of a Ø128 dish
 * flipped «Sin sitio» ⇄ «4 de luz» every 2–5 s. 1,5 s ≈ one SEED_PATH_LOOKAHEAD_STEPS window (60 steps) at the
 * session pace (45 steps/s): a spot has to stay clear of a swimmer's whole look-ahead once. [QA; design]
 */
export const SOW_ROOM_SETTLE_S = 1.5;
/** Guardería: extra seeds that may be forming at once, on top of balance SEED_NURSERY_MAX. [owner: pure gain] */
export const NURSERY_TREE_BONUS = 2;
/** Sin apretujones: extra room per level ("caben más juntas"). [owner: pure gain] */
export const ROOM_PER_LEVEL = 1;

// ───────────────────────────── Abono (in-session boost) ────────────

/**
 * Abono: an in-session boost bought with Esencia (owner, 2nd play-test: "más dinero y más rápido";
 * coordinator: "a cheap in-session boost"). Each one multiplies production ×BOOST_MULT for the rest
 * of the session and costs BOOST_SECONDS of your current Esencia/s, ×BOOST_GROWTH per Abono already
 * bought this session. Spent Esencia never lowers the Datos (they count Esencia EARNED), so it is a
 * pure gain; scale-free, so it is worth the same in session 1 and session 20. [design; bot]
 */
export const BOOST_MULT = 1.25;
/** RITMO: 20 → 8 s. At 20 s an Abono bought while nothing produced yet cost the floor and a strong start paid 20× its Esencia/s: a better run got a dearer Abono and earned less (bot S3 → S4). */
export const BOOST_SECONDS = 8;
export const BOOST_GROWTH = 2;
/** Cheapest an Abono can be (nothing produces yet). [design] */
export const BOOST_MIN_COST = 10;
/**
 * Abono is on sale once the clock has run this long (RITMO: 30 → 8 s, half a first run): bought in the first seconds, while nothing
 * produces yet, it would cost only the floor. [bot: without it the planner stacked six Abonos at the
 * floor price and one session paid ×8; priced from the record Esencia/s instead, a great session made
 * the next one's Abonos dearer and the next session poorer]
 */
export const BOOST_FROM_SECONDS = 8;
/**
 * Nutrientes (Abono) is not on sale in session 1, which teaches seeds, creatures and light (the planner bought
 * none there anyway). Its price is set once per session, when it goes on sale (BOOST_SECONDS of the Luz/s of
 * that moment, at least BOOST_MIN_COST), ×BOOST_GROWTH per one bought: it never rises on its own (QA-CLARIDAD
 * #22; rule in session.ts boostCost). [CLARIDAD §3.3; ADR-030; bot B2]
 */
export const BOOST_FROM_SESSION = 2;
/** Off sale in the last N seconds: bought at 0:01 it did nothing visible (QA-CLARIDAD #8). [design; ADR-030] */
export const BOOST_UNTIL_REMAINING = 3;

// ───────────────────────────── Spark (sessions) ────────────────────

/**
 * Seconds between two Sparks in a session (× Destello frecuente). [owner: "exciting"; bot: at 50–110 s
 * a 6-minute session with Destello frecuente III caught ~10 Sparks, more than half its Esencia, and
 * one Spark more or less made a session poorer than the one before. A narrow window keeps the
 * count of a session steady: the Spark is a rhythm, not a lottery. RITMO: 80–100 → 30–40 s, with
 * runs of 0:20–3:00 a Spark every 40–45 s is one per early run, four in a long one; at 30–40 s a 49 s run caught two and the 45 s run after it one, a −6 % dip of pure luck]
 */
export const SESSION_GOLDEN_INTERVAL: [number, number] = [40, 45];
/** First Spark of a session, seconds after the clock starts (Primer destello: GOLDEN_FIRST_FAST). [design; RITMO: inside a 20 s run] */
export const SESSION_GOLDEN_FIRST_DELAY: [number, number] = [6, 12];
/**
 * A Spark caught gives N seconds of your current Esencia/s ("El Destello te regala 30 s de tu
 * Esencia"), × Regalos mejores. Proportional, never a random ×7: a session with one Spark less is
 * not a worse session. [coordinator: HARD rule; RITMO: 30 → 10 s, 30 s doubled a 20 s run]
 */
export const SPARK_GIFT_SECONDS = 10;
/** …at least this much Esencia (nothing produces yet). [design] */
export const SPARK_GIFT_MIN = 10;
/** Guaranteed seeds every Spark leaves (Mutágeno potente: MUTAGEN_TREE_SEEDS). [design] */
export const SPARK_SURE_SEEDS = 1;
/**
 * The first session with Sparks. Session 1 teaches seeds, creatures and Esencia; a Spark on top of
 * them was one card too many (CLARIDAD §3.3, F-08). [owner: "intuitive for all ages"]
 */
export const SPARK_FROM_SESSION = 4;

// ───────────────────────────── Objectives (sessions) ───────────────

/**
 * The balance.ts OBJECTIVES chain keeps teaching in the sessions cycle, with these steps re-aimed
 * at the tree (Calibrador → Mundo 2, Sembrador → Más tiempo) and one session's Esencia instead of
 * 100 000 Esencia of one Era. Each finished step is an Encargo for the session (+5 s, +2 Datos). [owner;
 * ciclo §3]
 */
export const SESSION_OBJECTIVES: Readonly<Record<string, { metric?: string; target?: number }>> = {
  calib: { metric: 'upgrade:worldCold' },
  seeder: { metric: 'upgrade:clock' },
  // Esencia of one session, like the Encargo the player sees (CLARIDAD J-40, CICLO §6).
  era100k: { metric: 'sessionEssence', target: 2000 },
};
/**
 * In a session an objective pays this many seconds of current Esencia/s (at least the minimum),
 * not the classic fixed amounts (a fixed 3 000 would be ten sessions of Esencia at the start and
 * nothing later). Proportional, like the Spark gift. [design; coordinator: "30 s de tu Esencia";
 * bot: at 20 s the objectives finished in the Tree poured a quarter of a session into the next
 * wallet, and the session after it looked poorer; RITMO: 10 → 3 s, in a 45 s run 10 s per objective
 * was half the run and the run after the tutorial chain earned less]
 */
export const SESSION_OBJECTIVE_SECONDS = 3;
/**
 * Achievements whose classic goal is gone (Calibrador, regímenes, Genoma) aim at worlds and the
 * tree in the sessions cycle (CLARIDAD J-22, J-23, J-48). `worldsVisited` = worlds a session was
 * played in; `fullWorld` = worlds whose every species is in the Bestiary. [ciclo §15]
 */
export const SESSION_ACHIEVEMENTS: Readonly<Record<string, { metric: string; target: number }>> = {
  tinkerer: { metric: 'worldsVisited', target: 3 },
  regime: { metric: 'fullWorld', target: 1 },
  heritage: { metric: 'genomeNodes', target: 10 },
};
/** …at least this much. [design; RITMO: 10 → 5, a 15–45 s run earns 150–1 000] */
export const SESSION_OBJECTIVE_MIN = 5;

// ───────────────────────────── Worlds ──────────────────────────────

/**
 * Every world after the first: all Esencia ×(1 + this·(n − 1)) while playing there (Mundo 2 ×1,1 …
 * Mundo 7 ×1,6, × the Gigantes' own ×2). Opening a world must be a pure gain (owner: "never punish
 * growth"); measured yields of the later worlds are within 10 % of each other, and the first session
 * there also waits for its new species to be registered. [owner; bot]
 */
export const WORLD_ESSENCE_STEP = 0.1;
/**
 * First-level price of a World node when it is not its ring's (TREE_RING_START), by world id. QA-3 N10/N11: World 4
 * cost a ring-3 200 Datos while a child earned 3–20 a session and the collection sat at 3/7 for six sessions; in the
 * bot the kid bought it at session 14 and the idle player at 18, the longest wait for a species 9 and 7 sessions
 * (scripts/goal-ladder.ts). The next World is the next species (one per world): it is priced at about two or three
 * sessions of a slow player's Datos when its ring opens, World 5 at twice that. Ring 4–5 Worlds keep their ring's
 * price (the late nights earn thousands). Bot before/after: docs/RITMO.md §11. [QA-3; bot]
 */
export const WORLD_NODE_START: Readonly<Partial<Record<string, number>>> = { shields: 60, helix: 120 };

// ───────────────────────────── Datos (permanent currency) ──────────

/**
 * Esencia → Datos: one Dato per this much Esencia earned in the session (spent or not). Linear on
 * purpose, so the summary shows it as one division a child can follow ("1.250 ÷ 250 = 5").
 * [plan: ÷100; bot: today's in-session economy earns ~3× the plan's Esencia per session, and with
 * ÷100 the tree is bought by session 13 and the sessions stall; ÷250 lands on the plan's pacing;
 * ESPECIES (7 species, Ø128 dish of 3, time-lapse ×1,5): ÷30 → ÷25, so a run with few discoveries
 * still buys two nodes — bot before/after in docs/ESPECIES.md §5]
 */
export const DATOS_ESSENCE_DIV = 25;
/**
 * Datos for every species registered for the FIRST TIME EVER during the session. [plan: 5; ESPECIES:
 * 10 — one species per World, so each discovery is rarer and worth more; bot]
 */
export const DATOS_PER_NEW_SPECIES = 10;
/**
 * Datos for every variant (a look-alike form of a Bestiary species, docs/ESPECIES.md) seen for the
 * first time ever: a small "variante" note, never a new species. [design; bot]
 */
export const DATOS_PER_VARIANT = 2;
/**
 * Share of a world's random seeds that are one of its variants, once its species is known: enough to
 * meet each variant in a few sessions, few enough that the dish still shows the world's species. [design]
 */
export const VARIANT_SPORE_CHANCE = 0.12;
/** Datos for every behaviour seen for the first time ever. [plan] */
export const DATOS_PER_NEW_BEHAVIOR = 3;
/** Datos for every Encargo completed during the session. [ciclo §3] */
export const DATOS_PER_ENCARGO = 2;
/** A session never pays less than this ("¡Aprendiste algo igual!"). [plan: "Mínimo 3 Datos por sesión"] */
export const DATOS_MIN = 3;
/** Each night after the first adds this to the Esencia part of the conversion. Shown in the summary equation. [plan: "+10 % de Datos por noche"] */
export const DATOS_NIGHT_BONUS = 0.1;
/** Records beaten in a session pay this many Datos each (most Esencia, most creatures…). [design; ESPECIES bot: 1 → 2, session 2 had one buy] */
export const DATOS_PER_RECORD = 2;

// ───────────────────────────── Research tree prices ────────────────

/**
 * Price of the first level of a node by its ring. [plan: 3 · 10 · 100 · 2 000 · 20 000; owner, 2nd
 * play-test: "≥ 2 buys after every session, 3–5 early" — bot: ring 1 at 2 so the 12–25 Datos of
 * sessions 1–4 buy three to five levels (at 3, sessions 2–4 stalled at two buys and the same
 * Esencia); ring 5 at 6 000 so the last nights (20–40 K Datos per
 * session) still buy two or more levels, Vida eterna included; ADR-030 experiment B3 (docs/RITMO.md §9): ring 3
 * at 400 / 250 / 200 all hold the HARD rule and end the story at 1,9–2,0 h; 200, the cheapest, brings the first
 * ring-3 buy a session sooner (planner 7 → 6 sessions after Night 2, kid 13 → 11) and halves the idle
 * player's night-4 plateau]
 */
export const TREE_RING_START: Record<number, number> = { 1: 2, 2: 15, 3: 200, 4: 12000, 5: 80000 };
/** Level-to-level price factor. [plan] */
export const TREE_GROWTH = 2;
/** Price factor of nodes with many levels (≥ TREE_LONG_LEVELS). [plan] */
export const TREE_GROWTH_LONG = 1.5;
/** Nodes with at least this many levels use TREE_GROWTH_LONG. [plan] */
export const TREE_LONG_LEVELS = 5;
/** Price factor of "Placa más grande" and "Incubadora". [plan] */
export const TREE_GROWTH_STEEP = 3;
/** The night a ring opens (rings beyond the current night show as "?" with a moon). [plan] */
export const TREE_RING_NIGHT: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 };

// ───────────────────────────── Nights (story eras) ─────────────────

/**
 * Price of the next night: NIGHT_START · NIGHT_GROWTH^(night − 1). FREE (0): the night is paced by
 * sessions and species only, so a child who spends every Dato at once still moves the story on. [plan]
 */
export const NIGHT_START = 0;
export const NIGHT_GROWTH = 1;
/** Highest night the centre node can reach (story Act III ends on night 7). [plan] */
export const NIGHT_MAX = 9;
/**
 * Never stuck: a player who finds few species still gets the next night after this many more
 * sessions ("8 sesiones y 4 especies — o 12 sesiones"). [owner: anti-frustration; bot: kid policy]
 */
export const NIGHT_GATE_FALLBACK = 4;
/**
 * Gates of the next night, by current night (index = night − 1): sessions finished and species in
 * the Bestiary (one species per World since docs/ESPECIES.md: 7 in all). Datos alone cannot rush the story. [plan: night 2 at S5, 3 at S9, 4 at S14; owner,
 * 2nd play-test: "relatively short" — with 2:00–5:00 sessions the story's last question (night 7
 * ready) lands at session 24 ≈ 2 h; bot]
 */
export const NIGHT_GATES: { sessions: number; species: number }[] = [
  { sessions: 4, species: 1 },
  { sessions: 8, species: 2 },
  { sessions: 13, species: 3 },
  { sessions: 20, species: 4 },
  { sessions: 29, species: 5 },
  { sessions: 44, species: 6 },
  { sessions: 52, species: 7 },
  { sessions: 60, species: 7 },
];

// ───────────────────────────── ⏱ Reloj ─────────────────────────────

/**
 * The Reloj route (docs/RITMO.md §3.2): 0:15 → 2:30 in 15 levels, each a few seconds, so the clock
 * grows with almost every visit to the tree. [owner, 3rd request: "15 s y cada vez ir aumentando";
 * was 2:00 → 5:00; bot: 4 levels of Más tiempo left runs 2–6 flat at 0:35 and the "+5 s" of luck
 * (species, Encargos) decided whether a run beat the one before]
 *   Más tiempo     ring 1 · 6 levels × +5 s   0:15 → 0:45
 *   Reloj grande   ring 2 · 3 levels × +10 s  → 1:15
 *   Reloj de arena ring 3 · 3 levels × +15 s  → 2:00
 *   Reloj eterno   ring 4 · 3 levels × +10 s  → 2:30
 */
export const TIME_CLOCK = 5;
export const TIME_CLOCK_LEVELS = 6;
/** Más tiempo's price factor: ×1,5 (2 · 3 · 5 · 7 · 10 · 15), the long-node rule. [bot] */
export const TIME_CLOCK_GROWTH = 1.5;
export const TIME_CLOCK2 = 10;
export const TIME_CLOCK2_LEVELS = 3;
export const TIME_CLOCK3 = 15;
export const TIME_CLOCK3_LEVELS = 3;
export const TIME_CLOCK4 = 10;
export const TIME_CLOCK4_LEVELS = 3;
/** Nevera: best creatures (one per species) planted alive at the start of the next session, per level, on top of STARTER_CREATURES. [plan] */
export const FRIDGE_PER_LEVEL = 1;
/** Sprint final: production ×(1 + this·level) in the last SPRINT_SECONDS. [plan: ×1,5 → ×2 → ×2,5] */
export const SPRINT_PER_LEVEL = 0.5;
/** Encargos con prisa: extra seconds per Encargo, per level (+3 → +6 → +9 s). [plan: +5; RITMO: shorter runs] */
export const TIME_ENCARGO_BONUS = 3;

// ───────────────────────────── 💧 Gotero ───────────────────────────

/**
 * Gotero (3 levels) → template bias / noise of a random seed by tree level (index = level). Retuned
 * so the MEASURED survival lands on the plan's ≈25/35/45/60 % (scripts/world-check.ts --seeds, Clásico
 * world; the real numbers are SEED_SUCCESS below). [plan; measured]
 */
export const DROPPER_TREE_BIAS = [0.815, 0.83, 0.85, 0.87];
export const DROPPER_TREE_NOISE = [0.35, 0.33, 0.3, 0.25];
/** Estabilizador (5 levels): bias added and noise removed per level. [plan: "+6 % per level"; measured] */
export const STABILIZER_TREE_BIAS = 0.01;
export const STABILIZER_TREE_NOISE = 0.012;
/** Gotero maestro: every seed is the pure template with this little noise (correction 1: never zero). [plan: 100 %] */
export const DROPPER_MASTER_NOISE = 0.08;
/**
 * Worlds whose creatures are too thin for the Clásico seed (docs/CICLO.md §4.5, «Frío»). Measured with
 * `scripts/world-check.ts --seeds --world=cold` (CPU, 64² torus, 500 steps, 20 seeds per species and
 * cell): with the Clásico seed Frío takes 3 % (Orbium ignis 0 %, Synorbium solidus 5 %, Orbium
 * phantasma 5 %; even a pure template at a free angle lives 5–65 %: the bilinear turn blurs its thin rim).
 * There a seed turns by whole quarter turns (an exact copy of the template) and gets this much more
 * template (`bias`, added) and less noise (`noise`, removed): Gotero 0 → 27 %, Gotero III → 57 %, the
 * pure template 100 %, about the Clásico table. [measured]
 */
export const WORLD_SEED_HELP: Readonly<Record<string, { bias: number; noise: number }>> = {};
/**
 * Measured share of random seeds that become a creature, by Gotero level (rows) and Estabilizador
 * level (columns), Clásico world. The UI prints these, nothing else. 24 cells × 100 seeds plus 13
 * bias/noise sweeps (~3 000 CPU seeds, scripts/world-check.ts --seeds), smoothed with one logistic
 * fit on bias and noise so that every level reads higher than the one before (single cells are
 * ±5 %). [measured]
 */
export const SEED_SUCCESS: number[][] = [
  [0.24, 0.29, 0.35, 0.41, 0.48, 0.54],
  [0.32, 0.38, 0.44, 0.51, 0.57, 0.63],
  [0.45, 0.51, 0.58, 0.64, 0.7, 0.75],
  [0.59, 0.65, 0.71, 0.76, 0.8, 0.84],
];
/** Esencia de bolsillo: Esencia added at the start by level (index = level). [plan: +30 → +90 → +270 → +800] */
export const START_ESSENCE_BY_LEVEL = [0, 30, 90, 270, 800];
/** Esporas de regalo: free seeds per level. [plan: +2 → +4 → +6] */
export const FREE_SEEDS_PER_LEVEL = 2;
/** Gota grande: radius ×1,5 = area and price ×2,25 (balance SEED_BIG_RADIUS). [plan] */
export const BIG_SEED_AREA = 2.25;
/** Sembrador automático: interval at level 1 (s) and ×this per extra level (6 levels: 8 s → 2,6 s). [plan: 20 s; RITMO: runs of 0:35–1:50 when it opens] */
export const AUTOSEED_TREE_INTERVAL = 8;
export const AUTOSEED_TREE_DECAY = 0.8;
/** Gotas baratas: seed price ×this per level (−15 % → −28 % → −39 %). [plan] */
export const CHEAP_SEEDS_FACTOR = 0.85;

// ───────────────────────────── 🧫 Placa ────────────────────────────

/**
 * Placa más grande: levels (Ø128 base → Ø160 → Ø192 = DISH_DIAMETERS[0..2]). The base was Ø96: on a
 * phone its creatures looked huge (owner, v0.014), so the ladder starts one size up. [plan; owner]
 */
export const DISH_TREE_LEVELS = 2;
/** Placa gigante: dish index it sets (DISH_DIAMETERS[3] = Ø224). [plan] */
export const DISH_XL_LEVEL = 3;
/** Más sitio: cheap creature slots per level (on top of balance DISH_FREE_SLOTS). [plan] */
export const SLOTS_PER_LEVEL = 1;
/**
 * Incubadora: while seeds are forming the dish runs this many times faster on top of SESSION_SIM_PACE
 * (90 → 105 → 120 steps/s = SIM_PACE_MAX): born in 4,4 s → 3,8 s → 3,3 s. [plan: ×2 → ×3 at 30 steps/s;
 * RITMO: the time-lapse already gives ×3, the cap keeps 30 fps on phones]
 */
export const MATURE_SPEED_BY_LEVEL = [1, 7 / 6, 4 / 3];
/** Ecosistema: +this production per species in the Bestiary, per level (was: alive at once; one species per World now). [plan: +3 % → +6 %] */
export const ECOSYSTEM_PER_SPECIES = 0.03;

// ───────────────────────────── 🌱 Vida ─────────────────────────────

/** Cultivo: production ×this per level (5 levels: ×1,15 → ×2,01). [plan] */
export const CULTURE_TREE_MULT = 1.15;
/** Nutriente: production +this per level (measured complexity). [plan: +8 % → +24 %] */
export const NUTRIENT_TREE_BONUS = 0.08;
/** Superalimento: production ×this per level (×1,25 → ×1,6 → ×1,95). [plan] */
export const CULTURE2_MULT = 1.25;
/** Nadadoras / Tranquilas / Familias: +this production per level for their behaviour family. [plan: +15 % → +45 %] */
export const AFFINITY_TREE_BONUS = 0.15;
/** Simbiosis: two different species touching both produce ×this. [plan] */
export const SYMBIOSIS_TREE_MULT = 1.5;
/** Vida abundante: all production ×this. [plan] */
export const ABUNDANCE_MULT = 1.5;
/** Vida eterna: production ×this per level, no end (the Datos sink of the last nights). [plan] */
export const ETERNAL_LIFE_MULT = 1.1;
/**
 * Vida eterna: levels offered (practically endless; the UI prints ∞ from ENDLESS_LEVELS = 99). [plan; bot B2c:
 * with Nutrientes priced once per run (ADR-030) the planner reached all 99 levels at session 37, bought
 * nothing more and the last nights dipped −6/−7 %; 199 kept the sink endless to the story's end. ADR-031 bot
 * (docs/RITMO.md §10): the tapper buys ~18 levels a session and completed all 199 at session 23, the greedy at 29,
 * then 20 sessions with nothing to buy and a flat, dipping curve; 999 keeps it endless for every policy]
 */
export const ETERNAL_LIFE_MAX = 999;
/**
 * Vida eterna: price factor per level = its effect (each level costs 10 % more and gives 10 % more),
 * so the last nights keep growing a steady ~15–20 % per session instead of stalling. [plan: ×1,5; bot:
 * with ×1,5 the sessions after the tree plateau and the HARD "never less than before" rule fails]
 */
export const ETERNAL_LIFE_GROWTH = 1.1;
/**
 * Vida eterna's first price (its own, not ring 5's): with price and effect both ×1,1 per level, the
 * Datos of a session over this price fixes how many levels a session buys, i.e. the growth of the
 * last nights. At 10 000 the first levels come in night 5 and the last nights buy 3–5 a session
 * (×1,3–1,6); at 25 000 nights 5–6 stalled for want of anything to buy; at ring 5's 6 000 a session
 * bought 12 (×3 per session, numbers running away). [bot]
 */
export const ETERNAL_LIFE_START = 50000;

// ───────────────────────────── 🔬 Descubrir ───────────────────────

/** Cuaderno de campo: extra Datos per first-ever species, per level (5 → 7 → 9 → 11). [plan] */
export const NOTEBOOK_DATOS = 2;
/**
 * Catalogación (Coleccionista): +this production per level, for the whole dish (the Bestiary pays).
 * [plan: +10 % → +50 %; bot: as a per-species bonus the creatures of a world's new species, not
 * registered yet, paid without it, and the first session in a new world earned less]
 */
export const CATALOG_TREE_BONUS = 0.1;
/** Archivo: seconds between free copies, by level (index = level). [plan: 45 s → 20 s; RITMO: shorter runs] */
export const ARCHIVE_TREE_INTERVAL = [Infinity, 15, 8];
/** Copiadora: a copy costs this many normal seeds of Esencia (the template is pure: it always takes). [design] */
export const PRINT_SEEDS_PRICE = 4;
/** Premio al descubridor: extra Datos per first-ever behaviour, per level (3 → 5 → 7). [plan] */
export const DISCO_BONUS_DATOS = 2;
/** Gran enciclopedia: all Datos of a session ×(1 + this·level) (+25 % → +75 %). [plan] */
export const ENCYCLOPEDIA_BONUS = 0.25;

// ───────────────────────────── ✨ Destello ─────────────────────────

/**
 * Destello frecuente: spawn interval ×this per level (40–45 s → 25–28 s), and since ADR-030 the first Spark of a
 * run too (6–12 s → 4–7 s), so a run of 15–45 s feels it (QA-CLARIDAD #13). [plan: ×0,8; bot B2]
 */
export const GOLDEN_INTERVAL_FACTOR = 0.85;
/** Destello lento: extra life (s) per level (8 → 11 → 14 s on the dish). [plan: +4; RITMO: SESSION_GOLDEN_LIFE 8 s] */
export const GOLDEN_LIFE_BONUS = 3;
/**
 * Destello del tiempo: seconds added to the clock per Spark caught, per level (+2 → +4 s). [plan: +5;
 * bot: with Sparks every ~20 s and +10 s each, a 2:30 run played 4:30 — every Spark bought the next one]
 */
export const TIME_PER_GOLDEN = 2;
/** Primer destello: the first Spark of every session arrives in this window (s). [plan: 10–20 s; RITMO: SESSION_GOLDEN_FIRST_DELAY is 6–12 s now] */
export const GOLDEN_FIRST_FAST: [number, number] = [2, 4];
/** Regalos mejores: gift ×(1 + this·level) (10 s → 12 → 14 → 16 s of Esencia). [plan: +40 %; bot: see SESSION_GOLDEN_INTERVAL] */
export const GOLDEN_GIFT_BONUS = 0.2;
/** Destello sabio: Datos per Spark caught, per level (+1 → +2). [plan] */
export const GOLDEN_DATOS = 1;
/** Mutágeno potente: guaranteed seeds every Spark leaves (SPARK_SURE_SEEDS before). [plan, sessions] */
export const MUTAGEN_TREE_SEEDS = 3;

/** Offline: "experimentos nocturnos" are not in this version (sessions only run while playing). [ciclo §7] */
export const OFFLINE_DATOS = 0;
