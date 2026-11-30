import { describe, expect, it } from 'vitest';
import * as C from './cycleBalance';
import {
  BRANCHES,
  TREE_BANDS,
  TREE_BY_ID,
  TREE_EDGES,
  TREE_GATES,
  TREE_LAYOUT,
  TREE_NODES,
  affordableNodes,
  baseEffects,
  birthSeconds,
  beforeAfter,
  branchAngle,
  buyNode,
  canBuy,
  costRows,
  effectLine,
  nextGoal,
  nightInfo,
  nodeCost,
  nodeTotalCost,
  niceRound,
  nightGateLines,
  nightNotYetText,
  possibleSpecies,
  priceRule,
  routeNodes,
  seedConfig,
  seedSuccess,
  sessionsToAfford,
  setDishLevelLimit,
  treeEffects,
  treeStates,
  type TreeCtx,
} from './tree';
import { BRANCH_TEXT, NODE_TEXT } from './treeText';
import { TOTAL_WORLD_SPECIES, WORLDS } from './worlds';

const ctx = (levels: Record<string, number> = {}, datos = 0, sessions = 0, species = 0): TreeCtx => ({ levels, datos, sessions, species });

/** Own every step before `id` on its route (and `id` itself at level 1). */
function ownPath(id: string, into: Record<string, number> = {}): Record<string, number> {
  const def = TREE_BY_ID[id];
  for (const r of def.requires) if (r !== 'lab') ownPath(r, into);
  into[id] = Math.max(into[id] ?? 0, 1);
  return into;
}

/**
 * The published route plan (owner page "Rutas de mejora de Bioluma"): name, ring, levels, factor.
 * Reloj follows docs/RITMO.md §3.2 (15 s runs that grow to 2:30): more, smaller clock levels.
 */
const PLAN: Record<string, [string, number, number, number][]> = {
  time: [['clock', 1, 6, 1.5], ['clock2', 2, 3, 2], ['fridge', 2, 3, 2], ['sprint', 3, 3, 2], ['encTime', 3, 2, 2], ['clock3', 3, 3, 2], ['clock4', 4, 3, 2]],
  dropper: [['dropper', 1, 3, 2], ['startEssence', 2, 4, 2], ['freeSeeds', 3, 3, 2], ['stabilizer', 3, 5, 1.5], ['bigSeed', 3, 1, 2], ['autoSeeder', 3, 6, 1.5], ['cheapSeeds', 4, 3, 2], ['dropperMax', 5, 1, 2]],
  dish: [['dish', 1, 2, 3], ['slots', 2, 3, 2], ['crowdCost', 3, 2, 2], ['nursery', 3, 1, 2], ['incubator', 3, 2, 3], ['dishXL', 4, 1, 2], ['ecosystem', 4, 2, 2]],
  life: [['culture', 1, 5, 1.5], ['nutrient', 2, 3, 2], ['culture2', 3, 3, 2], ['swimAffinity', 3, 3, 2], ['stillAffinity', 3, 3, 2], ['colonyAffinity', 4, 3, 2], ['symbiosis', 4, 1, 2], ['abundance', 4, 1, 2], ['eternalLife', 5, C.ETERNAL_LIFE_MAX, 1.1]],
  discovery: [['notebook', 1, 3, 2], ['print', 2, 1, 2], ['cataloguing', 3, 5, 1.5], ['archive', 3, 2, 2], ['microscope', 3, 2, 2], ['discoBonus', 4, 2, 2], ['rareSpores', 4, 1, 2], ['mutations', 4, 1, 2], ['encyclopedia', 5, 3, 2]],
  // Plan rings and node count; the world order follows the measured yield (docs/CICLO.md §4.3).
  worlds: [['worldCold', 1, 1, 2], ['worldGyro', 2, 1, 2], ['worldShields', 3, 1, 2], ['worldHelix', 3, 1, 2], ['worldLegs', 4, 1, 2], ['worldGiants', 5, 1, 2]],
  // ✦ Pulso (ADR-031): the Destello's 7 nodes with Pulso, Racha larga and Chispazo seguido woven in by ring.
  spark: [['pulse', 1, 3, 2], ['spark', 1, 3, 2], ['streakLong', 2, 2, 2], ['sparkLife', 2, 2, 2], ['sparkTime', 2, 2, 2], ['chispazoOften', 3, 2, 2], ['sparkFirst', 3, 1, 2], ['sparkGift', 3, 3, 2], ['sparkDatos', 3, 2, 2], ['sparkMutagen', 4, 1, 2]],
  // ↓ Recoger (ADR-030, docs/CLARIDAD2.md §2.2.4): the pipettes.
  collect: [['pipette', 1, 3, 2], ['pipetteFast', 2, 3, 2], ['dropBig', 2, 3, 2], ['pipetteMore', 3, 5, 1.5], ['pipetteMagnet', 3, 2, 2], ['pipetteMaster', 4, 1, 2]],
};

describe('research tree data: 8 straight routes', () => {
  it('matches the published plan node for node (order, ring, levels, price factor)', () => {
    // ↓ Recoger closes the star in the free direction (docs/CLARIDAD2.md §2.2.4): straight down.
    expect(BRANCHES).toEqual(['time', 'dropper', 'dish', 'life', 'collect', 'discovery', 'worlds', 'spark']);
    expect(branchAngle('collect')).toBe(90);
    expect(TREE_NODES.filter((n) => n.id !== 'lab')).toHaveLength(62);
    for (const b of BRANCHES) {
      const got = routeNodes(b).map((n) => [n.id, n.ring, n.maxLevel, n.growth]);
      expect(got, b).toEqual(PLAN[b]);
    }
    expect(TREE_NODES.length).toBe(1 + Object.values(PLAN).reduce((a, r) => a + r.length, 0));
    expect(new Set(TREE_NODES.map((n) => n.id)).size).toBe(TREE_NODES.length);
  });

  it('every node needs only the step before it on its route (the first needs the centre)', () => {
    for (const b of BRANCHES) {
      const r = routeNodes(b);
      r.forEach((n, i) => {
        expect(n.requires, n.id).toEqual([i === 0 ? 'lab' : r[i - 1].id]);
        expect(n.step).toBe(i + 1);
        if (i > 0) expect(n.ring, n.id).toBeGreaterThanOrEqual(r[i - 1].ring);
      });
    }
    expect(TREE_EDGES.length).toBe(TREE_NODES.length - 1);
  });

  it('every node has kid-simple text in both languages and an icon', () => {
    for (const n of TREE_NODES) {
      const tx = NODE_TEXT[n.id];
      expect(tx, n.id).toBeDefined();
      for (const k of ['es', 'en'] as const) {
        expect(tx.name[k].length).toBeGreaterThan(0);
        expect(tx.name[k].replace(/\s·\s/, ' ').split(/\s+/).length, `${n.id} name`).toBeLessThanOrEqual(4);
        expect(tx.desc[k].split(/\s+/).length, `${n.id} desc ${k}`).toBeLessThanOrEqual(12);
        expect(tx.desc[k], n.id).not.toMatch(/μ|σ|kernel|Calibr/i);
      }
      expect(n.icon.length).toBeGreaterThan(0);
    }
    for (const b of [...BRANCHES, 'core' as const]) expect(BRANCH_TEXT[b].name.es.length).toBeGreaterThan(0);
  });
});

describe('always more: "antes → después"', () => {
  it('every level of every node makes its number strictly better, alone or on a full tree', () => {
    const full: Record<string, number> = {};
    for (const n of TREE_NODES) full[n.id] = Math.min(n.maxLevel, 4);
    for (const n of TREE_NODES) {
      if (n.id === 'lab') continue;
      const top = Math.min(n.maxLevel, 6);
      for (const base of [ownPath(n.id, {}), { ...full }]) {
        for (let l = 0; l < top; l++) {
          const levels = { ...base, [n.id]: l };
          const ba = beforeAfter(levels, n.id);
          if (n.supersededBy && levels[n.supersededBy]) {
            // Gotero maestro / Placa gigante already do its whole job: complete, never a dead buy.
            expect(ba.after).toBeNull();
            expect(treeStates(ctx({ ...levels, [n.id]: Math.max(1, l) }, 1e9, 99, 99)).get(n.id)!.block).toBe('maxed');
            continue;
          }
          expect(ba.after, `${n.id}@${l}`).not.toBeNull();
          expect(ba.better, `${n.id}@${l}: ${ba.before.es} → ${ba.after?.es}`).toBe(true);
          expect(ba.after!.es, `${n.id}@${l}`).not.toBe(ba.before.es);
        }
      }
    }
  });

  it('every Recoger level shows a better number, in words a child reads', () => {
    expect(beforeAfter({}, 'pipette')).toMatchObject({ before: { es: 'Recoges tú' }, after: { es: '1 pipeta', en: '1 pipette' }, better: true });
    expect(beforeAfter({ pipette: 1 }, 'pipetteFast')).toMatchObject({ before: { es: 'Una gota cada 2,5 s' }, after: { es: 'Una gota cada 2 s', en: 'One drop every 2 s' } });
    expect(beforeAfter(ownPath('pipetteFast'), 'dropBig')).toMatchObject({ before: { es: 'La gota guarda 4 s de luz' }, after: { es: 'La gota guarda 6 s de luz' } });
    expect(beforeAfter({ ...ownPath('dropBig'), pipette: 3 }, 'pipetteMore')).toMatchObject({ before: { es: '3 pipetas' }, after: { es: '4 pipetas' } });
    expect(beforeAfter(ownPath('pipetteMore'), 'pipetteMagnet')).toMatchObject({ before: { es: 'Una gota por viaje' }, after: { es: 'Y las gotas a 1 criatura de distancia' } });
    expect(beforeAfter({ ...ownPath('pipetteMagnet'), pipetteFast: 3 }, 'pipetteMaster')).toMatchObject({ before: { es: 'Las pipetas tardan 1,3 s' }, after: { es: 'La luz llega sola, al momento' } });
    const fx = treeEffects({ pipette: 3, pipetteMore: 5, pipetteFast: 3, dropBig: 3, pipetteMagnet: 2, pipetteMaster: 1 });
    expect(fx).toMatchObject({ pipettes: 8, pipetteCycle: C.PIPETTE_CYCLE_S[3], dropCapSeconds: 10, magnetR: 4, pipetteInstant: true });
    expect([0, 1, 2].map((l) => nodeCost('pipette', l))).toEqual([2, 4, 8]);
    expect([0, 1, 2, 3, 4].map((l) => nodeCost('pipetteMore', l))).toEqual([0, 1, 2, 3, 4].map((l) => niceRound(C.TREE_RING_START[3] * 1.5 ** l)));
    expect(nodeCost('pipetteMaster', 0)).toBe(12000);
  });

  it('reads like the plan', () => {
    expect(beforeAfter({}, 'clock')).toMatchObject({ before: { es: 'Sesión 0:15' }, after: { es: 'Sesión 0:20' } });
    expect(beforeAfter({ clock: 6, clock2: 1 }, 'clock2').after!.es).toBe('Sesión 1:05');
    expect(beforeAfter({ culture: 1 }, 'culture')).toMatchObject({ before: { es: 'Luz ×1,15' }, after: { es: 'Luz ×1,32', en: 'Glow ×1.32' } });
    expect(beforeAfter({}, 'dish')).toMatchObject({ before: { es: `Sitio para ${C.DISH_CAPACITY[0]} criaturas` }, after: { es: `Sitio para ${C.DISH_CAPACITY[1]} criaturas`, en: `Room for ${C.DISH_CAPACITY[1]} creatures` } });
    expect(beforeAfter({}, 'slots')).toMatchObject({ before: { es: `Sitio para ${C.DISH_CAPACITY[0]} criaturas` }, after: { es: `Sitio para ${C.DISH_CAPACITY[0] + 1} criaturas` } });
    expect(beforeAfter({}, 'sparkGift')).toMatchObject({ before: { es: 'Regalo: 10 s de luz' }, after: { es: 'Regalo: 12 s de luz' } });
    expect(beforeAfter({}, 'sprint').after!.es).toBe('Al final: luz ×1,5');
    expect(beforeAfter({}, 'incubator')).toMatchObject({ before: { es: 'Nacen en 8,9 s' }, after: { es: 'Nacen en 7,6 s', en: 'Hatch in 7.6 s' }, better: true });
    expect(beforeAfter({}, 'fridge')).toMatchObject({ before: { es: '1 criatura viva al empezar' }, after: { es: '2 criaturas vivas al empezar' } });
    expect(beforeAfter({}, 'cheapSeeds')).toMatchObject({ before: { es: 'Precio normal' }, after: { es: 'Semillas −15 %' } });
    expect(beforeAfter({}, 'autoSeeder')).toMatchObject({ before: { es: 'Nunca' }, after: { es: 'Cada 8 s' } });
    // ADR-030: Destello frecuente is felt in every run, through the first Spark (6–12 s × 0,85).
    expect(beforeAfter({}, 'spark')).toMatchObject({ before: { es: 'El primero llega a los 6–12 s' }, after: { es: 'El primero llega a los 5–10 s' } });
    expect(beforeAfter({}, 'worldCold')).toMatchObject({ before: { es: '1 especie para encontrar' }, after: { es: '2 especies para encontrar' } });
    expect(beforeAfter({ clock: C.TIME_CLOCK_LEVELS }, 'clock').after).toBeNull();
  });

  it('describes a level as one line, "now → next"', () => {
    expect(effectLine('clock', 0)).toEqual({ es: 'Sesión 0:15 → Sesión 0:20', en: 'Session 0:15 → Session 0:20' });
    expect(effectLine('clock', C.TIME_CLOCK_LEVELS).es).toBe('Sesión 0:45');
  });

  it('the next three levels and their prices feed the bar chart', () => {
    const rows = costRows('clock', 1);
    expect(rows.map((r) => r.level)).toEqual([2, 3, 4]);
    expect(rows.map((r) => r.cost)).toEqual([3, 5, 7]);
    expect(rows.map((r) => r.value.es)).toEqual(['Sesión 0:25', 'Sesión 0:30', 'Sesión 0:35']);
    expect(costRows('clock', C.TIME_CLOCK_LEVELS)).toEqual([]);
  });
});

describe('prices: one rule, nothing hidden', () => {
  it('friendly rounding', () => {
    expect(niceRound(3)).toBe(3);
    expect(niceRound(22.5)).toBe(23);
    expect(niceRound(506)).toBe(510);
    expect(niceRound(1234)).toBe(1200);
  });

  it('is ring start × factor^level', () => {
    for (const n of TREE_NODES) {
      if (n.id === 'lab') continue;
      const r = priceRule(n.id);
      // Worlds 4–5 have their own first price (QA-3 N10: the next species within 2–3 sessions), the rest their ring's.
      const world = WORLDS.find((w) => w.node === n.id)?.id;
      const own = world ? C.WORLD_NODE_START[world] : undefined;
      expect(r.start, n.id).toBe(n.id === 'eternalLife' ? C.ETERNAL_LIFE_START : (own ?? C.TREE_RING_START[n.ring]));
      for (let l = 0; l < Math.min(n.maxLevel, 8); l++) expect(nodeCost(n.id, l), `${n.id}@${l}`).toBe(niceRound(r.start * r.growth ** l));
    }
    expect(nodeCost('clock', 0)).toBe(C.TREE_RING_START[1]);
    expect(nodeCost('clock', 2)).toBe(niceRound(C.TREE_RING_START[1] * C.TIME_CLOCK_GROWTH ** 2));
    expect(nodeCost('clock', C.TIME_CLOCK_LEVELS)).toBe(Infinity);
    expect(nodeCost('clock2', 2)).toBe(4 * C.TREE_RING_START[2]);
    expect(nodeCost('dish', 1)).toBe(3 * C.TREE_RING_START[1]);
    expect(nodeCost('dish', 2)).toBe(Infinity); // Ø128 → Ø160 → Ø192, then Placa gigante
    expect(nodeCost('stabilizer', 1)).toBe(niceRound(C.TREE_RING_START[3] * 1.5));
    // World 4 costs less than its ring, World 5 more than World 4 (one new species each).
    expect(nodeCost('worldShields', 0)).toBeLessThan(C.TREE_RING_START[3]);
    expect(nodeCost('worldHelix', 0)).toBeGreaterThan(nodeCost('worldShields', 0));
    expect(nodeCost('worldShields', 0)).toBeGreaterThan(nodeCost('worldGyro', 0));
  });

  it('every price climbs level after level and the same input gives the same price', () => {
    for (const n of TREE_NODES) {
      if (n.id === 'lab') continue; // nights are free (paced by sessions and species)
      let prev = 0;
      for (let l = 0; l < Math.min(n.maxLevel, 30); l++) {
        const c = nodeCost(n.id, l);
        expect(c, `${n.id}@${l}`).toBeGreaterThan(prev);
        expect(nodeCost(n.id, l)).toBe(c);
        prev = c;
      }
    }
  });

  it('estimates the sessions needed from the recent Datos per session', () => {
    expect(sessionsToAfford(0, [10])).toBe(0);
    expect(sessionsToAfford(25, [])).toBeNull();
    expect(sessionsToAfford(25, [10, 10, 10])).toBe(3);
    expect(sessionsToAfford(40, [1, 1, 1, 20, 20, 20])).toBe(2);
  });

  it('the first night is cheap: everything of rings 1–2 costs a few sessions of a beginner', () => {
    const night1 = TREE_NODES.filter((n) => n.id !== 'lab' && C.TREE_RING_NIGHT[n.ring] === 1).reduce((a, n) => a + nodeTotalCost(n.id), 0);
    // 886 on 7 routes; ↓ Recoger (ADR-030) adds its rings 1–2 (Pipeta, Pipetas rápidas, Gotas grandes: 224).
    expect(night1).toBeLessThan(1200);
  });
});

describe('reveal rules', () => {
  it('a new save sees the centre, the 8 first steps and "?" right behind them', () => {
    // (After the run before the first Spark: until then the Destello route is a "?" of its own, below.)
    const st = treeStates(ctx({}, 0, C.SPARK_FROM_SESSION - 1));
    expect(st.get('lab')!.status).toBe('owned');
    for (const b of BRANCHES) {
      const [a, b2, c] = routeNodes(b);
      expect(st.get(a.id)!.status, a.id).toBe('available');
      expect(st.get(b2.id)!.status, b2.id).toBe('mystery');
      expect(st.get(c.id)!.status, c.id).toBe('hidden');
    }
  });

  it('buying a step reveals the next one and the "?" after it', () => {
    const r = buyNode(ctx({}, 10), 'clock');
    expect(r.ok).toBe(true);
    expect(r.levels.clock).toBe(1);
    expect(r.datos).toBe(10 - C.TREE_RING_START[1]);
    expect(r.revealed).toEqual(expect.arrayContaining(['clock2', 'fridge']));
    const st = treeStates(ctx(r.levels, r.datos));
    expect(st.get('clock2')!.status).toBe('available');
    expect(st.get('fridge')!.status).toBe('mystery');
  });

  it('rings beyond the night show as "?" with the night that opens them', () => {
    const levels = ownPath('fridge');
    const st = treeStates(ctx(levels, 1000));
    expect(st.get('sprint')!.status).toBe('mystery');
    expect(st.get('sprint')!.nightNeeded).toBe(2);
    expect(canBuy(ctx(levels, 1000), 'sprint').block).toBe('night');
    levels.lab = 2;
    expect(treeStates(ctx(levels, 1000)).get('sprint')!.status).toBe('available');
  });

  it('never mutates the levels it is given; refuses with the reason', () => {
    const levels = Object.freeze({ lab: 1 }) as Record<string, number>;
    expect(buyNode(ctx(levels, 100), 'dish').ok).toBe(true);
    expect(levels).toEqual({ lab: 1 });
    expect(canBuy(ctx({ clock: C.TIME_CLOCK_LEVELS }, 1000), 'clock')).toEqual({ ok: false, block: 'maxed' });
    expect(canBuy(ctx({}, C.TREE_RING_START[1] - 1), 'clock')).toEqual({ ok: false, block: 'datos' });
    expect(canBuy(ctx({}, 1000), 'clock2')).toEqual({ ok: false, block: 'locked' });
    expect(canBuy(ctx({}, 100), 'nope').block).toBe('unknown');
  });

  it('counts what is affordable and the next goal', () => {
    expect(affordableNodes(ctx({}, 0))).toEqual([]);
    expect(affordableNodes(ctx({}, C.TREE_RING_START[1], C.SPARK_FROM_SESSION - 1)).sort()).toEqual(BRANCHES.map((b) => routeNodes(b)[0].id).sort());
    expect(affordableNodes(ctx({}, C.TREE_RING_START[1]))).not.toContain('spark');
    expect(nextGoal(ctx({}, 0))!.cost).toBe(C.TREE_RING_START[1]);
  });
});

describe('nights (the centre)', () => {
  it('free, gated by sessions and species, never stuck', () => {
    const gate = C.NIGHT_GATES[0];
    expect(nightInfo(ctx({}, 0, gate.sessions - 1, gate.species)).gateMet).toBe(false);
    expect(nightInfo(ctx({}, 0, gate.sessions, gate.species - 1)).gateMet).toBe(false);
    expect(nightInfo(ctx({}, 0, gate.sessions + C.NIGHT_GATE_FALLBACK, 0)).gateMet).toBe(true);
    const ok = ctx({}, 0, gate.sessions, gate.species);
    expect(nightInfo(ok)).toMatchObject({ night: 1, next: 2, cost: 0, gateMet: true, affordable: true });
    const r = buyNode(ok, 'lab');
    expect(r.ok).toBe(true);
    expect(r.levels.lab).toBe(2);
    expect(r.datos).toBe(0);
  });

  it('QA-CLARIDAD-2 C5: the «Aún no» button counts what its bars count («llevas 3 de 4» vs «faltan 5 sesiones»)', () => {
    const gate = C.NIGHT_GATES[0];
    // 3 of 4 sessions, no species yet: one more session AND one species, or the never-stuck fallback.
    const both = nightNotYetText(ctx({}, 0, gate.sessions - 1, 0))!.es;
    expect(both).toMatch(/1 sesión más/);
    expect(both).toMatch(/1 especie/);
    expect(both).toContain(`${gate.sessions + C.NIGHT_GATE_FALLBACK - (gate.sessions - 1)} sesiones más`);
    // The species is there: only the session is missing.
    expect(nightNotYetText(ctx({}, 0, gate.sessions - 1, gate.species))!.es).toBe('Aún no: falta 1 sesión');
    // The sessions are there: only the species (or the fallback).
    const sp = nightNotYetText(ctx({}, 0, gate.sessions, 0))!.es;
    expect(sp).toMatch(/^Aún no: falta 1 especie/);
    expect(sp).not.toMatch(/falta 1 sesión/);
    // Ready: no «Aún no».
    expect(nightNotYetText(ctx({}, 0, gate.sessions, gate.species))).toBeNull();
  });

  // Gremlin v0.028 #5: «Aún no: falta 1 especie (o juega 1 sesiones)»; after one session «(o juega 7 sesiones)» did not
  // say they were 7 more.
  it('the night fallback says «1 sesión más» in the singular and counts the sessions still to play', () => {
    const gate = C.NIGHT_GATES[0];
    const fallback = gate.sessions + C.NIGHT_GATE_FALLBACK;
    const last = nightNotYetText(ctx({}, 0, fallback - 1, 0))!;
    expect(last.es).toBe('Aún no: falta 1 especie (o juega 1 sesión más)');
    expect(last.en).toBe('Not yet: 1 species to go (or play 1 more session)');
    const early = nightNotYetText(ctx({}, 0, 1, 0))!;
    expect(early.es).toContain(`(o juega ${fallback - 1} sesiones más)`);
    expect(early.en).toContain(`(or play ${fallback - 1} more sessions)`);
    for (let played = 0; played < fallback; played++) {
      const x = nightNotYetText(ctx({}, 0, played, 0))!;
      expect(x.es, `${played} played`).not.toMatch(/\b1 sesiones\b|\b1 especies\b/);
      expect(x.en, `${played} played`).not.toMatch(/\b1 sessions\b|\bplay \d+ sessions\b/);
    }
  });

  it('opens ring 3 on night 2, ring 4 on night 3 and ring 5 on night 4', () => {
    expect(C.TREE_RING_NIGHT).toEqual({ 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 });
    expect(TREE_GATES.map((g) => g.night)).toEqual([2, 3, 4]);
  });
});

describe('effects', () => {
  it('a fresh tree gives the base session in the first world', () => {
    expect(treeEffects({})).toEqual(baseEffects());
    expect(baseEffects().sessionSeconds).toBe(C.SESSION_BASE_SECONDS);
    expect(baseEffects().worlds).toEqual(['classic']);
  });

  it('the whole Reloj route takes a 0:15 run to 2:30 (docs/RITMO.md §3.2)', () => {
    expect(baseEffects().sessionSeconds).toBe(15);
    const fx = treeEffects({ clock: 6, clock2: 3, clock3: 3, clock4: 3 });
    expect(fx.sessionSeconds).toBe(150);
    // every level of the route adds seconds: the clock grows with almost every visit
    let prev = baseEffects().sessionSeconds;
    const lv: Record<string, number> = {};
    for (const id of ['clock', 'clock2', 'clock3', 'clock4']) {
      for (let l = 1; l <= TREE_BY_ID[id].maxLevel; l++) {
        lv[id] = l;
        const now = treeEffects(lv).sessionSeconds;
        expect(now, `${id}@${l}`).toBeGreaterThan(prev);
        expect(now - prev, `${id}@${l}`).toBeLessThanOrEqual(15);
        prev = now;
      }
    }
  });

  it('time-lapse: a seed is born in 8,9 s, faster with the Incubadora, never past the speed cap', () => {
    expect(baseEffects().simPace).toBe(C.SESSION_SIM_PACE);
    expect(birthSeconds(baseEffects())).toBeCloseTo(400 / 45, 6);
    expect(birthSeconds(treeEffects({ incubator: 2 }))).toBeCloseTo(400 / 60, 6);
    expect(C.SESSION_SIM_PACE * C.MATURE_SPEED_BY_LEVEL[C.MATURE_SPEED_BY_LEVEL.length - 1]).toBeLessThanOrEqual(C.SIM_PACE_MAX);
    expect(baseEffects().fridge).toBe(C.STARTER_CREATURES);
  });

  it('aggregates multipliers, flags and levels', () => {
    const fx = treeEffects({ culture: 2, culture2: 1, abundance: 1, dropper: 2, stabilizer: 3, dish: 3, dishXL: 1, slots: 2, spark: 2, autoSeeder: 2, lab: 3, encyclopedia: 2, worldCold: 1, worldGyro: 1 });
    expect(fx.prodMult).toBeCloseTo(C.CULTURE_TREE_MULT ** 2 * C.CULTURE2_MULT * C.ABUNDANCE_MULT, 9);
    expect(fx.dishLevel).toBe(C.DISH_XL_LEVEL);
    expect(fx.extraSlots).toBe(2 * C.SLOTS_PER_LEVEL);
    expect(fx.goldenIntervalMult).toBeCloseTo(C.GOLDEN_INTERVAL_FACTOR ** 2, 9);
    expect(fx.autoSeedInterval).toBeCloseTo(C.AUTOSEED_TREE_INTERVAL * C.AUTOSEED_TREE_DECAY, 9);
    expect(fx.night).toBe(3);
    expect(fx.datosNightMult).toBeCloseTo(1 + 2 * C.DATOS_NIGHT_BONUS, 9);
    expect(fx.datosMult).toBeCloseTo(1 + 2 * C.ENCYCLOPEDIA_BONUS, 9);
    expect(fx.worlds).toEqual(['classic', 'cold', 'gyro']);
    expect(treeEffects({ autoSeeder: 6 }).autoSeedInterval).toBeCloseTo(C.AUTOSEED_TREE_INTERVAL * C.AUTOSEED_TREE_DECAY ** 5, 9);
  });

  it('ignores levels above the cap and unknown ids', () => {
    expect(treeEffects({ clock: 99 }).sessionSeconds).toBe(C.SESSION_BASE_SECONDS + C.TIME_CLOCK_LEVELS * C.TIME_CLOCK);
    expect(treeEffects({ ghost: 5, calibrator: 2 })).toEqual(baseEffects());
  });

  it('seeds: measured success climbs with Gotero and Estabilizador, Gotero maestro always takes', () => {
    let prev = 0;
    for (let d = 0; d <= 3; d++) {
      const s = seedSuccess({ dropper: d, stabilizer: 0, masterDropper: false });
      expect(s).toBeGreaterThan(prev);
      prev = s;
    }
    for (let st = 1; st <= 5; st++) expect(seedSuccess({ dropper: 3, stabilizer: st, masterDropper: false })).toBeGreaterThan(seedSuccess({ dropper: 3, stabilizer: st - 1, masterDropper: false }));
    expect(seedSuccess({ dropper: 0, stabilizer: 0, masterDropper: true })).toBe(1);
    expect(seedConfig({ dropper: 0, stabilizer: 0, masterDropper: true })).toEqual({ bias: 1, noise: C.DROPPER_MASTER_NOISE });
    const a = seedConfig({ dropper: 1, stabilizer: 0, masterDropper: false });
    const b = seedConfig({ dropper: 1, stabilizer: 2, masterDropper: false });
    expect(b.bias).toBeGreaterThan(a.bias);
    expect(b.noise).toBeLessThan(a.noise);
  });

  it('every world node adds the species of its world', () => {
    expect(possibleSpecies(treeEffects({}))).toBe(WORLDS[0].species.length > 0 ? possibleSpecies(baseEffects()) : 0);
    const all: Record<string, number> = {};
    for (const w of WORLDS) if (w.node) all[w.node] = 1;
    expect(possibleSpecies(treeEffects(all))).toBe(TOTAL_WORLD_SPECIES);
  });
});

describe('layout: rings are bands, routes are rays', () => {
  it('the centre is at 0, every route on its own ray, distance grows step by step', () => {
    expect(TREE_LAYOUT.get('lab')).toEqual({ x: 0, y: 0 });
    for (const b of BRANCHES) {
      const a = (branchAngle(b) * Math.PI) / 180;
      let prev = 0;
      for (const n of routeNodes(b)) {
        const p = TREE_LAYOUT.get(n.id)!;
        const d = Math.hypot(p.x, p.y);
        expect(d, n.id).toBeGreaterThan(prev + 0.5);
        expect(Math.abs(Math.atan2(p.y, p.x) - Math.atan2(Math.sin(a), Math.cos(a)))).toBeLessThan(1e-9);
        const band = TREE_BANDS.get(n.ring)!;
        expect(d).toBeGreaterThanOrEqual(band.from - 1e-9);
        expect(d).toBeLessThanOrEqual(band.to + 1e-9);
        prev = d;
      }
    }
    expect(TREE_LAYOUT.get('clock')!.y).toBeLessThan(0); // Reloj points up
  });

  it('no two nodes overlap and every night circle lies between two bands', () => {
    const pts = [...TREE_LAYOUT.values()];
    let min = Infinity;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    expect(min).toBeGreaterThanOrEqual(0.9);
    for (const g of TREE_GATES) for (const b of TREE_BANDS.values()) expect(g.r < b.from || g.r > b.to).toBe(true);
  });
});

describe('a device that cannot show a bigger dish (RF-04, low quality)', () => {
  // Low quality caps the dish at Ø160 (sim/perf QUALITY_DISH): dish level 1 of DISH_DIAMETERS.
  const limited = <T>(fn: () => T): T => {
    setDishLevelLimit(1);
    try {
      return fn();
    } finally {
      setDishLevelLimit(Infinity);
    }
  };

  it('room follows the dish the device really shows, not the level bought', () => {
    limited(() => {
      expect(treeEffects({ dish: 2 }).capacity).toBe(C.DISH_CAPACITY[1]);
      expect(treeEffects({ dish: 2, dishXL: 1 }).capacity).toBe(C.DISH_CAPACITY[1]);
      expect(treeEffects({ dish: 1, slots: 1 }).capacity).toBe(C.DISH_CAPACITY[1] + C.SLOTS_PER_LEVEL);
    });
    expect(treeEffects({ dish: 2 }).capacity).toBe(C.DISH_CAPACITY[2]);
  });

  it('a dish level the device cannot show keeps its real price but cannot be bought, and says why (RF-12)', () => {
    const full = { dish: nodeCost('dish', 1), dishXL: nodeCost('dishXL', 0) };
    limited(() => {
      expect(nodeCost('dish', 0)).toBeGreaterThan(0);
      // Never free (v0.017 sold them for 0, and a Medium device then showed the unpaid dish).
      expect(nodeCost('dish', 1)).toBe(full.dish);
      expect(nodeCost('dishXL', 0)).toBe(full.dishXL);
      const ba = beforeAfter({ dish: 1 }, 'dish');
      expect(ba.better).toBe(false);
      expect(ba.after?.es).toMatch(/móvil/); // QA-CLARIDAD: «móvil», not «aparato»
      expect(ba.after?.en).toMatch(/device/);
      const all: Record<string, number> = { lab: C.NIGHT_MAX };
      for (const d of TREE_NODES) if (d.id !== 'dishXL' && d.id !== 'ecosystem' && d.id !== 'lab') all[d.id] = d.maxLevel;
      all.dish = 1;
      const ctx: TreeCtx = { levels: all, datos: 1e9, sessions: 999, species: 99 };
      const st = treeStates(ctx);
      expect(st.get('dish')).toMatchObject({ block: 'device', affordable: false, cost: full.dish });
      expect(st.get('dishXL')).toMatchObject({ block: 'device', affordable: false });
      expect(buyNode(ctx, 'dishXL').ok).toBe(false);
      // The route goes on: the next node does not wait for a dish this device cannot show.
      expect(st.get('ecosystem')).toMatchObject({ status: 'available', block: null, missingRequires: [] });
    });
    expect(treeStates({ levels: { lab: C.NIGHT_MAX, dish: 1 }, datos: 1e9, sessions: 999, species: 99 }).get('dish')!.block).toBeNull();
  });
});

describe('the Destello route waits for its first Spark (QA-CLARIDAD #13)', () => {
  it('the Destello route is hidden until session 3 ends', () => {
    const before = treeStates(ctx({}, 1e6, C.SPARK_FROM_SESSION - 2, 1));
    expect(before.get('spark')).toMatchObject({ status: 'mystery', block: 'later', sessionNeeded: C.SPARK_FROM_SESSION, affordable: false });
    const after = treeStates(ctx({ pulse: 1 }, 1e6, C.SPARK_FROM_SESSION - 1, 1));
    expect(after.get('spark')).toMatchObject({ status: 'available', block: null, sessionNeeded: null });
    // Other routes are not touched.
    expect(before.get('clock')!.affordable).toBe(true);
  });

  it('the ✦ Pulso nodes are on sale from session 1, and read as taps (ADR-031)', () => {
    const s1 = treeStates(ctx({}, 1e6, 0, 0));
    expect(s1.get('pulse')).toMatchObject({ status: 'available', block: null, sessionNeeded: null, cost: C.TREE_RING_START[1] });
    expect(s1.get('spark')!.block).toBe('later');
    expect(beforeAfter({}, 'pulse')).toMatchObject({ before: { es: 'Un toque ×1' }, after: { es: 'Un toque ×1,5', en: 'A tap ×1.5' } });
    expect(beforeAfter(ownPath('streakLong'), 'streakLong')).toMatchObject({ before: { es: 'La racha llega a ×1,5' }, after: { es: 'La racha llega a ×1,75' } });
    expect(beforeAfter({}, 'chispazoOften')).toMatchObject({ before: { es: 'Un Chispazo cada 10 toques' }, after: { es: 'Un Chispazo cada 8 toques' } });
    // Racha larga waits behind Destello frecuente like any node of the route, but never for the first Spark.
    const s4 = treeStates(ctx({ pulse: 1, spark: 1 }, 1e6, 0, 0));
    expect(s4.get('streakLong')).toMatchObject({ status: 'available', sessionNeeded: null });
  });

  it('Destello frecuente reads as the first Spark coming sooner too', () => {
    expect(beforeAfter({}, 'spark').after!.es).toContain('El primero llega a los');
  });
});

describe('screen data of the Tree (ADR-030)', () => {
  it('QA#11 a Placa level past this device\'s dish is the device\'s maximum, never affordable', () => {
    setDishLevelLimit(1);
    try {
      const st = treeStates(ctx({ dish: 1 }, 1e6, 10, 3)).get('dish')!;
      expect(st).toMatchObject({ deviceMax: true, affordable: false, block: 'device' });
      expect(beforeAfter({ dish: 1 }, 'dish').after!.es).toBe('✓ Máximo en este móvil');
      expect(treeStates(ctx({}, 1e6, 10, 3)).get('dish')!.deviceMax).toBe(false);
    } finally {
      setDishLevelLimit(Infinity);
    }
  });

  it('QA#37 night gate lines say have and need, the prize first', () => {
    const lines = nightGateLines(ctx({}, 0, 3, 3));
    expect(lines.map((l) => l.es)).toEqual([
      'Noche 2 · capítulo 2 de la historia. +10 % de Datos y mejoras nuevas. Nada se borra.',
      `Juega ${C.NIGHT_GATES[0].sessions} sesiones · llevas 3`,
      'Especies en tu colección · ✓ tienes 3 (hace falta 1)',
    ]);
    expect(nightGateLines(ctx({ lab: C.NIGHT_MAX }, 0, 99, 9))).toEqual([]);
  });
});
