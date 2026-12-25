import { foleyAudio } from '../audio/foleyAudio';
import { type ApexFusionDef, APEX_FUSION_MAP, getEligibleApexFusions } from '../game/apexFusions';
import { type AscensionProfile, getAscensionProfile } from '../game/ascension';
import { LIVERY_MAP } from '../game/campaign';
import { MODULE_CATALOG, MODULE_MAP } from '../game/catalog';
import { computeResearchRank } from '../game/economy';
import { computeActiveSynergies, SYNERGY_MAP } from '../game/synergies';
import { computeTechTreeBonuses, type TechTreeBonuses } from '../game/techTree';
import {
  computeHullMilestoneTier,
  type EngineeringTrialDef,
  getHullRecord,
  OVERLOADED_RELIC_MAP,
  OVERLOADED_RELICS,
  type OverloadedRelicDef,
  TRENCH_BRANCH_MAP,
  TRENCH_BRANCHES,
  type TrenchBranchDef,
  type TrenchBranchId,
  TRIAL_MAP,
} from '../game/trials';
import type {
  CargoChunkItem,
  DiveMode,
  HudTelemetry,
  ModuleDef,
  OreId,
  RunSummary,
  SaveDataV1,
  SynergyTag,
} from '../game/types';
import { getStratumForDepth, HULL_MAP, ORE_MAP, STRATA } from '../game/worldData';
import { f7Bridge } from '../native/f7Bridge';
import { ObjectPool, SpatialHashGrid } from './spatialGrid';
import { type SpriteDrawItem, WebGL2NormalRenderer } from './webglRenderer';
import {
  hashSeedString,
  PIXELS_PER_METER,
  TrenchWorldGenerator,
  WORLD_WIDTH,
  type WorldEntity,
} from './worldGen';

interface Particle {
  active: boolean;
  kind: 'bubble' | 'shard' | 'spark' | 'silt' | 'thermal' | 'text';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  text?: string;
}

interface Projectile {
  active: boolean;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  life: number;
  color: string;
  voltaicChains: number;
  isCrit: boolean;
}

interface SonarRing {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  isShockwave: boolean;
}

interface ArcBolt {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}

interface DropOre {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'ore' | 'repair' | 'o2';
  oreId?: OreId;
  life: number;
}

interface RockslideWarning {
  x: number;
  timer: number;
  maxTimer: number;
}

interface RisingCapsule {
  active: boolean;
  x: number;
  y: number;
  vy: number;
}

export interface BeaconDraftChoice {
  module: ModuleDef;
  nextTier: 1 | 2 | 3;
  synergyUnlockHint: string | null;
}

export interface BeaconChoiceState {
  beaconId: number;
  depthM: number;
  bankedCredits: number;
  choices: BeaconDraftChoice[];
  apexFusion?: ApexFusionDef | null;
  bonusChoiceUsed: boolean;
  rerollUsed?: boolean;
  freeRerollAvailable?: boolean;
  isGauntletIntermission?: boolean;
  gauntletNextWave?: number;
}

export interface RelayEventState {
  relayId: number;
  depthM: number;
  dataCredits: number;
}

export interface BranchForkState {
  stratumIndex: number;
  depthM: number;
  options: [TrenchBranchDef, TrenchBranchDef];
}

export interface FabBenchState {
  benchId: number;
  depthM: number;
  upgradeableModule: { id: string; name: string; nextTier: 2 | 3 } | null;
  cargoKg: number;
  cargoValue: number;
  relicOptions: [OverloadedRelicDef, OverloadedRelicDef];
}

export interface DiveCallbacks {
  onHudUpdate: (hud: HudTelemetry) => void;
  onBeaconOpen: (state: BeaconChoiceState) => void;
  onRelayOpen: (state: RelayEventState) => void;
  onBranchForkOpen: (state: BranchForkState) => void;
  onFabBenchOpen: (state: FabBenchState) => void;
  onEmergencyOffer: (reason: string) => void;
  onRunEnd: (summary: RunSummary) => void;
  onDiscoverOre: (oreId: OreId) => void;
  onDiscoverModule: (moduleId: string) => void;
  onDiscoverApexFusion: (apexId: string) => void;
  onBossDefeated: (bossId: string) => void;
}

const FIXED_DT = 1 / 60;
const STRATUM_PAYOUT_MULT = [1.0, 1.32, 1.75, 2.30, 3.10];

const STRATUM_MECHANIC_LABELS = [
  'CROSS-CURRENT DRIFT',
  'SONIC ECHO RESONANCE',
  'MAGNETIC HULL DRAG',
  'GEOTHERMAL VENT SURGE',
  'HADAL CRUSH DARKNESS',
];

// Smooth optical water color stops for continuous depth absorption (ZERO snapping or tile seams!)
const DEPTH_COLORS: Array<{
  depthM: number;
  top: [number, number, number];
  bot: [number, number, number];
  cliffFar: [number, number, number];
  cliffNear: [number, number, number];
  vein: [number, number, number];
}> = [
  { depthM: 0,    top: [54, 206, 222], bot: [14, 128, 152], cliffFar: [14, 92, 108],  cliffNear: [22, 68, 78],  vein: [48, 224, 222] },
  { depthM: 300,  top: [16, 102, 124], bot: [8, 52, 72],    cliffFar: [9, 44, 58],    cliffNear: [14, 34, 46],  vein: [44, 154, 245] },
  { depthM: 800,  top: [10, 48, 62],   bot: [6, 24, 34],    cliffFar: [14, 28, 34],   cliffNear: [24, 26, 28],  vein: [204, 142, 48] },
  { depthM: 1500, top: [18, 26, 32],   bot: [46, 18, 10],   cliffFar: [26, 16, 14],   cliffNear: [18, 11, 11],  vein: [255, 104, 26] },
  { depthM: 2500, top: [7, 14, 28],    bot: [3, 6, 14],     cliffFar: [8, 13, 24],    cliffNear: [5, 8, 16],    vein: [36, 238, 162] },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(c1: [number, number, number], c2: [number, number, number], t: number): string {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
}

function sampleDepthPalette(depthM: number) {
  for (let i = 0; i < DEPTH_COLORS.length - 1; i++) {
    const a = DEPTH_COLORS[i];
    const b = DEPTH_COLORS[i + 1];
    if (depthM <= b.depthM) {
      const t = Math.max(0, Math.min(1, (depthM - a.depthM) / (b.depthM - a.depthM)));
      return {
        top: lerpRgb(a.top, b.top, t),
        bot: lerpRgb(a.bot, b.bot, t),
        cliffFar: lerpRgb(a.cliffFar, b.cliffFar, t),
        cliffNear: lerpRgb(a.cliffNear, b.cliffNear, t),
        vein: lerpRgb(a.vein, b.vein, t),
        ambient: Math.max(0.14, 0.88 - Math.min(1, depthM / 2200) * 0.74),
      };
    }
  }
  const last = DEPTH_COLORS[DEPTH_COLORS.length - 1];
  return {
    top: lerpRgb(last.top, last.top, 0),
    bot: lerpRgb(last.bot, last.bot, 0),
    cliffFar: lerpRgb(last.cliffFar, last.cliffFar, 0),
    cliffNear: lerpRgb(last.cliffNear, last.cliffNear, 0),
    vein: lerpRgb(last.vein, last.vein, 0),
    ambient: 0.14,
  };
}

export class DiveEngine {
  private renderer: WebGL2NormalRenderer;
  private fxCtx: CanvasRenderingContext2D;
  private bgCtx: CanvasRenderingContext2D;
  private bargeImg = new Image();
  private bubbleImg = new Image();
  private repairImg = new Image();
  private o2Img = new Image();
  private megaImgs: HTMLImageElement[] = [];

  private rafId = 0;
  private lastTs = 0;
  private accumulator = 0;
  private renderFrameCounter = 0;
  private paused = false;
  private running = false;
  private elapsedSec = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private hudEmitAccum = 0;

  // Run Config
  private save: SaveDataV1;
  private mode: DiveMode;
  private callbacks: DiveCallbacks;
  private worldGen: TrenchWorldGenerator;
  private hullTintRgb: [number, number, number];
  private ascProfile: AscensionProfile;
  private techBonuses: TechTreeBonuses;
  private activeTrial: EngineeringTrialDef | null;
  private activeBranch: TrenchBranchDef | null = null;
  private forkedStrata = new Set<number>();
  private seedCode: string;

  // Splashdown, Hoist Extraction, Boss Intro & Gauntlet State
  private splashdownTimer = 0;
  private hoistingTimer = 0;
  private pendingHoistReason = '';
  private bossIntroTimer = 0;
  private bossIntroCard: { name: string; code: string; stratumIndex: number } | null = null;
  private drillHeat = 0;
  private recoilPulse = 0;
  private autoHydrophoneTimer = 0;
  private autoBulkheadUsed = false;
  private freeRerollUsed = false;
  private gauntletWaveIdx = 0;
  private gauntletWavePending = false;

  // Player Submersible State
  private px = WORLD_WIDTH * 0.5;
  private py = 74;
  private pvx = 0;
  private pvy = 0;
  private aimAngle = Math.PI * 0.5;
  private visualTilt = 0;
  private hull = 115;
  private maxHull = 115;
  private oxygen = 135;
  private maxOxygen = 135;
  private battery = 115;
  private maxBattery = 115;
  private pressureRatingM = 350;
  private drillPower = 1.0;
  private drillRadius = 38;
  private thrustPower = 1.0;
  private cargoWeightMitigation = 0;
  private ballastPower = 1.0;
  private sonarRadius = 245;
  private sonarCooldownSec = 4.0;
  private headlampRange = 305;
  private headlampHalfAngle = 0.54;
  private weaponDamage = 24;
  private weaponCooldownSec = 0.44;
  private voltaicChains = 0;
  private magnetRadius = 86;
  private maxCargoKg = 52;
  private droneCount = 0;
  private oreValueMult = 1.0;
  private thermalResist = 0;
  private hullRepairRate = 0;

  // Module Installations, MK-I/II/III Overclock Tiers, Apex Fusions & Overloaded Relics!
  private installedIds: string[] = [];
  private moduleTiers = new Map<string, number>();
  private activeApexIds: string[] = [];
  private activeOverloadedRelics: OverloadedRelicDef[] = [];

  // Run Telemetry & Counters
  private cargoKg = 0;
  private totalCargoKgExtracted = 0;
  private cargoValue = 0;
  private runCredits = 0;
  private runScrap = 0;
  private oresMined = 0;
  private cratesBroken = 0;
  private vaultsBreached = 0;
  private relaysActivated = 0;
  private branchesTaken = 0;
  private locksCracked = 0;
  private maxDepthM = 0;
  private bossesDestroyed = 0;
  private minesCleared = 0;
  private turretsDisabled = 0;
  private beaconsDocked = 0;
  private cargoChunks: CargoChunkItem[] = [];
  private nextChunkId = 1;
  private emergencySealUsed = false;
  private capsulesLeft = 1;
  private risingCapsule: RisingCapsule = { active: false, x: 0, y: 0, vy: 0 };
  private nearBeaconId: number | null = null;
  private nearRelayId: number | null = null;
  private nearFabBenchId: number | null = null;
  private activeLockProgress: number | null = null;
  private lockedTargetId: number | null = null;
  private lastStratumIdx = 1;
  private stratumBanner: { index: number; name: string; depthLabel: string } | null = null;
  private stratumBannerTimer = 0;
  private miningCombo = 0;
  private miningComboTimer = 0;
  private announcedBossIds = new Set<number>();

  // Combat & Action States
  private sonarCd = 0;
  private weaponCd = 0;
  private ballastCd = 0;
  private ballastBoostTimer = 0;
  private shieldTimer = 0;
  private drillSurgeTimer = 0;
  private isDrilling = false;
  private holdingFire = false;
  private invulnTimer = 0;
  private hitStopTimer = 0;
  private screenShake = 0;
  private inThermalPlume = false;
  private crushOverclock = false;
  private playerHitFlash = 0;
  private rockslideSpawnTimer = 7.5;
  private nextDynamicId = 900_000;

  // Dynamic AI States
  private mineFuse = new Map<number, number>();
  private droneState = new Map<number, { mode: 'patrol' | 'charge' | 'lunge' | 'overheat'; timer: number; lx: number; ly: number }>();
  private bossState = new Map<number, { phase: 1 | 2; mode: 'sweep' | 'spiral' | 'charge' | 'vulnerable'; timer: number; spiralAng: number }>();

  // Controls & Camera
  private joyX = 0;
  private joyY = 0;
  private followTarget: { x: number; y: number } | null = null;
  private keys = new Set<string>();
  private camX = 0;
  private camY = 0;
  private viewW = WORLD_WIDTH;
  private viewH = 880;
  private cssW = 390;
  private cssH = 844;

  // World & Pro-Grade Zero-Allocation Engine Pools + Spatial Hash Grid
  private entities: WorldEntity[] = [];
  private spatialGrid = new SpatialHashGrid<WorldEntity>(110);
  private particlePool: ObjectPool<Particle>;
  private projectilePool: ObjectPool<Projectile>;
  private sonarRingPool: ObjectPool<SonarRing>;
  private arcBoltPool: ObjectPool<ArcBolt>;
  private dropOrePool: ObjectPool<DropOre>;
  private rockslideWarnings: RockslideWarning[] = [];
  private siltMotes: Array<{ x: number; y: number; r: number; spd: number }> = [];

  constructor(
    bgCanvas: HTMLCanvasElement,
    glCanvas: HTMLCanvasElement,
    fxCanvas: HTMLCanvasElement,
    save: SaveDataV1,
    mode: DiveMode,
    startDepthM: number,
    callbacks: DiveCallbacks,
    customSeedCode?: string,
    trialId?: string
  ) {
    this.save = save;
    this.mode = mode;
    this.callbacks = callbacks;
    this.bgCtx = bgCanvas.getContext('2d')!;
    this.renderer = new WebGL2NormalRenderer(glCanvas);
    this.fxCtx = fxCanvas.getContext('2d')!;
    this.hullTintRgb = (LIVERY_MAP[save.selectedLivery] ?? LIVERY_MAP.survey_yellow).tintRgb;
    this.techBonuses = computeTechTreeBonuses(save.techTreeUnlocked);
    this.capsulesLeft = this.techBonuses.maxCapsules;
    this.activeTrial = mode === 'trial' && trialId ? (TRIAL_MAP[trialId] ?? null) : null;
    const effectiveAsc = this.activeTrial?.modifiers.ascensionOverride ?? save.selectedAscension;
    this.ascProfile = getAscensionProfile(effectiveAsc);

    this.bargeImg.src =
      save.settings.theme === 'dark' ? './assets/art/barge_vessel_night.webp' : './assets/art/barge_vessel_day.webp';
    this.bubbleImg.src = './assets/vfx/vfx_bubble.png';
    this.repairImg.src = './assets/vfx/pickup_repair.png';
    this.o2Img.src = './assets/vfx/pickup_o2.png';

    for (const src of [
      './assets/art/mega_ship_bow.webp',
      './assets/art/mega_bridge_truss.webp',
      './assets/art/mega_pipeline.webp',
      './assets/art/mega_fault_arch.webp',
    ]) {
      const im = new Image();
      im.src = src;
      this.megaImgs.push(im);
    }

    // Initialize Zero-Allocation Object Pools
    this.particlePool = new ObjectPool<Particle>(320, () => ({
      active: false,
      kind: 'bubble',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      life: 0,
      maxLife: 1,
      color: '#ffffff',
    }));
    this.projectilePool = new ObjectPool<Projectile>(160, () => ({
      active: false,
      fromPlayer: true,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      damage: 10,
      life: 0,
      color: '#FFD358',
      voltaicChains: 0,
      isCrit: false,
    }));
    this.sonarRingPool = new ObjectPool<SonarRing>(36, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 10,
      maxRadius: 120,
      alpha: 0,
      color: '#34F4EC',
      isShockwave: false,
    }));
    this.arcBoltPool = new ObjectPool<ArcBolt>(32, () => ({
      active: false,
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      life: 0,
    }));
    this.dropOrePool = new ObjectPool<DropOre>(72, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      kind: 'ore',
      life: 0,
    }));

    // Floating marine snow / illuminated silt motes
    for (let i = 0; i < 42; i++) {
      this.siltMotes.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * 1000,
        r: 1.1 + Math.random() * 1.9,
        spd: 6 + Math.random() * 14,
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const cleanSeed = customSeedCode?.trim().toUpperCase();
    this.seedCode =
      cleanSeed && cleanSeed.length >= 2
        ? cleanSeed
        : mode === 'daily'
        ? `DAILY-${today}`
        : mode === 'gauntlet'
        ? `GAUNT-${(Date.now() % 9000 + 1000).toString(36).toUpperCase()}`
        : `TRENCH-${Math.floor(1000 + Math.random() * 8999)}`;
    const seed = hashSeedString(this.seedCode);
    this.worldGen = new TrenchWorldGenerator(seed, mode, this.ascProfile.level, {
      mineDensityMult: this.activeTrial?.modifiers.mineDensityMult,
      turretDensityMult: this.activeTrial?.modifiers.turretDensityMult,
    });

    // Pre-equip permanent Drydock Starter Module Loadout slots (1 slot base, 2 at Research Rank 8+)
    const maxSlots = computeResearchRank(save).rank >= 8 ? 2 : 1;
    for (const modId of (save.starterLoadout ?? []).slice(0, maxSlots)) {
      if (MODULE_MAP[modId]) {
        this.moduleTiers.set(modId, 1);
        this.installedIds.push(modId);
      }
    }
    // Trial 11 (Prototype Synthesis Test) seeds 2 extra complementary starter modules if loadout is light
    if (this.activeTrial?.id === 'trial_apex_lab' && this.installedIds.length < 2) {
      for (const fallbackId of ['drills_01', 'weapons_01']) {
        if (!this.moduleTiers.has(fallbackId) && MODULE_MAP[fallbackId]) {
          this.moduleTiers.set(fallbackId, 2);
          this.installedIds.push(fallbackId);
        }
      }
    }

    this.recomputeStats(true);

    if (mode === 'gauntlet') {
      this.py = 180;
      this.camY = 0;
      this.gauntletWaveIdx = 0;
      this.worldGen.spawnGauntletWave(0, this.entities);
      this.maxDepthM = 285;
      this.splashdownTimer = 0.75;
      this.pvy = 130;
    } else {
      const effectiveStart = this.activeTrial ? this.activeTrial.startDepthM : startDepthM;
      const clampedStartM = Math.max(0, Math.min(2500, effectiveStart));
      if (clampedStartM === 0) {
        // Seamless Animated Splashdown Launch directly from the 3D Surface Research Barge!
        this.py = 18;
        this.pvy = 185;
        this.splashdownTimer = 1.05;
        this.camY = 0;
      } else {
        this.py = 78 + clampedStartM * PIXELS_PER_METER;
        this.camY = Math.max(0, this.py - 320);
      }
      this.maxDepthM = clampedStartM;
      this.lastStratumIdx = getStratumForDepth(clampedStartM).index;
      this.worldGen.ensureChunksAround(this.py, this.entities);
    }
  }

  public resize(cssW: number, cssH: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    this.viewW = WORLD_WIDTH;
    this.viewH = WORLD_WIDTH * (this.cssH / this.cssW);

    for (const ctx of [this.bgCtx, this.fxCtx]) {
      const c = ctx.canvas;
      const pw = Math.round(this.cssW * dpr);
      const ph = Math.round(this.cssH * dpr);
      if (c.width !== pw || c.height !== ph) {
        c.width = pw;
        c.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.renderer.resize(this.cssW, this.cssH, dpr);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    this.accumulator = 0;
    foleyAudio.unlock();
    foleyAudio.setAmbientMode('underwater');
    foleyAudio.playBallastPurge();
    foleyAudio.playVoiceCallout('vo_launch', 5000);

    // Burst splashdown foam bubbles!
    for (let i = 0; i < 24; i++) {
      this.spawnParticle(
        'bubble',
        this.px + (Math.random() - 0.5) * 56,
        58 + Math.random() * 24,
        (Math.random() - 0.5) * 110,
        -25 - Math.random() * 55,
        4 + Math.random() * 7,
        0.9 + Math.random() * 0.8,
        '#D6FCFF'
      );
    }

    if (this.mode === 'gauntlet') {
      this.stratumBanner = { index: 1, name: 'DEEP-CORE GAUNTLET', depthLabel: 'WAVE 1 / 5 · BOSS RUSH' };
      this.stratumBannerTimer = 2.8;
    } else {
      const st = getStratumForDepth(this.maxDepthM);
      this.stratumBanner = {
        index: st.index,
        name: st.name,
        depthLabel: st.index < 5 ? `${st.minDepthM}m – ${st.maxDepthM}m` : `${st.minDepthM}m+ HADAL`,
      };
      this.stratumBannerTimer = 2.6;
    }

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.rafId = requestAnimationFrame(this.loop);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.dispose();
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (!p) {
      this.lastTs = performance.now();
      this.accumulator = 0;
    }
  }

  public setHoldingFire(holding: boolean): void {
    this.holdingFire = holding;
    if (holding) this.triggerDrillHarpoon();
  }

  public setJoystick(nx: number, ny: number): void {
    const len = Math.hypot(nx, ny);
    if (len > 1) {
      this.joyX = nx / len;
      this.joyY = ny / len;
    } else {
      this.joyX = nx;
      this.joyY = ny;
    }
  }

  public setFollowPointer(screenX: number | null, screenY: number | null): void {
    if (screenX === null || screenY === null) {
      this.followTarget = null;
      return;
    }
    this.followTarget = {
      x: this.camX + (screenX / this.cssW) * this.viewW,
      y: this.camY + (screenY / this.cssH) * this.viewH,
    };
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerSonar();
    } else if (e.code === 'KeyE' || e.code === 'KeyF') {
      this.holdingFire = true;
      this.triggerDrillHarpoon();
    } else if (e.code === 'KeyQ' || e.code === 'ShiftLeft') {
      this.triggerBallastPurge();
    } else if (e.code === 'KeyC') {
      this.launchSalvageCapsule();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'KeyE' || e.code === 'KeyF') {
      this.holdingFire = false;
    }
  };

  private hasApexPerk(perk: ApexFusionDef['perkKey']): boolean {
    return this.activeApexIds.some((id) => APEX_FUSION_MAP[id]?.perkKey === perk);
  }

  private recomputeStats(resetVitals: boolean): void {
    const hullDef = HULL_MAP[this.save.selectedHull] ?? HULL_MAP.hull_scout;
    const masteryStars = this.save.hullMastery?.[hullDef.id] ?? 0;
    const hullMilestone = computeHullMilestoneTier(getHullRecord(this.save, hullDef.id));
    const masteryMult = 1 + masteryStars * 0.08 + hullMilestone.bonusPct / 100;
    const research = computeResearchRank(this.save);
    const tb = this.techBonuses;
    const tm = this.activeTrial?.modifiers;
    const up = this.save.permanentUpgrades;
    const uniqueDefs = Array.from(this.moduleTiers.keys())
      .map((id) => MODULE_MAP[id])
      .filter(Boolean);
    const synergies = computeActiveSynergies(uniqueDefs, hullDef.starterTag);

    let drillBonusPct = up.drillTorque * 14 + research.drillBonusPct + tb.drillPowerPct;
    let drillRadAdd = 0;
    let maxHullAdd = up.hullReinforcement * 26 + tb.maxHullAdd;
    let pressureAdd = up.hullReinforcement * 150 + tb.pressureRatingAdd;
    let maxO2Add = up.oxygenTanks * 26 + tb.maxOxygenAdd;
    let maxBatAdd = up.batteryCells * 24;
    let thrustPct = up.winchMotors * 8;
    let weightMit = up.cargoCompressors * 5 + tb.weightMitPct;
    let ballastPct = up.winchMotors * 10;
    let sonarAdd = tb.sonarRadiusAdd;
    let sonarCdMult = tm?.sonarCooldownMult ?? 1.0;
    let lampRangeAdd = tb.headlampRangeAdd;
    let lampSpreadAdd = 0;
    let weapDmgAdd = up.drillTorque * 3 + tb.weaponDamageAdd;
    let weapCdMult = tb.weaponCooldownMult;
    let chains = tb.voltaicChainsAdd;
    let magAdd = tb.magnetRadiusAdd;
    let cargoAdd = up.cargoCompressors * 18 + tb.cargoKgAdd;
    let drones = tb.bonusDrones;
    let oreValPct = research.oreBonusPct + tb.oreValuePct;
    let thermRes = tb.thermalResistPct;
    let repair = 0;

    const apply = (st: ModuleDef['stats'], mult = 1) => {
      if (st.drillPower) drillBonusPct += st.drillPower * mult;
      if (st.drillRadius) drillRadAdd += st.drillRadius * mult;
      if (st.maxHull) maxHullAdd += st.maxHull * mult;
      if (st.pressureRating) pressureAdd += st.pressureRating * mult;
      if (st.maxOxygen) maxO2Add += st.maxOxygen * mult;
      if (st.maxBattery) maxBatAdd += st.maxBattery * mult;
      if (st.thrustPower) thrustPct += st.thrustPower * mult;
      if (st.cargoWeightMitigation) weightMit += st.cargoWeightMitigation * mult;
      if (st.ballastPower) ballastPct += st.ballastPower * mult;
      if (st.sonarRadius) sonarAdd += st.sonarRadius * mult;
      if (st.sonarCooldownMult) sonarCdMult *= Math.pow(st.sonarCooldownMult, Math.min(2, mult));
      if (st.headlampRange) lampRangeAdd += st.headlampRange * mult;
      if (st.headlampSpread) lampSpreadAdd += st.headlampSpread * mult;
      if (st.weaponDamage) weapDmgAdd += st.weaponDamage * mult;
      if (st.weaponCooldownMult) weapCdMult *= Math.pow(st.weaponCooldownMult, Math.min(2, mult));
      if (st.voltaicChains) chains += Math.round(st.voltaicChains * mult);
      if (st.magnetRadius) magAdd += st.magnetRadius * mult;
      if (st.cargoCapacity) cargoAdd += st.cargoCapacity * mult;
      if (st.droneCount) drones += Math.round(st.droneCount * Math.min(2, mult));
      if (st.oreValueMult) oreValPct += st.oreValueMult * mult;
      if (st.thermalResist) thermRes += st.thermalResist * mult;
      if (st.hullRepairRate) repair += st.hullRepairRate * mult;
    };

    // MK-I = 1.0x, MK-II Overcharged = 1.65x, MK-III Overcharged = 2.3x!
    for (const [id, tier] of this.moduleTiers.entries()) {
      const m = MODULE_MAP[id];
      if (!m) continue;
      const tierMult = tier === 3 ? 2.3 : tier === 2 ? 1.65 : 1.0;
      apply(m.stats, tierMult);
    }
    for (const s of synergies) {
      if (s.tier > 0) apply(s.bonus, 1);
    }
    for (const apId of this.activeApexIds) {
      const ap = APEX_FUSION_MAP[apId];
      if (ap) apply(ap.stats, 1);
    }
    let relicHullMult = 1.0;
    let relicLampMult = 1.0;
    for (const rel of this.activeOverloadedRelics) {
      apply(rel.stats, 1);
      if (rel.hullMult) relicHullMult *= rel.hullMult;
      if (rel.headlampMult) relicLampMult *= rel.headlampMult;
    }

    const oldMaxHull = this.maxHull;
    this.maxHull = Math.max(24, Math.round((hullDef.baseHull + maxHullAdd) * masteryMult * relicHullMult * (tm?.hullMult ?? 1)));
    this.maxOxygen = tm?.maxOxygenOverride ?? Math.round((hullDef.baseOxygen + maxO2Add) * masteryMult);
    this.maxBattery = Math.round((hullDef.baseBattery + maxBatAdd) * masteryMult);
    this.pressureRatingM = tm?.crushCapOverrideM ?? Math.round((hullDef.basePressureDepth + pressureAdd) * masteryMult);
    this.drillPower = hullDef.baseDrillPower * masteryMult * (1 + drillBonusPct / 100) * (tm?.drillMult ?? 1);
    this.drillRadius = 38 + drillRadAdd;
    this.thrustPower =
      hullDef.baseThrust *
      (1 + thrustPct / 100) *
      (tm?.thrustMult ?? 1) *
      (this.activeBranch?.thrustMult ?? 1);
    this.cargoWeightMitigation = Math.min(0.88, weightMit / 100);
    this.ballastPower = 1 + ballastPct / 100;
    this.sonarRadius = Math.round((hullDef.baseSonarRadius + sonarAdd) * (tm?.sonarRadiusMult ?? 1));
    this.sonarCooldownSec = Math.max(1.1, 4.0 * sonarCdMult);
    this.headlampRange = tm?.blackoutHeadlamp ? 55 : Math.round((305 + lampRangeAdd) * relicLampMult);
    this.headlampHalfAngle = Math.min(1.05, 0.52 + lampSpreadAdd);
    this.weaponDamage = Math.round((hullDef.baseWeaponDamage + weapDmgAdd) * masteryMult * (tm?.damageMult ?? 1));
    this.weaponCooldownSec = Math.max(0.14, 0.44 * weapCdMult);
    this.voltaicChains = chains;
    this.magnetRadius = 86 + magAdd;
    this.maxCargoKg = Math.round((hullDef.baseCargoKg + cargoAdd) * masteryMult);
    this.droneCount = Math.min(6, drones);
    this.oreValueMult = (1 + oreValPct / 100) * (this.activeBranch?.valueMult ?? 1);
    this.thermalResist = Math.min(1.0, thermRes / 100);
    this.hullRepairRate = repair;

    if (resetVitals) {
      this.hull = this.maxHull;
      this.oxygen = this.maxOxygen;
      this.battery = this.maxBattery;
    } else if (this.maxHull > oldMaxHull) {
      this.hull = Math.min(this.maxHull, this.hull + (this.maxHull - oldMaxHull));
    } else if (this.hull > this.maxHull) {
      this.hull = this.maxHull;
    }
  }

  private spawnRing(x: number, y: number, radius: number, maxRadius: number, color: string, isShockwave = false): void {
    const r = this.sonarRingPool.acquire();
    r.x = x;
    r.y = y;
    r.radius = radius;
    r.maxRadius = maxRadius;
    r.alpha = 1.0;
    r.color = color;
    r.isShockwave = isShockwave;
  }

  private spawnArc(x1: number, y1: number, x2: number, y2: number, life = 0.26): void {
    const a = this.arcBoltPool.acquire();
    a.x1 = x1;
    a.y1 = y1;
    a.x2 = x2;
    a.y2 = y2;
    a.life = life;
  }

  private spawnDrop(x: number, y: number, vx: number, vy: number, kind: DropOre['kind'], oreId?: OreId, life = 18): void {
    const d = this.dropOrePool.acquire();
    d.x = x;
    d.y = y;
    d.vx = vx;
    d.vy = vy;
    d.kind = kind;
    d.oreId = oreId;
    d.life = life;
  }

  private spawnProjectile(
    fromPlayer: boolean,
    x: number,
    y: number,
    vx: number,
    vy: number,
    damage: number,
    life: number,
    color: string,
    voltaicChains = 0,
    isCrit = false
  ): void {
    const p = this.projectilePool.acquire();
    p.fromPlayer = fromPlayer;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.damage = damage;
    p.life = life;
    p.color = color;
    p.voltaicChains = voltaicChains;
    p.isCrit = isCrit;
  }

  public triggerSonar(): void {
    if (this.paused || this.sonarCd > 0) return;
    if (this.battery < 5) return;
    this.battery = Math.max(0, this.battery - 5);
    this.sonarCd = this.sonarCooldownSec;
    foleyAudio.playSonarPing();
    f7Bridge.impact('light');

    // Stratum 2 Twilight Basalt Acoustic Echo Resonance gives +30% Sonar reach!
    const depthM = Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    const stratumIdx = getStratumForDepth(depthM).index;
    const effectiveReach = stratumIdx === 2 ? this.sonarRadius * 1.3 : this.sonarRadius;

    this.spawnRing(this.px, this.py, 22, effectiveReach, '#34F4EC', false);

    const sonicDmg =
      (this.installedIds.some((id) => MODULE_MAP[id]?.tags.includes('Sonic-Pulse')) ? this.weaponDamage * 0.72 : 12) *
      this.techBonuses.sonarShockMult;
    const nearby = this.spatialGrid.queryRadius(this.px, this.py, effectiveReach);
    let vaultsFound = 0;
    for (let i = 0; i < nearby.length; i++) {
      const ent = nearby[i];
      if (!ent.alive) continue;
      const dist = Math.hypot(ent.x - this.px, ent.y - this.py);
      if (dist <= effectiveReach) {
        ent.revealedTimer = 10.5;
        if (ent.kind === 'cracked_wall') vaultsFound += 1;
        if (ent.kind === 'defense_turret' || ent.kind === 'drill_drone' || ent.kind === 'naval_mine') {
          ent.fireCooldown = Math.max(ent.fireCooldown, 2.4);
          this.damageEntity(ent, sonicDmg, false, false);
        }
      }
    }
    // Apex APX-02 Harmonic Tractor Array: Sonar pulls loose ores straight into intake!
    if (this.hasApexPerk('sonar_vacuum')) {
      for (const o of this.dropOrePool.items) {
        if (!o.active) continue;
        const d = Math.hypot(this.px - o.x, this.py - o.y);
        if (d < 340) {
          o.vx = ((this.px - o.x) / Math.max(1, d)) * 420;
          o.vy = ((this.py - o.y) / Math.max(1, d)) * 420;
        }
      }
    }
    if (vaultsFound > 0) {
      this.spawnParticle('text', this.px, this.py - 40, 0, -34, 13, 1.4, '#5CF8FF', `SECRET VAULT DETECTED!`);
    }
  }

  public triggerDrillHarpoon(): void {
    if (this.paused || this.weaponCd > 0) return;
    if (this.activeTrial?.modifiers.weaponsDisabled) {
      this.drillSurgeTimer = 0.65;
      this.weaponCd = 0.4;
      foleyAudio.playRatchetTick();
      return;
    }
    this.weaponCd = this.weaponCooldownSec;
    this.drillSurgeTimer = 0.55;
    this.recoilPulse = 1.0;
    foleyAudio.playHarpoonFire(this.voltaicChains > 0);
    f7Bridge.impact('light');

    let fireAngle = this.aimAngle;
    if (this.lockedTargetId !== null) {
      const target = this.entities.find((e) => e.id === this.lockedTargetId && e.alive);
      if (target) fireAngle = Math.atan2(target.y - this.py, target.x - this.px);
    }

    const speed = 545;
    const isCrit = Math.random() < 0.16;
    const dmg = Math.round(this.weaponDamage * (isCrit ? 1.5 : 1.0));
    const muzzleX = this.px + Math.cos(fireAngle) * 28;
    const muzzleY = this.py + Math.sin(fireAngle) * 28;

    // Apex APX-11 Triple Ballast Railgun or APX-03 Twin Steam Lance!
    const spreadAngles = this.hasApexPerk('triple_rail')
      ? [-0.16, 0, 0.16]
      : this.hasApexPerk('twin_steam')
      ? [-0.075, 0.075]
      : [0];
    const boltColor = this.hasApexPerk('twin_steam')
      ? '#FF9A3C'
      : isCrit
      ? '#FFF078'
      : this.voltaicChains > 0
      ? '#6CEEFF'
      : '#FFD358';

    for (const off of spreadAngles) {
      const a = fireAngle + off;
      this.spawnProjectile(
        true,
        muzzleX,
        muzzleY,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        spreadAngles.length === 3 ? Math.round(dmg * 0.72) : spreadAngles.length === 2 ? Math.round(dmg * 0.78) : dmg,
        1.18,
        boltColor,
        this.voltaicChains,
        isCrit
      );
    }

    this.pvx -= Math.cos(fireAngle) * 16;
    this.pvy -= Math.sin(fireAngle) * 16;
    for (let k = 0; k < 5; k++) {
      const sp = fireAngle + (Math.random() - 0.5) * 0.65;
      this.spawnParticle('spark', muzzleX, muzzleY, Math.cos(sp) * 120, Math.sin(sp) * 120, 3.6, 0.18, '#FFF2A0');
    }
  }

  /** Tactical Emergency Ballast Purge: rapid upward boost + Hydro-Shield i-frames deflecting bolts! */
  public triggerBallastPurge(): void {
    if (this.paused || this.ballastCd > 0) return;
    const aegis = this.hasApexPerk('aegis_shield');
    this.ballastCd = aegis ? 3.8 : 4.8;
    this.ballastBoostTimer = 1.55;
    this.shieldTimer = aegis ? 1.8 : 0.95;
    this.invulnTimer = Math.max(this.invulnTimer, this.shieldTimer);
    if (aegis) {
      this.hull = Math.min(this.maxHull, this.hull + 14);
    }
    this.pvy = Math.min(this.pvy, -345 * this.ballastPower);
    foleyAudio.playBallastPurge();
    f7Bridge.impact('heavy');
    this.spawnRing(this.px, this.py, 18, 130, '#58F6FF', true);

    for (const pr of this.projectilePool.items) {
      if (!pr.active || pr.fromPlayer) continue;
      if (Math.hypot(pr.x - this.px, pr.y - this.py) < 125) {
        this.spawnParticle('spark', pr.x, pr.y, -pr.vx * 0.5, -pr.vy * 0.5, 5, 0.35, '#68F6FF');
        pr.active = false;
      }
    }

    // Tech Tree Pre-5 Magnetic Purge Sweep vacuums loose ores on Purge!
    if (this.techBonuses.purgeMagnetSweep) {
      for (const o of this.dropOrePool.items) {
        if (!o.active) continue;
        const d = Math.hypot(this.px - o.x, this.py - o.y);
        if (d < 270) {
          o.vx = ((this.px - o.x) / Math.max(1, d)) * 460;
          o.vy = ((this.py - o.y) / Math.max(1, d)) * 460;
        }
      }
    }

    for (let i = 0; i < 28; i++) {
      this.spawnParticle(
        'bubble',
        this.px + (Math.random() - 0.5) * 38,
        this.py + 16 + Math.random() * 14,
        (Math.random() - 0.5) * 82,
        45 + Math.random() * 115,
        5 + Math.random() * 8,
        0.95 + Math.random() * 0.9,
        '#C5FAFF'
      );
    }
  }

  /** Deployable Salvage Capsule (1x base, 2x with Excavation Capstone!): banks 100% cargo & sheds weight! */
  public launchSalvageCapsule(): void {
    if (this.paused || this.capsulesLeft <= 0 || this.cargoValue <= 0) return;
    this.capsulesLeft -= 1;
    const banked = this.cargoValue;
    this.totalCargoKgExtracted += this.cargoKg;
    this.runCredits += banked;
    this.cargoValue = 0;
    this.cargoKg = 0;
    this.cargoChunks = [];
    this.risingCapsule = { active: true, x: this.px, y: this.py - 28, vy: -260 };

    foleyAudio.playBallastPurge();
    foleyAudio.playVoiceCallout('vo_capsule', 3000);
    f7Bridge.impact('heavy');
    this.spawnRing(this.px, this.py - 24, 14, 115, '#FFE066', true);
    this.spawnParticle('text', this.px, this.py - 42, 0, -45, 15, 1.8, '#FFE478', `CAPSULE SENT · +${banked} CR!`);
  }

  public dockAtNearbyBeacon(): void {
    if (this.paused || this.nearBeaconId === null) return;
    const beacon = this.entities.find((e) => e.id === this.nearBeaconId && e.alive);
    if (!beacon) return;

    this.paused = true;
    this.holdingFire = false;
    beacon.beaconUsed = true;
    this.beaconsDocked += 1;
    foleyAudio.playDockLatch();
    f7Bridge.impact('medium');

    const banked = this.cargoValue;
    this.totalCargoKgExtracted += this.cargoKg;
    this.runCredits += banked;
    this.cargoValue = 0;
    this.cargoKg = 0;
    this.cargoChunks = [];
    this.oxygen = this.maxOxygen;
    this.battery = this.maxBattery;
    this.hull = Math.min(this.maxHull, this.hull + this.maxHull * 0.45);

    const depthM = Math.round(this.py / PIXELS_PER_METER);
    const choices = this.rollModuleChoices(getStratumForDepth(depthM).index, 3);
    const apexFusion = this.pickEligibleApexFusion();
    this.callbacks.onBeaconOpen({
      beaconId: beacon.id,
      depthM,
      bankedCredits: banked,
      choices,
      apexFusion,
      bonusChoiceUsed: false,
      freeRerollAvailable: this.techBonuses.freeFirstReroll && !this.freeRerollUsed,
    });
  }

  private pickEligibleApexFusion(): ApexFusionDef | null {
    const hullDef = HULL_MAP[this.save.selectedHull] ?? HULL_MAP.hull_scout;
    const tagCounts: Record<SynergyTag, number> = {
      'Hydro-Pressure': 0,
      'Sonic-Pulse': 0,
      'Thermal-Vent': 0,
      'Heavy-Drill': 0,
      'Ballast-Drift': 0,
      'Voltaic-Arc': 0,
      'Salvage-Magnet': 0,
    };
    tagCounts[hullDef.starterTag] += 1;
    let hasMk2Plus = false;
    for (const [id, tier] of this.moduleTiers.entries()) {
      if (tier >= 2) hasMk2Plus = true;
      const m = MODULE_MAP[id];
      if (!m) continue;
      tagCounts[m.tags[0]] += 1;
      tagCounts[m.tags[1]] += 1;
    }
    const eligible = getEligibleApexFusions(tagCounts, this.activeApexIds, hasMk2Plus);
    if (eligible.length === 0) return null;
    return eligible[Math.floor(Math.random() * eligible.length)];
  }

  /** Mid-Dive Derelict Fabrication Bench (Overclock Module / Convert Cargo / Overloaded Relic) */
  public openNearbyFabBench(): void {
    if (this.paused || this.nearFabBenchId === null) return;
    const bench = this.entities.find((e) => e.id === this.nearFabBenchId && e.alive);
    if (!bench || bench.fabUsed) return;
    this.paused = true;
    this.holdingFire = false;
    bench.fabUsed = true;
    foleyAudio.playDockLatch();
    f7Bridge.impact('medium');

    const upgradeable = Array.from(this.moduleTiers.entries()).find(([, tier]) => tier < 3);
    const upMod = upgradeable && MODULE_MAP[upgradeable[0]]
      ? {
          id: upgradeable[0],
          name: MODULE_MAP[upgradeable[0]].name,
          nextTier: Math.min(3, upgradeable[1] + 1) as 2 | 3,
        }
      : null;

    const pool = OVERLOADED_RELICS.filter((r) => !this.activeOverloadedRelics.some((a) => a.id === r.id));
    const src = pool.length >= 2 ? pool : OVERLOADED_RELICS;
    const i1 = Math.floor(Math.random() * src.length);
    const r1 = src[i1];
    const r2 = src[(i1 + 1 + Math.floor(Math.random() * Math.max(1, src.length - 1))) % src.length];

    this.callbacks.onFabBenchOpen({
      benchId: bench.id,
      depthM: Math.round(this.py / PIXELS_PER_METER),
      upgradeableModule: upMod,
      cargoKg: Math.round(this.cargoKg),
      cargoValue: this.cargoValue,
      relicOptions: [r1, r2],
    });
  }

  public resolveFabBench(action: 'overclock' | 'convert_cargo' | 'relic' | 'skip', param?: string): void {
    if (action === 'overclock' && param && MODULE_MAP[param]) {
      const cur = this.moduleTiers.get(param) ?? 1;
      this.moduleTiers.set(param, Math.min(3, cur + 1));
      this.recomputeStats(false);
      foleyAudio.playApexFusionForge();
      this.spawnParticle('text', this.px, this.py - 36, 0, -40, 14, 1.5, '#38E396', `FORGED MK-${Math.min(3, cur + 1) === 3 ? 'III' : 'II'}!`);
    } else if (action === 'convert_cargo') {
      const payout = Math.round(this.cargoValue * 0.65);
      this.runCredits += payout;
      this.cargoValue = 0;
      this.cargoKg = 0;
      this.cargoChunks = [];
      this.oxygen = this.maxOxygen;
      this.hull = Math.min(this.maxHull, this.hull + Math.round(this.maxHull * 0.55));
      foleyAudio.playBallastPurge();
      this.spawnParticle('text', this.px, this.py - 36, 0, -40, 14, 1.5, '#5BF0FF', `CARGO SYNTH: +55% HULL · FULL O2`);
    } else if (action === 'relic' && param && OVERLOADED_RELIC_MAP[param]) {
      const rel = OVERLOADED_RELIC_MAP[param];
      this.activeOverloadedRelics.push(rel);
      this.recomputeStats(false);
      foleyAudio.playApexFusionForge();
      this.spawnRing(this.px, this.py, 14, 125, rel.accentHex, true);
      this.spawnParticle('text', this.px, this.py - 38, 0, -40, 14, 1.6, rel.accentHex, `OVERLOADED: ${rel.name.toUpperCase()}`);
    }
    this.paused = false;
    this.lastTs = performance.now();
    this.accumulator = 0;
  }

  /** Abyssal Fork Junction: Apply chosen Stratum trench branch route and resume descent */
  public selectTrenchBranch(branchId: TrenchBranchId): void {
    const def = TRENCH_BRANCH_MAP[branchId];
    if (def) {
      this.activeBranch = def;
      this.branchesTaken += 1;
      this.worldGen.setBranchModifier(def);
      this.recomputeStats(false);
      foleyAudio.playDockLatch();
      f7Bridge.impact('medium');
      this.spawnRing(this.px, this.py, 16, 150, def.accentHex, false);
      this.spawnParticle('text', this.px, this.py - 40, 0, -38, 14, 1.8, def.accentHex, `ROUTE: ${def.name.toUpperCase()}`);
    }
    this.paused = false;
    this.lastTs = performance.now();
    this.accumulator = 0;
  }

  /** Install a Tier-4 Apex Engineering Prototype Fusion from a Docking Beacon! */
  public installApexFusionAndResume(apexId: string): void {
    const def = APEX_FUSION_MAP[apexId];
    if (def && !this.activeApexIds.includes(apexId)) {
      this.activeApexIds.push(apexId);
      this.recomputeStats(false);
      this.callbacks.onDiscoverApexFusion(apexId);
      foleyAudio.playApexFusionForge();
      f7Bridge.impact('heavy');
      this.spawnRing(this.px, this.py, 16, 195, def.accentHex, true);
      this.spawnParticle('text', this.px, this.py - 42, 0, -42, 16, 2.0, '#FFE478', `APEX FUSION: ${def.name.toUpperCase()}!`);
    }
    this.installModuleAndResume(null);
  }

  /** Mid-Dive Tactical Sunken Relay Pod Event (Non-Combat Engineering Choice) */
  public openNearbyRelay(): void {
    if (this.paused || this.nearRelayId === null) return;
    const relay = this.entities.find((e) => e.id === this.nearRelayId && e.alive);
    if (!relay || relay.relayUsed) return;

    this.paused = true;
    this.holdingFire = false;
    relay.relayUsed = true;
    foleyAudio.playDockLatch();
    f7Bridge.impact('medium');

    const depthM = Math.round(this.py / PIXELS_PER_METER);
    const stratumIdx = getStratumForDepth(depthM).index;
    this.callbacks.onRelayOpen({
      relayId: relay.id,
      depthM,
      dataCredits: 155 + stratumIdx * 55,
    });
  }

  public resolveRelayChoice(choice: 'data' | 'power'): void {
    this.relaysActivated += 1;
    const depthM = Math.round(this.py / PIXELS_PER_METER);
    const stratumIdx = getStratumForDepth(depthM).index;
    if (choice === 'data') {
      const cr = 155 + stratumIdx * 55;
      this.runCredits += cr;
      this.runScrap += 6 + stratumIdx * 2;
      // Also log an undiscovered random blueprint into Tech Log for Research Rank progress!
      const unseen = MODULE_CATALOG.filter((m) => !this.save.discoveredModules.includes(m.id));
      if (unseen.length > 0) {
        const pick = unseen[Math.floor(Math.random() * unseen.length)];
        this.callbacks.onDiscoverModule(pick.id);
      }
      foleyAudio.playCrystalCollect(4);
      this.spawnParticle('text', this.px, this.py - 34, 0, -40, 14, 1.6, '#FFE478', `DATA CORE +${cr} CR +BLUEPRINT`);
    } else {
      this.oxygen = this.maxOxygen;
      this.battery = this.maxBattery;
      this.hull = Math.min(this.maxHull, this.hull + Math.round(this.maxHull * 0.42));
      foleyAudio.playBallastPurge();
      this.spawnParticle('text', this.px, this.py - 34, 0, -40, 14, 1.6, '#5BF0FF', `FULL O2 · FULL BAT · +42% HULL`);
    }
    this.paused = false;
    this.lastTs = performance.now();
    this.accumulator = 0;
  }

  private computeSynergyUnlockHint(mod: ModuleDef): string | null {
    const hullDef = HULL_MAP[this.save.selectedHull] ?? HULL_MAP.hull_scout;
    const uniqueDefs = Array.from(this.moduleTiers.keys())
      .map((id) => MODULE_MAP[id])
      .filter(Boolean);
    if (this.moduleTiers.has(mod.id)) {
      const nextT = Math.min(3, (this.moduleTiers.get(mod.id) ?? 1) + 1);
      return `OVERCLOCK TO MK-${nextT === 3 ? 'III' : 'II'} (+65% POWER)`;
    }
    const before = computeActiveSynergies(uniqueDefs, hullDef.starterTag);
    const after = computeActiveSynergies([...uniqueDefs, mod], hullDef.starterTag);
    for (const a of after) {
      const b = before.find((x) => x.tag === a.tag);
      if (a.tier > (b?.tier ?? 0)) {
        return `ACTIVATES ${SYNERGY_MAP[a.tag].code} TIER ★${a.tier}!`;
      }
    }
    return null;
  }

  public rollModuleChoices(stratumIndex: number, count: number, excludeIds: string[] = []): BeaconDraftChoice[] {
    const excluded = new Set(excludeIds);
    const picked: BeaconDraftChoice[] = [];

    // 1) Offer up to 1 Overclock Upgrade candidate (MK-II / MK-III) if player owns upgradeable modules!
    const upgradeableIds = Array.from(this.moduleTiers.entries())
      .filter(([id, tier]) => tier < 3 && !excluded.has(id))
      .map(([id]) => id);
    if (upgradeableIds.length > 0 && count >= 2 && Math.random() < 0.65) {
      const pickId = upgradeableIds[Math.floor(Math.random() * upgradeableIds.length)];
      const mod = MODULE_MAP[pickId];
      if (mod) {
        const nextTier = Math.min(3, (this.moduleTiers.get(pickId) ?? 1) + 1) as 2 | 3;
        picked.push({
          module: mod,
          nextTier,
          synergyUnlockHint: this.computeSynergyUnlockHint(mod),
        });
        excluded.add(pickId);
      }
    }

    // 2) Fill remaining slots with fresh modules prioritizing stratum tier
    const freshPool = MODULE_CATALOG.filter(
      (m) => !this.moduleTiers.has(m.id) && !excluded.has(m.id) && m.minStratum <= Math.min(5, stratumIndex + 1)
    );
    const fallbackPool =
      freshPool.length >= count - picked.length
        ? freshPool
        : MODULE_CATALOG.filter((m) => !this.moduleTiers.has(m.id) && !excluded.has(m.id));
    const copy = [...fallbackPool];

    while (picked.length < count && copy.length > 0) {
      const idx = Math.floor(Math.random() * copy.length);
      const mod = copy.splice(idx, 1)[0];
      picked.push({
        module: mod,
        nextTier: 1,
        synergyUnlockHint: this.computeSynergyUnlockHint(mod),
      });
    }
    return picked;
  }

  public installModuleAndResume(moduleId: string | null): void {
    if (moduleId && MODULE_MAP[moduleId]) {
      const curTier = this.moduleTiers.get(moduleId) ?? 0;
      const nextTier = Math.min(3, curTier + 1);
      this.moduleTiers.set(moduleId, nextTier);
      if (!this.installedIds.includes(moduleId)) {
        this.installedIds.push(moduleId);
      }
      this.recomputeStats(false);
    }

    // If finishing a Gauntlet intermission, launch the next Boss Wave!
    if (this.mode === 'gauntlet' && this.gauntletWavePending) {
      this.gauntletWavePending = false;
      this.gauntletWaveIdx += 1;
      const boss = this.worldGen.spawnGauntletWave(this.gauntletWaveIdx, this.entities);
      this.py = boss.y - 165;
      this.px = WORLD_WIDTH * 0.5;
      this.pvy = 0;
      this.pvx = 0;
      this.maxDepthM = Math.max(this.maxDepthM, STRATA[Math.min(4, this.gauntletWaveIdx)].minDepthM + 220);
      this.stratumBanner = {
        index: this.gauntletWaveIdx + 1,
        name: boss.bossName ?? 'GAUNTLET BOSS',
        depthLabel: `WAVE ${this.gauntletWaveIdx + 1} / 5 · BOSS RUSH`,
      };
      this.stratumBannerTimer = 2.8;
      foleyAudio.playVoiceCallout('vo_boss_alert', 4000);
    }

    this.paused = false;
    this.lastTs = performance.now();
    this.accumulator = 0;
  }

  /** Spend 40 CR (or FREE 1st time with Excavation Tech Tree node!) to Reroll Docking Beacon draft choices */
  public rerollBeaconChoices(state: BeaconChoiceState): BeaconChoiceState | null {
    if (state.rerollUsed) return null;
    const isFree = Boolean(state.freeRerollAvailable) && !this.freeRerollUsed;
    if (!isFree && this.runCredits < 40) return null;
    if (isFree) this.freeRerollUsed = true;
    else this.runCredits -= 40;
    foleyAudio.playRatchetTick();
    const fresh = this.rollModuleChoices(
      Math.min(5, getStratumForDepth(state.depthM).index + 1),
      state.choices.length,
      state.choices.map((c) => c.module.id)
    );
    return {
      ...state,
      choices: fresh.length > 0 ? fresh : state.choices,
      rerollUsed: true,
      freeRerollAvailable: false,
    };
  }

  public extractNow(reason = 'Clean Winch Extraction'): void {
    // Play crisp 0.95s Animated Winch Hoist sequence when extracting cleanly in-dive!
    if (this.hoistingTimer <= 0 && this.running && !reason.includes('Gauntlet')) {
      this.hoistingTimer = 0.95;
      this.pendingHoistReason = reason;
      this.paused = false;
      this.holdingFire = false;
      this.invulnTimer = 2.0;
      foleyAudio.playDockLatch();
      foleyAudio.playVoiceCallout('vo_extract', 3000);
      this.spawnParticle('text', this.px, this.py - 40, 0, -42, 15, 1.0, '#72FAFF', 'WINCH CABLE LOCKED · HOISTING!');
      return;
    }
    this.finishExtractImmediately(reason);
  }

  private evaluateTrialOutcome(extracted: boolean): {
    trialId?: string;
    trialPassed?: boolean;
    trialBonusCredits?: number;
    trialBonusAlloy?: number;
  } {
    if (!this.activeTrial) return {};
    const passed = this.activeTrial.checkGoal({
      extracted,
      maxDepthM: Math.round(this.maxDepthM),
      oresMined: this.oresMined,
      bossesDestroyed: this.bossesDestroyed,
      minesCleared: this.minesCleared,
      turretsDisabled: this.turretsDisabled,
      durationSec: Math.round(this.elapsedSec),
      apexFusedCount: this.activeApexIds.length,
      cargoKgExtracted: Math.round(this.totalCargoKgExtracted + (extracted ? this.cargoKg : 0)),
    });
    const firstClear = passed && !this.save.completedTrials.includes(this.activeTrial.id);
    return {
      trialId: this.activeTrial.id,
      trialPassed: passed,
      trialBonusCredits: firstClear ? this.activeTrial.rewardCredits : passed ? Math.round(this.activeTrial.rewardCredits * 0.35) : 0,
      trialBonusAlloy: firstClear ? this.activeTrial.rewardAlloy : passed ? Math.round(this.activeTrial.rewardAlloy * 0.35) : 0,
    };
  }

  private finishExtractImmediately(reason: string): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    foleyAudio.playVoiceCallout('vo_extract', 3000);
    const trialRes = this.evaluateTrialOutcome(true);
    const totalCredits = Math.round(this.runCredits + this.cargoValue * 1.30) + (trialRes.trialBonusCredits ?? 0);
    const scrap =
      this.runScrap +
      Math.max(6, Math.floor(this.oresMined * 0.75) + this.bossesDestroyed * 24) +
      (trialRes.trialBonusAlloy ?? 0);
    this.callbacks.onRunEnd({
      extracted: true,
      reason: trialRes.trialPassed ? `TRIAL PASSED · ${this.activeTrial?.name}` : reason,
      mode: this.mode,
      ascension: this.ascProfile.level,
      maxDepthM: Math.round(this.maxDepthM),
      oresMined: this.oresMined,
      creditsBanked: totalCredits,
      scrapGained: scrap,
      bossesDestroyed: this.bossesDestroyed,
      modulesUsed: this.installedIds.length,
      installedModuleIds: [...this.installedIds],
      apexFusedIds: [...this.activeApexIds],
      ...trialRes,
      seedCode: this.seedCode,
      durationSec: Math.round(this.elapsedSec),
      dailyScore: this.mode === 'daily' ? Math.round(this.maxDepthM * 2 + totalCredits + this.bossesDestroyed * 600) : undefined,
    });
  }

  public applyEmergencySealAndResume(): void {
    this.emergencySealUsed = true;
    this.hull = Math.round(this.maxHull * 0.76);
    this.oxygen = Math.round(this.maxOxygen * 0.80);
    this.battery = Math.round(this.maxBattery * 0.90);
    this.invulnTimer = 2.8;
    this.shieldTimer = 1.4;
    this.pvy = -210;
    this.paused = false;
    this.lastTs = performance.now();
    this.accumulator = 0;
    foleyAudio.playBallastPurge();
    f7Bridge.impact('heavy');
  }

  public finalizeFailure(reason: string): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    const trialRes = this.evaluateTrialOutcome(false);
    const recoveredCredits = Math.round(this.runCredits + this.cargoValue * 0.45) + (trialRes.trialBonusCredits ?? 0);
    const scrap = this.runScrap + Math.max(3, Math.floor(this.oresMined * 0.4)) + (trialRes.trialBonusAlloy ?? 0);
    this.callbacks.onRunEnd({
      extracted: Boolean(trialRes.trialPassed),
      reason: trialRes.trialPassed ? `TRIAL PASSED · ${this.activeTrial?.name}` : reason,
      mode: this.mode,
      ascension: this.ascProfile.level,
      maxDepthM: Math.round(this.maxDepthM),
      oresMined: this.oresMined,
      creditsBanked: recoveredCredits,
      scrapGained: scrap,
      bossesDestroyed: this.bossesDestroyed,
      modulesUsed: this.installedIds.length,
      installedModuleIds: [...this.installedIds],
      apexFusedIds: [...this.activeApexIds],
      ...trialRes,
      seedCode: this.seedCode,
      durationSec: Math.round(this.elapsedSec),
      dailyScore: this.mode === 'daily' ? Math.round(this.maxDepthM + recoveredCredits) : undefined,
    });
  }

  public getRunStatsDelta() {
    return {
      minesCleared: this.minesCleared,
      turretsDisabled: this.turretsDisabled,
      beaconsDocked: this.beaconsDocked,
      cratesBroken: this.cratesBroken,
      vaultsBreached: this.vaultsBreached,
      relaysActivated: this.relaysActivated,
      branchesTaken: this.branchesTaken,
      locksCracked: this.locksCracked,
      apexFusionsForged: this.activeApexIds.length,
      gauntletWavesCleared: this.mode === 'gauntlet' ? this.bossesDestroyed : 0,
      installedModules: [...this.installedIds],
    };
  }

  /** Fixed-Timestep 60Hz Accumulator Loop + Opt-In 30 FPS Battery Saver Render Cadence */
  private loop = (ts: number) => {
    if (!this.running) return;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (!this.paused) {
      this.accumulator += rawDt;
      let subSteps = 0;
      while (this.accumulator >= FIXED_DT && subSteps < 3) {
        this.accumulator -= FIXED_DT;
        subSteps += 1;
        if (this.hitStopTimer > 0) {
          this.hitStopTimer = Math.max(0, this.hitStopTimer - FIXED_DT);
          this.screenShake = Math.max(0, this.screenShake - FIXED_DT * 14);
        } else if (this.bossIntroTimer > 0) {
          this.bossIntroTimer = Math.max(0, this.bossIntroTimer - FIXED_DT);
          if (this.bossIntroTimer <= 0) this.bossIntroCard = null;
          // Cinematic 0.25x dramatic slow-motion during Boss Entrance Slash!
          this.stepSimulation(FIXED_DT * 0.25);
        } else {
          this.stepSimulation(FIXED_DT);
        }
      }
    }

    this.renderFrameCounter += 1;
    const eco30 = this.save.settings.fpsMode === '30';
    if (!eco30 || this.renderFrameCounter % 2 === 0) {
      this.renderFrame();
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.066) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepSimulation(dt: number): void {
    this.elapsedSec += dt;
    this.sonarCd = Math.max(0, this.sonarCd - dt);
    this.weaponCd = Math.max(0, this.weaponCd - dt);
    this.ballastCd = Math.max(0, this.ballastCd - dt);
    this.ballastBoostTimer = Math.max(0, this.ballastBoostTimer - dt);
    this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    this.drillSurgeTimer = Math.max(0, this.drillSurgeTimer - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.screenShake = Math.max(0, this.screenShake - dt * 26);
    this.playerHitFlash = Math.max(0, this.playerHitFlash - dt * 4);
    this.recoilPulse = Math.max(0, this.recoilPulse - dt * 4.5);
    if (this.splashdownTimer > 0) this.splashdownTimer = Math.max(0, this.splashdownTimer - dt);

    // Apex APX-12 Deep-Scan Hydrophone Core: auto micro-sonar pulse every 5s!
    if (this.hasApexPerk('deep_hydrophone')) {
      this.autoHydrophoneTimer += dt;
      if (this.autoHydrophoneTimer >= 5.0) {
        this.autoHydrophoneTimer = 0;
        this.spawnRing(this.px, this.py, 16, this.sonarRadius * 0.78, '#38E396', false);
        const nearS = this.spatialGrid.queryRadius(this.px, this.py, this.sonarRadius * 0.78);
        for (let k = 0; k < nearS.length; k++) {
          if (nearS[k].alive) nearS[k].revealedTimer = Math.max(nearS[k].revealedTimer, 6.0);
        }
      }
    }

    // Animated Winch Hoist Extraction Sequence!
    if (this.hoistingTimer > 0) {
      this.hoistingTimer = Math.max(0, this.hoistingTimer - dt);
      this.pvy = -420;
      this.py = Math.max(24, this.py + this.pvy * dt);
      this.camY += (Math.max(0, this.py - this.viewH * 0.4) - this.camY) * Math.min(1, dt * 8);
      if (Math.random() < dt * 35) {
        this.spawnParticle('bubble', this.px + (Math.random() - 0.5) * 34, this.py + 22, (Math.random() - 0.5) * 40, 60, 5, 0.5, '#D2FCFF');
      }
      if (this.hoistingTimer <= 0) {
        this.finishExtractImmediately(this.pendingHoistReason || 'Clean Winch Extraction');
      }
      return;
    }

    if (this.stratumBannerTimer > 0) {
      this.stratumBannerTimer = Math.max(0, this.stratumBannerTimer - dt);
      if (this.stratumBannerTimer <= 0) this.stratumBanner = null;
    }
    if (this.miningComboTimer > 0) {
      this.miningComboTimer = Math.max(0, this.miningComboTimer - dt);
      if (this.miningComboTimer <= 0) this.miningCombo = 0;
    }

    // Rising Salvage Capsule animation
    if (this.risingCapsule.active) {
      this.risingCapsule.y += this.risingCapsule.vy * dt;
      if (Math.random() < dt * 28) {
        this.spawnParticle('bubble', this.risingCapsule.x + (Math.random() - 0.5) * 14, this.risingCapsule.y + 16, 0, 20, 4, 0.5, '#FFE88A');
      }
      if (this.risingCapsule.y < this.camY - 90) this.risingCapsule.active = false;
    }

    const autoFireReady = Boolean(this.save.settings.autoFire) && this.lockedTargetId !== null;
    if ((this.holdingFire || autoFireReady) && this.weaponCd <= 0 && this.splashdownTimer <= 0.2) {
      this.triggerDrillHarpoon();
    }

    // 1) Input Vector
    let ix = this.joyX;
    let iy = this.joyY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;

    if (this.followTarget && Math.hypot(ix, iy) < 0.05) {
      const dx = this.followTarget.x - this.px;
      const dy = this.followTarget.y - this.py;
      const d = Math.hypot(dx, dy);
      if (d > 14) {
        const s = Math.min(1, d / 95);
        ix = (dx / d) * s;
        iy = (dy / d) * s;
      }
    }
    const iLen = Math.hypot(ix, iy);
    if (iLen > 1) {
      ix /= iLen;
      iy /= iLen;
    }

    // 2) Hydrostatic Buoyancy, Real Cargo Weight & Stratum Signature Mechanics
    const depthM = Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    const stratum = this.mode === 'gauntlet' ? STRATA[Math.min(4, this.gauntletWaveIdx)] : getStratumForDepth(depthM);

    const effectiveCargoRatio = (this.cargoKg / Math.max(20, this.maxCargoKg)) * (1 - this.cargoWeightMitigation);
    let relicGravMult = 1.0;
    let relicO2Mult = 1.0;
    for (const r of this.activeOverloadedRelics) {
      if (r.cargoGravityMult) relicGravMult *= r.cargoGravityMult;
      if (r.o2DrainMult) relicO2Mult *= r.o2DrainMult;
    }
    const gravityPull = (20 + effectiveCargoRatio * 96) * this.ascProfile.cargoGravityMult * relicGravMult;
    const thrustAccel = 515 * this.thrustPower * (1 - effectiveCargoRatio * 0.32);

    const climbingLoad = iy < -0.2 ? Math.abs(iy) * (1 + effectiveCargoRatio * 1.35) : 0;
    const batteryDrain = climbingLoad * 2.0;
    const batteryRegen =
      (this.py < 180 ? 20 : 1.8 + (this.inThermalPlume && this.thermalResist > 0.2 ? 18 * this.thermalResist : 0)) *
      this.techBonuses.batteryRegenMult;
    this.battery = Math.max(0, Math.min(this.maxBattery, this.battery + (batteryRegen - batteryDrain) * dt));
    const lowPowerMult = this.battery < 4 ? 0.58 : 1.0;

    let ax = ix * thrustAccel * lowPowerMult;
    let ay = iy * thrustAccel * lowPowerMult + gravityPull;
    if (this.ballastBoostTimer > 0) ay -= 415 * this.ballastPower;

    // Stratum 1 Cross-Current Drift (gentle horizontal rhythmic ocean flow!)
    if (this.mode !== 'gauntlet' && stratum.index === 1 && depthM > 25) {
      const currentForce = Math.sin(this.elapsedSec * 0.7 + this.py * 0.004) * 34;
      ax += currentForce;
    }

    this.pvx += ax * dt;
    this.pvy += ay * dt;
    const drag = Math.exp(-2.85 * dt);
    this.pvx *= drag;
    this.pvy *= drag;
    this.px += this.pvx * dt;
    this.py += this.pvy * dt;

    this.px = Math.max(40, Math.min(WORLD_WIDTH - 40, this.px));
    if (this.mode === 'gauntlet') {
      const arenaY = 340 + this.gauntletWaveIdx * 420;
      this.py = Math.max(arenaY - 260, Math.min(arenaY + 250, this.py));
    } else if (this.py < 54 && this.splashdownTimer <= 0) {
      this.py = 54;
      if (this.pvy < 0) this.pvy = 0;
      if (this.maxDepthM >= 55 && (this.oresMined > 0 || this.runCredits > 0)) {
        this.extractNow('Returned to Surface Research Barge');
        return;
      }
    }

    if (iLen > 0.14) {
      const targetAngle = Math.atan2(iy, ix);
      let diff = targetAngle - this.aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.aimAngle += diff * Math.min(1, dt * 8.5);
    }
    const targetTilt = Math.max(-0.32, Math.min(0.32, this.pvx * 0.0014));
    this.visualTilt += (targetTilt - this.visualTilt) * Math.min(1, dt * 8);

    if (this.mode !== 'gauntlet') {
      if (depthM > this.maxDepthM) this.maxDepthM = depthM;
      if (stratum.index !== this.lastStratumIdx) {
        const enteringDeeper = stratum.index > this.lastStratumIdx;
        this.lastStratumIdx = stratum.index;
        this.stratumBanner = {
          index: stratum.index,
          name: stratum.name,
          depthLabel: stratum.index < 5 ? `${stratum.minDepthM}m – ${stratum.maxDepthM}m` : `${stratum.minDepthM}m+ HADAL`,
        };
        this.stratumBannerTimer = 3.0;
        foleyAudio.playStratumCross();
        f7Bridge.impact('medium');

        // B1: Abyssal Fork Junctions — Offer 2 Divergent Trench Branches at each Stratum Gate!
        if (enteringDeeper && stratum.index >= 2 && !this.forkedStrata.has(stratum.index)) {
          this.forkedStrata.add(stratum.index);
          const pool = [...TRENCH_BRANCHES];
          const iA = Math.floor(Math.random() * pool.length);
          const optA = pool.splice(iA, 1)[0];
          const optB = pool[Math.floor(Math.random() * pool.length)];
          this.paused = true;
          this.holdingFire = false;
          this.callbacks.onBranchForkOpen({
            stratumIndex: stratum.index,
            depthM: Math.round(depthM),
            options: [optA, optB],
          });
          return;
        }
      }
    }

    const pressureRatio = this.mode === 'gauntlet' ? 0.45 : depthM / Math.max(100, this.pressureRatingM);
    this.crushOverclock = pressureRatio > 1.0;

    const ascO2Mult =
      this.ascProfile.o2DrainMult *
      relicO2Mult *
      (this.activeBranch?.o2DrainMult ?? 1.0) *
      (this.activeTrial?.modifiers.o2DrainMult ?? 1.0);
    if (this.mode !== 'gauntlet' && depthM < 12) {
      this.oxygen = Math.min(this.maxOxygen, this.oxygen + 30 * dt);
    } else {
      this.oxygen = Math.max(0, this.oxygen - (this.mode === 'gauntlet' ? 0.45 : 0.95) * ascO2Mult * dt);
    }

    // Tech Tree Pre-6 Capstone: Auto-Seal Emergency Bulkhead triggers once at <22% Hull!
    if (this.techBonuses.autoBulkheadSeal && !this.autoBulkheadUsed && this.hull > 0 && this.hull < this.maxHull * 0.22) {
      this.autoBulkheadUsed = true;
      this.hull = Math.min(this.maxHull, this.hull + Math.round(this.maxHull * 0.26));
      this.shieldTimer = Math.max(this.shieldTimer, 1.85);
      this.invulnTimer = Math.max(this.invulnTimer, 1.85);
      foleyAudio.playBallastPurge();
      this.spawnRing(this.px, this.py, 16, 155, '#4DF0A6', true);
      this.spawnParticle('text', this.px, this.py - 38, 0, -40, 14, 1.7, '#4DF0A6', 'AUTO-BULKHEAD SEALED!');
    }

    // Diegetic Hull Damage Visuals: <50% emits micro-leak bubbles, <25% emits thruster warning sparks!
    const hullRatio = this.hull / Math.max(1, this.maxHull);
    if (hullRatio < 0.50 && Math.random() < dt * (hullRatio < 0.25 ? 12 : 5)) {
      this.spawnParticle('bubble', this.px + (Math.random() - 0.5) * 26, this.py + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 18, -55, 3.2, 0.7, '#E2FAFF');
    }
    if (hullRatio < 0.25 && Math.random() < dt * 8) {
      this.spawnParticle('spark', this.px + (Math.random() - 0.5) * 22, this.py - 12, (Math.random() - 0.5) * 90, -45, 3.5, 0.28, '#FFA832');
    }

    if (this.hullRepairRate > 0 && this.hull < this.maxHull) {
      this.hull = Math.min(this.maxHull, this.hull + this.hullRepairRate * dt);
    }
    if (pressureRatio > 1.0) {
      const crushDps = (pressureRatio - 1.0) * (13 + this.save.selectedAscension * 1.5);
      this.hull -= crushDps * dt;
      foleyAudio.playVoiceCallout('vo_crush_warning', 14000);
      if (Math.random() < dt * 3.5) this.screenShake = Math.max(this.screenShake, 3.0);
    }

    const speed = Math.hypot(this.pvx, this.pvy);
    if (speed > 40 && Math.random() < dt * 22) {
      this.spawnParticle(
        'bubble',
        this.px - this.pvx * 0.05 + (Math.random() - 0.5) * 20,
        this.py - this.pvy * 0.05 - 8,
        -this.pvx * 0.25 + (Math.random() - 0.5) * 24,
        -24 - Math.random() * 38,
        3 + Math.random() * 4.5,
        0.85 + Math.random() * 0.9,
        '#B8F8FF'
      );
    }
    foleyAudio.updateUnderwaterTelemetry(Math.min(1, speed / 260), Math.min(1, depthM / 2500), pressureRatio, stratum.index);

    this.worldGen.ensureChunksAround(this.py, this.entities);

    // Rebuild 2D Spatial Hash Grid for O(1) proximity & collision checks!
    this.spatialGrid.rebuild(this.entities, this.camY - 260, this.camY + this.viewH + 260);

    // Periodic Telegraphed Seismic Rockslides (140m+ outside Gauntlet)
    if (this.mode !== 'gauntlet' && depthM >= 140) {
      this.rockslideSpawnTimer -= dt * (1 + (stratum.index - 1) * 0.14 + (this.save.selectedAscension - 1) * 0.04);
      if (this.rockslideSpawnTimer <= 0) {
        this.rockslideSpawnTimer = 7.4 + Math.random() * 3.8;
        const dropX = Math.max(70, Math.min(WORLD_WIDTH - 70, this.px + (Math.random() - 0.5) * 160));
        this.rockslideWarnings.push({ x: dropX, timer: 1.05, maxTimer: 1.05 });
        foleyAudio.playHullCreak(0.42);
      }
    }
    for (let i = this.rockslideWarnings.length - 1; i >= 0; i--) {
      const w = this.rockslideWarnings[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        this.entities.push({
          id: this.nextDynamicId++,
          kind: 'rockslide',
          x: w.x,
          y: this.camY - 30,
          vx: (Math.random() - 0.5) * 20,
          vy: 215 + stratum.index * 20,
          radius: 21,
          hp: 22 + stratum.index * 10,
          maxHp: 22 + stratum.index * 10,
          spriteKey: 'hazard_rockslide',
          rotation: Math.random() * 6.28,
          stratumIndex: stratum.index,
          revealedTimer: 0,
          fireCooldown: 0,
          phaseTimer: 0,
          originX: w.x,
          originY: this.camY - 30,
          hitFlash: 0,
          alive: true,
        });
        this.rockslideWarnings.splice(i, 1);
      }
    }

    this.stepHelperDrones(dt);

    // 3) Auto-Target Lock-On Scanner (prioritizes Boss Hardpoints, Threats & Cracked Walls via Spatial Grid!)
    let bestTargetId: number | null = null;
    let bestTargetScore = 365;
    const scanNearby = this.spatialGrid.queryRadius(this.px, this.py, 360);
    for (let i = 0; i < scanNearby.length; i++) {
      const e = scanNearby[i];
      if (!e.alive) continue;
      if (
        e.kind !== 'naval_mine' &&
        e.kind !== 'defense_turret' &&
        e.kind !== 'drill_drone' &&
        e.kind !== 'boss' &&
        e.kind !== 'boss_hardpoint' &&
        e.kind !== 'rockslide'
      ) {
        continue;
      }
      const d = Math.hypot(e.x - this.px, e.y - this.py);
      const priorityBias = e.kind === 'boss_hardpoint' ? -45 : 0;
      if (d + priorityBias < bestTargetScore) {
        bestTargetScore = d + priorityBias;
        bestTargetId = e.id;
      }
    }
    this.lockedTargetId = bestTargetId;

    // 4) Step World Entities, Stratum Mechanics, Boss Hardpoints & Drilling
    this.inThermalPlume = false;
    this.nearBeaconId = null;
    this.nearRelayId = null;
    this.nearFabBenchId = null;
    this.activeLockProgress = null;
    this.isDrilling = false;
    const drillDps = 62 * this.drillPower * (this.drillSurgeTimer > 0 ? 1.55 : 1.0);
    const drillTipX = this.px + Math.cos(this.aimAngle) * 24;
    const drillTipY = this.py + Math.sin(this.aimAngle) * 24;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.alive) continue;
      if (Math.abs(e.y - this.py) > 950) {
        if (e.kind === 'rockslide') e.alive = false;
        continue;
      }

      e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      e.revealedTimer = Math.max(0, e.revealedTimer - dt);
      e.phaseTimer += dt;

      const dx = e.x - this.px;
      const dy = e.y - this.py;
      const dist = Math.hypot(dx, dy);

      if (e.kind === 'docking_beacon') {
        if (dist < e.radius + 48 && !e.beaconUsed) this.nearBeaconId = e.id;
        continue;
      }

      if (e.kind === 'relay_pod') {
        if (dist < e.radius + 46 && !e.relayUsed) this.nearRelayId = e.id;
        continue;
      }

      if (e.kind === 'fab_bench') {
        if (dist < e.radius + 48 && !e.fabUsed) this.nearFabBenchId = e.id;
        continue;
      }

      // Pressurized Extraction Lock Vault (Hold-the-Zone 7.0s while drones converge!)
      if (e.kind === 'lock_vault') {
        if (!e.lockCompleted) {
          if (dist < 88) {
            e.lockProgress = Math.min(7.0, (e.lockProgress ?? 0) + dt);
            this.activeLockProgress = e.lockProgress / 7.0;
            // Periodically dispatch a rogue drill-drone during active hold!
            e.fireCooldown -= dt;
            if (e.fireCooldown <= 0 && e.lockProgress < 6.2) {
              e.fireCooldown = 2.65;
              const side = Math.random() < 0.5 ? -1 : 1;
              const sxSpawn = Math.max(60, Math.min(WORLD_WIDTH - 60, e.x + side * 195));
              const dhp = 38 + e.stratumIndex * 20;
              this.entities.push({
                id: this.nextDynamicId++,
                kind: 'drill_drone',
                x: sxSpawn,
                y: e.y - 95,
                vx: -side * 55,
                vy: 0,
                radius: 22,
                hp: dhp,
                maxHp: dhp,
                spriteKey: 'hazard_drill_drone',
                rotation: 0,
                stratumIndex: e.stratumIndex,
                revealedTimer: 0,
                fireCooldown: 0,
                phaseTimer: 0,
                originX: sxSpawn,
                originY: e.y - 40,
                hitFlash: 0,
                alive: true,
              });
            }
            if (e.lockProgress >= 7.0) {
              e.lockCompleted = true;
              this.locksCracked += 1;
              this.activeLockProgress = null;
              const crPay = 180 + e.stratumIndex * 75;
              const alPay = 12 + e.stratumIndex * 4 + (this.activeBranch?.alloyBonus ?? 0);
              this.runCredits += crPay;
              this.runScrap += alPay;
              foleyAudio.playLockVaultComplete();
              f7Bridge.impact('heavy');
              this.screenShake = Math.max(this.screenShake, 9);
              this.spawnRing(e.x, e.y, 16, 175, '#4DF0A6', true);
              const lockOre: OreId = e.stratumIndex >= 5 ? 'osmium' : e.stratumIndex >= 4 ? 'titanium' : e.stratumIndex >= 3 ? 'cinnabar' : 'cobalt';
              for (let k = 0; k < 5; k++) {
                this.spawnDrop(e.x, e.y, (Math.random() - 0.5) * 140, -50 - Math.random() * 50, 'ore', lockOre, 22);
              }
              this.spawnDrop(e.x - 18, e.y, -25, -60, 'repair', undefined, 24);
              this.spawnDrop(e.x + 18, e.y, 25, -60, 'o2', undefined, 24);
              this.spawnParticle('text', e.x, e.y - 34, 0, -42, 16, 2.0, '#4DF0A6', `VAULT UNLOCKED +${crPay} CR · +${alPay} AL!`);
            }
          } else if ((e.lockProgress ?? 0) > 0) {
            e.lockProgress = Math.max(0, (e.lockProgress ?? 0) - dt * 0.45);
          }
        }
        continue;
      }

      // Stratum 3 Magnetic Steel Bulkheads subtly tug heavy-cargo submersibles!
      if (e.kind === 'sunken_hull' && dist < 170 && dist > 30 && this.cargoKg > 10) {
        const pull = (this.cargoKg / Math.max(25, this.maxCargoKg)) * 52;
        this.pvx += (dx / dist) * pull * dt;
        this.pvy += (dy / dist) * pull * dt;
      }

      if (e.kind === 'thermal_vent') {
        const jetActive = Math.sin(e.phaseTimer * 1.45) > -0.15;
        if (jetActive) {
          if (Math.random() < dt * 18) {
            this.spawnParticle('thermal', e.x + (Math.random() - 0.5) * 18, e.y - 12, (Math.random() - 0.5) * 24, -155 - Math.random() * 85, 8 + Math.random() * 9, 0.75 + Math.random() * 0.4, '#FF7A1C');
          }
          if (Math.abs(this.px - e.x) < 36 && this.py < e.y && this.py > e.y - 195) {
            this.inThermalPlume = true;
            if (this.hasApexPerk('vent_boost')) {
              this.oxygen = Math.min(this.maxOxygen, this.oxygen + 8 * dt);
              this.battery = Math.min(this.maxBattery, this.battery + 16 * dt);
            }
            const thermDmg = this.hasApexPerk('hadal_furnace') ? 0 : 18 * (1 - this.thermalResist);
            if (thermDmg > 0.5) this.applyPlayerDamage(thermDmg * dt, false);
            this.pvy -= (this.hasApexPerk('vent_boost') ? 195 : 125) * dt;
          }
        }
        continue;
      }

      if (e.kind === 'rockslide') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.rotation += 3.6 * dt;
        if (dist < e.radius + 23) {
          this.applyPlayerDamage(16 + e.stratumIndex * 4, true);
          this.detonateEntity(e);
        }
        continue;
      }

      // Boss Destructible Armored Hardpoints tethered to Parent Boss!
      if (e.kind === 'boss_hardpoint') {
        const parent = this.entities.find((b) => b.id === e.parentBossId && b.alive);
        if (!parent) {
          e.alive = false;
          continue;
        }
        const slot = e.hardpointSlot ?? 1;
        e.x = parent.x + slot * 64 + Math.cos(e.phaseTimer * 2.2) * 5;
        e.y = parent.y + 8 + Math.sin(e.phaseTimer * 2.2) * 9;
        e.rotation += slot * 1.4 * dt;
        e.fireCooldown -= dt;
        const pbs = this.bossState.get(parent.id);
        if (dist < 380 && e.fireCooldown <= 0 && pbs?.mode !== 'vulnerable') {
          e.fireCooldown = Math.max(1.6, 2.7 - e.stratumIndex * 0.16);
          const ang = Math.atan2(this.py - e.y, this.px - e.x);
          this.spawnProjectile(false, e.x, e.y, Math.cos(ang) * 195, Math.sin(ang) * 195, 10 + e.stratumIndex * 2, 2.2, '#FF8C36');
        }
        continue;
      }

      if (e.kind === 'naval_mine') {
        e.x = e.originX + Math.sin(e.phaseTimer * 1.3) * 18;
        e.y = e.originY + Math.cos(e.phaseTimer * 0.9) * 8;
        const armed = this.mineFuse.get(e.id);
        if (armed !== undefined) {
          const nextFuse = armed - dt;
          if (nextFuse <= 0) {
            this.mineFuse.delete(e.id);
            if (dist < 86) this.applyPlayerDamage(20 + e.stratumIndex * 5, true);
            this.triggerMineChainBlast(e);
            this.detonateEntity(e);
            continue;
          }
          this.mineFuse.set(e.id, nextFuse);
        } else if (dist < 74) {
          this.mineFuse.set(e.id, 0.65 * this.ascProfile.mineFuseMult);
          foleyAudio.playRatchetTick();
        }
      } else if (e.kind === 'defense_turret') {
        if (e.fireCooldown > 0.25) {
          e.rotation = Math.atan2(this.py - e.y, this.px - e.x) - Math.PI * 0.5;
        }
        e.fireCooldown -= dt * (1 + (this.save.selectedAscension - 1) * 0.04);
        if (dist < 335 && e.fireCooldown <= 0) {
          e.fireCooldown = Math.max(1.35, 2.55 - e.stratumIndex * 0.16);
          const ang = e.rotation + Math.PI * 0.5;
          for (const offset of [-0.09, 0.09]) {
            this.spawnProjectile(
              false,
              e.x + Math.cos(ang + offset) * 24,
              e.y + Math.sin(ang + offset) * 24,
              Math.cos(ang + offset) * 210,
              Math.sin(ang + offset) * 210,
              12 + e.stratumIndex * 3,
              2.2,
              '#FF7036'
            );
          }
        }
      } else if (e.kind === 'drill_drone') {
        let ds = this.droneState.get(e.id);
        if (!ds) {
          ds = { mode: 'patrol', timer: 1.6, lx: 0, ly: 0 };
          this.droneState.set(e.id, ds);
        }
        ds.timer -= dt;
        if (ds.mode === 'patrol') {
          e.x += e.vx * dt;
          if (e.x < 56 || e.x > WORLD_WIDTH - 56) e.vx *= -1;
          e.y = e.originY + Math.sin(e.phaseTimer * 2.2) * 20;
          if (dist < 260 && ds.timer <= 0) {
            ds.mode = 'charge';
            ds.timer = 0.62;
            const ang = Math.atan2(this.py - e.y, this.px - e.x);
            ds.lx = Math.cos(ang);
            ds.ly = Math.sin(ang);
          }
        } else if (ds.mode === 'charge') {
          e.hitFlash = 0.65;
          if (ds.timer <= 0) {
            ds.mode = 'lunge';
            ds.timer = 0.55;
            foleyAudio.playHarpoonFire(false);
          }
        } else if (ds.mode === 'lunge') {
          e.x = Math.max(46, Math.min(WORLD_WIDTH - 46, e.x + ds.lx * 255 * dt));
          e.y += ds.ly * 255 * dt;
          if (ds.timer <= 0) {
            ds.mode = 'overheat';
            ds.timer = 1.15;
            e.originY = e.y;
          }
        } else {
          if (ds.timer <= 0) {
            ds.mode = 'patrol';
            ds.timer = 1.8;
          }
        }
        if (dist < e.radius + 23) {
          this.applyPlayerDamage(14 + e.stratumIndex * 4, true);
          this.pvx += ((this.px - e.x) / Math.max(1, dist)) * 185;
          this.pvy += ((this.py - e.y) / Math.max(1, dist)) * 185;
        }
      } else if (e.kind === 'boss') {
        if (dist < 440 && !this.announcedBossIds.has(e.id)) {
          this.announcedBossIds.add(e.id);
          foleyAudio.playBossIntroKlaxon();
          foleyAudio.playVoiceCallout('vo_boss_alert', 12000);
          this.screenShake = Math.max(this.screenShake, 11);
          this.bossIntroTimer = 0.85;
          this.bossIntroCard = {
            name: e.bossName ?? 'DERELICT RIG',
            code: e.bossCode ?? `STRATUM ${e.stratumIndex} BOSS`,
            stratumIndex: e.stratumIndex,
          };
        }
        // A4: Progressive Mechanical Battle Damage visuals on Boss Rig!
        const hpRatioBoss = e.hp / Math.max(1, e.maxHp);
        const livePodsVis = this.entities.filter((p) => p.alive && p.kind === 'boss_hardpoint' && p.parentBossId === e.id).length;
        if (livePodsVis < 2 && Math.random() < dt * 11) {
          const brokenSide = livePodsVis === 0 ? (Math.random() < 0.5 ? -1 : 1) : 1;
          this.spawnParticle('spark', e.x + brokenSide * 48, e.y + 4, (Math.random() - 0.5) * 120, -40 - Math.random() * 60, 4.2, 0.34, '#FFA832');
          this.spawnParticle('bubble', e.x + brokenSide * 44, e.y - 4, (Math.random() - 0.5) * 28, -95, 5.5, 0.55, '#E4F8FF');
        }
        if (hpRatioBoss < 0.40 && Math.random() < dt * 14) {
          this.spawnParticle('thermal', e.x + (Math.random() - 0.5) * 44, e.y + (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 45, -85, 7, 0.45, '#FF5228');
        }
        let bs = this.bossState.get(e.id);
        if (!bs) {
          bs = { phase: 1, mode: 'sweep', timer: 3.4, spiralAng: 0 };
          this.bossState.set(e.id, bs);
        }
        const livePods = this.entities.filter((p) => p.alive && p.kind === 'boss_hardpoint' && p.parentBossId === e.id).length;

        const overdriveThresh = this.ascProfile.level >= 14 ? 0.65 : 0.55;
        if (bs.phase === 1 && e.hp < e.maxHp * overdriveThresh) {
          bs.phase = 2;
          bs.mode = 'spiral';
          bs.timer = 3.2;
          this.screenShake = Math.max(this.screenShake, 10);
          this.spawnRing(e.x, e.y, 24, 240, '#FF6A28', true);
          this.spawnParticle('text', e.x, e.y - 46, 0, -32, 16, 1.5, '#FF8C36', 'PHASE 2 OVERDRIVE!');
        }
        bs.timer -= dt;
        if (bs.mode === 'vulnerable') {
          if (Math.random() < dt * 16) {
            this.spawnParticle('bubble', e.x + (Math.random() - 0.5) * 60, e.y, 0, -90, 6, 0.55, '#68F6FF');
          }
          if (bs.timer <= 0) {
            bs.mode = bs.phase === 2 ? 'spiral' : 'sweep';
            bs.timer = 3.2;
          }
        } else if (bs.mode === 'spiral') {
          e.x += e.vx * 0.65 * dt;
          if (e.x < 105 || e.x > WORLD_WIDTH - 105) e.vx *= -1;
          e.fireCooldown -= dt;
          if (dist < 430 && e.fireCooldown <= 0) {
            e.fireCooldown = livePods === 0 ? 0.55 : 0.42;
            bs.spiralAng += 0.48;
            const arms = livePods === 0 ? 3 : 4;
            for (let k = 0; k < arms; k++) {
              const ang = bs.spiralAng + (k * Math.PI * 2) / arms;
              this.spawnProjectile(
                false,
                e.x + Math.cos(ang) * 44,
                e.y + Math.sin(ang) * 44,
                Math.cos(ang) * 185,
                Math.sin(ang) * 185,
                13 + e.stratumIndex * 3,
                2.6,
                '#FF5228'
              );
            }
          }
          if (bs.timer <= 0) {
            bs.mode = 'charge';
            bs.timer = 1.6;
            this.rockslideWarnings.push({ x: this.px, timer: 0.95, maxTimer: 0.95 });
          }
        } else if (bs.mode === 'charge') {
          e.x += (this.px - e.x) * Math.min(1, dt * 1.8);
          e.y = e.originY + Math.sin(e.phaseTimer * 3.5) * 38;
          if (bs.timer <= 0) {
            bs.mode = 'vulnerable';
            bs.timer = 1.9;
            foleyAudio.playThermalSteamHiss(0.75);
            this.spawnParticle('text', e.x, e.y - 44, 0, -28, 15, 1.3, '#58F6FF', 'OVERHEATED · 1.5x DMG!');
          }
        } else {
          e.x += e.vx * dt;
          if (e.x < 96 || e.x > WORLD_WIDTH - 96) e.vx *= -1;
          e.y = e.originY + Math.sin(e.phaseTimer * 1.4) * 26;
          e.fireCooldown -= dt;
          if (dist < 410 && e.fireCooldown <= 0) {
            e.fireCooldown = Math.max(1.15, 1.85 - e.stratumIndex * 0.12);
            const baseAng = Math.atan2(this.py - e.y, this.px - e.x);
            const spreads = livePods === 0 ? [-0.20, 0.20] : [-0.28, 0, 0.28];
            for (const spread of spreads) {
              const ang = baseAng + spread;
              this.spawnProjectile(
                false,
                e.x + Math.cos(ang) * 44,
                e.y + Math.sin(ang) * 44,
                Math.cos(ang) * 215,
                Math.sin(ang) * 215,
                14 + e.stratumIndex * 3,
                2.4,
                '#FF6C2E'
              );
            }
          }
          if (bs.timer <= 0) {
            bs.mode = bs.phase === 2 ? 'spiral' : 'vulnerable';
            bs.timer = bs.phase === 2 ? 3.0 : 1.8;
          }
        }
        if (dist < e.radius + 26) {
          this.applyPlayerDamage(18 + e.stratumIndex * 4, true);
          this.pvy -= 185;
        }
      }

      // Excavation / Drilling Contact (now includes Destructible Cracked Secret Vault Walls!)
      if (
        e.kind === 'rock' ||
        e.kind === 'cracked_wall' ||
        e.kind === 'ore' ||
        e.kind === 'sunken_hull' ||
        e.kind === 'salvage_crate'
      ) {
        const dTip = Math.hypot(e.x - drillTipX, e.y - drillTipY);
        if (dTip < e.radius + this.drillRadius * 0.62) {
          this.isDrilling = true;
          const heatRate = this.hasApexPerk('seismic_shatter') ? 1.35 : 0.68;
          this.drillHeat = Math.min(1, this.drillHeat + dt * heatRate);
          let tickDmg = drillDps * dt;
          if (this.drillHeat >= 1) {
            // Drill Resonance Shatter Burst (+ Tech Tree Exc-5 Chain-Shatter Splash + Apex Seismic Breaker!)
            this.drillHeat = 0;
            tickDmg += drillDps * 0.85;
            foleyAudio.playResonanceShatter();
            this.screenShake = Math.max(this.screenShake, 5.5);
            const splashR = this.hasApexPerk('seismic_shatter') ? 145 : this.techBonuses.resonanceSplash ? 118 : 72;
            this.spawnRing(e.x, e.y, 8, splashR, '#5CF8FF', true);
            this.spawnParticle('text', e.x, e.y - 26, 0, -42, 13, 0.85, '#72FAFF', 'RESONANCE SHATTER!');
            if (this.techBonuses.resonanceSplash || this.hasApexPerk('seismic_shatter')) {
              const nearSplash = this.spatialGrid.queryRadius(e.x, e.y, splashR);
              for (let ns = 0; ns < nearSplash.length; ns++) {
                const other = nearSplash[ns];
                if (
                  other.alive &&
                  other.id !== e.id &&
                  (other.kind === 'ore' || other.kind === 'rock' || other.kind === 'cracked_wall' || other.kind === 'naval_mine' || other.kind === 'drill_drone')
                ) {
                  this.damageEntity(other, drillDps * 0.55, false, false);
                }
              }
            }
          }
          // Apex APX-01 Arc-Plasma Core Bore: drilling periodically discharges voltaic arc to nearby threat!
          if (this.hasApexPerk('drill_arc') && Math.random() < dt * 3.2) {
            this.triggerVoltaicChain(e, this.weaponDamage * 0.65, 2);
          }
          this.damageEntity(e, tickDmg, true, false);
          foleyAudio.playDrillTick(e.kind === 'ore' || e.kind === 'salvage_crate' || e.kind === 'cracked_wall');
          this.screenShake = Math.max(this.screenShake, 1.2);
          if (Math.random() < dt * 28) {
            const col = e.oreId ? ORE_MAP[e.oreId].colorHex : e.kind === 'cracked_wall' ? '#5CF8FF' : '#B8D4DC';
            this.spawnParticle('spark', (this.px + e.x) * 0.5, (this.py + e.y) * 0.5, (Math.random() - 0.5) * 185, (Math.random() - 0.5) * 185, 4.0, 0.36, col);
          }
        }
        const minDist = e.radius + 24;
        if (dist < minDist && dist > 0.01) {
          const push = minDist - dist;
          const nx = (this.px - e.x) / dist;
          const ny = (this.py - e.y) / dist;
          this.px += nx * push * 0.82;
          this.py += ny * push * 0.82;
          this.pvx *= 0.72;
          this.pvy *= 0.72;
        }
      }
    }

    if (!this.isDrilling) {
      this.drillHeat = Math.max(0, this.drillHeat - dt * 0.42);
    }

    // 5) Step Pooled Projectiles with Spatial Hash Grid Lookups!
    for (const pr of this.projectilePool.items) {
      if (!pr.active) continue;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.life <= 0 || pr.x < 0 || pr.x > WORLD_WIDTH) {
        pr.active = false;
        continue;
      }
      if (pr.fromPlayer) {
        const candidates = this.spatialGrid.queryRadius(pr.x, pr.y, 64);
        for (let c = 0; c < candidates.length; c++) {
          const e = candidates[c];
          if (!e.alive || e.kind === 'docking_beacon' || e.kind === 'thermal_vent' || e.kind === 'relay_pod' || e.kind === 'fab_bench' || e.kind === 'lock_vault') continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.radius + 11) {
            let finalDmg = pr.damage;
            let crit = pr.isCrit;
            if ((e.kind === 'boss' || e.kind === 'boss_hardpoint') && this.techBonuses.bossCritBonus > 0 && Math.random() < this.techBonuses.bossCritBonus) {
              finalDmg = Math.round(finalDmg * 1.45);
              crit = true;
            }
            if (e.kind === 'boss' && this.bossState.get(e.id)?.mode === 'vulnerable') {
              finalDmg = Math.round(finalDmg * 1.5);
              crit = true;
            } else if (e.kind === 'drill_drone' && this.droneState.get(e.id)?.mode === 'overheat') {
              finalDmg = Math.round(finalDmg * 1.5);
              crit = true;
            } else if (e.kind === 'boss_hardpoint') {
              crit = true;
            }
            this.damageEntity(e, finalDmg, false, crit);
            if (pr.voltaicChains > 0) this.triggerVoltaicChain(e, finalDmg * 0.68, pr.voltaicChains);
            pr.active = false;
            break;
          }
        }
      } else {
        const dPlayer = Math.hypot(this.px - pr.x, this.py - pr.y);
        if (this.shieldTimer > 0 && dPlayer < 48) {
          foleyAudio.playShieldDeflect();
          this.spawnParticle('spark', pr.x, pr.y, -pr.vx * 0.6, -pr.vy * 0.6, 5, 0.35, '#58F6FF');
          this.spawnParticle('text', pr.x, pr.y - 12, 0, -34, 12, 0.65, '#68F6FF', 'DEFLECT!');
          pr.active = false;
        } else if (dPlayer < 24) {
          this.applyPlayerDamage(pr.damage, true);
          pr.active = false;
        }
      }
    }

    // 6) Step Pooled Dropped Ores & Pickups
    for (const o of this.dropOrePool.items) {
      if (!o.active) continue;
      o.life -= dt;
      o.vx *= Math.exp(-3.4 * dt);
      o.vy = (o.vy + 24 * dt) * Math.exp(-2.8 * dt);
      const dx = this.px - o.x;
      const dy = this.py - o.y;
      const d = Math.hypot(dx, dy);
      if (d < this.magnetRadius + (o.kind !== 'ore' ? 42 : 0)) {
        const pull = 405 * (1 - d / (this.magnetRadius + 62)) + 150;
        o.vx += (dx / Math.max(1, d)) * pull * dt * 6;
        o.vy += (dy / Math.max(1, d)) * pull * dt * 6;
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (d < 32) {
        if (o.kind === 'ore' && o.oreId) {
          this.collectOre(o.oreId);
        } else if (o.kind === 'repair') {
          this.hull = Math.min(this.maxHull, this.hull + 22);
          foleyAudio.playDockLatch();
          this.spawnParticle('text', this.px, this.py - 32, 0, -40, 14, 1.0, '#4DF0A6', '+22 HULL');
        } else if (o.kind === 'o2') {
          this.oxygen = Math.min(this.maxOxygen, this.oxygen + 20);
          foleyAudio.playBubblePop(1.0);
          this.spawnParticle('text', this.px, this.py - 32, 0, -40, 14, 1.0, '#5BF0FF', '+20s O2');
        }
        o.active = false;
      } else if (o.life <= 0) {
        o.active = false;
      }
    }

    // 7) Step Pooled Rings, Arcs & Particles
    for (const r of this.sonarRingPool.items) {
      if (!r.active) continue;
      r.radius += (r.maxRadius / (r.isShockwave ? 0.42 : 0.56)) * dt;
      r.alpha = Math.max(0, 1 - r.radius / r.maxRadius);
      if (r.radius >= r.maxRadius) r.active = false;
    }
    for (const a of this.arcBoltPool.items) {
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) a.active = false;
    }
    for (const p of this.particlePool.items) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'bubble') p.x += Math.sin(this.elapsedSec * 6 + p.size) * 16 * dt;
    }

    // 8) Smooth Vertical Camera
    const targetCamY = Math.max(0, this.py - this.viewH * 0.40);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 6.8);
    this.camX = 0;

    // 9) Check Hull Breach / Oxygen Depletion
    if (this.hull <= 0 || this.oxygen <= 0) {
      const reason = this.hull <= 0 ? 'Hull Pressure Integrity Breached' : 'Oxygen Reserves Depleted';
      if (!this.emergencySealUsed) {
        this.paused = true;
        this.holdingFire = false;
        this.callbacks.onEmergencyOffer(reason);
      } else {
        this.finalizeFailure(reason);
      }
    }
  }

  private triggerMineChainBlast(mine: WorldEntity): void {
    this.spawnRing(mine.x, mine.y, 14, 130, '#FF7B2E', true);
    const nearby = this.spatialGrid.queryRadius(mine.x, mine.y, 130);
    for (let i = 0; i < nearby.length; i++) {
      const other = nearby[i];
      if (!other.alive || other.id === mine.id) continue;
      if (other.kind === 'docking_beacon' || other.kind === 'thermal_vent' || other.kind === 'relay_pod') continue;
      if (Math.hypot(other.x - mine.x, other.y - mine.y) < 130) {
        this.damageEntity(other, 48 + mine.stratumIndex * 18, false, true);
      }
    }
  }

  private droneShotTimer = 0;
  private stepHelperDrones(dt: number): void {
    if (this.droneCount <= 0) return;
    this.droneShotTimer -= dt;
    if (this.droneShotTimer <= 0) {
      const baseRate = this.hasApexPerk('drone_volley') ? 0.62 : 0.95;
      this.droneShotTimer = baseRate / this.techBonuses.droneRateMult;
      const nearby = this.spatialGrid.queryRadius(this.px, this.py, 270);
      for (let i = 0; i < nearby.length; i++) {
        const e = nearby[i];
        if (!e.alive) continue;
        if (
          e.kind !== 'naval_mine' &&
          e.kind !== 'defense_turret' &&
          e.kind !== 'drill_drone' &&
          e.kind !== 'boss' &&
          e.kind !== 'boss_hardpoint' &&
          e.kind !== 'rockslide'
        ) {
          continue;
        }
        if (Math.hypot(e.x - this.px, e.y - this.py) < 270) {
          this.damageEntity(e, 16 + this.weaponDamage * 0.45, false, false);
          this.spawnArc(this.px, this.py, e.x, e.y, 0.24);
          break;
        }
      }
    }
  }

  private triggerVoltaicChain(origin: WorldEntity, dmg: number, maxChains: number): void {
    let currX = origin.x;
    let currY = origin.y;
    const hitIds = new Set<number>([origin.id]);
    for (let c = 0; c < maxChains; c++) {
      let best: WorldEntity | null = null;
      let bestD = 205;
      const nearby = this.spatialGrid.queryRadius(currX, currY, 205);
      for (let i = 0; i < nearby.length; i++) {
        const e = nearby[i];
        if (!e.alive || hitIds.has(e.id)) continue;
        if (
          e.kind !== 'naval_mine' &&
          e.kind !== 'defense_turret' &&
          e.kind !== 'drill_drone' &&
          e.kind !== 'boss' &&
          e.kind !== 'boss_hardpoint'
        ) {
          continue;
        }
        const d = Math.hypot(e.x - currX, e.y - currY);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (!best) break;
      hitIds.add(best.id);
      this.spawnArc(currX, currY, best.x, best.y, 0.28);
      this.damageEntity(best, dmg, false, false);
      currX = best.x;
      currY = best.y;
    }
  }

  private damageEntity(e: WorldEntity, dmg: number, fromDrill: boolean, isCrit: boolean): void {
    if (!e.alive) return;
    e.hp -= dmg;
    e.hitFlash = 1.0;
    if (!fromDrill && dmg >= 4) {
      this.spawnParticle(
        'text',
        e.x + (Math.random() - 0.5) * 18,
        e.y - e.radius * 0.6,
        (Math.random() - 0.5) * 24,
        -48,
        isCrit ? 16 : 13,
        0.65,
        isCrit ? '#FFF066' : '#F4FCFF',
        isCrit ? `${Math.round(dmg)}!` : `${Math.round(dmg)}`
      );
    }
    if (e.hp <= 0) {
      if (e.kind === 'naval_mine' && !fromDrill) this.triggerMineChainBlast(e);
      this.detonateEntity(e);
      if (fromDrill) f7Bridge.impact('light');
    }
  }

  private detonateEntity(e: WorldEntity): void {
    if (!e.alive) return;
    e.alive = false;
    const heavy = e.kind === 'boss' || e.kind === 'boss_hardpoint' || e.kind === 'naval_mine' || e.kind === 'sunken_hull' || e.kind === 'cracked_wall';
    if (e.kind === 'ore' || e.kind === 'cracked_wall') {
      foleyAudio.playGeodeShatter();
      this.hitStopTimer = 0.02;
    } else {
      foleyAudio.playImpactExplosion(heavy);
    }
    if (heavy) {
      this.hitStopTimer = e.kind === 'boss' ? 0.055 : 0.028;
      this.screenShake = Math.max(this.screenShake, e.kind === 'boss' ? 16 : 9);
      f7Bridge.impact('heavy');
    }

    const shardCol = e.oreId
      ? ORE_MAP[e.oreId].colorHex
      : e.kind === 'cracked_wall'
      ? '#5CF8FF'
      : e.kind === 'boss_hardpoint'
      ? '#FFB038'
      : e.kind === 'naval_mine'
      ? '#FF8038'
      : '#8EB5BE';

    this.spawnRing(e.x, e.y, 12, e.kind === 'boss' ? 210 : heavy ? 115 : 58, shardCol, heavy);

    const count = e.kind === 'boss' ? 38 : 16;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 175;
      this.spawnParticle('shard', e.x, e.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 4 + Math.random() * 6.5, 0.48 + Math.random() * 0.42, shardCol);
    }

    if (e.kind === 'ore' && e.oreId) {
      this.oresMined += 1;
      for (let k = 0; k < 2; k++) {
        this.spawnDrop(e.x + (Math.random() - 0.5) * 18, e.y + (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 95, -32 - Math.random() * 55, 'ore', e.oreId, 16);
      }
    } else if (e.kind === 'cracked_wall') {
      // Secret Geode Vault Breached! Bursts 3 high-tier ores + bonus credits + Repair/O2 pickup!
      this.vaultsBreached += 1;
      const bonusCr = 95 + e.stratumIndex * 45;
      this.runCredits += bonusCr;
      this.runScrap += 5 + e.stratumIndex * 2;
      const rareOre: OreId = e.oreId ?? 'cobalt';
      for (let k = 0; k < 3; k++) {
        this.spawnDrop(e.x + (Math.random() - 0.5) * 26, e.y, (Math.random() - 0.5) * 125, -45 - Math.random() * 45, 'ore', rareOre, 20);
      }
      this.spawnDrop(e.x, e.y, 0, -60, this.hull < this.maxHull * 0.75 ? 'repair' : 'o2', undefined, 22);
      this.spawnParticle('text', e.x, e.y - 16, 0, -40, 15, 1.7, '#5CF8FF', `SECRET VAULT! +${bonusCr} CR`);
    } else if (e.kind === 'boss_hardpoint') {
      // Destroying Boss Hardpoint deals burst core damage & forces an instant 2.4s OVERHEATED VULNERABLE window!
      foleyAudio.playHardpointBreak();
      const parent = this.entities.find((b) => b.id === e.parentBossId && b.alive);
      this.runScrap += 8;
      this.runCredits += 90 + e.stratumIndex * 35;
      this.spawnDrop(e.x, e.y, 0, -52, this.hull < this.maxHull * 0.7 ? 'repair' : 'o2', undefined, 22);
      if (parent) {
        const coreBurst = Math.round(parent.maxHp * 0.12);
        parent.hp = Math.max(1, parent.hp - coreBurst);
        parent.hitFlash = 1.0;
        const bs = this.bossState.get(parent.id);
        if (bs) {
          bs.mode = 'vulnerable';
          bs.timer = 2.4;
        }
        this.spawnParticle('text', parent.x, parent.y - 52, 0, -34, 15, 1.6, '#62FAFF', `HARDPOINT CRUSHED · CORE EXPOSED!`);
      }
    } else if (e.kind === 'salvage_crate') {
      this.cratesBroken += 1;
      const bonusCr = 60 + e.stratumIndex * 32;
      const bonusAl = 6 + e.stratumIndex * 2;
      this.runCredits += bonusCr;
      this.runScrap += bonusAl;
      foleyAudio.playDockLatch();
      this.spawnParticle('text', e.x, e.y - 8, 0, -44, 15, 1.4, '#FFE36E', `+${bonusCr} CR · +${bonusAl} AL`);
      this.spawnDrop(e.x, e.y, (Math.random() - 0.5) * 45, -55, this.hull < this.maxHull * 0.78 ? 'repair' : 'o2', undefined, 20);
    } else if (e.kind === 'sunken_hull') {
      this.runScrap += 8;
      const oreId: OreId = e.stratumIndex >= 4 ? 'titanium' : 'manganese';
      for (let k = 0; k < 3; k++) {
        this.spawnDrop(e.x, e.y, (Math.random() - 0.5) * 115, -42, 'ore', oreId, 16);
      }
    } else if (e.kind === 'naval_mine') {
      this.minesCleared += 1;
      this.runScrap += 3;
      this.runCredits += 22 + e.stratumIndex * 10;
    } else if (e.kind === 'defense_turret') {
      this.turretsDisabled += 1;
      this.runScrap += 5;
      this.runCredits += 48 + e.stratumIndex * 22;
      if (Math.random() < 0.55) this.spawnDrop(e.x, e.y, 0, -45, 'repair', undefined, 18);
    } else if (e.kind === 'drill_drone') {
      this.runScrap += 4;
      this.runCredits += 38 + e.stratumIndex * 18;
      if (Math.random() < 0.45) this.spawnDrop(e.x, e.y, 0, -45, 'o2', undefined, 18);
    } else if (e.kind === 'boss') {
      // Clean up any surviving hardpoints
      for (const hp of this.entities) {
        if (hp.kind === 'boss_hardpoint' && hp.parentBossId === e.id) hp.alive = false;
      }
      this.bossesDestroyed += 1;
      const payout = 320 + e.stratumIndex * 260;
      this.runCredits += payout;
      this.runScrap += 24 + e.stratumIndex * 10;
      this.callbacks.onBossDefeated(STRATA[e.stratumIndex - 1]?.bossId ?? 'boss');
      this.spawnParticle('text', e.x, e.y, 0, -36, 17, 2.0, '#FFE478', `BOSS CLEARED +${payout} CR`);

      if (this.mode === 'gauntlet') {
        if (this.gauntletWaveIdx >= 4) {
          // Cleared all 5 Bosses in Deep-Core Gauntlet!
          this.runCredits += 1200;
          this.runScrap += 55;
          this.extractNow('Deep-Core Gauntlet 5/5 Cleared!');
          return;
        }
        // Trigger Intermission Module Draft + Full Recharge before Next Wave!
        this.gauntletWavePending = true;
        this.paused = true;
        this.holdingFire = false;
        this.oxygen = this.maxOxygen;
        this.battery = this.maxBattery;
        this.hull = Math.min(this.maxHull, this.hull + Math.round(this.maxHull * 0.55));
        const choices = this.rollModuleChoices(Math.min(5, this.gauntletWaveIdx + 2), 3);
        this.callbacks.onBeaconOpen({
          beaconId: -1,
          depthM: STRATA[this.gauntletWaveIdx].maxDepthM,
          bankedCredits: payout,
          choices,
          bonusChoiceUsed: false,
          isGauntletIntermission: true,
          gauntletNextWave: this.gauntletWaveIdx + 2,
        });
        return;
      }

      const bossOre: OreId = e.stratumIndex >= 5 ? 'osmium' : e.stratumIndex >= 4 ? 'titanium' : e.stratumIndex >= 3 ? 'manganese' : 'cobalt';
      for (let k = 0; k < 5; k++) {
        this.spawnDrop(e.x, e.y, (Math.random() - 0.5) * 145, -52 - Math.random() * 52, 'ore', bossOre, 22);
      }
      this.spawnDrop(e.x - 24, e.y, -30, -60, 'repair', undefined, 24);
      this.spawnDrop(e.x + 24, e.y, 30, -60, 'o2', undefined, 24);
    }
  }

  private collectOre(oreId: OreId): void {
    const def = ORE_MAP[oreId];
    this.miningCombo = Math.min(8, this.miningCombo + 1);
    this.miningComboTimer = 4.4;
    const comboMult = 1 + Math.min(0.55, (this.miningCombo - 1) * 0.08);
    const depthM = Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    const stratumMult = STRATUM_PAYOUT_MULT[Math.min(4, getStratumForDepth(depthM).index - 1)];
    const overclockMult = this.crushOverclock ? (this.activeTrial?.modifiers.crushBonusMult ?? 1.35) : 1.0;
    const val = Math.round(
      def.value * stratumMult * comboMult * overclockMult * this.oreValueMult * (1 + (this.ascProfile.level - 1) * 0.15)
    );
    // Apex APX-06 Magneto-Inductive Coil: ore intake restores battery & cuts weapon CD!
    if (this.hasApexPerk('ore_overcharge')) {
      this.battery = Math.min(this.maxBattery, this.battery + 6);
      this.weaponCd = Math.max(0, this.weaponCd - 0.25);
    }

    this.callbacks.onDiscoverOre(oreId);
    foleyAudio.playCrystalCollect(this.miningCombo);
    f7Bridge.impact('light');

    if (this.cargoKg + def.weightKg <= this.maxCargoKg * 1.15) {
      this.cargoKg = Math.round((this.cargoKg + def.weightKg) * 10) / 10;
      this.cargoValue += val;
      if (this.cargoChunks.length < 28) {
        const fill = Math.min(1, this.cargoKg / Math.max(20, this.maxCargoKg));
        this.cargoChunks.push({
          id: this.nextChunkId++,
          oreId,
          xNorm: 0.15 + Math.random() * 0.70,
          yNorm: Math.min(0.92, Math.max(0.06, fill * 0.85 + (Math.random() - 0.5) * 0.08)),
          rotDeg: Math.round(Math.random() * 360),
        });
      }
      const tag = this.crushOverclock ? ' OVERCLOCK!' : this.miningCombo >= 3 ? ` x${this.miningCombo}` : '';
      this.spawnParticle('text', this.px, this.py - 30, 0, -44, 14, 1.05, def.colorHex, `+${val} CR${tag}`);
    } else {
      const partial = Math.round(val * 0.5);
      this.runCredits += partial;
      this.spawnParticle('text', this.px, this.py - 30, 0, -44, 13, 1.05, '#FFD060', `BAY FULL +${partial}`);
    }
  }

  private applyPlayerDamage(dmg: number, withShake: boolean): void {
    if (this.invulnTimer > 0 || this.shieldTimer > 0) return;
    this.hull = Math.max(0, this.hull - dmg);
    this.playerHitFlash = 1.0;
    if (withShake) {
      this.invulnTimer = 0.85;
      this.hitStopTimer = 0.022;
      this.screenShake = Math.max(this.screenShake, 9.5);
      foleyAudio.playHullImpactClang();
      f7Bridge.impact('heavy');
      this.spawnParticle('text', this.px, this.py - 28, 0, -38, 15, 0.85, '#FF6B52', `-${Math.round(dmg)} HULL`);
    }
  }

  private spawnParticle(
    kind: Particle['kind'],
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    life: number,
    color: string,
    text?: string
  ): void {
    const p = this.particlePool.acquire();
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = life;
    p.maxLife = life;
    p.color = color;
    p.text = text;
  }

  private renderFrame(): void {
    const depthM =
      this.mode === 'gauntlet'
        ? STRATA[Math.min(4, this.gauntletWaveIdx)].minDepthM + 160
        : Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    const stratum = getStratumForDepth(depthM);
    const palette = sampleDepthPalette(depthM);
    const shakeX = this.screenShake > 0.2 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0.2 ? (Math.random() - 0.5) * this.screenShake : 0;
    const cx = this.camX + shakeX;
    const cy = this.camY + shakeY;

    // 1) Infinite Mathematically Seam-Free Procedural Multi-Layer Canyon + Parallax Sunken Megastructures!
    this.renderInfiniteSeamlessBackdrop(depthM, palette, cx, cy);

    // 2) WebGL2 Dynamic Normal-Mapped PBR Sprites (with Live Hull Livery Tint & Visible Modular Hardpoints!)
    const drawList: SpriteDrawItem[] = [];
    let nearestThermal: [number, number] = [this.px, this.py + 500];
    let thermalStrength = stratum.index >= 4 ? 0.55 : 0;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.alive) continue;
      if (e.y < cy - 110 || e.y > cy + this.viewH + 110) continue;
      if (e.kind === 'thermal_vent') {
        const d = Math.hypot(e.x - this.px, e.y - this.py);
        if (d < 340) {
          nearestThermal = [e.x, e.y];
          thermalStrength = 1.15;
        }
      }
      const isEmissive =
        e.kind === 'ore'
          ? 0.55
          : e.kind === 'cracked_wall' || e.kind === 'lock_vault'
          ? 0.65
          : e.kind === 'docking_beacon' || e.kind === 'fab_bench'
          ? 0.45
          : e.kind === 'boss' && (e.hp < e.maxHp * 0.4 || this.bossState.get(e.id)?.mode === 'vulnerable')
          ? 0.85
          : 0;
      drawList.push({
        key: e.spriteKey,
        x: e.x,
        y: e.y,
        size: e.radius * (e.kind === 'boss' ? 2.45 : e.kind === 'sunken_hull' ? 2.4 : e.kind === 'boss_hardpoint' ? 2.35 : 2.25),
        rotation: e.rotation,
        hitFlash: e.hitFlash,
        sonarGlow: e.revealedTimer > 0 ? Math.min(1, e.revealedTimer / 2.5) : 0,
        emissivePulse: isEmissive,
        tintRgb:
          e.kind === 'fab_bench'
            ? [1.15, 0.86, 0.42]
            : e.kind === 'lock_vault'
            ? [0.65, 1.15, 1.05]
            : undefined,
      });
    }

    // Rising Salvage Capsule 3D Sprite!
    if (this.risingCapsule.active) {
      drawList.push({
        key: 'prop_salvage_capsule',
        x: this.risingCapsule.x,
        y: this.risingCapsule.y,
        size: 44,
        rotation: Math.sin(this.elapsedSec * 9) * 0.1,
      });
    }

    // Orbiting Helper Drones
    for (let d = 0; d < this.droneCount; d++) {
      const ang = this.elapsedSec * 2.2 + (d * Math.PI * 2) / this.droneCount;
      drawList.push({
        key: 'attach_drone_helper',
        x: this.px + Math.cos(ang) * 52,
        y: this.py + Math.sin(ang) * 44,
        size: 32,
        rotation: Math.sin(ang) * 0.25,
      });
    }

    // Visible Modular Hardpoint Attachments Mounted Directly Onto the Live Bathyscaphe!
    const hasThrusterMod = this.installedIds.some((id) => MODULE_MAP[id]?.category === 'thrusters');
    const hasWeaponMod = this.installedIds.some((id) => MODULE_MAP[id]?.category === 'weapons');
    const hasOpticMod = this.installedIds.some((id) => MODULE_MAP[id]?.category === 'optics');

    if (hasThrusterMod) {
      drawList.push({
        key: 'attach_thruster_wings',
        x: this.px,
        y: this.py,
        size: 86,
        rotation: this.visualTilt,
        tintRgb: this.hullTintRgb,
      });
    }
    if (hasWeaponMod) {
      drawList.push({
        key: 'attach_harpoon_pod',
        x: this.px,
        y: this.py,
        size: 86,
        rotation: this.visualTilt,
      });
    }
    if (this.isDrilling || this.drillSurgeTimer > 0) {
      const vib = Math.sin(this.elapsedSec * 65) * 2.4;
      drawList.push({
        key: 'attach_drill_spin',
        x: this.px + Math.cos(this.aimAngle) * (28 + vib),
        y: this.py + Math.sin(this.aimAngle) * (28 + vib),
        size: 36,
        rotation: this.aimAngle - Math.PI * 0.5,
      });
    }

    // Equipped 3D Bathyscaphe Hull with Dynamic Industrial Livery Tint!
    drawList.push({
      key: this.save.selectedHull,
      x: this.px,
      y: this.py,
      size: 74,
      rotation: this.visualTilt,
      hitFlash: this.playerHitFlash,
      tintRgb: this.hullTintRgb,
    });

    if (hasOpticMod) {
      drawList.push({
        key: 'attach_sonar_dome',
        x: this.px,
        y: this.py,
        size: 82,
        rotation: this.visualTilt,
      });
    }

    const lampDirX = Math.cos(this.aimAngle);
    const lampDirY = Math.sin(this.aimAngle);
    const perpX = -lampDirY;
    const perpY = lampDirX;
    const lamp1Pos: [number, number] = [this.px + lampDirX * 18 - perpX * 13, this.py + lampDirY * 18 - perpY * 13];
    const lamp2Pos: [number, number] = [this.px + lampDirX * 18 + perpX * 13, this.py + lampDirY * 18 + perpY * 13];

    this.renderer.renderSprites(drawList, {
      cameraX: cx,
      cameraY: cy,
      viewW: this.viewW,
      viewH: this.viewH,
      ambientLevel: palette.ambient,
      fogRgb: stratum.fogRgb,
      lamp1Pos,
      lamp2Pos,
      lampDir: [lampDirX, lampDirY],
      lampRange: this.headlampRange,
      lampCosHalf: Math.cos(this.headlampHalfAngle),
      thermalGlowPos: nearestThermal,
      thermalStrength,
      timeSec: this.elapsedSec,
      causticStrength: this.mode === 'gauntlet' ? 0.25 : Math.max(0, 1 - depthM / 420),
      thermalShimmer: stratum.index === 4 ? 0.85 : 0,
    });

    // 3) Volumetric Lighting, Marine Silt, Combat Telegraphs, Shockwaves & Diegetic HUD
    this.renderVfxOverlay(cx, cy, depthM, palette.ambient, lamp1Pos, lamp2Pos);
  }

  private renderInfiniteSeamlessBackdrop(
    depthM: number,
    pal: ReturnType<typeof sampleDepthPalette>,
    cx: number,
    cy: number
  ): void {
    const ctx = this.bgCtx;
    const w = this.cssW;
    const h = this.cssH;
    const sx = w / this.viewW;
    const sy = h / this.viewH;

    // 1) Continuous Optical Water Column Gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(1, pal.bot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 2) Seamless Sunlit Surface Water Sheen (pure transparent-fading gradient — ZERO hard cutoff!)
    if (this.mode !== 'gauntlet' && depthM < 180) {
      const surfAlpha = Math.max(0, 1 - depthM / 180);
      const topY = -cy * 0.25;
      const sheenH = Math.min(h * 0.62, 340);
      if (topY + sheenH > 0) {
        ctx.save();
        const sg = ctx.createLinearGradient(0, topY, 0, topY + sheenH);
        sg.addColorStop(0, `rgba(182, 248, 255, ${0.55 * surfAlpha})`);
        sg.addColorStop(0.35, `rgba(74, 218, 232, ${0.28 * surfAlpha})`);
        sg.addColorStop(0.75, `rgba(26, 168, 192, ${0.09 * surfAlpha})`);
        sg.addColorStop(1, 'rgba(26, 168, 192, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, Math.max(0, topY), w, sheenH);
        ctx.restore();
      }
    }

    // 3) Sweeping Volumetric Sunbeams in Upper Zone (0..260m)
    if (this.mode !== 'gauntlet' && depthM < 260) {
      const rayAlpha = Math.max(0, 1 - depthM / 260) * 0.16;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let r = 0; r < 4; r++) {
        const sway = Math.sin(this.elapsedSec * 0.45 + r * 1.7) * 28;
        const rx = w * (0.18 + r * 0.22) + sway;
        const rg = ctx.createLinearGradient(rx, 0, rx + 50, h * 0.75);
        rg.addColorStop(0, `rgba(185, 252, 255, ${rayAlpha})`);
        rg.addColorStop(1, 'rgba(185, 252, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(rx - 20, 0);
        ctx.lineTo(rx + 26, 0);
        ctx.lineTo(rx + 92, h * 0.75);
        ctx.lineTo(rx - 48, h * 0.75);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 3b) Parallax Sunken Architectural Megastructures Scrolling Majestically Behind the Canyon!
    const megaSpacing = 440;
    const parallaxY = cy * 0.24;
    const firstSlot = Math.max(0, Math.floor((parallaxY - 220) / megaSpacing));
    for (let slot = firstSlot; slot <= firstSlot + 3; slot++) {
      const im = this.megaImgs[slot % this.megaImgs.length];
      if (!im || !im.complete || im.naturalWidth === 0) continue;
      const my = slot * megaSpacing - parallaxY + 180;
      if (my < -220 || my > h + 220) continue;
      const mw = w * 0.92;
      const mh = mw * (320 / 512);
      const mx = slot % 2 === 0 ? -w * 0.08 : w * 0.16;
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.drawImage(im, mx, my, mw, mh);
      ctx.restore();
    }

    // 4) Infinite Dual-Layer Procedural Jagged Basalt Canyon Walls (ZERO SEAMS!)
    const drawCanyonWalls = (scrollFactor: number, baseInset: number, amp: number, fillCol: string, rimCol: string | null) => {
      const step = 28;
      ctx.beginPath();
      ctx.moveTo(0, -step);
      for (let y = -step; y <= h + step; y += step) {
        const wy = y + cy * scrollFactor;
        const ridge =
          Math.sin(wy * 0.0085) * amp +
          Math.cos(wy * 0.021 + 1.4) * (amp * 0.45) +
          Math.sin(wy * 0.047) * (amp * 0.18);
        ctx.lineTo(Math.max(12, baseInset + ridge), y);
      }
      ctx.lineTo(0, h + step);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      if (rimCol) {
        ctx.strokeStyle = rimCol;
        ctx.globalAlpha = 0.26;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.beginPath();
      ctx.moveTo(w, -step);
      for (let y = -step; y <= h + step; y += step) {
        const wy = y + cy * scrollFactor;
        const ridge =
          Math.sin(wy * 0.0092 + 2.3) * amp +
          Math.cos(wy * 0.019 + 0.5) * (amp * 0.45) +
          Math.sin(wy * 0.051 + 1.1) * (amp * 0.18);
        ctx.lineTo(w - Math.max(12, baseInset + ridge), y);
      }
      ctx.lineTo(w, h + step);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      if (rimCol) {
        ctx.strokeStyle = rimCol;
        ctx.globalAlpha = 0.26;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    };

    drawCanyonWalls(0.32, w * 0.17, 26, pal.cliffFar, null);
    drawCanyonWalls(0.68, w * 0.10, 19, pal.cliffNear, pal.vein);

    // 4a) Rich Procedural Rock Strata Striations, Steel Plate Rivets (S3) & Glowing Mineral Veins on Canyon Walls!
    ctx.save();
    const strataStep = 44;
    const offsetY = -((cy * 0.68) % strataStep);
    const curS = getStratumForDepth(depthM).index;
    ctx.lineWidth = curS === 4 ? 2.0 : 1.3;
    for (let y = offsetY; y < h; y += strataStep) {
      const worldRow = Math.floor((y + cy * 0.68) / strataStep);
      const leftW = Math.max(16, w * 0.095 + Math.sin(worldRow * 0.45) * 14);
      const rightW = Math.max(16, w * 0.095 + Math.cos(worldRow * 0.42) * 14);
      ctx.strokeStyle =
        curS === 4
          ? 'rgba(255, 118, 36, 0.24)'
          : curS === 3
          ? 'rgba(196, 146, 56, 0.22)'
          : 'rgba(155, 232, 245, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(leftW, y + (worldRow % 2 === 0 ? 5 : -4));
      ctx.moveTo(w, y + 6);
      ctx.lineTo(w - rightW, y + (worldRow % 2 === 0 ? -3 : 6));
      ctx.stroke();
    }
    ctx.restore();

    // 4b) Stratum 1 Subtle Cross-Current Flow Ribbons
    if (this.mode !== 'gauntlet' && depthM > 20 && depthM < 300) {
      ctx.save();
      ctx.strokeStyle = 'rgba(182, 250, 255, 0.16)';
      ctx.lineWidth = 1.6;
      const dir = Math.sin(this.elapsedSec * 0.7) >= 0 ? 1 : -1;
      for (let i = 0; i < 6; i++) {
        const ry = ((i * 145 + this.elapsedSec * 12) % h);
        const rx = ((i * 88 + this.elapsedSec * 52 * dir) % w + w) % w;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + 42 * dir, ry + Math.sin(this.elapsedSec * 2 + i) * 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5) Real 3D Blender Surface Research Barge Floating at 0m Waterline!
    const waterScreenY = (26 - cy) * sy;
    if (this.mode !== 'gauntlet' && waterScreenY > -150 && waterScreenY < h * 0.65 && this.bargeImg.complete && this.bargeImg.naturalWidth > 0) {
      const bw = Math.min(280, w * 0.72);
      const bh = bw * (400 / 768);
      const bob = Math.sin(this.elapsedSec * 1.5) * 3;
      ctx.save();
      ctx.drawImage(this.bargeImg, w * 0.5 - bw * 0.5, waterScreenY - bh * 0.78 + bob, bw, bh);
      // Surface foam ribbon during Splashdown launch
      ctx.strokeStyle = 'rgba(235, 252, 255, 0.82)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 14) {
        const wy = waterScreenY + Math.sin(x * 0.04 + this.elapsedSec * 3.2) * 3;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 6) Contact Ambient Occlusion Shadows & Glowing Geode / Vault Auras
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.alive || e.y < cy - 80 || e.y > cy + this.viewH + 80) continue;
      const ex = (e.x - cx) * sx;
      const ey = (e.y - cy) * sy;
      const rr = e.radius * sx * 1.05;
      ctx.save();
      ctx.fillStyle = 'rgba(2, 12, 20, 0.34)';
      ctx.beginPath();
      ctx.ellipse(ex + 3, ey + 6, rr, rr * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();

      if (e.kind === 'ore' && e.oreId) {
        const col = ORE_MAP[e.oreId].colorHex;
        const pulse = 0.78 + Math.sin(this.elapsedSec * 3.5 + e.id) * 0.22;
        const g = ctx.createRadialGradient(ex, ey, 4, ex, ey, rr * 1.75);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.24 * pulse;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ex, ey, rr * 1.75, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'cracked_wall') {
        const pulse = 0.65 + Math.sin(this.elapsedSec * 4.2 + e.id) * 0.35;
        const g = ctx.createRadialGradient(ex, ey, 5, ex, ey, rr * 1.65);
        g.addColorStop(0, '#5CF8FF');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = (e.revealedTimer > 0 ? 0.55 : 0.20) * pulse;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ex, ey, rr * 1.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderVfxOverlay(
    cx: number,
    cy: number,
    depthM: number,
    ambient: number,
    lamp1: [number, number],
    lamp2: [number, number]
  ): void {
    const ctx = this.fxCtx;
    const sx = this.cssW / this.viewW;
    const sy = this.cssH / this.viewH;
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    // 1) Volumetric Twin Headlamp Cones
    const coneAlpha = Math.min(0.45, 0.14 + (1 - ambient) * 0.35);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const lp of [lamp1, lamp2]) {
      const lx = (lp[0] - cx) * sx;
      const ly = (lp[1] - cy) * sy;
      const rangePx = this.headlampRange * sx;
      const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, rangePx);
      g.addColorStop(0, `rgba(255, 242, 186, ${coneAlpha})`);
      g.addColorStop(0.55, `rgba(220, 248, 224, ${coneAlpha * 0.45})`);
      g.addColorStop(1, 'rgba(120, 230, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.arc(lx, ly, rangePx, this.aimAngle - this.headlampHalfAngle, this.aimAngle + this.headlampHalfAngle);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 1a) Illuminated Suspended Marine Silt Motes (glint brightly inside twin headlamp cones!)
    ctx.save();
    for (let i = 0; i < this.siltMotes.length; i++) {
      const m = this.siltMotes[i];
      const my = ((m.y - cy * 0.85 - this.elapsedSec * m.spd) % this.viewH + this.viewH) % this.viewH;
      const mx = (m.x + Math.sin(this.elapsedSec * 0.8 + i) * 14);
      const sxp = mx * sx;
      const syp = my * sy;
      const wx = mx;
      const wy = cy + my;
      const dLamp = Math.hypot(wx - this.px, wy - this.py);
      const lit = dLamp < this.headlampRange * 0.85 ? 0.55 : 0.16;
      ctx.fillStyle = `rgba(225, 250, 255, ${lit})`;
      ctx.beginPath();
      ctx.arc(sxp, syp, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const subScrX = (this.px - cx) * sx;
    const subScrY = (this.py - cy) * sy;

    // 1b) Winch Extraction Steel Cable & Drill Resonance Ring
    if (this.hoistingTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#E6F8FF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(subScrX, 0);
      ctx.lineTo(subScrX, subScrY - 26 * sy);
      ctx.stroke();
      ctx.restore();
    }
    if (this.drillHeat > 0.08) {
      ctx.save();
      ctx.strokeStyle = this.drillHeat > 0.72 ? '#5CF8FF' : '#FFD447';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(subScrX, subScrY, 36 * sx, -Math.PI * 0.5, -Math.PI * 0.5 + this.drillHeat * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1c) Active Hydro-Shield Bubble during Purge i-frames!
    if (this.shieldTimer > 0) {
      ctx.save();
      const sa = Math.min(1, this.shieldTimer * 2.2);
      const sg = ctx.createRadialGradient(subScrX, subScrY, 12, subScrX, subScrY, 46 * sx);
      sg.addColorStop(0, `rgba(88, 246, 255, ${0.10 * sa})`);
      sg.addColorStop(0.75, `rgba(88, 246, 255, ${0.34 * sa})`);
      sg.addColorStop(1, `rgba(255, 236, 130, ${0.88 * sa})`);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(subScrX, subScrY, 46 * sx, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(145, 252, 255, ${0.96 * sa})`;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }

    // 2) Pooled Dropped Ores & Glowing Repair / O2 Combat Pickups
    for (const o of this.dropOrePool.items) {
      if (!o.active) continue;
      const ox = (o.x - cx) * sx;
      const oy = (o.y - cy) * sy;
      if (o.kind === 'repair' && this.repairImg.complete && this.repairImg.naturalWidth > 0) {
        ctx.drawImage(this.repairImg, ox - 15, oy - 15, 30, 30);
        continue;
      }
      if (o.kind === 'o2' && this.o2Img.complete && this.o2Img.naturalWidth > 0) {
        ctx.drawImage(this.o2Img, ox - 15, oy - 15, 30, 30);
        continue;
      }
      const col = o.oreId ? ORE_MAP[o.oreId].colorHex : '#58F6FF';
      const dist = Math.hypot(this.px - o.x, this.py - o.y);
      if (dist < this.magnetRadius) {
        // A5: Curved Quadratic Bézier Magnetic Ore Intake Stream + Sparkle Core!
        const mx = (ox + subScrX) * 0.5 + (oy - subScrY) * 0.18;
        const my = (oy + subScrY) * 0.5 - (ox - subScrX) * 0.18;
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 2.4;
        ctx.shadowColor = col;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.quadraticCurveTo(mx, my, subScrX, subScrY);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(ox, oy, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ox - 1.5, oy - 1.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3) Telegraphed Rockslide Warnings
    for (const rw of this.rockslideWarnings) {
      const rx = (rw.x - cx) * sx;
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsedSec * 22);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 138, 36, ${0.4 + 0.5 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(rx, 88);
      ctx.lineTo(rx, this.cssH * 0.52);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#FF7A1C';
      ctx.beginPath();
      ctx.moveTo(rx, 110);
      ctx.lineTo(rx - 10, 92);
      ctx.lineTo(rx + 10, 92);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4) Entity Telegraphs, Auto-Target Reticle, Relay Beacon Halo, Boss Hardpoint Beams & HP Bars
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.alive || e.y < cy - 60 || e.y > cy + this.viewH + 60) continue;
      const ex = (e.x - cx) * sx;
      const ey = (e.y - cy) * sy;

      if (e.id === this.lockedTargetId) {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(this.elapsedSec * 2.4);
        const rr = (e.radius + 11) * sx;
        ctx.strokeStyle = e.kind === 'boss_hardpoint' ? '#62FAFF' : '#FFE055';
        ctx.lineWidth = 2.4;
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, rr, a - 0.32, a + 0.32);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (e.kind === 'boss_hardpoint' && e.parentBossId) {
        const parent = this.entities.find((b) => b.id === e.parentBossId && b.alive);
        if (parent) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 174, 52, 0.65)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo((parent.x - cx) * sx, (parent.y - cy) * sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (e.kind === 'naval_mine') {
        ctx.strokeStyle = 'rgba(78,94,106,0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(ex, ey + e.radius * sy * 0.6);
        ctx.lineTo(ex, ey + 90 * sy);
        ctx.stroke();
        ctx.setLineDash([]);

        const fuse = this.mineFuse.get(e.id);
        if (fuse !== undefined) {
          const urgency = 1 - fuse / 0.65;
          ctx.save();
          ctx.strokeStyle = `rgba(255, 68, 38, ${0.65 + 0.35 * Math.sin(this.elapsedSec * 36)})`;
          ctx.fillStyle = `rgba(255, 68, 38, ${0.14 + 0.18 * urgency})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(ex, ey, 78 * sx, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      if (e.kind === 'defense_turret' && e.fireCooldown > 0 && e.fireCooldown < 0.75) {
        const d = Math.hypot(this.px - e.x, this.py - e.y);
        if (d < 350) {
          const ang = e.rotation + Math.PI * 0.5;
          ctx.save();
          ctx.strokeStyle = e.fireCooldown < 0.25 ? '#FF3A1E' : 'rgba(255, 134, 48, 0.75)';
          ctx.lineWidth = e.fireCooldown < 0.25 ? 2.6 : 1.6;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex + Math.cos(ang) * 320 * sx, ey + Math.sin(ang) * 320 * sy);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (e.kind === 'drill_drone') {
        const ds = this.droneState.get(e.id);
        if (ds?.mode === 'charge') {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 168, 38, 0.9)';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex + ds.lx * 135 * sx, ey + ds.ly * 135 * sy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else if (ds?.mode === 'overheat') {
          ctx.save();
          ctx.strokeStyle = '#58F6FF';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(ex, ey, (e.radius + 6) * sx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (e.kind === 'boss' && this.bossState.get(e.id)?.mode === 'vulnerable') {
        ctx.save();
        ctx.strokeStyle = '#58F6FF';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(ex, ey, (e.radius + 14) * sx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (e.kind === 'docking_beacon' && !e.beaconUsed) {
        const pulse = 0.65 + Math.sin(this.elapsedSec * 4.5) * 0.35;
        ctx.save();
        ctx.strokeStyle = `rgba(42, 248, 168, ${0.58 * pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ex, ey, (e.radius + 16 + pulse * 10) * sx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (e.kind === 'relay_pod' && !e.relayUsed) {
        const pulse = 0.65 + Math.sin(this.elapsedSec * 5.0) * 0.35;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 210, 68, ${0.72 * pulse})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(ex, ey, (e.radius + 13 + pulse * 7) * sx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (e.kind === 'fab_bench' && !e.fabUsed) {
        const pulse = 0.65 + Math.sin(this.elapsedSec * 4.2) * 0.35;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 162, 42, ${0.84 * pulse})`;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(ex, ey, (e.radius + 15 + pulse * 6) * sx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = '900 9.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFD978';
        ctx.fillText('FAB BENCH', ex, ey - e.radius * sy - 11);
        ctx.restore();
      }

      if (e.kind === 'lock_vault' && !e.lockCompleted) {
        const holdPct = Math.min(1, (e.lockProgress ?? 0) / 7.0);
        const holdR = 88 * sx;
        ctx.save();
        ctx.strokeStyle = holdPct > 0 ? 'rgba(77, 240, 166, 0.85)' : 'rgba(92, 248, 255, 0.55)';
        ctx.fillStyle = holdPct > 0 ? 'rgba(32, 185, 128, 0.14)' : 'rgba(20, 145, 168, 0.08)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + this.elapsedSec * 0.25;
          const vx = ex + Math.cos(a) * holdR;
          const vy = ey + Math.sin(a) * holdR;
          if (k === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        if (holdPct > 0.01) {
          ctx.strokeStyle = '#4DF0A6';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(ex, ey, holdR * 0.88, -Math.PI * 0.5, -Math.PI * 0.5 + holdPct * Math.PI * 2);
          ctx.stroke();
        }
        ctx.font = '900 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = holdPct > 0 ? '#6EFFC0' : '#7EF8FF';
        ctx.fillText(holdPct > 0 ? `HOLD LOCK ${Math.round(holdPct * 100)}%` : 'HOLD ZONE · 7s', ex, ey - e.radius * sy - 12);
        ctx.restore();
      }

      if (e.revealedTimer > 0 && (e.kind === 'ore' || e.kind === 'salvage_crate' || e.kind === 'cracked_wall' || e.kind === 'naval_mine' || e.kind === 'defense_turret')) {
        ctx.save();
        const rMark = (e.radius + 9) * sx;
        ctx.lineWidth = e.kind === 'cracked_wall' ? 3.0 : 2.2;
        if (e.kind === 'cracked_wall') {
          // Colorblind-safe Hexagon marker for Secret Vault!
          ctx.strokeStyle = '#5CF8FF';
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const pxm = ex + Math.cos(a) * rMark;
            const pym = ey + Math.sin(a) * rMark;
            if (k === 0) ctx.moveTo(pxm, pym);
            else ctx.lineTo(pxm, pym);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.font = '900 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#72FAFF';
          ctx.fillText('VAULT', ex, ey - e.radius * sy - 10);
        } else if (e.kind === 'ore' || e.kind === 'salvage_crate') {
          // Colorblind-safe Diamond marker for Geodes & Crates!
          ctx.strokeStyle = e.kind === 'ore' ? 'rgba(42,248,238,0.92)' : 'rgba(255,222,74,0.94)';
          ctx.beginPath();
          ctx.moveTo(ex, ey - rMark);
          ctx.lineTo(ex + rMark, ey);
          ctx.lineTo(ex, ey + rMark);
          ctx.lineTo(ex - rMark, ey);
          ctx.closePath();
          ctx.stroke();
        } else {
          // Colorblind-safe Warning Triangle for Mines & Turrets!
          ctx.strokeStyle = 'rgba(255,112,56,0.95)';
          ctx.beginPath();
          ctx.moveTo(ex, ey - rMark);
          ctx.lineTo(ex + rMark * 0.92, ey + rMark * 0.78);
          ctx.lineTo(ex - rMark * 0.92, ey + rMark * 0.78);
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      }

      if (e.hp < e.maxHp && e.kind !== 'boss' && e.kind !== 'docking_beacon' && e.kind !== 'thermal_vent' && e.kind !== 'relay_pod' && e.kind !== 'fab_bench' && e.kind !== 'lock_vault') {
        const pct = Math.max(0, e.hp / e.maxHp);
        const dmgRatio = 1 - pct;
        if (dmgRatio > 0.15) {
          const rPx = e.radius * sx * 0.78;
          ctx.save();
          ctx.strokeStyle = e.kind === 'ore' || e.kind === 'cracked_wall' ? 'rgba(220,255,255,0.85)' : 'rgba(18,32,42,0.82)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(ex - rPx * 0.5, ey - rPx * 0.3);
          ctx.lineTo(ex, ey);
          ctx.lineTo(ex + rPx * 0.55 * dmgRatio, ey + rPx * 0.4 * dmgRatio);
          if (dmgRatio > 0.45) {
            ctx.moveTo(ex, ey);
            ctx.lineTo(ex - rPx * 0.45 * dmgRatio, ey + rPx * 0.6 * dmgRatio);
          }
          ctx.stroke();
          ctx.restore();
        }
        const bw = 40;
        ctx.fillStyle = 'rgba(6,16,24,0.84)';
        ctx.fillRect(ex - bw / 2, ey - e.radius * sy - 13, bw, 6);
        ctx.fillStyle = e.kind === 'cracked_wall' ? '#5CF8FF' : e.kind === 'boss_hardpoint' ? '#FF8C36' : e.kind === 'ore' ? '#3FE5EA' : '#F4B829';
        ctx.fillRect(ex - bw / 2 + 1, ey - e.radius * sy - 12, (bw - 2) * pct, 4);
      }
    }

    // 5) Pooled Projectiles & Voltaic Arcs
    for (const pr of this.projectilePool.items) {
      if (!pr.active) continue;
      const px = (pr.x - cx) * sx;
      const py = (pr.y - cy) * sy;
      ctx.save();
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = pr.fromPlayer ? (pr.isCrit ? 5 : 4) : 3.4;
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - pr.vx * 0.038 * sx, py - pr.vy * 0.038 * sy);
      ctx.stroke();
      ctx.restore();
    }
    for (const bolt of this.arcBoltPool.items) {
      if (!bolt.active) continue;
      ctx.save();
      ctx.strokeStyle = `rgba(116, 232, 255, ${Math.min(1, bolt.life * 4)})`;
      ctx.lineWidth = 2.8;
      ctx.shadowColor = '#46D4FF';
      ctx.shadowBlur = 14;
      const x1 = (bolt.x1 - cx) * sx;
      const y1 = (bolt.y1 - cy) * sy;
      const x2 = (bolt.x2 - cx) * sx;
      const y2 = (bolt.y2 - cy) * sy;
      const mx = (x1 + x2) * 0.5 + (Math.random() - 0.5) * 20;
      const my = (y1 + y2) * 0.5 + (Math.random() - 0.5) * 20;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    }

    // 6) Pooled Sonar & Underwater Shockwave Rings
    for (const ring of this.sonarRingPool.items) {
      if (!ring.active) continue;
      const rx = (ring.x - cx) * sx;
      const ry = (ring.y - cy) * sy;
      ctx.save();
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = ring.alpha * (ring.isShockwave ? 0.95 : 0.88);
      ctx.lineWidth = ring.isShockwave ? 5.2 : 3.5;
      ctx.beginPath();
      ctx.arc(rx, ry, ring.radius * sx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = ring.alpha * 0.42;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(2, (ring.radius - 14) * sx), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7) Pooled Particles & Floating Combat Text
    for (const p of this.particlePool.items) {
      if (!p.active) continue;
      const px = (p.x - cx) * sx;
      const py = (p.y - cy) * sy;
      if (py < -30 || py > this.cssH + 30) continue;
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.kind === 'bubble' && this.bubbleImg.complete && this.bubbleImg.naturalWidth > 0) {
        const s = p.size * sx * 1.4;
        ctx.drawImage(this.bubbleImg, px - s * 0.5, py - s * 0.5, s, s);
      } else if (p.kind === 'text' && p.text) {
        ctx.font = `900 ${Math.round(p.size)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#04121C';
        ctx.fillText(p.text, px + 1.5, py + 1.5);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, px, py);
      } else if (p.kind === 'shard') {
        // A5: Faceted Spinning Mineral / Armor Plate Debris Polygons!
        ctx.translate(px, py);
        ctx.rotate(this.elapsedSec * 11 + p.size * 2.1);
        const r = p.size * 0.68 * sx;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.88, -r * 0.2);
        ctx.lineTo(r * 0.45, r * 0.9);
        ctx.lineTo(-r * 0.78, r * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size * 0.55 * sx, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7a) A2: Camera-Near Foreground 3D Parallax Silhouette Occluders (1.28x parallax strictly along outer 0..7.5% edges!)
    ctx.save();
    const fgSpan = 360;
    const fgOffset = -((cy * 1.28) % fgSpan);
    const curS = getStratumForDepth(depthM).index;
    ctx.fillStyle = curS === 4 ? 'rgba(18, 8, 6, 0.58)' : 'rgba(3, 12, 20, 0.56)';
    ctx.strokeStyle = curS === 4 ? 'rgba(255, 110, 32, 0.22)' : 'rgba(92, 198, 224, 0.14)';
    ctx.lineWidth = 1.6;
    for (let y = fgOffset - fgSpan; y < this.cssH + fgSpan; y += fgSpan) {
      const idx = Math.floor((y + cy * 1.28) / fgSpan);
      // Left edge: overhanging basalt outcrop OR vertical rusted steel anchor chain!
      if (idx % 2 === 0) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(this.cssW * 0.068, y + 32);
        ctx.lineTo(this.cssW * 0.042, y + 86);
        ctx.lineTo(0, y + 128);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Hanging vertical rusted anchor chain links along outer left 4.5% edge
        const cxLink = this.cssW * 0.032;
        for (let l = 0; l < 7; l++) {
          ctx.beginPath();
          ctx.ellipse(cxLink, y + l * 18, 4.5, 8.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      // Right edge: broken riveted steel truss beam tip / basalt overhang strictly inside outer 7.5%!
      ctx.beginPath();
      ctx.moveTo(this.cssW, y + 140);
      ctx.lineTo(this.cssW - this.cssW * 0.064, y + 168);
      ctx.lineTo(this.cssW - this.cssW * 0.036, y + 225);
      ctx.lineTo(this.cssW, y + 265);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Subtle Geothermal Rising Heat-Shimmer Bands in Stratum 4 (Thermal Chasm)
    if (curS === 4) {
      ctx.globalCompositeOperation = 'screen';
      for (let hb = 0; hb < 4; hb++) {
        const hy = ((this.cssH - ((this.elapsedSec * 55 + hb * 190) % (this.cssH + 80))) + 40);
        const hg = ctx.createLinearGradient(0, hy - 22, 0, hy + 22);
        hg.addColorStop(0, 'rgba(255, 112, 32, 0)');
        hg.addColorStop(0.5, 'rgba(255, 134, 48, 0.075)');
        hg.addColorStop(1, 'rgba(255, 112, 32, 0)');
        ctx.fillStyle = hg;
        ctx.fillRect(0, hy - 22, this.cssW, 44);
      }
    }
    ctx.restore();

    // 7b) Left-Edge Depth Ruler
    if (this.mode !== 'gauntlet') {
      const startM = Math.max(50, Math.floor((cy / PIXELS_PER_METER) / 50) * 50);
      const endM = Math.ceil(((cy + this.viewH) / PIXELS_PER_METER) / 50) * 50;
      ctx.save();
      ctx.font = '800 11px Consolas, monospace';
      ctx.fillStyle = 'rgba(222, 248, 255, 0.72)';
      ctx.strokeStyle = 'rgba(222, 248, 255, 0.45)';
      ctx.lineWidth = 1.5;
      for (let dm = startM; dm <= endM; dm += 50) {
        const wy = 54 + dm * PIXELS_PER_METER;
        const syMark = (wy - cy) * sy;
        if (syMark < 118 || syMark > this.cssH - 135) continue;
        ctx.beginPath();
        ctx.moveTo(0, syMark);
        ctx.lineTo(14, syMark);
        ctx.stroke();
        ctx.fillText(`${dm}m`, 18, syMark + 4);
      }
      ctx.restore();
    }

    // 7c) Diegetic Crush-Pressure Arc around Bathyscaphe
    const pRatioDiegetic = this.mode === 'gauntlet' ? 0 : depthM / Math.max(100, this.pressureRatingM);
    if (pRatioDiegetic > 0.78) {
      ctx.save();
      const dangerCol = pRatioDiegetic > 1.0 ? '#FF4828' : '#FFA828';
      ctx.strokeStyle = dangerCol;
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(this.elapsedSec * 12);
      ctx.beginPath();
      ctx.arc(subScrX, subScrY, 44 * sx, -Math.PI * 0.5, -Math.PI * 0.5 + Math.min(1, pRatioDiegetic) * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 8) Glass-Stress Cracks & Low-Hull Condensation Vignette
    const hullLow = 1 - this.hull / Math.max(1, this.maxHull);
    const crackIntensity = Math.max(0, Math.max((pRatioDiegetic - 0.88) * 1.8, (hullLow - 0.65) * 1.8));
    if (crackIntensity > 0.05) {
      ctx.save();
      const alpha = Math.min(0.82, crackIntensity);
      // Edge condensation frost vignette
      const vig = ctx.createRadialGradient(this.cssW * 0.5, this.cssH * 0.5, this.cssW * 0.34, this.cssW * 0.5, this.cssH * 0.5, this.cssH * 0.68);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, pRatioDiegetic > 1.0 ? `rgba(210, 48, 22, ${alpha * 0.42})` : `rgba(145, 226, 240, ${alpha * 0.32})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.cssW, this.cssH);

      ctx.strokeStyle = `rgba(222, 248, 255, ${alpha})`;
      ctx.lineWidth = 1.9;
      const corners = [
        [0, 0, 1, 1],
        [this.cssW, 0, -1, 1],
        [0, this.cssH, 1, -1],
        [this.cssW, this.cssH, -1, -1],
      ];
      for (const [ox, oy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + dx * 56 * alpha, oy + dy * 44 * alpha);
        ctx.lineTo(ox + dx * 96 * alpha, oy + dy * 30 * alpha);
        ctx.moveTo(ox + dx * 56 * alpha, oy + dy * 44 * alpha);
        ctx.lineTo(ox + dx * 68 * alpha, oy + dy * 90 * alpha);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private emitHud(): void {
    const depthM =
      this.mode === 'gauntlet'
        ? STRATA[Math.min(4, this.gauntletWaveIdx)].minDepthM + 160
        : Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    const stratum = getStratumForDepth(depthM);
    const pressureBar = 1 + depthM / 10;
    const pressureRatio = this.mode === 'gauntlet' ? 0.45 : depthM / Math.max(100, this.pressureRatingM);

    const uniqueDefs = Array.from(this.moduleTiers.keys())
      .map((id) => MODULE_MAP[id])
      .filter(Boolean);
    const hullDef = HULL_MAP[this.save.selectedHull] ?? HULL_MAP.hull_scout;
    const synergies = computeActiveSynergies(uniqueDefs, hullDef.starterTag).map((s) => ({
      tag: s.tag,
      count: s.count,
      tier: s.tier,
    }));

    let bossActive: HudTelemetry['bossActive'] = null;
    let beaconArrowDir: number | null = null;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.alive) continue;
      if (e.kind === 'boss' && Math.abs(e.y - this.py) < 460) {
        const bs = this.bossState.get(e.id);
        const hardpointsAlive = this.entities.filter((h) => h.alive && h.kind === 'boss_hardpoint' && h.parentBossId === e.id).length;
        bossActive = {
          name: e.bossName ?? 'Derelict Rig',
          code: e.bossCode ?? 'BOSS',
          hp: Math.max(0, Math.round(e.hp)),
          maxHp: Math.round(e.maxHp),
          phase: bs?.phase ?? 1,
          vulnerable: bs?.mode === 'vulnerable',
          hardpointsAlive,
        };
      } else if (e.kind === 'docking_beacon' && !e.beaconUsed) {
        const dy = e.y - this.py;
        if (Math.abs(dy) > 95 && Math.abs(dy) < 520) {
          beaconArrowDir = dy > 0 ? 1 : -1;
        }
      }
    }

    let warningText: string | null = null;
    if (pressureRatio > 1.0) warningText = 'CRUSH OVERCLOCK (+35% CR) — HULL STRAIN!';
    else if (this.oxygen < this.maxOxygen * 0.22) warningText = 'OXYGEN RESERVE CRITICAL';
    else if (this.hull < this.maxHull * 0.25) warningText = 'HULL INTEGRITY CRITICAL';
    else if (this.inThermalPlume && this.thermalResist < 0.5) warningText = 'THERMAL PLUME HEAT WARNING';

    this.callbacks.onHudUpdate({
      depthM: Math.round(depthM),
      stratumIndex: stratum.index,
      stratumName: stratum.name,
      hull: Math.round(this.hull),
      maxHull: this.maxHull,
      pressureBar: Math.round(pressureBar * 10) / 10,
      pressureRatio,
      oxygen: Math.round(this.oxygen),
      maxOxygen: this.maxOxygen,
      battery: Math.round(this.battery),
      maxBattery: this.maxBattery,
      cargoKg: this.cargoKg,
      maxCargoKg: this.maxCargoKg,
      cargoValue: this.cargoValue,
      runCredits: this.runCredits,
      sonarCooldownRatio: Math.min(1, this.sonarCd / Math.max(0.1, this.sonarCooldownSec)),
      weaponCooldownRatio: Math.min(1, this.weaponCd / Math.max(0.1, this.weaponCooldownSec)),
      ballastCooldownRatio: Math.min(1, this.ballastCd / 4.8),
      activeSynergies: synergies,
      installedModules: this.installedIds,
      cargoChunks: this.cargoChunks,
      bossActive,
      nearBeacon: this.nearBeaconId !== null,
      nearRelay: this.nearRelayId !== null,
      nearFabBench: this.nearFabBenchId !== null,
      nearSurface: this.mode !== 'gauntlet' && depthM < 25 && (this.oresMined > 0 || this.runCredits > 0),
      beaconArrowDir,
      stratumBanner: this.stratumBanner,
      bossIntroCard: this.bossIntroCard,
      activeBranchName: this.activeBranch?.name ?? null,
      activeTrialName: this.activeTrial?.name ?? null,
      lockVaultProgress: this.activeLockProgress,
      activeApexIds: [...this.activeApexIds],
      subTiltNorm: Math.max(-1, Math.min(1, this.visualTilt / 0.32)),
      recoilPulse: this.recoilPulse,
      miningCombo: this.miningCombo,
      shieldActive: this.shieldTimer > 0,
      inThermalPlume: this.inThermalPlume,
      crushOverclock: this.crushOverclock,
      capsuleAvailable: this.capsulesLeft > 0 && this.cargoValue > 0 && this.mode !== 'gauntlet',
      capsulesLeft: this.capsulesLeft,
      weaponsDisabled: Boolean(this.activeTrial?.modifiers.weaponsDisabled),
      stratumMechanic:
        this.mode === 'gauntlet'
          ? 'BOSS RUSH ARENA'
          : this.activeBranch
          ? this.activeBranch.name.toUpperCase()
          : STRATUM_MECHANIC_LABELS[stratum.index - 1] ?? '',
      drillHeatRatio: this.drillHeat,
      hoisting: this.hoistingTimer > 0,
      gauntletWave: this.mode === 'gauntlet' ? { current: this.gauntletWaveIdx + 1, total: 5 } : null,
      warningText,
      emergencySealUsed: this.emergencySealUsed,
      fps: this.currentFps,
    });
  }
}
