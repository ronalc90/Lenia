/**
 * Bioluma — integration entry point.
 * Wires simulation (GPU) → detector (CPU) → game (economy) → UI + audio.
 */
import { bus } from './core/bus';
import { Camera } from './core/camera';
import type { DetectorReport, GameView, LeniaParams, Quality, Text } from './core/types';
import { matterLUT } from './core/palette';
import { createSimulation } from './sim/webgl';
import { QUALITY_DISH } from './sim/perf';
import { Deflector } from './sim/deflect';
import { Steering } from './sim/steer';
import { BodyExtrapolator } from './sim/extrapolate';
import { mustWaitForDetection, stepDish } from './sim/detectGate';
import { DishAnimator, dishDiameterFor, dishForGrid, type DishShape } from './core/dish';
import { ART_RENDER_STYLE } from './ui/art/matter';
import { DEFAULT_ITEM } from './store/catalog';
import { createDetector, DISH_OVERGROWN_FILL } from './detect/detector';
import { createGame } from './game/game';
import { clearDish as clearSavedDish, clearSave, loadSave, offlineSeconds, verifyStoredGame, writeSave } from './game/save';
// Art tokens (--bl-*) before every module stylesheet (docs/ARTE.md §12).
import './ui/art/art.css';
import { createUI } from './ui/ui';
import { backLayers } from './ui/backLayers';
import { createIntro, INTRO_STORAGE_KEY, introSeen, mountIntroEntry, type Intro } from './ui/intro';
import { LOOK_STORAGE_KEY } from './ui/art/characters/people';
import { createAudio } from './audio/audio';
import { detectPlatform, endingAchievementId, initPlatform, secretAchievementId, type Platform } from './platform/platform';
import { TEXT as GAME_TEXT } from './game/content';
import { REACHABLE_BEHAVIORS, WORLD_BY_ID } from './game/worlds';
import { hexToRgb } from './ui/art/color';
import { PALETTE } from './ui/art/tokens';
import { createIntegrity } from './net/integrity';
import { createLeaderboardClient } from './net/leaderboard';
import { createPlayerIdentity, K_ID as K_PLAYER_ID } from './net/identity';
import { setupCosmetics } from './app/cosmetics';
import { createExtraJournal, EXTRA_JOURNAL_KEY } from './app/journal';
import { createSaveTransfer } from './app/saveBundle';
import { LYSIS_TOAST_MS, lysisTargets } from './app/lysis';
import { momentWaits, secretWaitsForRun } from './app/momentGate';
import { RunawayWatch } from './sim/runaway';
import { SUPPORTER_JOURNAL } from './store/catalog';
import { setPortraitPalette } from './ui/portrait';
import { createEncargos, createStory, ENCARGOS_STORAGE_KEY, gameGrantOf, type EncargoReward, type EncargoView } from './story';
import { SLOW_DEVICE_TEXT, SlowDeviceNote } from './ui/slowDevice';
import { createEncargoUI, createStoryUI, endsWithTree, storyHold, type StoryArchive, type StorySound } from './ui/story';
import type { UI, UISound } from './ui/ui';
import { createMoments, linkStory, type StoryBridge } from './moments';
import {
  createMomentsUI,
  createPriceSheet,
  createSpeciesCard,
  speciesInputFromView,
  type HelpSheet,
  type MomentsUI,
  type SpeciesCardInput,
} from './ui/moments';
import { COLORMAPS, colormapLUT, createSecretJournal, createSecrets, SECRET_JOURNAL_KEY, secretDef } from './secrets';
import { bigSeedChip, createSeedMeter, seedPriceSheetExplain, type SeedMeter } from './ui/seed-price';
import { attachSecretInputs, createSecretsUI, createStrokeRecorder, mountBasementEntry, type BasementEntry } from './ui/secrets';
import { clockPauses, createSessionFlow, createWelcomeCard, datosExplain, type SessionFlow, type SessionFlowSound } from './ui/session';
import { computeDatos, unlockedWorlds } from './game/session';
import { INCUBATE_MAX_S, PREINCUBATE_STEPS, SESSION_PACE_RAMP_S, SIM_STEPS_PER_SEC } from './game/cycleBalance';
import { CultureReveal, REVEAL, type RevealContext } from './sim/reveal';
import { IncubationPacer, type IncubationIO } from './sim/incubate';
import { dishFx, PULSE } from './ui/fx/stage';
import { FlyLayer } from './ui/fx/fly';
import { LIFE } from './ui/fx/lifecycle';
import { SHAKE } from './ui/fx/shake';
import { lowerProfile, type FxAnchors } from './ui/fx/types';
import { dishSeconds } from './game/dishClock';
import { nodeText } from './game/tree';

/**
 * Ranking API origin. Set VITE_LEADERBOARD_URL at build time ('' = same origin);
 * deployments on Vercel (which host api/) enable it automatically.
 */
const LEADERBOARD_URL: string | undefined =
  import.meta.env.VITE_LEADERBOARD_URL ?? (location.hostname.endsWith('.vercel.app') ? '' : undefined);

/**
 * Store API origin (Cloudflare Pages Functions, docs/MONETIZACION.md). Same origin by default; it is only
 * called where real or test payments are possible (src/store/flags.ts), never with the store off.
 */
const STORE_API_URL: string = import.meta.env.VITE_STORE_API_URL ?? '';

/**
 * Base simulation rate (steps per second) at speed ×1: the one number the session clock (dishSeconds)
 * also divides by, so it lives in cycleBalance.ts (SIM_STEPS_PER_SEC, RF-11) and is never copied.
 */
const STEPS_PER_SEC = SIM_STEPS_PER_SEC;
/** Detector cadence in simulation steps. */
const DETECT_EVERY = 10;
const AUTOSAVE_MS = 30_000;
/** The autosave waits for an idle moment between frames, at most this long (ms). */
const AUTOSAVE_IDLE_TIMEOUT_MS = 2000;
/** The dish itself is saved less often (a GPU readback); also on pagehide / tab hidden. */
const DISH_SAVE_MS = 5 * 60_000;
/** Kernel changes (R, rings: a new World) recompile the step shader; let a burst of changes settle. */
const KERNEL_DEBOUNCE_MS = 350;
/** After an import the page reloads once the "imported" toast has been seen. */
const IMPORT_RELOAD_MS = 900;
const IDLE_AFTER_MS = 60_000;
/** Frame interval while idle (30 fps). */
const IDLE_FRAME_MS = 1000 / 30;
/** Seconds of running clock over which the dish pace is measured, and the dish/wall ratio called "slow" (QA4 F-02). */
const SLOW_DISH_WINDOW_S = 4;
const SLOW_DISH_RATIO = 0.75;
/** At most one "why was my tap refused" hint in this many ms (a player tapping fast gets one, not ten). */
const SEED_BLOCKED_HINT_MS = 2500;
/**
 * Effects step down one profile (never the simulation's grid) when frames take longer than this for
 * FX_SLOW_S seconds in a row (docs/ARTE-PULIDO.md §6.1: < 45 fps for 2 s).
 */
const FX_SLOW_FRAME_MS = 22;
const FX_SLOW_S = 2;
/**
 * Wall time a frame may spend on the unlit incubation (ARTE-PULIDO A-6): steps with a synchronous
 * snapshot every 10th, so the starter is ready soon (hidden, it was ~2 s of an empty dish where a
 * player could sow blind on it), and a frame never stalls past this: the reads are paced so none
 * waits for steps queued in its own frame, the steps a frame queues follow the GPU (src/sim/incubate.ts).
 */
const INCUBATE_FRAME_MS = 8;
/** A-11 (high profile): the glass glint sweeps once every GLINT_EVERY_S, taking GLINT_SWEEP_S. */
const GLINT_EVERY_S = 20;
const GLINT_SWEEP_S = 1.6;
/** Where Esencia motes go when the HUD gives no anchor (CSS px, top left under the safe area). */
const FLY_FALLBACK = { x: 30, y: 30 };
/** Motes a Spark sends to the counter (and to the clock when it added seconds). */
const SPARK_MOTES = 5;
const SPARK_CLOCK_MOTES = 3;

/** HUD anchors that Package B adds to the UI (optional: absent, motes fly to the fallback point). */
interface HudFx {
  hudAnchor?(id: 'essence' | 'datos' | 'clock'): DOMRect | null;
  pulseHud?(id: 'essence' | 'datos', amount: number): void;
}

/**
 * Why the dish is frozen. The simulation and the economy stop while any source is active; the UI's
 * pause button only reflects 'user' (Momentos, cinematics and the session cards pause silently).
 */
export type PauseSource = 'user' | 'moment' | 'cinematic' | 'cards' | 'story' | 'sheet';

/** The seed price sheet as main.ts drives it (open from the pill, refresh while open). */
interface SeedPriceSheet {
  readonly isOpen: boolean;
  open(v: GameView): void;
  update(v: GameView): void;
  close(): void;
}

/** Identity of a portrait object (a re-capture is a new object): the species card redraws on change. */
const portraitIds = new WeakMap<object, number>();
let portraitSeq = 0;
/** What a species card shows, rounded: the card only rebuilds when this changes. */
function speciesCardKey(s: SpeciesCardInput, lang: string): string {
  let pid = 0;
  if (s.portrait) {
    pid = portraitIds.get(s.portrait) ?? 0;
    if (!pid) portraitIds.set(s.portrait, (pid = ++portraitSeq));
  }
  const r = (x: number | null, d: number) => (x === null ? '-' : x.toFixed(d));
  const boosters = s.boosters.map((b) => `${b.id}:${b.level}:${b.unlocked ? 1 : 0}${b.maxed ? 1 : 0}`).join(',');
  return [lang, s.name, s.catalogName, s.subtitle, s.hue, s.rarity, s.behavior, r(s.speciesMult, 2), r(s.behaviorMult, 2), r(s.form, 2), r(s.global, 2), r(s.eps, 1), boosters, pid].join('|');
}

function pickQuality(setting: 'auto' | Quality): Quality {
  if (setting !== 'auto') return setting;
  const cores = navigator.hardwareConcurrency ?? 4;
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  if (cores <= 4 || mem <= 2) return 'low';
  return 'medium';
}

function boot(): void {
  const root = document.getElementById('app')!;
  document.getElementById('boot')?.remove();

  // Anti-cheat signals must look at the save before the game rewrites it.
  const integrity = createIntegrity();
  integrity.checkSave();
  /** Set by an import: the page reloads soon and the old dish must not be saved over the new game. */
  let importReloading = false;
  const saved = loadSave();
  if (saved.savedAt) integrity.noteSavedAt(saved.savedAt);
  integrity.start();
  const game = createGame({ bus, cycle: 'sessions' }, saved.game ?? undefined);
  /**
   * The player's language and Reduce motion, read from the state: game.view() rebuilds every list it
   * shows (species, tree, achievements, journal…) and portraits, cards and HUD pieces ask for these two
   * every frame (several full views a frame on a phone).
   */
  const langNow = () => game.state.settings.lang;
  const rmNow = () => game.state.settings.reduceMotion;
  /** Watches every component for the runaway growth that becomes a maze (early lysis). Declared before any
   * bus handler that resets it ('dishClear' can fire while booting). */
  const runaway = new RunawayWatch();
  const settings = game.view().settings;
  if (!saved.game) {
    // First run: follow the browser language.
    game.actions.setSetting('lang', navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en');
  }

  const quality = pickQuality(settings.quality);
  // Effects follow the grid's profile (bloom mips, particles, motes, grain, glint: ARTE-PULIDO §6.1)
  // and step down on their own if the device cannot hold them.
  let fxQuality: Quality = quality;
  dishFx.configure(fxQuality);
  // The round walled dish (ADR-025, docs/DISH.md): a square grid allocated once per quality, the rim
  // set by the Placa route of the research tree (DISH_DIAMETERS, capped by quality).
  const dishQ = QUALITY_DISH[quality];
  const gridW = dishQ.grid;
  const gridH = dishQ.grid;
  // Placa levels past this device's largest dish give no room (and cost nothing): RF-04.
  game.setDeviceDish(dishQ.maxDiameter);
  /** The dish the tree has bought (TreeEffects.dishLevel → Ø96…224, capped by quality); asked every frame, built once per level. */
  let boughtLevel = NaN;
  let boughtShape: DishShape | null = null;
  const boughtDish = (): DishShape => {
    const lv = game.effects?.dishLevel ?? 0;
    if (lv !== boughtLevel || !boughtShape) {
      boughtLevel = lv;
      boughtShape = dishForGrid(gridW, gridH, dishDiameterFor(lv, dishQ.maxDiameter));
    }
    return boughtShape;
  };
  /** Rim, camera fit and growth glow, animated when a bigger dish is bought (each session starts at that size). */
  const dishAnim = new DishAnimator(boughtDish());
  /** The screen pass runs per device pixel; cap the ratio to keep phones cool. */
  const maxDpr = quality === 'low' ? 1.5 : 2;
  const camera = new Camera(gridW, gridH);
  camera.setDish(dishAnim.rim, dishAnim.fit);
  const glCanvas = document.createElement('canvas');
  glCanvas.className = 'gl-dish';

  let sim: ReturnType<typeof createSimulation> | null = null;
  const pauseSources = new Set<PauseSource>();
  /** Declared before anything can call save() (the boot-time offline grant does). */
  let saveWarned = false;
  /** Any pause source active: no simulation steps, no detection, no income. */
  const isPaused = () => pauseSources.size > 0;
  function setPause(source: PauseSource, on: boolean): void {
    if (on === pauseSources.has(source)) return;
    if (on) pauseSources.add(source);
    else pauseSources.delete(source);
    game.isPaused = isPaused();
    // Only VELA's line holds the dish (the first Spark, §2.8): the Spark she points at can still be caught.
    game.catchWhilePaused = pauseSources.size > 0 && [...pauseSources].every((p) => p === 'story');
    if (source === 'user') ui.setPaused(on);
  }
  let lastInteraction = performance.now();
  let idle = false;
  /**
   * Calm start (ARTE-PULIDO A-6, owner bug "la criatura inicial corre"): every run's starter incubates
   * unlit (src/sim/reveal.ts), then the culture is lit and the dish's pace climbs from rest. Never longer
   * than INCUBATE_MAX_S of wall time (ADR-027 v0.024: a slow device lights what it has and plays on).
   */
  const culture = new CultureReveal({ rampS: SESSION_PACE_RAMP_S, maxS: INCUBATE_MAX_S });

  const audio = createAudio(bus);
  // Cosmetics need the leaderboard's equipped-profile getter and vice versa: late-bound closure.
  let profileCosmetics: () => { badge?: string; frame?: string; nameColor?: string } | null = () => null;
  const leaderboard =
    LEADERBOARD_URL === undefined
      ? undefined
      : createLeaderboardClient({ game, integrity, bus, baseUrl: LEADERBOARD_URL, profileCosmetics: () => profileCosmetics() });
  const platformInfo = detectPlatform();
  /** Extra Bitácora entries that live outside the game save (supporter thanks). */
  const extraJournal = createExtraJournal();
  const viewWithExtras = () => extraJournal.merge(game.view());
  const cosmetics = setupCosmetics({
    platform: platformInfo,
    openExternal: (url) => platformRef?.openExternal(url),
    // One identity per page: the ranking's when it exists, else the same storage keys standalone.
    identity: leaderboard?.identity ?? createPlayerIdentity(),
    lang: langNow,
    reduceMotion: rmNow,
    playerName: () => leaderboard?.getName() ?? null,
    previewMusic: () =>
      audio.musicAudible && audio.previewAmbience ? (preset) => audio.previewAmbience?.(preset) : undefined,
    sound: (k) => audio.playUI?.(k),
    root: () => root,
    apiBase: STORE_API_URL,
  });
  profileCosmetics = () => cosmetics.profileCosmetics();
  let platformRef: Platform | null = null;

  // ── Momentos (docs/MOMENTOS.md): the first time something important happens, the game stops and explains. ──
  let uiRef: UI | null = null;
  /** Late-bound: the story needs the moments and the moments need the story (one thing per event, §2). */
  let bridge: StoryBridge | null = null;
  /** Late-bound surfaces that own the screen for a moment (sheets, an Encargo celebration, a secret card). */
  let sheetOpen = (): boolean => false;
  let encargoShowing = (): boolean => false;
  let secretShowing = (): boolean => false;
  /** A session card (start, summary, welcome) or the research tree is on screen. */
  let flowBusy = (): boolean => false;
  let flowRef: SessionFlow | null = null;
  let welcomeOpen = (): boolean => false;
  // The opening intro (docs/STORY.md §11): once after the title screen on a new game, replayable from Settings.
  let intro: Intro | null = null;
  const introOpen = (): boolean => !!intro?.isOpen;
  function openIntro(): void {
    if (introOpen()) return;
    intro = createIntro(root, {
      lang: langNow,
      reduceMotion: rmNow,
      onDone: () => {
        intro = null;
        story.setFlag('introSeen');
      },
      onSound: (k) => audio.playUI?.(k === 'done' ? 'confirm' : k === 'back' ? 'close' : 'tap'),
    });
  }
  const moments = createMoments({
    bus,
    getView: () => game.view(),
    // Splash/modal (UI), a session card or the tree, VELA talking, a price/guide sheet, a celebration.
    // Nor while the run's culture is still incubating unlit or lighting up: "¡VIDA!" about the starter
    // waits until the player can see it (ARTE-PULIDO §7.2b).
    // Nor over the open Bestiary drawer (a new species' card covered its chips, RF-06): src/app/momentGate.ts.
    isBlocked: () =>
      momentWaits({
        covered: uiRef?.blocked() ?? true,
        intro: introOpen(),
        flow: flowBusy(),
        story: bridge?.storyShowing() ?? false,
        sheet: sheetOpen(),
        celebration: encargoShowing() || secretShowing(),
        drawer: uiRef?.drawerOpen ?? false,
        lit: culture.lit,
      }),
    downgrade: (id) => bridge?.covered(id) ?? false,
    // Session 1 has cards only for the basics (seed, life, Essence, shapeless, clock); a new species or
    // way of moving is a brief label there, its full card comes in session 2 (docs/CLARIDAD.md §3.3).
    defer: (id) => {
      if (id !== 'species' && id !== 'secondSpecies' && !id.startsWith('behavior.')) return false;
      const v = game.view();
      return v.cycle === 'sessions' && (v.session?.first ?? (v.session?.n ?? 1) <= 1);
    },
  });

  // ── Story layer (docs/STORY.md §7): dialogue scenes, the story-driven tutorial, endings. ──
  /** Story scenes another surface is explaining right now (e.g. a "moment"): never two popups per event. */
  const storySuppressed = new Set<string>();
  const story = createStory({
    bus,
    getView: () => game.view(),
    // Never over a Momento (queued or open), a price / behaviour sheet, a secret's reveal card or a
    // session card ("¡Tiempo!", the summary, the start card); over the Tree it may (t_tree points at it).
    // Nor over the Bestiary drawer (QA4 F-04: "your first one, hello little one" over an empty Bestiary).
    isBlocked: () =>
      (uiRef?.blocked() ?? true) || moments.isBusy() || sheetOpen() || secretShowing() || encargoShowing() || (flowRef?.cardOpen ?? false) || welcomeOpen() || introOpen() || (uiRef?.drawerOpen ?? false),
    suppress: (id) => storySuppressed.has(id) || (bridge?.suppresses(id) ?? false),
    // 'dishDark': the run's culture still incubates unlit (VELA's «¡Vive!» waits until it shows).
    ui: (name) => (name === 'tree' ? (flowRef?.treeOpen ?? false) : name === 'dishDark' ? culture.incubating || !culture.lit : false),
  });
  bridge = linkStory(moments, story);
  story.on('journal', ({ id, text }) => bus.emit('journalNew', { id, text }));
  extraJournal.addSource(() => story.journalViews());
  /** The scene on screen is a story beat, not a tutorial step (nor a replay from the archive): QA-4 N5. */
  const storyBeat = (): boolean => {
    const sc = story.current()?.scene;
    return !!sc && !sc.tutorial && !sc.replay;
  };
  let storyArchive: StoryArchive | null = null;
  let introEntry: { dispose(): void } | null = null;
  let momentsHelp: HelpSheet | null = null;
  let basementEntry: BasementEntry | null = null;
  /** A story scene or ending is on screen (late-bound: the story UI mounts after the game UI). */
  let storyBusy = (): boolean => false;
  /** Skipping VELA's tutorial also means "fewer pauses": the Momentos switch to brief labels (no pause). */
  const storyBoot = story.serialize();
  // ADR-030 §2.4: with VELA's tutorial ahead, session 1 starts empty and its clock waits for her line.
  game.setTutorial(story.holdsClock());
  let tutorialSkipped = storyBoot.tutorialSkipped;
  /** VELA's first scene is over (or skipped): before that, nothing else talks (a secret found at boot waits). */
  let introDone = storyBoot.done.includes('t_intro') || !storyBoot.enabled;
  story.on('change', () => {
    const st = story.serialize();
    if (st.tutorialSkipped && !tutorialSkipped && moments.mode === 'full') moments.setMode('brief');
    tutorialSkipped = st.tutorialSkipped;
    introDone = introDone || st.done.includes('t_intro') || !story.enabled;
  });

  // ── Encargos (docs/STORY.md §10): VELA's requests: what to grow, for what and why. ──
  /** Act I mirrors the game's OBJECTIVES one to one (same ids, same Essence): the game pays (and counts) those itself. */
  function grantEncargo(r: EncargoReward, enc: EncargoView): void {
    const g = gameGrantOf(enc.id, r, game.cycle);
    // Its plain ask names its row in the report (ADR-030 §2.9: one row per Encargo, by name).
    if (g) game.grantEncargo({ ...g, name: enc.plain });
  }
  const encargos = createEncargos({ bus, getView: () => game.view(), story, grant: grantEncargo });
  /** The Encargos replace the game's objective line and its "objective complete" toast (one thing per event). */
  const objectiveDonePrefix = GAME_TEXT.objectiveDone(0);

  // ── Secrets (docs/SECRETS.md, spoilers): easter eggs, +1 % Essence each (max +10 %). ──
  const secrets = createSecrets({ bus, getView: () => game.view(), center: { x: gridW / 2, y: gridH / 2 } });
  const secretJournal = createSecretJournal();
  /** Settings → Export / Import: the whole progress in one versioned text (src/app/saveBundle.ts, RF-02). */
  const saveTransfer = () =>
    createSaveTransfer({
      game,
      parts: { story, encargos, secrets, moments },
      storage: (() => {
        try {
          return localStorage;
        } catch {
          return null;
        }
      })(),
      rawKeys: [SECRET_JOURNAL_KEY, EXTRA_JOURNAL_KEY, LOOK_STORAGE_KEY, INTRO_STORAGE_KEY],
    });
  extraJournal.addSource(() => secretJournal.views());
  // Older finds (before this wiring) get their Bitácora entry too.
  for (const sv of secrets.list()) if (sv.found) secretJournal.add(`secret.${sv.id}`, secretDef(sv.id).journal);
  secrets.on('grantJournal', ({ id, text }) => secretJournal.add(id, text));
  const SECRET_BONUS_NAME: Text = { es: 'Secretos', en: 'Secrets' };
  const applySecretBonus = () => game.setBonus('secrets', SECRET_BONUS_NAME, secrets.bonusMultiplier());
  applySecretBonus();
  secrets.on('progress', applySecretBonus);

  // Surfaces mounted after the game UI (they need its elements); the UI deps reach them late-bound.
  let momentsUIRef: MomentsUI | null = null;
  let priceSheetRef: SeedPriceSheet | null = null;
  let seedMeterRef: SeedMeter | null = null;
  let strokesRef: ReturnType<typeof createStrokeRecorder> | null = null;
  let secretsUIRef: ReturnType<typeof createSecretsUI> | null = null;

  /** The species card (portrait in its colour, shape, behaviour, yield equation, how to boost it) in the species sheet. */
  function mountSpeciesCard(box: HTMLElement, id: string): { update(v: GameView): void; dispose(): void } | null {
    const input = speciesInputFromView(game.view(), id);
    if (!input) return null;
    const card = createSpeciesCard(box, input, {
      lang: langNow,
      reduceMotion: rmNow,
      onShowUpgrade: (up) => ui.reveal(`upgrade.${up}`),
      onBehavior: (b) => momentsUIRef?.openBehaviorGuide(b),
    });
    // The card rebuilds on update: only when something it shows changed, at most twice a second.
    let key = speciesCardKey(input, game.view().settings.lang);
    let lastAt = performance.now();
    return {
      update(v) {
        const now = performance.now();
        if (now - lastAt < 500) return;
        const next = speciesInputFromView(v, id);
        if (!next) return;
        const k = speciesCardKey(next, v.settings.lang);
        if (k === key) return;
        key = k;
        lastAt = now;
        card.update(next);
      },
      dispose: () => card.dispose(),
    };
  }

  const ui = createUI(root, {
    actions: {
      ...game.actions,
      markJournalRead(id?: string) {
        game.actions.markJournalRead(id);
        if (id === undefined) {
          extraJournal.markRead();
          story.markJournalRead();
          secretJournal.markRead();
        }
      },
      renameSpecies(id: string, name: string) {
        game.actions.renameSpecies(id, name);
        secrets.onSpeciesRenamed(name);
      },
    },
    camera,
    glCanvas,
    leaderboard,
    onRestartTutorial: () => {
      story.restartTutorial();
      // "Explain it all again": every Momento comes back, with its pause.
      moments.forget();
      moments.setMode('full');
    },
    onTabOpen: (tab) => {
      game.actions.noteTabOpened?.(tab);
      story.signal(`tab:${tab}`);
      encargos.signal(`tab:${tab}`);
    },
    onOpenTree: () => flowRef?.openTree(),
    // While the research tree covers the game, VELA's task hint sits under the tree's header.
    topInsetOverride: () => {
      if (!flowRef?.treeOpen) return null;
      const r = document.querySelector('.rt-top')?.getBoundingClientRect();
      return r && r.height > 0 ? r.bottom + 8 : null;
    },
    onEndSession: () => {
      setPause('user', false);
      secrets.setPaused(false);
      game.actions.endSessionNow?.();
    },
    // "¿Terminar ya? Te llevas N Datos.": what ending now pays (no minimum when ended early).
    endSessionDatos: () => {
      const se = game.session;
      const fx = game.effects;
      return se && fx ? computeDatos({ ...se, endedEarly: true }, fx, 0).total : 0;
    },
    // One message at a time: a story scene, a Momento, an Encargo bubble or a secret card.
    // Also a Momento about to open (the dish is easing to a stop) and the session cards: a toast or a
    // tip would land on them (one message per event, CLARIDAD §3).
    isNarrating: () => introOpen() || storyBusy() || (momentsUIRef?.busy ?? false) || moments.isBusy() || encargoShowing() || secretShowing() || flowBusy(),
    playerId: () => {
      try {
        return localStorage.getItem(K_PLAYER_ID);
      } catch {
        return null;
      }
    },
    settingsSections: (el) => {
      storyArchive?.dispose();
      storyArchive = storyUI.mountArchive(el);
      introEntry?.dispose();
      introEntry = mountIntroEntry(el, { lang: langNow, onOpen: openIntro });
      // "¿Qué pasó?": re-watch any Momento, explain mode (full / brief / off) and creature labels.
      momentsHelp?.dispose();
      momentsHelp = momentsUIRef?.mountHelp(el) ?? null;
      basementEntry?.dispose();
      basementEntry = secretsUIRef
        ? mountBasementEntry(el, secrets, { lang: langNow, createBasement: () => secretsUIRef!.createBasement() })
        : null;
    },
    // A new player sees the intro once, right after the title screen (before VELA's t_intro).
    onSplashDone: () => {
      if (!introSeen() && game.view().stats.seeds === 0) openIntro();
    },
    cameraBusy: () => momentsUIRef?.busy ?? false,
    onBehaviorInfo: (b) => momentsUIRef?.openBehaviorGuide(b ?? null),
    onSeedPriceInfo: () => priceSheetRef?.open(game.view()),
    onChargeStart: () => {
      const v = game.view();
      const chip = bigSeedChip(v, v.settings.lang);
      if (chip) seedMeterRef?.flash(chip);
    },
    suppressOfflineCard: () => moments.mode === 'full' && (moments.wouldShow('offline') || moments.isActive('offline')),
    suppressToast: (text: Text) => text.es.startsWith(objectiveDonePrefix.es) || text.en.startsWith(objectiveDonePrefix.en),
    objectiveOverride: () => true,
    speciesExtras: (box, id) => mountSpeciesCard(box, id),
    // A card or a label tells a new species; the toast only when explanations are off (§3.3).
    speciesTold: () => moments.mode !== 'off',
    openWardrobe: () => cosmetics.openWardrobe(),
    openStore: cosmetics.openStore ? () => cosmetics.openStore?.() : undefined,
    onDishResize(cssW, cssH, dpr) {
      camera.setView(cssW, cssH);
      const r = Math.min(dpr, maxDpr);
      sim?.resizeCanvas(Math.round(cssW * r), Math.round(cssH * r));
    },
    onDishTap(x, y, opts) {
      if (game.cycle === 'sessions') return; // ADR-031: a finger on the dish never sows in a session
      const spec = game.actions.seedAt(x, y, opts);
      if (spec) sim?.seed(spec);
    },
    // ADR-031: the Sembrar button (the safest spot, or the nearest safe one to a drag); the game may still say no.
    onSow(req) {
      const spec = game.actions.sow ? game.actions.sow({ big: req.big, ...(req.dragged ? { at: req.spot } : {}) }) : game.actions.seedAt(req.spot.x, req.spot.y, req);
      if (spec) bus.emit('dishSeed', { specs: [spec] });
    },
    onErase(x, y) {
      sim?.erase(x, y, sim.params.R * 1.2);
      game.noteErased(x, y, (sim?.params.R ?? 0) * 1.2); // ADR-031: erasing leaves only the drop
      strokesRef?.point(x, y);
    },
    onBrush(x, y) {
      for (const spec of game.actions.brushAt(x, y)) sim?.seed(spec);
      strokesRef?.point(x, y);
    },
    onPrint(speciesId, x, y) {
      const spec = game.actions.printAt(speciesId, x, y);
      if (spec) {
        sim?.seed(spec);
        story.notePrint();
        encargos.notePrint();
      }
    },
    onUISound(kind) {
      audio.playUI?.(kind);
    },
    onPauseToggle() {
      setPause('user', !pauseSources.has('user'));
      secrets.setPaused(pauseSources.has('user'));
    },
    exportSave: () => saveTransfer().exportText(),
    importSave(s) {
      integrity.noteImport(s);
      const { ok, legacy } = saveTransfer().importText(s);
      if (ok) {
        // An old game-only export (RF-02): this device's story does not know that game; a played game
        // does not need the tutorial again.
        if (legacy && game.state.stats.seeds > 0) story.skipTutorial();
        applySecretBonus();
        // Reload so every screen starts from the imported progress. The old dish does not belong to
        // the imported session: drop it (the session gets its starter, RF-05) and never save it again.
        save('none');
        clearSavedDish();
        importReloading = true;
        setTimeout(() => location.reload(), IMPORT_RELOAD_MS);
      }
      return ok;
    },
    resetSave() {
      clearSave();
      story.reset();
      game.setTutorial(story.holdsClock()); // before the new game sets up its first session
      game.reset();
      moments.reset();
      encargos.reset();
      secrets.reset();
      secretJournal.reset();
      applySecretBonus();
      save();
    },
    onUserGesture() {
      lastInteraction = performance.now();
      audio.unlock();
    },
    // ADR-030 §2.5: a drag from a swimmer guides it; the contact Momento says the warning in words.
    onSteer: (id, heading) => steering.request(id, heading),
    contactTold: () => moments.current()?.id === 'contact',
    mergeTold: () => moments.seen('explode'),
  });

  uiRef = ui;
  const MOMENT_SOUND: Record<'open' | 'blip' | 'close' | 'brief', UISound | null> = { open: 'open', close: 'close', brief: 'tap', blip: null };
  const STORY_SOUND: Record<StorySound, UISound | null> = {
    open: 'open',
    blip: null,
    choice: 'open',
    chosen: 'confirm',
    task: 'tap',
    done: 'confirm',
    ending: 'open',
  };
  const storyUI = createStoryUI(root, story, {
    lang: langNow,
    reduceMotion: rmNow,
    getTargetRect: (id) => ui.targetRect(id),
    gridToClient: (x, y) => ui.gridToClient(x, y),
    // Never opens the Bestiary over the Tree or a session card (the scene waits hidden there): it covered the
    // Tree after a purchase and a «Mira tu Bestiario» the player could not see (integration play-through).
    revealTarget: (id) => {
      if (!(flowRef?.treeOpen || flowRef?.cardOpen)) ui.reveal(id);
    },
    // A tree node's sheet is open: its "Comprar" is the next step and the pill would sit on its head
    // (only the Tree's own tasks run while the Tree is up: «Compra una mejora.» has no target).
    hideTask: () => flowRef?.treeSheetOpen ?? false,
    // One layer at a time (QA4 F-01): never over the summary, the start card, "¡Tiempo!" or the welcome
    // card (the scene waits); in the Tree only the scenes about the Tree, docked at the top.
    // A Tree scene never shows over the dish (QA-3 N6): ui/story/dock storyHold.
    // QA-4 N5: a story beat (not a tutorial step) docks in the Tree, where it plays from session 2.
    // Gremlin v0.029 #2: the player's pause card is a card too (her box covered «En pausa…»).
    hold: (id) =>
      storyHold(id, { treeOpen: !!flowRef?.treeOpen, cardOpen: !!(flowRef?.cardOpen || flowRef?.busy) || welcomeOpen(), beat: storyBeat(), paused: ui.pauseCardOpen }),
    // Gremlin v0.028 #13: her box at the top starts below the dish's corner buttons (Pausa, Limpiar placa…); v0.029 #2:
    // in landscape, between them.
    keepClear: () => Array.from(document.querySelectorAll<HTMLElement>('.bl-dish-ui > .fab:is(.fab-pause, .fab-speed, .fab-clean, .fab-centre):not([hidden])'), (b) => b.getBoundingClientRect()),
    onSound: (kind) => {
      // Mute the blips while the Momentos bridge consumes a scene it already told.
      if (bridge?.consuming) return;
      const k = STORY_SOUND[kind];
      if (k) audio.playUI?.(k);
    },
  });
  let storyLang = game.view().settings.lang;
  storyBusy = () => storyUI.busy;

  // Momentos UI (z 46: above the story layer 45, below the splash 60).
  const momentsUI = createMomentsUI(root, moments, {
    camera,
    getDishRect: () => glCanvas.getBoundingClientRect(),
    lang: langNow,
    reduceMotion: rmNow,
    onPause: (on) => setPause('moment', on),
    getTargetRect: (id) => ui.targetRect(id),
    creaturePos: (id) => ui.creaturePos(id),
    // The brief and the dish's labels share one placement (src/ui/labelPlace.ts): never on top of each other.
    creatureBodies: () => ui.creatureBodies(),
    onBriefBox: (box) => ui.keepClear(box),
    // Gremlin v0.028 #6: a brief label never covers the pause card's «Seguir»; it waits for the card to go.
    briefHeld: () => ui.pauseCardOpen,
    speciesPortrait: (sid) => game.view().species.find((sp) => sp.id === sid)?.portrait ?? null,
    speciesInfo: (sid) => speciesInputFromView(game.view(), sid),
    onShowUpgrade: (id) => ui.reveal(`upgrade.${id}`),
    upgrades: () => game.view().upgrades,
    seenBehaviors: () => game.view().behaviorsSeen,
    // The behaviour guide's example species by the name the player knows it (once registered).
    knownName: (latin) => game.view().species.find((sp) => sp.catalogName === latin)?.name ?? null,
    // Sessions: no World grows pulsing, dividing or colony creatures (measured): the guide never lists them.
    reachableBehaviors: () => (game.view().cycle === 'sessions' ? REACHABLE_BEHAVIORS : null),
    onAction: (a) => {
      if (a === 'sterilize') game.actions.sterilizeDish?.();
    },
    onSound: (k) => {
      const u = MOMENT_SOUND[k];
      if (u) audio.playUI?.(u);
    },
  });
  momentsUIRef = momentsUI;
  // The second tap of a double tap on "¡Entendido!" must not open what lies under the card.
  moments.on('close', () => ui.guardTaps());
  let momentsLang = game.view().settings.lang;

  // Seed price: slot dots + "why it changed" chip next to the price, and the sheet behind ONE tap on the
  // pill. Both read the parts of view.seedPrice that exist (a ×1 or missing factor is not shown).
  const seedMeter = createSeedMeter(langNow);
  ui.seedMeterSlot.appendChild(seedMeter.el);
  seedMeterRef = seedMeter;
  const priceCore = createPriceSheet(root, { reduceMotion: rmNow });
  const explainSeed = (v: GameView) =>
    seedPriceSheetExplain(v, v.settings.lang, {
      onSeeDish: () => {
        priceCore.close();
        ui.reveal('upgrade.dish');
      },
    });
  const priceSheet: SeedPriceSheet = {
    get isOpen() {
      return priceCore.isOpen;
    },
    open(v) {
      const x = explainSeed(v);
      if (x) priceCore.open(x);
    },
    update(v) {
      if (!priceCore.isOpen) return;
      const x = explainSeed(v);
      if (x) priceCore.update(x);
    },
    close: () => priceCore.close(),
  };
  priceSheetRef = priceSheet;
  sheetOpen = () => priceSheet.isOpen || !!document.querySelector('.mo-bh-layer:not([hidden])');

  // Encargos: the badge lives in the objective bar; offers and celebrations hang from it.
  const encUI = createEncargoUI(root, encargos, {
    lang: langNow,
    reduceMotion: rmNow,
    // Offers tuck away while VELA talks (lines, choice, ending, or her task hint near the top of the dish),
    // a Momento is coming/open, a sheet / modal / the Bestiary covers the screen, a session card or a secret card is up.
    busy: () => storyBusy() || moments.isBusy() || momentsUI.busy || sheetOpen() || ui.blocked() || ui.drawerOpen || flowBusy() || secretShowing(),
    getTargetRect: (id) => ui.targetRect(id),
    onSound: (k) => audio.playUI?.(k === 'done' ? 'confirm' : 'open'),
  });
  encUI.mountBadge(ui.objectiveSlot);
  encargoShowing = () => encUI.busy;
  let encLang = game.view().settings.lang;

  // ── Lab sessions (docs/CICLO.md): the clock in the HUD, the Datos preview in the dock, the start card,
  // "¡Tiempo!", the summary and the research tree. The dish waits while any of their cards is open. ──
  const FLOW_SOUND: Record<SessionFlowSound, UISound | null> = {
    tick: 'tap',
    warn: 'hold',
    lastMinute: 'hold',
    timesUp: 'confirm',
    extend: 'buy',
    open: 'open',
    tally: 'tap',
    total: 'confirm',
    buy: 'buy',
    deny: 'deny',
    night: 'confirm',
    tap: 'tap',
    close: 'close',
    reveal: 'open',
  };
  // An old save turned into Datos: VELA's welcome card comes first, the start card after it (never two).
  const migrated = game.migration;
  let welcomeDone = !migrated;
  const flow: SessionFlow = createSessionFlow({
    root,
    dishDiameter: (lv) => dishDiameterFor(lv, dishQ.maxDiameter),
    holdStart: () => !welcomeDone,
    hudHost: ui.clockSlot,
    previewHost: ui.previewSlot,
    dish: ui.dishEl,
    game,
    bus,
    lang: langNow,
    reduceMotion: rmNow,
    // Only a request still to do (QA4 F-16: the card showed "Compra el Gotero" already bought).
    encargo: () => {
      const c = encargos.current();
      return c && c.progress.frac < 1 ? c.ask : null;
    },
    onSound: (k) => {
      const u = FLOW_SOUND[k];
      if (u) audio.playUI?.(u);
    },
    // The Datos preview explains itself in the shared price sheet ("¿Cómo se cuentan tus Datos?").
    onPreview: () => {
      const se = game.session;
      const fx = game.effects;
      const v = game.view();
      if (!se || !fx) return;
      const p = v.sessionPreview;
      const goal = p?.goal ? { name: nodeText(p.goal.id).name, missing: p.goal.missing } : null;
      priceCore.open(datosExplain(computeDatos(se, fx, 0), v.settings.lang, v.research?.night ?? 1, goal));
    },
    plates: () => moments.drainForSummary(),
    onPlate: (id) => void moments.replay(id),
    cultureReady: () => culture.lit && !culture.incubating,
    clockHold: () => story.holdsClock(),
  });
  flowRef = flow;
  // An old save turned into Datos: VELA says so once (game.migration is set only on that load).
  const welcome = createWelcomeCard(root, { lang: langNow, reduceMotion: rmNow });
  flowBusy = () => flow.busy || welcome.isOpen;
  welcomeOpen = () => welcome.isOpen;
  if (migrated)
    void welcome.show(game.research?.datos ?? migrated.refunded + migrated.gift).then(() => {
      welcomeDone = true;
    });
  let flowLang = game.view().settings.lang;

  // Secrets: inputs (keys, logo, long press, shake, strokes), effects over the dish, reveal cards.
  const secretInputs = attachSecretInputs(secrets, { essence: ui.essenceEl, dish: ui.dishEl });
  const secretsUI = createSecretsUI(ui.dishEl, secrets, {
    camera,
    lang: langNow,
    reduceMotion: rmNow,
    // A reveal card waits while a Momento card is open, VELA is talking (not during a task hint), or a
    // sheet / modal covers the dish (it would time out unseen behind it).
    // A secret found at boot (a full moon, the dish's birthday) waits for VELA's first words.
    // Never with a run's clock running (QA-4 N11, CLARIDAD2 §2.8): it waits for the clock to stop.
    hold: () =>
      momentsUI.busy ||
      (bridge?.storyShowing() ?? false) ||
      sheetOpen() ||
      ui.blocked() ||
      ui.drawerOpen ||
      flowBusy() ||
      encargoShowing() ||
      !introDone ||
      secretWaitsForRun(game.session),
    onSound: (k) => audio.playUI?.(k === 'secret' ? 'confirm' : 'open'),
    // iOS asks for the motion sensor from a tap (the basement's button): "shake" works there too.
    requestMotion: secretInputs.requestMotionPermission,
  });
  secretsUIRef = secretsUI;
  secretShowing = () => secretsUI.busy;
  strokesRef = createStrokeRecorder(secrets, { endOn: ui.dishEl });
  // The Bioluma logo (Settings → credits) counts knocks on the glass; the wake animation finds it by attribute.
  root.addEventListener('pointerup', (e) => {
    const logoEl = (e.target as Element | null)?.closest?.('.set-card.credits > span');
    if (!logoEl) return;
    logoEl.setAttribute('data-secret-logo', '');
    secrets.onLogoTap();
  });

  try {
    // Desktop GPUs handle full floats easily and match the CPU reference exactly;
    // phones keep the faster half-float default.
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    sim = createSimulation(glCanvas, {
      gridW,
      gridH,
      params: game.simParams,
      ...(coarse ? {} : { format: 'float' as const }),
    });
  } catch (err) {
    console.error(err);
    ui.showUnsupported(err instanceof Error ? err.message : String(err));
    return;
  }
  // Re-apply size now that the simulation exists.
  {
    const rect = glCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    if (rect.width > 0) {
      camera.setView(rect.width, rect.height);
      sim.resizeCanvas(Math.round(rect.width * dpr), Math.round(rect.height * dpr));
    }
  }

  // ── Esencia flies to the counter (ARTE-PULIDO A-5): motes from the paying creature to the HUD ──
  const hud = ui as UI & HudFx;
  const anchors: FxAnchors = {
    rect: (id) => (id === 'bestiary' ? null : (hud.hudAnchor?.(id) ?? null)),
    arrive: (id, n) => {
      if (id === 'essence' || id === 'datos') hud.pulseHud?.(id, n);
    },
  };
  const fly = new FlyLayer(root, {
    anchors: () => anchors,
    light: () => document.documentElement.dataset.theme === 'light',
    reduceMotion: () => reduceMotionNow,
    fallback: () => FLY_FALLBACK,
  });
  /** Screen point (viewport CSS px) of a grid point of the dish, with the camera's micro-motion. */
  const toClient = (x: number, y: number) => {
    const p = camera.gridToScreen(x, y);
    return { x: dishBox.left + p.x + dishFx.shake.x, y: dishBox.top + p.y + dishFx.shake.y };
  };
  // (ADR-030) No 'income' flights: sessions no longer emit it; the UI flies the light the player collects.
  /** A Spark that added seconds to the clock (sessionExtended 'golden' comes just before goldenCollected). */
  let sparkClockAt = -Infinity;
  bus.on('sessionExtended', (e) => {
    if (e.reason === 'golden') sparkClockAt = performance.now();
  });
  bus.on('goldenCollected', (e) => {
    if (dishBox.at < 0) return;
    // A-7: golden motes fly to where the reward is counted, after the 60 ms hold.
    const t = performance.now() + 60;
    const p = toClient(e.x, e.y);
    fly.launch(p.x, p.y, 'essence', '#ffd166', SPARK_MOTES, t);
    if (t - sparkClockAt < 300) fly.launch(p.x, p.y, 'clock', '#ffd166', SPARK_CLOCK_MOTES, t + 120);
  });
  // A finger on the dish (a drag, a long press): the living camera holds still (A-9).
  ui.dishEl.addEventListener('pointerdown', () => (dishFx.pointerDown = true), { passive: true });
  const fingerUp = () => (dishFx.pointerDown = false);
  window.addEventListener('pointerup', fingerUp, { passive: true });
  window.addEventListener('pointercancel', fingerUp, { passive: true });

  const detector = createDetector();
  // In a browser tab, back closes the open sheet, drawer, card or modal and stays in the game (Gremlin 2 #7).
  const platform: Platform = initPlatform({ onPause: () => save('sync'), layers: backLayers });
  platformRef = platform;
  game.setGridSize(gridW, gridH);
  audio.setDishSize?.(gridW, gridH);
  /** Glass deflection: swimmers turn away from the rim and from each other (src/sim/deflect.ts). */
  const deflector = new Deflector();
  /** The finger guides a swimmer (ADR-030 §2.5): rigid turns like the glass's, which always win (src/sim/steer.ts). */
  const steering = new Steering();
  /** Bodies moved on to the dish's current step for the deflector (async readback lag). */
  const extrapolator = new BodyExtrapolator();
  /** Push the rim to everything that uses it (sim mask, camera fit, detector fill, game spots, sound). */
  function applyDish(): void {
    const d = dishAnim.rim;
    sim!.setDish(d);
    camera.setDish(d, dishAnim.fit);
    detector.setDish(d);
    game.setDish(d);
  }
  applyDish();

  // The saved dish only fits the grid it was saved on. Without it (none saved, an import, or a Quality
  // change that resized the grid: RF-05) the session on the dish is given its starter / Nevera again.
  const dishRestored = !!saved.dish && saved.dishW === gridW && saved.dishH === gridH;
  if (dishRestored) sim.importState(saved.dish!, gridW, gridH);
  else game.dishLost();
  /** Grant offline progress for time spent away (closed app or long-hidden tab). */
  function grantOffline(away: number): void {
    if (away <= 60) return;
    const before = game.view().essence;
    game.applyOffline(away);
    const gained = game.view().essence - before;
    // Sessions run only while playing (no "while you were away" card; CLARIDAD B-13).
    if (gained > 0 && game.view().cycle !== 'sessions') ui.showOfflineCard(Math.min(away, 24 * 3600), gained);
    save();
  }
  if (saved.game && saved.savedAt) grantOffline(offlineSeconds(saved.savedAt));

  // Dish requests from the game (auto-seeder, rewards, extinction).
  bus.on('dishSeed', ({ specs }) => {
    specs.forEach((s) => sim!.seed(s));
    // A seed while the run waits (the Nevera's plants on the start card) incubates unlit.
    if (game.session?.phase === 'ready') culture.incubate(PREINCUBATE_STEPS);
  });
  // "¡Tiempo!": the sheets and cards opened from the dish close, so the summary is the one layer (QA4 F-05).
  bus.on('sessionEnd', () => {
    momentsUI.closeSheets();
    priceSheet.close();
    ui.closeTransient();
    ui.resetView();
    // A-12: the dish freezes under the stamp (the shader greys it), with a jolt of the camera.
    dishFx.shake.add(SHAKE.timesUp);
  });
  bus.on('sessionStart', () => {
    culture.incubate(PREINCUBATE_STEPS);
    // Every run starts on the whole dish (QA4 F-09: a child's taps left it zoomed in for good).
    ui.resetView();
  });
  // A refused tap (spacing rule, full nursery) always says why; nothing is charged and nothing lands.
  // 'tooClose': the UI draws a red ring and the reason at the spot. 'growing': the seed pill is grey
  // ("Espera…") and its reason chip says why, right above the price (no toast, no layout shift).
  let blockedHintAt = -Infinity;
  bus.on('seedBlocked', ({ reason }) => {
    if (reason !== 'growing') return;
    const now = performance.now();
    if (now - blockedHintAt < SEED_BLOCKED_HINT_MS) return;
    blockedHintAt = now;
    seedMeter.flash({ text: GAME_TEXT.seedGrowing[langNow()], dir: 0 });
  });
  function clearDish(): void {
    sim!.clear();
    detector.reset();
    deflector.reset();
    steering.reset();
    extrapolator.reset();
    epoch++; // drop snapshots requested before the clear
    reports.length = 0;
    dishFx.tracks.clear();
  }
  bus.on('dishClear', () => {
    runaway.reset();
    clearDish();
  });
  // Store achievements (Steam today; harmless no-op on the web).
  story.on('ending', ({ id }) => platform.unlockAchievement(endingAchievementId(id)));
  bus.on('achievement', ({ id }) => {
    platform.unlockAchievement(id);
    cosmetics.syncAchievements(doneAchievements());
  });
  const doneAchievements = () => game.view().achievements.filter((a) => a.done).map((a) => a.id);
  platform.syncAchievements(doneAchievements());
  // Secret achievements (hidden on Steam): one per secret + all of them (platforms/steam/achievements.json).
  const secretAchievements = () => {
    const found = secrets.list().filter((x) => x.found);
    const ids = found.map((x) => secretAchievementId(x.id));
    if (found.length >= secrets.total) ids.push('secretsAll');
    return ids;
  };
  platform.syncAchievements(secretAchievements());
  secrets.on('found', ({ secret }) => platform.unlockAchievement(secretAchievementId(secret.id)));
  secrets.on('allFound', () => platform.unlockAchievement('secretsAll'));

  // Cosmetics: free ones unlocked by achievements, equipped ones pushed to renderer, overlay,
  // portraits and music. Purely visual/audible (ADR-021).
  cosmetics.syncAchievements(doneAchievements());
  // Dish palette: the equipped cosmetic, unless a secret palette is picked in the basement (purely visual).
  let equippedLUT: Uint8Array | null = null;
  let secretLUT: Uint8Array | null = null;
  const pushLUT = () => sim?.setMatterLUT(secretLUT ?? equippedLUT ?? matterLUT());
  const cm = secrets.colormap();
  if (cm) secretLUT = colormapLUT(COLORMAPS[cm].stops);
  /**
   * The dish is always night, but in the light theme it rests on the light steel table of the art
   * direction (docs/ARTE.md §10: no dark frame nested in a dark card); the dish skin keeps its own colours.
   */
  type DishStyle = Parameters<NonNullable<typeof sim>['setRenderStyle']>[0];
  let dishStyle: DishStyle | null = null;
  const lightTable = hexToRgb(PALETTE.light.night).map((c) => c / 255) as [number, number, number];
  /**
   * The art direction's look (docs/ARTE.md §8.3, ART_RENDER_STYLE: frost-white glass, deeper night)
   * whenever the equipped dish theme is the default one; with the default palette too, its contour and
   * glow colours as well. A cosmetic dish theme or palette keeps its own colours.
   */
  function artStyle(st: DishStyle): DishStyle {
    const eq = cosmetics.entitlements;
    if (eq.equippedId('dish') !== DEFAULT_ITEM.dish) return st;
    const art = ART_RENDER_STYLE as unknown as DishStyle;
    const paletteDefault = eq.equippedId('palette') === DEFAULT_ITEM.palette;
    return {
      ...st,
      bg: art.bg,
      agarIn: art.agarIn,
      agarOut: art.agarOut,
      rim: art.rim,
      rimAmt: art.rimAmt,
      rimStyle: art.rimStyle,
      grid: art.grid,
      ...(paletteDefault ? { contour: art.contour, glowCore: art.glowCore, glowWide: art.glowWide, shadow: art.shadow } : {}),
    };
  }
  function pushDishStyle(): void {
    if (!sim || !dishStyle) return;
    const st = artStyle(dishStyle);
    // Light theme: a pale steel bench; the dish itself stays night (GDD §14).
    sim.setRenderStyle(document.documentElement.dataset.theme === 'light' ? { ...st, bg: lightTable } : st);
  }
  new MutationObserver(pushDishStyle).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  secrets.on('colormap', ({ colormap }) => {
    secretLUT = colormap ? colormapLUT(colormap.stops) : null;
    pushLUT();
  });
  cosmetics.bind({
    sim: {
      setMatterLUT: (lut) => {
        equippedLUT = lut;
        pushLUT();
      },
      setRenderStyle: (st) => {
        dishStyle = st;
        pushDishStyle();
      },
    },
    overlay: ui,
    portraits: { setPalette: (id, stops) => setPortraitPalette(id, stops) },
    audio,
  });
  cosmetics.entitlements.on('supporterWelcome', () => {
    if (extraJournal.add(SUPPORTER_JOURNAL.id)) bus.emit('journalNew', { id: SUPPORTER_JOURNAL.id, text: SUPPORTER_JOURNAL.text });
  });
  let stablePeak = 0;
  let epsPeak = 0;
  function reportStats(): void {
    const v = game.view();
    platform.reportStats({
      STAT_SEEDS: v.stats.seeds,
      STAT_SPECIES: v.species.length,
      STAT_CATALOG_SPECIES: v.species.filter((sp) => sp.catalogName).length,
      STAT_BEHAVIORS: v.behaviorsSeen.length,
      STAT_ERA: v.era,
      STAT_GENOME_NODES: v.genomeNodes.filter((n) => n.owned).length,
      STAT_STABLE_PEAK: stablePeak,
      STAT_EPS_PEAK: Math.floor(epsPeak),
      STAT_ESSENCE_LOG10: v.stats.totalEssence > 0 ? Math.floor(Math.log10(v.stats.totalEssence)) : 0,
      STAT_PLAY_MINUTES: Math.floor(v.stats.playTime / 60),
    });
  }
  // Species portraits: asynchronous GPU captures, never a synchronous readback in a frame (QA3 F2).
  // Games that queue their own requests (founder + re-captures) are drained after each tick; older
  // ones get one capture on 'speciesNew'.
  const portraitRequests = (game as { takePortraitRequests?: () => { speciesId: string; creatureId: number; x: number; y: number; size: number }[] })
    .takePortraitRequests;
  const capturePortrait = (speciesId: string, x: number, y: number, size: number, creatureId?: number) => {
    sim!
      .captureAsync(x, y, size)
      // The third argument (which creature) is optional: newer games use it to keep the best capture.
      .then((p) => (game.setSpeciesPortrait as (id: string, pat: typeof p, creatureId?: number) => void)(speciesId, p, creatureId))
      .catch((err) => console.warn('portrait capture failed', err));
  };
  if (!portraitRequests) {
    bus.on('speciesNew', ({ speciesId, x, y }) => capturePortrait(speciesId, x, y, Math.min(64, Math.ceil(sim!.params.R * 4))));
  }

  /** Run `fn` in an idle moment between frames (at the latest after AUTOSAVE_IDLE_TIMEOUT_MS). */
  const whenIdle = (fn: () => void): void => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => fn(), { timeout: AUTOSAVE_IDLE_TIMEOUT_MS });
    else setTimeout(fn, 0);
  };
  /**
   * Save. `dish`: 'sync' reads the dish now (page hidden, import, reset: rare, a hitch is fine),
   * 'none' writes the game state only (the 30 s autosave), or a dish read asynchronously.
   */
  function save(dish: 'sync' | 'none' | Uint8Array = 'sync'): void {
    if (!sim) return;
    if (importReloading) dish = 'none';
    let ok = false;
    try {
      const bytes = dish === 'sync' ? sim.exportState() : dish === 'none' ? undefined : dish;
      ok = writeSave(game.serialize(), bytes, sim.gridW, sim.gridH);
    } catch (err) {
      console.warn('save failed', err);
    }
    // Encargos keep their own key; snapshot it with every save so event counters ("catch 2 Sparks")
    // survive a reload between offers (the engine itself writes on offers and completions).
    try {
      localStorage.setItem(ENCARGOS_STORAGE_KEY, JSON.stringify(encargos.serialize()));
    } catch {
      /* storage blocked: the Encargos still work for this session */
    }
    if (!ok && !saveWarned) {
      saveWarned = true;
      bus.emit('toast', {
        text: {
          es: 'No se pudo guardar la partida en este navegador. Exporta tu partida desde Ajustes.',
          en: 'Could not save your game in this browser. Export it from Settings.',
        },
        kind: 'warn',
      });
    }
    if (ok) saveWarned = false;
  }

  // ── Main loop ──
  /**
   * Development / e2e builds only (the debug handle): run time faster so a player test can play
   * whole sessions (tests/e2e/session-play.mjs). `lockstep`: the detector reads every snapshot
   * synchronously (a software-rendered test browser). The game clock always follows the steps the dish
   * really ran (dishSeconds, QA4 F-02). Always { scale: 1, lockstep: false } in a release.
   */
  const debugTime = { scale: 1, lockstep: false, fx: 1, fxAuto: true };
  /**
   * The run's starter incubates unlit (ADR-027, RITMO §4.3; ARTE-PULIDO A-6): the Nevera's plants are
   * alive when the run starts, and nobody watched them race. Never ahead of the detector.
   */
  if (!dishRestored && game.session?.phase === 'ready') culture.incubate(PREINCUBATE_STEPS);
  // What frame() hands on every frame: one object each, filled in place (nothing allocated per frame).
  const revealCtx: RevealContext = { ready: false, running: false, momentPaused: false, hidden: false, stepping: false, wallDt: 0 };
  const dishFxArg = { grow: 0 };
  const clockArg = { stepped: 0, speed: 1, wallDt: 0, paused: false };
  const renderArg: Parameters<NonNullable<typeof sim>['render']>[0] = { camera, time: 0, quality: fxQuality };
  /**
   * Pacing of the unlit incubation's synchronous reads (src/sim/incubate.ts). Lockstep e2e builds run
   * LOCKSTEP_INCUBATE_BOUNDARIES boundaries a frame, each read (a software-rendered test browser spends
   * most of a frame drawing and would otherwise incubate for a minute).
   */
  const LOCKSTEP_INCUBATE_BOUNDARIES = 4;
  const pacers = new Map<boolean, IncubationPacer>();
  const incubation = (lockstep: boolean): IncubationPacer => {
    let p = pacers.get(lockstep);
    if (!p) {
      const fast = { minSteps: LOCKSTEP_INCUBATE_BOUNDARIES * DETECT_EVERY, minReads: LOCKSTEP_INCUBATE_BOUNDARIES };
      p = new IncubationPacer({ budgetMs: INCUBATE_FRAME_MS, every: DETECT_EVERY, maxSteps: REVEAL.hiddenBudget, ...(lockstep ? fast : {}) });
      pacers.set(lockstep, p);
    }
    return p;
  };
  const incubateIO: IncubationIO = {
    due: () => mustWaitForDetection(sim!.stepCount, detectedStep, DETECT_EVERY),
    read: () => {
      const s = sim!;
      detectedStep = s.stepCount;
      detect(s.snapshot());
      return s.lastReadWaitMs;
    },
    now: () => performance.now(),
  };
  // A step shader bakes its kernel in (~0.1–0.7 s to compile on a desktop, more on a phone): the kernels
  // of the Worlds this save has open are compiled behind the title screen, not in the frame a run in a
  // World with another kernel (Gigantes, R = 18) starts.
  whenIdle(() => {
    const r = game.research;
    if (!r || !sim || sim.contextLost) return;
    for (const w of unlockedWorlds(r)) sim.prewarmKernel(WORLD_BY_ID[w].params.R, WORLD_BY_ID[w].params.rings);
  });
  let last = performance.now();
  let acc = 0;
  /** Detector reports produced since the last game tick (async readbacks). */
  const reports: DetectorReport[] = [];
  let epoch = 0;
  let snapInFlight = false;
  /** Step of the last snapshot taken for the detector (the deflector steers from it). */
  let detectedStep = -1;
  /** True while stepping must wait for the snapshot of this boundary (src/sim/detectGate.ts). */
  function detectionDue(): boolean {
    const s = sim!;
    if (!mustWaitForDetection(s.stepCount, detectedStep, DETECT_EVERY)) return false;
    requestDetection();
    return mustWaitForDetection(s.stepCount, detectedStep, DETECT_EVERY);
  }
  let lastView = 0;
  /** The Tree was open at the last view refresh (its scenes end when it closes, QA-3 N6). */
  let treeWasOpen = false;
  let lastAudio = 0;
  let lastSave = performance.now();
  let lastDishSave = performance.now();
  let lastDraw = 0;
  let lastUiFrame = performance.now();
  let lastRate = -1;
  const start = last;

  let momentCardShown = false;
  let kernelWantSince = 0;
  let kernelWantKey = '';
  const sameRings = (a: readonly number[], b: readonly number[]): boolean => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  };
  /** Push calibration to the GPU: growth params at once, kernel changes debounced. Runs every frame: builds nothing unless something changed. */
  function syncParams(now: number): void {
    const want = game.simParams;
    const have = sim!.params;
    const growth = want.mu !== have.mu || want.sigma !== have.sigma || want.dt !== have.dt;
    const kernel = want.R !== have.R || !sameRings(want.rings, have.rings);
    if (!growth && !kernel) return;
    const patch: Partial<LeniaParams> = {};
    if (want.mu !== have.mu) patch.mu = want.mu;
    if (want.sigma !== have.sigma) patch.sigma = want.sigma;
    if (want.dt !== have.dt) patch.dt = want.dt;
    if (kernel) {
      const kernelKey = `${want.R}|${want.rings.join(',')}`;
      if (kernelKey !== kernelWantKey) {
        kernelWantKey = kernelKey;
        kernelWantSince = now;
      } else if (now - kernelWantSince >= KERNEL_DEBOUNCE_MS) {
        patch.R = want.R;
        patch.rings = [...want.rings];
      }
    }
    if (Object.keys(patch).length) sim!.setParams(patch);
  }

  /** Non-blocking detector readback; at most one in flight. */
  function requestDetection(): void {
    const s = sim!;
    if (snapInFlight || s.contextLost) return;
    detectedStep = s.stepCount;
    // Debug lockstep (tests only): a synchronous readback, so the detector sees every 10th step even
    // when the test browser renders far slower than the dish steps.
    if (debugTime.lockstep) {
      detect(s.snapshot());
      return;
    }
    snapInFlight = true;
    const myEpoch = epoch;
    s.snapshotAsync()
      .then((snap) => {
        if (myEpoch !== epoch) return;
        detect(snap);
      })
      .catch((err) => console.warn('snapshot failed', err))
      .finally(() => (snapInFlight = false));
  }
  /** Glass deflection and lysis counters (debug handle, e2e). */
  const dishStats = { turns: 0 };
  /** Species tints: the latest report's creatures with their species hue (extrapolated each frame). */
  const tintSrc: { id: number; x: number; y: number; vx: number; vy: number; r: number }[] = [];
  let tintStep = 0;
  const tintOut: { x: number; y: number; r: number; hue: number }[] = [];
  /** The tint entries, allocated once (RF-11: nothing is allocated per frame). */
  const TINT_MAX = 32;
  const tintPool = Array.from({ length: TINT_MAX }, () => ({ x: 0, y: 0, r: 0, hue: 0 }));
  /** Species hue of every registered creature (from the game's view, refreshed 10×/s). */
  const hueById = new Map<number, number>();
  /** Bodies of the latest snapshot (the matter tracks keep only these). */
  const trackIds = new Set<number>();
  function detect(snap: ReturnType<NonNullable<typeof sim>['snapshot']>): void {
    const s = sim!;
    const report = detector.update(snap, s.params);
    // Dissolve a maze nucleus while it is still small (src/sim/runaway.ts, docs/DISH.md §5b).
    const dish = dishAnim.rim;
    const caught = runaway.update(report, snap, s.params, dish);
    for (const e of caught.erase) s.erase(e.x, e.y, e.radius);
    if (caught.started.length) noteDissolved(caught.started[0]);
    if (import.meta.env.VITE_E2E === '1')
      for (const c of caught.started) console.info(`[dish] runaway dissolved #${c.id} (${c.reason}, mass ${c.mass.toFixed(0)}) at step ${s.stepCount}`);
    // Glass deflection (docs/DISH.md §4): turn swimmers away from the rim and from each other. Positions
    // move on by the steps run since the snapshot; every turn is told to the detector, so a bouncing
    // swimmer stays a swimmer (§7). Exploded matter and colonies are obstacles, never steered; the
    // spinner label is never used (real spinners are left alone by the deflector's curl filter).
    const live = [];
    for (const c of report.creatures) {
      if (c.state === 'dead') continue;
      live.push({ id: c.id, x: c.x, y: c.y, vx: c.vx, vy: c.vy, radius: c.radius, steerable: c.state !== 'exploded' && c.behavior !== 'colony' });
    }
    // Moved on to the step the dish is at now, with the heading the deflector's last turns gave them
    // (QA4 F-07: a stale heading put the pivot off the centroid and tore the starter apart).
    const bodies = extrapolator.bodies(live, report.step, s.stepCount);
    const turns = deflector.update(bodies, dish, s.stepCount, DETECT_EVERY);
    // The player's guide turns join the glass's (never the same body twice: the glass wins).
    const guide = steering.update(bodies, dish, s.stepCount, turns, DETECT_EVERY);
    if (guide.length) turns.push(...guide);
    extrapolator.noteTurns(turns);
    if (turns.length) {
      s.applyTurns(turns);
      for (const t of turns) detector.noteTurn(t.id, t.angle);
      dishStats.turns += turns.length;
    }
    // Tints follow the matter: the report's positions (a turned creature heads its new way from here).
    // Every body is kept; its hue is looked up each frame, so a species registered while the dish is
    // paused (its Momento card names the colour) is tinted at once, not at the next report.
    tintSrc.length = 0;
    trackIds.clear();
    for (const b of bodies) {
      const turned = turns.find((t) => t.id === b.id);
      const ca = turned ? Math.cos(turned.angle) : 1;
      const sa = turned ? Math.sin(turned.angle) : 0;
      const vx = b.vx * ca - b.vy * sa;
      const vy = b.vx * sa + b.vy * ca;
      tintSrc.push({ id: b.id, x: b.x, y: b.y, vx, vy, r: Math.max(s.params.R, 2.2 * b.radius) });
      // The overlay anchors rings, labels and the Momento focus to this same body (§3.7 spotlight drift).
      dishFx.tracks.set(b.id, b.x, b.y, vx, vy, s.stepCount);
      trackIds.add(b.id);
    }
    dishFx.tracks.retain(trackIds);
    tintStep = s.stepCount;
    reports.push(report);
  }
  /** Tints follow the creatures between reports (each frame, cheap: ≤ 32 entries). */
  function pushTints(): void {
    const s = sim!;
    const ahead = s.stepCount - tintStep;
    tintOut.length = 0;
    for (let i = 0; i < tintSrc.length && tintOut.length < TINT_MAX; i++) {
      const t = tintSrc[i];
      const hue = hueById.get(t.id);
      if (hue === undefined) continue;
      const o = tintPool[tintOut.length];
      o.x = t.x + t.vx * ahead;
      o.y = t.y + t.vy * ahead;
      o.r = t.r;
      o.hue = hue;
      tintOut.push(o);
    }
    s.setCreatureTints(tintOut);
  }
  /** Species hues of the creatures in the game's view (registered species only). */
  function refreshTints(v: GameView): void {
    hueById.clear();
    for (const c of v.creatures) if (c.hue !== undefined && c.state !== 'dead') hueById.set(c.id, c.hue);
  }

  let lysisToastAt = -Infinity;
  /** Backstop: dissolve matter the detector already calls exploded (src/app/lysis.ts). */
  function dissolveShapeless(report: DetectorReport): void {
    const targets = lysisTargets(report, sim!.params.R, DISH_OVERGROWN_FILL);
    if (!targets.length) return;
    for (const t of targets) sim!.erase(t.x, t.y, t.radius);
    noteDissolved(targets[0]);
  }
  /**
   * The one place where lysis is announced, one message per event: the first time it is the "Materia sin
   * forma" Momento at that spot (when explanations are on); after that, a short toast now and then.
   */
  function noteDissolved(at: { x: number; y: number }): void {
    game.noteLysis(at.x, at.y); // ADR-031: the first lysis ever teaches; the dish says it where it was
    ui.lysed?.(at.x, at.y);
    const now = performance.now();
    if (now - lysisToastAt < LYSIS_TOAST_MS) return;
    // First time: the card (or its brief label) says it, queued now or already on its way. Never also a toast.
    if (moments.notify('explode', { id: -1, x: at.x, y: at.y }) || moments.wouldShow('explode') || moments.isActive('explode')) {
      lysisToastAt = now;
      return;
    }
    if (game.cycle === 'sessions') return; // ADR-031: the dish's label is the one message
    // The long "why" only when no Momento card already explained shapeless matter (a brief label does not).
    const told = moments.mode === 'full' && moments.seen('explode');
    const first = lysisToastAt === -Infinity && !told;
    lysisToastAt = now;
    bus.emit('toast', {
      kind: 'warn',
      text: first
        ? {
            es: 'Dos semillas se fundieron sin forma. La disolví para salvar la placa.',
            en: 'Two seeds melted into shapeless matter. I dissolved it to save the dish.',
          }
        : { es: 'Disolví materia sin forma.', en: 'Dissolved shapeless matter.' },
    });
  }

  /**
   * Honest clock (QA4 F-02): when this device runs the dish clearly slower than real time, say once that
   * the clock counts dish time (it waits for the creatures; nothing is lost).
   */
  let paceDish = 0;
  let paceWall = 0;
  // Once per game, not per page load (QA-4 N12).
  const slowNote = new SlowDeviceNote(
    (() => {
      try {
        return localStorage;
      } catch {
        return null;
      }
    })(),
  );
  function noteDishPace(dishDt: number, wallDt: number): void {
    // (The clock waiting for the starter's incubation is not a slow device.)
    if (!slowNote.shouldTell() || game.session?.phase !== 'running' || isPaused() || document.hidden || culture.incubating) return;
    paceDish += dishDt;
    paceWall += wallDt;
    if (paceWall < SLOW_DISH_WINDOW_S) return;
    if (paceDish < SLOW_DISH_RATIO * paceWall) {
      slowNote.told();
      bus.emit('toast', { kind: 'info', text: SLOW_DEVICE_TEXT });
    }
    paceDish = 0;
    paceWall = 0;
  }

  // ── Dish effects (docs/ARTE-PULIDO.md §4): pulses, heartbeats, camera, freeze, grain, glint ──
  /** The dish's on-screen box, read at the start of a frame at most twice a second (no forced layout mid-frame). */
  const dishBox = { left: 0, top: 0, at: -1 };
  let reduceMotionNow = game.view().settings.reduceMotion;
  function dishEffects(s: NonNullable<typeof sim>, fxDt: number, now: number): void {
    if (now - dishBox.at > 500) {
      const r = glCanvas.getBoundingClientRect();
      dishBox.left = r.left;
      dishBox.top = r.top;
      dishBox.at = now;
    }
    dishFx.reduceMotion = reduceMotionNow;
    dishFx.simStep = s.stepCount;
    dishFx.freezeTarget = game.session?.phase === 'over' ? 1 : 0;
    dishFx.tick(fxDt);
    s.setPulses(dishFx.pulseA, dishFx.pulseB, dishFx.pulseN, dishFx.time);
    s.setForming(dishFx.form, dishFx.formN);
    s.setFreeze(dishFx.freeze);
    const sh = dishFx.shake;
    s.setCameraFx(sh.x, sh.y, sh.zoom, sh.breathX, sh.breathY);
    // A-3 grain: a new pattern 24 times a second (12 on low), frozen with Reduce motion.
    s.setGrain(reduceMotionNow ? 0 : Math.floor(dishFx.time * dishFx.profile.grainHz));
    // A-11 (high): a glint runs along the glass once every 20 s (static, faint, with Reduce motion).
    if (!dishFx.profile.glint) s.setGlint(0, 0);
    else if (reduceMotionNow) s.setGlint(0.5, 0.35);
    else {
      const u = (dishFx.time % GLINT_EVERY_S) / GLINT_SWEEP_S;
      s.setGlint(Math.min(1, u), u < 1 ? Math.sin(Math.PI * u) : 0);
    }
    fly.setMax(dishFx.profile.fly);
  }
  /** The culture is lit (A-6): a birth pulse without particles on every starter creature. */
  function lightCulture(): void {
    const ahead = sim!.stepCount - tintStep;
    for (const t of tintSrc) dishFx.pulse(t.x + t.vx * ahead, t.y + t.vy * ahead, t.r, PULSE.birth, LIFE.inhale, LIFE.inhaleS);
  }
  /** §6.1: frames over 22 ms for 2 s in a row step the effects down one profile (never the grid). */
  let slowFor = 0;
  function watchFxPace(now: number, dt: number): void {
    // The unlit incubation is a few seconds of deliberate GPU work at every run start: never judged
    // (it lowered the effects one profile per run on a mid-range phone, QA review of v0.019).
    if (!debugTime.fxAuto || fxQuality === 'low' || idle || document.hidden || culture.incubating) {
      slowFor = 0;
      return;
    }
    slowFor = dt * 1000 > FX_SLOW_FRAME_MS ? slowFor + dt : 0;
    if (slowFor < FX_SLOW_S) return;
    slowFor = 0;
    fxQuality = lowerProfile(fxQuality);
    dishFx.configure(fxQuality);
    if (import.meta.env.DEV || import.meta.env.VITE_E2E === '1') console.info(`[fx] effects profile lowered to ${fxQuality} at ${Math.round(now)} ms`);
  }

  function frame(now: number): void {
    const wallDt = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.25, wallDt);
    last = now;
    const s = sim!;
    syncParams(now);
    // A bigger dish bought in the tree: once the tree and the session cards are out of the way (the
    // player sees it), the rim and the camera ease out with a glow (1.5 s), before the next session's
    // first tap.
    const want = boughtDish();
    if (want.radius !== dishAnim.target.radius && !flowBusy()) dishAnim.setTarget(want, !rmNow());
    if (dishAnim.update(dt)) applyDish();
    dishFxArg.grow = dishAnim.glow;
    s.setDishFx(dishFxArg);
    pushTints();
    // A Momento eases the dish to a stop (1 → 0 in ~0.45 s) and back; at 0 it holds setPause('moment').
    const ts = momentsUI.timeScale();

    // The run's starter incubates unlit (ARTE-PULIDO A-6): never under a Momento's pause, the detector
    // still sees every 10th step it can (one readback in flight), and the game ticks with dt 0 (nothing
    // is paid while the run waits). Then the culture is lit and the pace climbs from rest.
    if (s.contextLost) culture.cancel();
    revealCtx.ready = game.session?.phase === 'ready';
    // A first seed does not cut the incubation short (ADR-027 v0.020): the clock counts dish time and the
    // regular steps wait for the starter's last hidden ones.
    revealCtx.running = game.session?.phase === 'running';
    revealCtx.momentPaused = pauseSources.has('moment');
    revealCtx.hidden = document.hidden;
    revealCtx.stepping = !isPaused() && !document.hidden;
    // Real time for the incubation's wall-time cap (a 5 fps frame is 0.2 s; a return from a hidden tab, ≤ 1 s).
    revealCtx.wallDt = Math.min(1, wallDt);
    const rv = culture.frame(dt, revealCtx);
    // Unlit, the detector reads each 10th step synchronously (nothing on screen waits for it), paced so
    // a read never waits for steps queued in the same frame (src/sim/incubate.ts); an asynchronous read
    // still in flight is waited for, so reports never arrive out of order.
    if (rv.incubateBudget > 0 && !snapInFlight && !s.contextLost) culture.ran(incubation(debugTime.lockstep).frame(s, rv.incubateBudget, incubateIO).ran);
    if (rv.lit) lightCulture();
    dishFx.matterFade = rv.fade;
    s.setMatterFade(rv.fade);

    let stepped = 0;
    // (While the culture incubates unlit, the incubation above is all the stepping.)
    if (!isPaused() && !document.hidden && !culture.incubating) {
      acc += dt * STEPS_PER_SEC * game.speed * ts * debugTime.scale * rv.pace;
      // Never fall into a spiral of death: cap work per frame.
      const whole = Math.floor(acc);
      const n = Math.min(whole, 4 * game.speed * debugTime.scale);
      acc -= whole; // any backlog beyond the cap is dropped, the sim just runs slower
      // Only the steps the dish really ran count (a lost GL context runs none: RF-08).
      stepped = stepDish(s, n, DETECT_EVERY, detectionDue, requestDetection);
    }
    // Feed every report so no died/exploded/divided event is lost; time advances once.
    const n = reports.length;
    for (let i = 0; i < n; i++) dissolveShapeless(reports[i]);
    for (let i = 0; i < n - 1; i++) game.tick(0, reports[i]);
    // Game time is DISH time (QA4 F-02): the steps the dish really ran this frame, so a slow phone gets a
    // slower clock instead of a starved dish (a 15 s run is always 15 s of dish life).
    clockArg.stepped = stepped;
    clockArg.speed = game.speed;
    clockArg.wallDt = dt * ts * debugTime.scale;
    clockArg.paused = isPaused();
    const gameDt = dishSeconds(clockArg);
    game.tick(gameDt, n ? reports[n - 1] : null);
    noteDishPace(gameDt, dt * ts * debugTime.scale);
    reports.length = 0;
    if (portraitRequests) for (const r of portraitRequests.call(game)) capturePortrait(r.speciesId, r.x, r.y, r.size, r.creatureId);

    // Steps/s the overlay extrapolates labels with (the e2e time scale included; 1 in a release).
    const rate = isPaused() ? 0 : STEPS_PER_SEC * game.speed * ts * debugTime.scale * rv.pace;
    if (rate !== lastRate) {
      lastRate = rate;
      (ui as { setSimRate?: (r: number) => void }).setSimRate?.(rate);
    }
    // Idle (no input for a minute, GDD §12): draw at 30 fps; the simulation keeps its real step rate.
    if (!idle || now - lastDraw >= IDLE_FRAME_MS - 2) {
      lastDraw = now;
      const uiDt = Math.min(0.25, (now - lastUiFrame) / 1000);
      dishEffects(s, uiDt * debugTime.fx, now);
      renderArg.time = (now - start) / 1000;
      renderArg.quality = fxQuality;
      s.render(renderArg);
      ui.frame(debugTime.fx === 1 ? (now - start) / 1000 : dishFx.time, uiDt * debugTime.fx);
      lastUiFrame = now;
      fly.frame(now);
      watchFxPace(now, dt);
    }

    let view: ReturnType<typeof game.view> | null = null;
    if (now - lastView > 100) {
      lastView = now;
      view = viewWithExtras();
      // Status pills: on every creature in Era 1 (setting), stepping aside while a Momento speaks (a card
      // or its brief label: one label at a time on the dish, docs/ARTE.md §10).
      ui.setCreatureLabels(moments.labelsOnAll(view.era), momentsUI.busy && moments.current() !== null);
      reduceMotionNow = view.settings.reduceMotion;
      ui.update(view);
      refreshTints(view);
      flow.update(view);
      // The Tree closed with one of its scenes on: it ends there instead of following the player (QA-3 N6). A
      // choice is put off (story.skip) and comes back in the Tree.
      const cur = story.current();
      if (endsWithTree(cur?.scene.id ?? null, treeWasOpen, flow.treeOpen, storyBeat()))
        for (let i = 0; i < 3 && story.current() && endsWithTree(story.current()!.scene.id, true, false, storyBeat()); i++) story.skip();
      treeWasOpen = flow.treeOpen;
      setPause('cards', flowBusy());
      const cp = clockPauses({ talking: story.talking, phase: game.session?.phase, sheet: ui.drawerOpen || sheetOpen() || ui.blocked() });
      setPause('story', cp.story);
      setPause('sheet', cp.sheet);
      // A paused Momento card is the one message on screen: the Encargo bar steps back under it (on a wide
      // screen the card beside the dish reached the bar's end).
      if (momentsUI.cardOpen !== momentCardShown) {
        momentCardShown = momentsUI.cardOpen;
        root.classList.toggle('mo-card-open', momentCardShown);
      }
      seedMeter.update(view);
      priceSheet.update(view);
      if (view.settings.lang !== flowLang) {
        flowLang = view.settings.lang;
        flow.relabel();
      }
      if (view.settings.lang !== storyLang) {
        storyLang = view.settings.lang;
        storyUI.relabel();
      }
      if (view.settings.lang !== momentsLang) {
        momentsLang = view.settings.lang;
        momentsUI.relabel();
      }
      if (view.settings.lang !== encLang) {
        encLang = view.settings.lang;
        encUI.relabel();
      }
    }
    if (now - lastAudio > 1000) {
      lastAudio = now;
      const v = view ?? game.view();
      stablePeak = Math.max(stablePeak, v.creatures.filter((c) => c.state === 'stable').length);
      epsPeak = Math.max(epsPeak, v.essencePerSec);
      const st = v.settings;
      audio.setVolumes(st.sfxVolume, st.musicVolume, st.muted);
      audio.setState({
        eps: v.essencePerSec,
        species: v.species.length,
        creatures: v.creatures.filter((c) => c.state === 'stable').length,
        era: v.era,
        behaviors: v.behaviorsSeen.length,
        paused: pauseSources.has('user'),
      });
      const isIdle = now - lastInteraction > IDLE_AFTER_MS;
      if (isIdle !== idle) {
        idle = isIdle;
        audio.setIdle(idle);
      }
    }
    if (now - lastSave > AUTOSAVE_MS) {
      lastSave = now;
      // Game state every 30 s; the dish (a GPU readback) every 5 min, asynchronously (QA3 F2). Never
      // inside this frame: in idle time, the check of the stored copy and the write as two short tasks.
      if (now - lastDishSave > DISH_SAVE_MS && !s.contextLost) {
        lastDishSave = now;
        s.exportStateAsync()
          .then((bytes) => whenIdle(() => save(bytes)))
          .catch(() => whenIdle(() => save('none')));
      } else
        whenIdle(() => {
          verifyStoredGame();
          whenIdle(() => save('none'));
        });
      whenIdle(reportStats);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.addEventListener('pointerdown', () => (lastInteraction = performance.now()), { passive: true });
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      save();
      audio.suspend();
    } else {
      last = performance.now();
      if (hiddenAt) grantOffline(offlineSeconds(hiddenAt));
      hiddenAt = 0;
      audio.resume();
    }
  });
  window.addEventListener('pagehide', () => save('sync'));

  // Debug handle for development and e2e builds only.
  if (import.meta.env.DEV || import.meta.env.VITE_E2E === '1') {
    integrity.guardDebugHandle(window, 'bioluma', {
      game,
      sim,
      detector,
      camera,
      bus,
      story,
      cosmetics,
      ui,
      storyUI,
      moments,
      momentsUI,
      priceSheet,
      encargos,
      encUI,
      secrets,
      secretsUI,
      flow,
      debugTime,
      dishStats,
      dishAnim,
      dishFx,
      culture,
      fly,
    });
  }
  leaderboard?.startAutoSubmit();

  if (platform.shouldRegisterServiceWorker()) registerServiceWorker();
}

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || __SINGLE_FILE__) return;
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('sw failed', err));
}

declare const __SINGLE_FILE__: boolean;

boot();
