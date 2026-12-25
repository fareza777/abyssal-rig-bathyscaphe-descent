import { foleyAudio } from '../audio/foleyAudio';
import { MODULE_CATALOG, MODULE_MAP } from '../game/catalog';
import { computeResearchRank } from '../game/economy';
import { computeActiveSynergies } from '../game/synergies';
import type {
  CargoChunkItem,
  DiveMode,
  HudTelemetry,
  ModuleDef,
  OreId,
  RunSummary,
  SaveDataV1,
} from '../game/types';
import { getStratumForDepth, HULL_MAP, ORE_MAP, STRATA } from '../game/worldData';
import { f7Bridge } from '../native/f7Bridge';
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
  isCrit?: boolean;
}

interface SonarRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface ArcBolt {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}

interface DropOre {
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

export interface BeaconChoiceState {
  beaconId: number;
  depthM: number;
  bankedCredits: number;
  choices: ModuleDef[];
  bonusChoiceUsed: boolean;
}

export interface DiveCallbacks {
  onHudUpdate: (hud: HudTelemetry) => void;
  onBeaconOpen: (state: BeaconChoiceState) => void;
  onEmergencyOffer: (reason: string) => void;
  onRunEnd: (summary: RunSummary) => void;
  onDiscoverOre: (oreId: OreId) => void;
  onBossDefeated: (bossId: string) => void;
}

const PARTICLE_POOL_SIZE = 300;
const STRATUM_PAYOUT_MULT = [1.0, 1.32, 1.75, 2.30, 3.10];

// Smooth optical water color stops for continuous depth absorption (ZERO snapping or tile seams!)
const DEPTH_COLORS: Array<{ depthM: number; top: [number, number, number]; bot: [number, number, number]; cliffFar: [number, number, number]; cliffNear: [number, number, number]; vein: [number, number, number] }> = [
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
  private surfaceImg = new Image();
  private bargeImg = new Image();
  private causticImg = new Image();
  private bubbleImg = new Image();
  private repairImg = new Image();
  private o2Img = new Image();

  private rafId = 0;
  private lastTs = 0;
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

  // Run Telemetry & Combat Counters
  private installedIds: string[] = [];
  private cargoKg = 0;
  private cargoValue = 0;
  private runCredits = 0;
  private runScrap = 0;
  private oresMined = 0;
  private cratesBroken = 0;
  private maxDepthM = 0;
  private bossesDestroyed = 0;
  private minesCleared = 0;
  private turretsDisabled = 0;
  private beaconsDocked = 0;
  private cargoChunks: CargoChunkItem[] = [];
  private nextChunkId = 1;
  private emergencySealUsed = false;
  private nearBeaconId: number | null = null;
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
  private shieldTimer = 0; // Invulnerable Hydro-Shield dash on Purge!
  private drillSurgeTimer = 0;
  private isDrilling = false;
  private holdingFire = false;
  private invulnTimer = 0;
  private hitStopTimer = 0;
  private screenShake = 0;
  private inThermalPlume = false;
  private playerHitFlash = 0;
  private rockslideSpawnTimer = 7.5;
  private nextDynamicId = 900_000;

  // Dynamic per-entity AI states (mine proximity fuse, drone lunge/overheat, boss attack phase)
  private mineFuse = new Map<number, number>();
  private droneState = new Map<number, { mode: 'patrol' | 'charge' | 'lunge' | 'overheat'; timer: number; lx: number; ly: number }>();
  private bossState = new Map<number, { phase: 1 | 2; mode: 'sweep' | 'spiral' | 'charge' | 'vulnerable'; timer: number; spiralAng: number }>();

  // Controls
  private joyX = 0;
  private joyY = 0;
  private followTarget: { x: number; y: number } | null = null;
  private keys = new Set<string>();

  // Camera
  private camX = 0;
  private camY = 0;
  private viewW = WORLD_WIDTH;
  private viewH = 880;
  private cssW = 390;
  private cssH = 844;

  // World Pools
  private entities: WorldEntity[] = [];
  private particles: Particle[] = [];
  private projectiles: Projectile[] = [];
  private sonarRings: SonarRing[] = [];
  private arcBolts: ArcBolt[] = [];
  private dropOres: DropOre[] = [];
  private rockslideWarnings: RockslideWarning[] = [];

  constructor(
    bgCanvas: HTMLCanvasElement,
    glCanvas: HTMLCanvasElement,
    fxCanvas: HTMLCanvasElement,
    save: SaveDataV1,
    mode: DiveMode,
    startDepthM: number,
    callbacks: DiveCallbacks
  ) {
    this.save = save;
    this.mode = mode;
    this.callbacks = callbacks;
    this.bgCtx = bgCanvas.getContext('2d')!;
    this.renderer = new WebGL2NormalRenderer(glCanvas);
    this.fxCtx = fxCanvas.getContext('2d')!;

    this.surfaceImg.src = './assets/art/backdrop_sunlit_shelf.jpg';
    this.bargeImg.src = save.settings.theme === 'dark' ? './assets/art/barge_vessel_night.png' : './assets/art/barge_vessel_day.png';
    this.causticImg.src = './assets/vfx/vfx_caustics.png';
    this.bubbleImg.src = './assets/vfx/vfx_bubble.png';
    this.repairImg.src = './assets/vfx/pickup_repair.png';
    this.o2Img.src = './assets/vfx/pickup_o2.png';

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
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
      });
    }

    const seed =
      mode === 'daily'
        ? hashSeedString(`abyssal_daily_${new Date().toISOString().slice(0, 10)}`)
        : hashSeedString(`abyssal_run_${Date.now()}_${Math.random()}`);
    this.worldGen = new TrenchWorldGenerator(seed, mode, save.selectedAscension);

    this.recomputeStats(true);
    if (startDepthM > 0) {
      this.py = Math.max(74, startDepthM * PIXELS_PER_METER);
      this.maxDepthM = startDepthM;
      this.lastStratumIdx = getStratumForDepth(startDepthM).index;
    }
    this.worldGen.ensureChunksAround(this.py, this.entities);

    for (let i = 0; i < 42; i++) {
      this.spawnParticle(
        'silt',
        Math.random() * WORLD_WIDTH,
        this.py + (Math.random() - 0.5) * 820,
        (Math.random() - 0.5) * 9,
        -4 - Math.random() * 8,
        2 + Math.random() * 2.5,
        4 + Math.random() * 4,
        'rgba(195,248,255,0.45)'
      );
    }
  }

  public resize(cssW: number, cssH: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    this.viewW = WORLD_WIDTH;
    this.viewH = Math.max(640, (cssH / Math.max(1, cssW)) * WORLD_WIDTH);

    for (const c of [this.bgCtx.canvas, this.fxCtx.canvas]) {
      c.width = Math.round(this.cssW * dpr);
      c.height = Math.round(this.cssH * dpr);
    }
    this.bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.renderer.resize(this.cssW, this.cssH, dpr);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.lastTs = performance.now();
    foleyAudio.setAmbientMode('underwater');
    foleyAudio.playVoiceCallout('vo_launch', 12000);
    const st = getStratumForDepth(this.maxDepthM);
    this.stratumBanner = {
      index: st.index,
      name: st.name,
      depthLabel: st.index < 5 ? `${st.minDepthM}m – ${st.maxDepthM}m` : `${st.minDepthM}m+ HADAL`,
    };
    this.stratumBannerTimer = 2.6;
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
    if (!p) this.lastTs = performance.now();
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
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'KeyE' || e.code === 'KeyF') {
      this.holdingFire = false;
    }
  };

  private recomputeStats(resetVitals: boolean): void {
    const hullDef = HULL_MAP[this.save.selectedHull] ?? HULL_MAP.hull_scout;
    const masteryStars = this.save.hullMastery?.[hullDef.id] ?? 0;
    const masteryMult = 1 + masteryStars * 0.08;
    const research = computeResearchRank(this.save);
    const up = this.save.permanentUpgrades;
    const installedDefs = this.installedIds.map((id) => MODULE_MAP[id]).filter(Boolean);
    const synergies = computeActiveSynergies(installedDefs, hullDef.starterTag);

    let drillBonusPct = up.drillTorque * 14 + research.drillBonusPct;
    let drillRadAdd = 0;
    let maxHullAdd = up.hullReinforcement * 26;
    let pressureAdd = up.hullReinforcement * 150;
    let maxO2Add = up.oxygenTanks * 26;
    let maxBatAdd = up.batteryCells * 24;
    let thrustPct = up.winchMotors * 8;
    let weightMit = up.cargoCompressors * 5;
    let ballastPct = up.winchMotors * 10;
    let sonarAdd = 0;
    let sonarCdMult = 1.0;
    let lampRangeAdd = 0;
    let lampSpreadAdd = 0;
    let weapDmgAdd = up.drillTorque * 3;
    let weapCdMult = 1.0;
    let chains = 0;
    let magAdd = 0;
    let cargoAdd = up.cargoCompressors * 18;
    let drones = 0;
    let oreValPct = research.oreBonusPct;
    let thermRes = 0;
    let repair = 0;

    const apply = (st: ModuleDef['stats']) => {
      if (st.drillPower) drillBonusPct += st.drillPower;
      if (st.drillRadius) drillRadAdd += st.drillRadius;
      if (st.maxHull) maxHullAdd += st.maxHull;
      if (st.pressureRating) pressureAdd += st.pressureRating;
      if (st.maxOxygen) maxO2Add += st.maxOxygen;
      if (st.maxBattery) maxBatAdd += st.maxBattery;
      if (st.thrustPower) thrustPct += st.thrustPower;
      if (st.cargoWeightMitigation) weightMit += st.cargoWeightMitigation;
      if (st.ballastPower) ballastPct += st.ballastPower;
      if (st.sonarRadius) sonarAdd += st.sonarRadius;
      if (st.sonarCooldownMult) sonarCdMult *= st.sonarCooldownMult;
      if (st.headlampRange) lampRangeAdd += st.headlampRange;
      if (st.headlampSpread) lampSpreadAdd += st.headlampSpread;
      if (st.weaponDamage) weapDmgAdd += st.weaponDamage;
      if (st.weaponCooldownMult) weapCdMult *= st.weaponCooldownMult;
      if (st.voltaicChains) chains += st.voltaicChains;
      if (st.magnetRadius) magAdd += st.magnetRadius;
      if (st.cargoCapacity) cargoAdd += st.cargoCapacity;
      if (st.droneCount) drones += st.droneCount;
      if (st.oreValueMult) oreValPct += st.oreValueMult;
      if (st.thermalResist) thermRes += st.thermalResist;
      if (st.hullRepairRate) repair += st.hullRepairRate;
    };

    for (const m of installedDefs) apply(m.stats);
    for (const s of synergies) {
      if (s.tier > 0) apply(s.bonus);
    }

    const oldMaxHull = this.maxHull;
    this.maxHull = Math.round((hullDef.baseHull + maxHullAdd) * masteryMult);
    this.maxOxygen = Math.round((hullDef.baseOxygen + maxO2Add) * masteryMult);
    this.maxBattery = Math.round((hullDef.baseBattery + maxBatAdd) * masteryMult);
    this.pressureRatingM = Math.round((hullDef.basePressureDepth + pressureAdd) * masteryMult);
    this.drillPower = hullDef.baseDrillPower * masteryMult * (1 + drillBonusPct / 100);
    this.drillRadius = 38 + drillRadAdd;
    this.thrustPower = hullDef.baseThrust * (1 + thrustPct / 100);
    this.cargoWeightMitigation = Math.min(0.88, weightMit / 100);
    this.ballastPower = 1 + ballastPct / 100;
    this.sonarRadius = hullDef.baseSonarRadius + sonarAdd;
    this.sonarCooldownSec = Math.max(1.4, 4.0 * sonarCdMult);
    this.headlampRange = 305 + lampRangeAdd;
    this.headlampHalfAngle = Math.min(1.05, 0.52 + lampSpreadAdd);
    this.weaponDamage = Math.round((hullDef.baseWeaponDamage + weapDmgAdd) * masteryMult);
    this.weaponCooldownSec = Math.max(0.16, 0.44 * weapCdMult);
    this.voltaicChains = chains;
    this.magnetRadius = 86 + magAdd;
    this.maxCargoKg = Math.round((hullDef.baseCargoKg + cargoAdd) * masteryMult);
    this.droneCount = Math.min(4, drones);
    this.oreValueMult = 1 + oreValPct / 100;
    this.thermalResist = Math.min(1.0, thermRes / 100);
    this.hullRepairRate = repair;

    if (resetVitals) {
      this.hull = this.maxHull;
      this.oxygen = this.maxOxygen;
      this.battery = this.maxBattery;
    } else if (this.maxHull > oldMaxHull) {
      this.hull = Math.min(this.maxHull, this.hull + (this.maxHull - oldMaxHull));
    }
  }

  public triggerSonar(): void {
    if (this.paused || this.sonarCd > 0) return;
    if (this.battery < 5) return;
    this.battery = Math.max(0, this.battery - 5);
    this.sonarCd = this.sonarCooldownSec;
    foleyAudio.playSonarPing();
    f7Bridge.impact('light');

    this.sonarRings.push({
      x: this.px,
      y: this.py,
      radius: 22,
      maxRadius: this.sonarRadius,
      alpha: 1.0,
      color: '#34F4EC',
    });

    const sonicDmg = this.installedIds.some((id) => MODULE_MAP[id]?.tags.includes('Sonic-Pulse')) ? this.weaponDamage * 0.72 : 12;
    for (const ent of this.entities) {
      if (!ent.alive) continue;
      const dist = Math.hypot(ent.x - this.px, ent.y - this.py);
      if (dist <= this.sonarRadius) {
        ent.revealedTimer = 9.5;
        if (ent.kind === 'defense_turret' || ent.kind === 'drill_drone' || ent.kind === 'naval_mine') {
          ent.fireCooldown = Math.max(ent.fireCooldown, 2.4);
          this.damageEntity(ent, sonicDmg, false, false);
        }
      }
    }
  }

  public triggerDrillHarpoon(): void {
    if (this.paused || this.weaponCd > 0) return;
    this.weaponCd = this.weaponCooldownSec;
    this.drillSurgeTimer = 0.55;
    foleyAudio.playHarpoonFire(this.voltaicChains > 0);
    f7Bridge.impact('light');

    // Fire directly toward our crisp Auto-Target Lock Reticle if locked!
    let fireAngle = this.aimAngle;
    if (this.lockedTargetId !== null) {
      const target = this.entities.find((e) => e.id === this.lockedTargetId && e.alive);
      if (target) {
        fireAngle = Math.atan2(target.y - this.py, target.x - this.px);
      }
    }

    const speed = 530;
    const isCrit = Math.random() < 0.16;
    const dmg = Math.round(this.weaponDamage * (isCrit ? 1.5 : 1.0));
    const muzzleX = this.px + Math.cos(fireAngle) * 28;
    const muzzleY = this.py + Math.sin(fireAngle) * 28;

    this.projectiles.push({
      active: true,
      fromPlayer: true,
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(fireAngle) * speed,
      vy: Math.sin(fireAngle) * speed,
      damage: dmg,
      life: 1.15,
      color: isCrit ? '#FFF078' : this.voltaicChains > 0 ? '#6CEEFF' : '#FFD358',
      voltaicChains: this.voltaicChains,
      isCrit,
    });

    // Crisp muzzle flash burst + subtle recoil kick
    this.pvx -= Math.cos(fireAngle) * 18;
    this.pvy -= Math.sin(fireAngle) * 18;
    for (let k = 0; k < 5; k++) {
      const sp = fireAngle + (Math.random() - 0.5) * 0.65;
      this.spawnParticle('spark', muzzleX, muzzleY, Math.cos(sp) * 120, Math.sin(sp) * 120, 3.6, 0.18, '#FFF2A0');
    }
  }

  /** Tactical Emergency Ballast Purge: rapid upward boost + 0.95s Hydro-Shield i-frames deflecting bolts! */
  public triggerBallastPurge(): void {
    if (this.paused || this.ballastCd > 0) return;
    this.ballastCd = 4.8;
    this.ballastBoostTimer = 1.55;
    this.shieldTimer = 0.95;
    this.invulnTimer = Math.max(this.invulnTimer, 0.95);
    this.pvy = Math.min(this.pvy, -345 * this.ballastPower);
    foleyAudio.playBallastPurge();
    f7Bridge.impact('heavy');
    this.sonarRings.push({ x: this.px, y: this.py, radius: 18, maxRadius: 125, alpha: 0.9, color: '#58F6FF' });

    // Deflect nearby incoming enemy bolts!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (!pr.fromPlayer && Math.hypot(pr.x - this.px, pr.y - this.py) < 120) {
        this.spawnParticle('spark', pr.x, pr.y, -pr.vx * 0.5, -pr.vy * 0.5, 5, 0.35, '#68F6FF');
        this.projectiles.splice(i, 1);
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

  public dockAtNearbyBeacon(): void {
    if (this.paused || this.nearBeaconId === null) return;
    const beacon = this.entities.find((e) => e.id === this.nearBeaconId && e.alive);
    if (!beacon) return;

    this.paused = true;
    beacon.beaconUsed = true;
    this.beaconsDocked += 1;
    foleyAudio.playDockLatch();
    f7Bridge.impact('medium');

    const banked = this.cargoValue;
    this.runCredits += banked;
    this.cargoValue = 0;
    this.cargoKg = 0;
    this.cargoChunks = [];
    this.oxygen = this.maxOxygen;
    this.battery = this.maxBattery;
    this.hull = Math.min(this.maxHull, this.hull + this.maxHull * 0.45);

    const depthM = Math.round(this.py / PIXELS_PER_METER);
    const choices = this.rollModuleChoices(getStratumForDepth(depthM).index, 3);
    this.callbacks.onBeaconOpen({
      beaconId: beacon.id,
      depthM,
      bankedCredits: banked,
      choices,
      bonusChoiceUsed: false,
    });
  }

  public rollModuleChoices(stratumIndex: number, count: number, excludeIds: string[] = []): ModuleDef[] {
    const owned = new Set([...this.installedIds, ...excludeIds]);
    const pool = MODULE_CATALOG.filter((m) => !owned.has(m.id) && m.minStratum <= Math.min(5, stratumIndex + 1));
    const fallbackPool = pool.length >= count ? pool : MODULE_CATALOG.filter((m) => !owned.has(m.id));
    const picked: ModuleDef[] = [];
    const copy = [...fallbackPool];
    for (let i = 0; i < count && copy.length > 0; i++) {
      const idx = Math.floor(Math.random() * copy.length);
      picked.push(copy.splice(idx, 1)[0]);
    }
    return picked;
  }

  public installModuleAndResume(moduleId: string | null): void {
    if (moduleId && MODULE_MAP[moduleId]) {
      this.installedIds.push(moduleId);
      this.recomputeStats(false);
    }
    this.paused = false;
    this.lastTs = performance.now();
  }

  public extractNow(reason = 'Clean Winch Extraction'): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    foleyAudio.playVoiceCallout('vo_extract', 3000);
    const totalCredits = Math.round(this.runCredits + this.cargoValue * 1.30);
    const scrap = this.runScrap + Math.max(6, Math.floor(this.oresMined * 0.75) + this.bossesDestroyed * 24);
    this.callbacks.onRunEnd({
      extracted: true,
      reason,
      mode: this.mode,
      ascension: this.save.selectedAscension,
      maxDepthM: Math.round(this.maxDepthM),
      oresMined: this.oresMined,
      creditsBanked: totalCredits,
      scrapGained: scrap,
      bossesDestroyed: this.bossesDestroyed,
      modulesUsed: this.installedIds.length,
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
    foleyAudio.playBallastPurge();
    f7Bridge.impact('heavy');
  }

  public finalizeFailure(reason: string): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    // Fair Extraction Economy: 100% of Beacon-banked credits + 45% of carried cargo recovered via emergency winch!
    const recoveredCredits = Math.round(this.runCredits + this.cargoValue * 0.45);
    const scrap = this.runScrap + Math.max(3, Math.floor(this.oresMined * 0.4));
    this.callbacks.onRunEnd({
      extracted: false,
      reason,
      mode: this.mode,
      ascension: this.save.selectedAscension,
      maxDepthM: Math.round(this.maxDepthM),
      oresMined: this.oresMined,
      creditsBanked: recoveredCredits,
      scrapGained: scrap,
      bossesDestroyed: this.bossesDestroyed,
      modulesUsed: this.installedIds.length,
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
      installedModules: [...this.installedIds],
    };
  }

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
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
        this.screenShake = Math.max(0, this.screenShake - rawDt * 14);
      } else {
        this.stepSimulation(rawDt);
      }
    }
    this.renderFrame();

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
    if (this.stratumBannerTimer > 0) {
      this.stratumBannerTimer = Math.max(0, this.stratumBannerTimer - dt);
      if (this.stratumBannerTimer <= 0) this.stratumBanner = null;
    }
    if (this.miningComboTimer > 0) {
      this.miningComboTimer = Math.max(0, this.miningComboTimer - dt);
      if (this.miningComboTimer <= 0) this.miningCombo = 0;
    }

    // Hold-to-fire smooth rapid harpoon cadence!
    if (this.holdingFire && this.weaponCd <= 0) {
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

    // 2) Hydrostatic Buoyancy & Real Cargo Weight Physics
    const effectiveCargoRatio = (this.cargoKg / Math.max(20, this.maxCargoKg)) * (1 - this.cargoWeightMitigation);
    const gravityPull = 20 + effectiveCargoRatio * 96;
    const thrustAccel = 515 * this.thrustPower * (1 - effectiveCargoRatio * 0.32);

    const climbingLoad = iy < -0.2 ? Math.abs(iy) * (1 + effectiveCargoRatio * 1.35) : 0;
    const batteryDrain = climbingLoad * 2.0;
    const batteryRegen = this.py < 180 ? 20 : 1.6 + (this.inThermalPlume && this.thermalResist > 0.2 ? 14 * this.thermalResist : 0);
    this.battery = Math.max(0, Math.min(this.maxBattery, this.battery + (batteryRegen - batteryDrain) * dt));
    const lowPowerMult = this.battery < 4 ? 0.58 : 1.0;

    let ax = ix * thrustAccel * lowPowerMult;
    let ay = iy * thrustAccel * lowPowerMult + gravityPull;
    if (this.ballastBoostTimer > 0) ay -= 415 * this.ballastPower;

    this.pvx += ax * dt;
    this.pvy += ay * dt;
    const drag = Math.exp(-2.85 * dt);
    this.pvx *= drag;
    this.pvy *= drag;
    this.px += this.pvx * dt;
    this.py += this.pvy * dt;

    this.px = Math.max(40, Math.min(WORLD_WIDTH - 40, this.px));
    if (this.py < 54) {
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

    const depthM = Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    if (depthM > this.maxDepthM) this.maxDepthM = depthM;
    const stratum = getStratumForDepth(depthM);

    if (stratum.index !== this.lastStratumIdx) {
      this.lastStratumIdx = stratum.index;
      this.stratumBanner = {
        index: stratum.index,
        name: stratum.name,
        depthLabel: stratum.index < 5 ? `${stratum.minDepthM}m – ${stratum.maxDepthM}m` : `${stratum.minDepthM}m+ HADAL`,
      };
      this.stratumBannerTimer = 3.0;
      foleyAudio.playStratumCross();
      f7Bridge.impact('medium');
    }

    const pressureRatio = depthM / Math.max(100, this.pressureRatingM);
    const ascO2Mult = 1 + (this.save.selectedAscension - 1) * 0.04;
    if (depthM < 12) {
      this.oxygen = Math.min(this.maxOxygen, this.oxygen + 30 * dt);
    } else {
      this.oxygen = Math.max(0, this.oxygen - 0.95 * ascO2Mult * dt);
    }

    if (this.hullRepairRate > 0 && this.hull < this.maxHull) {
      this.hull = Math.min(this.maxHull, this.hull + this.hullRepairRate * dt);
    }
    if (pressureRatio > 1.0) {
      const crushDps = (pressureRatio - 1.0) * (14 + this.save.selectedAscension * 1.6);
      this.hull -= crushDps * dt;
      foleyAudio.playVoiceCallout('vo_crush_warning', 14000);
      if (Math.random() < dt * 3.5) this.screenShake = Math.max(this.screenShake, 3.0);
    }

    // Active thruster bubble trail opposite steering direction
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
    foleyAudio.updateUnderwaterTelemetry(Math.min(1, speed / 260), Math.min(1, depthM / 2500), pressureRatio);

    this.worldGen.ensureChunksAround(this.py, this.entities);

    // Periodic Telegraphed Seismic Rockslides (140m+)
    if (depthM >= 140) {
      this.rockslideSpawnTimer -= dt * (1 + (stratum.index - 1) * 0.14 + (this.save.selectedAscension - 1) * 0.04);
      if (this.rockslideSpawnTimer <= 0) {
        this.rockslideSpawnTimer = 7.2 + Math.random() * 3.8;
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

    // 3) Auto-Target Lock-On Scanner (selects nearest threat within 355px!)
    let bestTargetId: number | null = null;
    let bestTargetDist = 355;
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (e.kind !== 'naval_mine' && e.kind !== 'defense_turret' && e.kind !== 'drill_drone' && e.kind !== 'boss' && e.kind !== 'rockslide') continue;
      const d = Math.hypot(e.x - this.px, e.y - this.py);
      if (d < bestTargetDist) {
        bestTargetDist = d;
        bestTargetId = e.id;
      }
    }
    this.lockedTargetId = bestTargetId;

    // 4) Step World Entities, Drilling & Fair Skill-Based Combat AI
    this.inThermalPlume = false;
    this.nearBeaconId = null;
    this.isDrilling = false;
    const drillDps = 60 * this.drillPower * (this.drillSurgeTimer > 0 ? 1.55 : 1.0);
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

      if (e.kind === 'thermal_vent') {
        const jetActive = Math.sin(e.phaseTimer * 1.45) > -0.15;
        if (jetActive) {
          if (Math.random() < dt * 18) {
            this.spawnParticle('thermal', e.x + (Math.random() - 0.5) * 18, e.y - 12, (Math.random() - 0.5) * 24, -155 - Math.random() * 85, 8 + Math.random() * 9, 0.75 + Math.random() * 0.4, '#FF7A1C');
          }
          if (Math.abs(this.px - e.x) < 36 && this.py < e.y && this.py > e.y - 195) {
            this.inThermalPlume = true;
            const thermDmg = 18 * (1 - this.thermalResist);
            if (thermDmg > 0.5) this.applyPlayerDamage(thermDmg * dt, false);
            this.pvy -= 125 * dt;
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

      // 1) Naval Contact Mine with Armed Proximity Fuse (`0.65s` fair dodge window + Chain-Blast!)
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
          this.mineFuse.set(e.id, 0.65);
          foleyAudio.playRatchetTick();
        }
      }
      // 2) Autonomous Defense Turret (0.75s laser sightline telegraph -> 2-shot aimed volley)
      else if (e.kind === 'defense_turret') {
        if (e.fireCooldown > 0.25) {
          e.rotation = Math.atan2(this.py - e.y, this.px - e.x) - Math.PI * 0.5;
        }
        e.fireCooldown -= dt * (1 + (this.save.selectedAscension - 1) * 0.04);
        if (dist < 335 && e.fireCooldown <= 0) {
          e.fireCooldown = Math.max(1.35, 2.55 - e.stratumIndex * 0.16);
          const ang = e.rotation + Math.PI * 0.5;
          for (const offset of [-0.09, 0.09]) {
            this.projectiles.push({
              active: true,
              fromPlayer: false,
              x: e.x + Math.cos(ang + offset) * 24,
              y: e.y + Math.sin(ang + offset) * 24,
              vx: Math.cos(ang + offset) * 210,
              vy: Math.sin(ang + offset) * 210,
              damage: 12 + e.stratumIndex * 3,
              life: 2.2,
              color: '#FF7036',
              voltaicChains: 0,
            });
          }
        }
      }
      // 3) Rogue Derelict Drill-Drone (Patrol -> 0.6s Amber Charge -> Fast Lunge -> 1.1s Overheat Vulnerable!)
      else if (e.kind === 'drill_drone') {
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
          // Overheated stall — player can punish for +50% damage!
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
      }
      // 4) Colossal Multi-Phase Stratum Boss (Sweep -> Spiral -> Charge -> 1.8s VULNERABLE 1.5x Window!)
      else if (e.kind === 'boss') {
        if (dist < 430 && !this.announcedBossIds.has(e.id)) {
          this.announcedBossIds.add(e.id);
          foleyAudio.playVoiceCallout('vo_boss_alert', 12000);
          this.screenShake = Math.max(this.screenShake, 7);
        }
        let bs = this.bossState.get(e.id);
        if (!bs) {
          bs = { phase: 1, mode: 'sweep', timer: 3.4, spiralAng: 0 };
          this.bossState.set(e.id, bs);
        }
        if (bs.phase === 1 && e.hp < e.maxHp * 0.55) {
          bs.phase = 2;
          bs.mode = 'spiral';
          bs.timer = 3.2;
          this.screenShake = Math.max(this.screenShake, 10);
          this.sonarRings.push({ x: e.x, y: e.y, radius: 24, maxRadius: 240, alpha: 1, color: '#FF6A28' });
          this.spawnParticle('text', e.x, e.y - 46, 0, -32, 16, 1.5, '#FF8C36', 'PHASE 2 OVERDRIVE!');
        }
        bs.timer -= dt;
        if (bs.mode === 'vulnerable') {
          // Reactor venting heat — stops shooting & takes 1.5x CRIT damage!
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
          if (dist < 420 && e.fireCooldown <= 0) {
            e.fireCooldown = 0.42;
            bs.spiralAng += 0.48;
            for (let k = 0; k < 4; k++) {
              const ang = bs.spiralAng + k * (Math.PI * 0.5);
              this.projectiles.push({
                active: true,
                fromPlayer: false,
                x: e.x + Math.cos(ang) * 44,
                y: e.y + Math.sin(ang) * 44,
                vx: Math.cos(ang) * 185,
                vy: Math.sin(ang) * 185,
                damage: 13 + e.stratumIndex * 3,
                life: 2.6,
                color: '#FF5228',
                voltaicChains: 0,
              });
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
            bs.timer = 1.85;
            this.spawnParticle('text', e.x, e.y - 44, 0, -28, 15, 1.3, '#58F6FF', 'OVERHEATED · 1.5x DMG!');
          }
        } else {
          // Sweep burst phase
          e.x += e.vx * dt;
          if (e.x < 96 || e.x > WORLD_WIDTH - 96) e.vx *= -1;
          e.y = e.originY + Math.sin(e.phaseTimer * 1.4) * 26;
          e.fireCooldown -= dt;
          if (dist < 400 && e.fireCooldown <= 0) {
            e.fireCooldown = Math.max(1.1, 1.85 - e.stratumIndex * 0.12);
            const baseAng = Math.atan2(this.py - e.y, this.px - e.x);
            for (const spread of [-0.28, 0, 0.28]) {
              const ang = baseAng + spread;
              this.projectiles.push({
                active: true,
                fromPlayer: false,
                x: e.x + Math.cos(ang) * 44,
                y: e.y + Math.sin(ang) * 44,
                vx: Math.cos(ang) * 215,
                vy: Math.sin(ang) * 215,
                damage: 14 + e.stratumIndex * 3,
                life: 2.4,
                color: '#FF6C2E',
                voltaicChains: 0,
              });
            }
          }
          if (bs.timer <= 0) {
            bs.mode = bs.phase === 2 ? 'spiral' : 'vulnerable';
            bs.timer = bs.phase === 2 ? 3.0 : 1.75;
          }
        }
        if (dist < e.radius + 26) {
          this.applyPlayerDamage(18 + e.stratumIndex * 4, true);
          this.pvy -= 185;
        }
      }

      // Excavation / Drilling contact
      if (e.kind === 'rock' || e.kind === 'ore' || e.kind === 'sunken_hull' || e.kind === 'salvage_crate') {
        const dTip = Math.hypot(e.x - drillTipX, e.y - drillTipY);
        if (dTip < e.radius + this.drillRadius * 0.62) {
          this.isDrilling = true;
          this.damageEntity(e, drillDps * dt, true, false);
          foleyAudio.playDrillTick(e.kind === 'ore' || e.kind === 'salvage_crate');
          this.screenShake = Math.max(this.screenShake, 1.2);
          if (Math.random() < dt * 28) {
            const col = e.oreId ? ORE_MAP[e.oreId].colorHex : e.kind === 'salvage_crate' ? '#FFD447' : '#B8D4DC';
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

    // 5) Step Projectiles (with Shield Deflection & Crisp Floating Damage Numbers!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.life <= 0 || pr.x < 0 || pr.x > WORLD_WIDTH) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (pr.fromPlayer) {
        let hit = false;
        for (const e of this.entities) {
          if (!e.alive || e.kind === 'docking_beacon' || e.kind === 'thermal_vent') continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.radius + 11) {
            let finalDmg = pr.damage;
            let crit = Boolean(pr.isCrit);
            // Punish Overheated Drones & Vulnerable Boss Phase for 1.5x CRIT!
            if (e.kind === 'boss' && this.bossState.get(e.id)?.mode === 'vulnerable') {
              finalDmg = Math.round(finalDmg * 1.5);
              crit = true;
            } else if (e.kind === 'drill_drone' && this.droneState.get(e.id)?.mode === 'overheat') {
              finalDmg = Math.round(finalDmg * 1.5);
              crit = true;
            }
            this.damageEntity(e, finalDmg, false, crit);
            if (pr.voltaicChains > 0) this.triggerVoltaicChain(e, finalDmg * 0.68, pr.voltaicChains);
            hit = true;
            break;
          }
        }
        if (hit) this.projectiles.splice(i, 1);
      } else {
        const dPlayer = Math.hypot(this.px - pr.x, this.py - pr.y);
        if (this.shieldTimer > 0 && dPlayer < 46) {
          this.spawnParticle('spark', pr.x, pr.y, -pr.vx * 0.6, -pr.vy * 0.6, 5, 0.35, '#58F6FF');
          this.spawnParticle('text', pr.x, pr.y - 12, 0, -34, 12, 0.65, '#68F6FF', 'DEFLECT!');
          this.projectiles.splice(i, 1);
        } else if (dPlayer < 24) {
          this.applyPlayerDamage(pr.damage, true);
          this.projectiles.splice(i, 1);
        }
      }
    }

    // 6) Step Dropped Ores + Combat Sustainability Pickups (Hull Repair Orb / O2 Canister)
    for (let i = this.dropOres.length - 1; i >= 0; i--) {
      const o = this.dropOres[i];
      o.life -= dt;
      o.vx *= Math.exp(-3.4 * dt);
      o.vy = (o.vy + 24 * dt) * Math.exp(-2.8 * dt);
      const dx = this.px - o.x;
      const dy = this.py - o.y;
      const d = Math.hypot(dx, dy);
      if (d < this.magnetRadius + (o.kind !== 'ore' ? 40 : 0)) {
        const pull = 400 * (1 - d / (this.magnetRadius + 60)) + 150;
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
        this.dropOres.splice(i, 1);
      } else if (o.life <= 0) {
        this.dropOres.splice(i, 1);
      }
    }

    // 7) Rings, Arcs & Particles
    for (let i = this.sonarRings.length - 1; i >= 0; i--) {
      const r = this.sonarRings[i];
      r.radius += (r.maxRadius / 0.56) * dt;
      r.alpha = Math.max(0, 1 - r.radius / r.maxRadius);
      if (r.radius >= r.maxRadius) this.sonarRings.splice(i, 1);
    }
    for (let i = this.arcBolts.length - 1; i >= 0; i--) {
      this.arcBolts[i].life -= dt;
      if (this.arcBolts[i].life <= 0) this.arcBolts.splice(i, 1);
    }
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'bubble') p.x += Math.sin(this.elapsedSec * 6 + i) * 16 * dt;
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
        this.callbacks.onEmergencyOffer(reason);
      } else {
        this.finalizeFailure(reason);
      }
    }
  }

  private triggerMineChainBlast(mine: WorldEntity): void {
    this.sonarRings.push({ x: mine.x, y: mine.y, radius: 14, maxRadius: 126, alpha: 0.95, color: '#FF7B2E' });
    for (const other of this.entities) {
      if (!other.alive || other.id === mine.id) continue;
      if (other.kind === 'docking_beacon' || other.kind === 'thermal_vent') continue;
      if (Math.hypot(other.x - mine.x, other.y - mine.y) < 126) {
        this.damageEntity(other, 48 + mine.stratumIndex * 18, false, true);
      }
    }
  }

  private droneShotTimer = 0;
  private stepHelperDrones(dt: number): void {
    if (this.droneCount <= 0) return;
    this.droneShotTimer -= dt;
    if (this.droneShotTimer <= 0) {
      this.droneShotTimer = 1.0;
      for (const e of this.entities) {
        if (!e.alive) continue;
        if (e.kind !== 'naval_mine' && e.kind !== 'defense_turret' && e.kind !== 'drill_drone' && e.kind !== 'boss' && e.kind !== 'rockslide') continue;
        if (Math.hypot(e.x - this.px, e.y - this.py) < 265) {
          this.damageEntity(e, 16 + this.weaponDamage * 0.45, false, false);
          this.arcBolts.push({ x1: this.px, y1: this.py, x2: e.x, y2: e.y, life: 0.24 });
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
      let bestD = 200;
      for (const e of this.entities) {
        if (!e.alive || hitIds.has(e.id)) continue;
        if (e.kind !== 'naval_mine' && e.kind !== 'defense_turret' && e.kind !== 'drill_drone' && e.kind !== 'boss') continue;
        const d = Math.hypot(e.x - currX, e.y - currY);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (!best) break;
      hitIds.add(best.id);
      this.arcBolts.push({ x1: currX, y1: currY, x2: best.x, y2: best.y, life: 0.28 });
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
      if (e.kind === 'naval_mine' && !fromDrill) {
        this.triggerMineChainBlast(e);
      }
      this.detonateEntity(e);
      if (fromDrill) f7Bridge.impact('light');
    }
  }

  private detonateEntity(e: WorldEntity): void {
    if (!e.alive) return;
    e.alive = false;
    const heavy = e.kind === 'boss' || e.kind === 'naval_mine' || e.kind === 'sunken_hull';
    if (e.kind === 'ore') {
      foleyAudio.playGeodeShatter();
      this.hitStopTimer = 0.018;
    } else {
      foleyAudio.playImpactExplosion(heavy);
    }
    if (heavy) {
      this.hitStopTimer = e.kind === 'boss' ? 0.055 : 0.025;
      this.screenShake = Math.max(this.screenShake, e.kind === 'boss' ? 16 : 8.5);
      f7Bridge.impact('heavy');
    }

    const shardCol = e.oreId ? ORE_MAP[e.oreId].colorHex : e.kind === 'naval_mine' ? '#FF8038' : '#8EB5BE';
    this.sonarRings.push({
      x: e.x,
      y: e.y,
      radius: 12,
      maxRadius: e.kind === 'boss' ? 190 : heavy ? 95 : 58,
      alpha: 0.9,
      color: shardCol,
    });

    const count = e.kind === 'boss' ? 38 : 16;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 170;
      this.spawnParticle('shard', e.x, e.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 4 + Math.random() * 6.5, 0.48 + Math.random() * 0.42, shardCol);
    }

    if (e.kind === 'ore' && e.oreId) {
      this.oresMined += 1;
      for (let k = 0; k < 2; k++) {
        this.dropOres.push({
          x: e.x + (Math.random() - 0.5) * 18,
          y: e.y + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 95,
          vy: -32 - Math.random() * 55,
          kind: 'ore',
          oreId: e.oreId,
          life: 16,
        });
      }
    } else if (e.kind === 'salvage_crate') {
      this.cratesBroken += 1;
      const bonusCr = 60 + e.stratumIndex * 32;
      const bonusAl = 6 + e.stratumIndex * 2;
      this.runCredits += bonusCr;
      this.runScrap += bonusAl;
      foleyAudio.playDockLatch();
      this.spawnParticle('text', e.x, e.y - 8, 0, -44, 15, 1.4, '#FFE36E', `+${bonusCr} CR · +${bonusAl} AL`);
      // Always drops a Hull Repair Weld Orb OR O2 Canister to sustain deep diving!
      this.dropOres.push({
        x: e.x,
        y: e.y,
        vx: (Math.random() - 0.5) * 45,
        vy: -55,
        kind: this.hull < this.maxHull * 0.78 ? 'repair' : 'o2',
        life: 20,
      });
    } else if (e.kind === 'sunken_hull') {
      this.runScrap += 8;
      const oreId: OreId = e.stratumIndex >= 4 ? 'titanium' : 'manganese';
      for (let k = 0; k < 3; k++) {
        this.dropOres.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 115, vy: -42, kind: 'ore', oreId, life: 16 });
      }
    } else if (e.kind === 'naval_mine') {
      this.minesCleared += 1;
      this.runScrap += 3;
      this.runCredits += 22 + e.stratumIndex * 10;
    } else if (e.kind === 'defense_turret') {
      this.turretsDisabled += 1;
      this.runScrap += 5;
      this.runCredits += 48 + e.stratumIndex * 22;
      if (Math.random() < 0.55) {
        this.dropOres.push({ x: e.x, y: e.y, vx: 0, vy: -45, kind: 'repair', life: 18 });
      }
    } else if (e.kind === 'drill_drone') {
      this.runScrap += 4;
      this.runCredits += 38 + e.stratumIndex * 18;
      if (Math.random() < 0.45) {
        this.dropOres.push({ x: e.x, y: e.y, vx: 0, vy: -45, kind: 'o2', life: 18 });
      }
    } else if (e.kind === 'boss') {
      this.bossesDestroyed += 1;
      const payout = 320 + e.stratumIndex * 260;
      this.runCredits += payout;
      this.runScrap += 24 + e.stratumIndex * 10;
      this.callbacks.onBossDefeated(STRATA[e.stratumIndex - 1]?.bossId ?? 'boss');
      this.spawnParticle('text', e.x, e.y, 0, -36, 17, 2.0, '#FFE478', `BOSS CLEARED +${payout} CR`);
      const bossOre: OreId = e.stratumIndex >= 5 ? 'osmium' : e.stratumIndex >= 4 ? 'titanium' : e.stratumIndex >= 3 ? 'manganese' : 'cobalt';
      for (let k = 0; k < 5; k++) {
        this.dropOres.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 145, vy: -52 - Math.random() * 52, kind: 'ore', oreId: bossOre, life: 22 });
      }
      this.dropOres.push({ x: e.x - 24, y: e.y, vx: -30, vy: -60, kind: 'repair', life: 24 });
      this.dropOres.push({ x: e.x + 24, y: e.y, vx: 30, vy: -60, kind: 'o2', life: 24 });
    }
  }

  private collectOre(oreId: OreId): void {
    const def = ORE_MAP[oreId];
    this.miningCombo = Math.min(8, this.miningCombo + 1);
    this.miningComboTimer = 4.4;
    const comboMult = 1 + Math.min(0.55, (this.miningCombo - 1) * 0.08);
    const depthM = Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    const stratumMult = STRATUM_PAYOUT_MULT[Math.min(4, getStratumForDepth(depthM).index - 1)];
    const val = Math.round(def.value * stratumMult * comboMult * this.oreValueMult * (1 + (this.save.selectedAscension - 1) * 0.15));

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
      this.spawnParticle('text', this.px, this.py - 30, 0, -44, 14, 1.05, def.colorHex, `+${val} CR${this.miningCombo >= 3 ? ` x${this.miningCombo}` : ''}`);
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
      this.invulnTimer = 0.85; // Fair invulnerability grace period!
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
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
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
        return;
      }
    }
  }

  private renderFrame(): void {
    const depthM = Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    const stratum = getStratumForDepth(depthM);
    const palette = sampleDepthPalette(depthM);
    const shakeX = this.screenShake > 0.2 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0.2 ? (Math.random() - 0.5) * this.screenShake : 0;
    const cx = this.camX + shakeX;
    const cy = this.camY + shakeY;

    // 1) Infinite Mathematically Seam-Free Procedural Multi-Layer Parallax Canyon + Contact Occlusion Shadows!
    this.renderInfiniteSeamlessBackdrop(depthM, palette, cx, cy);

    // 2) WebGL2 Dynamic Normal-Mapped PBR Sprites
    const drawList: SpriteDrawItem[] = [];
    let nearestThermal: [number, number] = [this.px, this.py + 500];
    let thermalStrength = stratum.index >= 4 ? 0.55 : 0;

    for (const e of this.entities) {
      if (!e.alive) continue;
      if (e.y < cy - 110 || e.y > cy + this.viewH + 110) continue;
      if (e.kind === 'thermal_vent') {
        const d = Math.hypot(e.x - this.px, e.y - this.py);
        if (d < 340) {
          nearestThermal = [e.x, e.y];
          thermalStrength = 1.15;
        }
      }
      drawList.push({
        key: e.spriteKey,
        x: e.x,
        y: e.y,
        size: e.radius * (e.kind === 'boss' ? 2.45 : e.kind === 'sunken_hull' ? 2.4 : 2.25),
        rotation: e.rotation,
        hitFlash: e.hitFlash,
        sonarGlow: e.revealedTimer > 0 ? Math.min(1, e.revealedTimer / 2.5) : 0,
      });
    }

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

    // Animated spinning rotary drill bit slightly vibrating during active excavation!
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

    drawList.push({
      key: this.save.selectedHull,
      x: this.px,
      y: this.py,
      size: 74,
      rotation: this.visualTilt,
      hitFlash: this.playerHitFlash,
    });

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
    });

    // 3) Volumetric Lighting, Combat Telegraphs, Auto-Target Reticle, Pickups & Diegetic HUD
    this.renderVfxOverlay(cx, cy, depthM, palette.ambient, lamp1Pos, lamp2Pos);
  }

  /**
   * 100% INFINITE MATHEMATICALLY SEAM-FREE MULTI-LAYER PARALLAX CANYON
   * Zero tiled bitmap seams or mirror creases EVER — smooth continuous optical depth transition!
   */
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

    // 2) Seamless Sunlit Surface Water Sheen (pure transparent-fading gradient — ZERO hard horizontal cutoff!)
    if (depthM < 180) {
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

    // 3) Sweeping Volumetric Sunbeams in Upper Sunlit Zone (0..260m)
    if (depthM < 260) {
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

    // 4) Infinite Dual-Layer Procedural Jagged Basalt Canyon Walls (Far 0.30x + Near 0.65x Parallax — ZERO SEAMS!)
    const drawCanyonWalls = (scrollFactor: number, baseInset: number, amp: number, fillCol: string, rimCol: string | null) => {
      const step = 28;
      // Left Wall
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

      // Right Wall
      ctx.beginPath();
      ctx.moveTo(w, -step);
      for (let y = -step; y <= h + step; y += step) {
        const wy = y + cy * scrollFactor;
        const ridge =
          Math.cos(wy * 0.009 + 2.1) * amp +
          Math.sin(wy * 0.019 + 0.6) * (amp * 0.45) +
          Math.cos(wy * 0.043) * (amp * 0.18);
        ctx.lineTo(Math.min(w - 12, w - (baseInset + ridge)), y);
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

    drawCanyonWalls(0.28, w * 0.21, 28, pal.cliffFar, null);
    drawCanyonWalls(0.62, w * 0.11, 24, pal.cliffNear, pal.vein);

    // 5) Real 3D Blender Surface Research Barge Floating at 0m + Winch Cable!
    if (cy < 260 && this.bargeImg.complete && this.bargeImg.naturalWidth > 0) {
      const bargeScreenY = (14 - cy) * sy;
      const bw = w * 0.68;
      const bh = bw * (this.bargeImg.naturalHeight / this.bargeImg.naturalWidth);
      ctx.save();
      ctx.drawImage(this.bargeImg, (w - bw) * 0.5, bargeScreenY - bh * 0.62, bw, bh);
      // Steel winch tether cable down to submersible near surface
      if (depthM < 65) {
        ctx.strokeStyle = 'rgba(205, 232, 242, 0.52)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, bargeScreenY);
        ctx.lineTo((this.px - cx) * sx, (this.py - cy) * sy - 26);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6) Grounded Underwater Ambient Occlusion Shadows + Geode Glow Halos Behind Active Sprites!
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (e.y < cy - 90 || e.y > cy + this.viewH + 90) continue;
      const ex = (e.x - cx) * sx;
      const ey = (e.y - cy) * sy;
      const rr = e.radius * sx * 1.15;

      // Soft contact shadow
      ctx.save();
      ctx.fillStyle = 'rgba(2, 12, 20, 0.34)';
      ctx.beginPath();
      ctx.ellipse(ex + 3, ey + 6, rr, rr * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();

      // Luminous crystalline aura behind Mineral Geodes & Salvage Crates!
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

    const subScrX = (this.px - cx) * sx;
    const subScrY = (this.py - cy) * sy;

    // 1b) Active Hydro-Shield Bubble during Purge i-frames!
    if (this.shieldTimer > 0) {
      ctx.save();
      const sa = Math.min(1, this.shieldTimer * 2.5);
      const sg = ctx.createRadialGradient(subScrX, subScrY, 12, subScrX, subScrY, 44 * sx);
      sg.addColorStop(0, `rgba(88, 246, 255, ${0.08 * sa})`);
      sg.addColorStop(0.75, `rgba(88, 246, 255, ${0.32 * sa})`);
      sg.addColorStop(1, `rgba(255, 236, 130, ${0.85 * sa})`);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(subScrX, subScrY, 44 * sx, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(145, 252, 255, ${0.95 * sa})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // 2) Dropped Ores & Glowing Repair / O2 Combat Pickups
    for (const o of this.dropOres) {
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
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(subScrX, subScrY);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3) Telegraphed Rockslide Ceiling Warnings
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

    // 4) Entity Battle Telegraphs, Auto-Target Reticle, Mine Proximity Rings, Rock Cracks & HP Bars
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (e.y < cy - 60 || e.y > cy + this.viewH + 60) continue;
      const ex = (e.x - cx) * sx;
      const ey = (e.y - cy) * sy;

      // Crisp Rotating Auto-Target Lock-On Reticle on currently targeted threat!
      if (e.id === this.lockedTargetId) {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(this.elapsedSec * 2.4);
        const rr = (e.radius + 11) * sx;
        ctx.strokeStyle = '#FFE055';
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, rr, a - 0.32, a + 0.32);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Moored Naval Mine Chain + Armed Proximity Fuse Pulse!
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

      // Defense Turret Sweeping Laser Sightline Telegraph (`0.75s` before fire!)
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

      // Drone Charge-Up Amber Telegraph or Overheated Cyan Punish Aura!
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

      // Boss Vulnerable Cyan Overheat Ring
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

      if (e.revealedTimer > 0 && (e.kind === 'ore' || e.kind === 'salvage_crate' || e.kind === 'naval_mine' || e.kind === 'defense_turret')) {
        ctx.save();
        ctx.strokeStyle = e.kind === 'ore' ? 'rgba(42,248,238,0.9)' : e.kind === 'salvage_crate' ? 'rgba(255,222,74,0.92)' : 'rgba(255,112,56,0.9)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(ex, ey, (e.radius + 7) * sx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (e.hp < e.maxHp && e.kind !== 'boss' && e.kind !== 'docking_beacon' && e.kind !== 'thermal_vent') {
        const pct = Math.max(0, e.hp / e.maxHp);
        const dmgRatio = 1 - pct;
        if (dmgRatio > 0.15) {
          const rPx = e.radius * sx * 0.78;
          ctx.save();
          ctx.strokeStyle = e.kind === 'ore' ? 'rgba(220,255,255,0.85)' : 'rgba(18,32,42,0.82)';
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
        ctx.fillStyle = e.kind === 'ore' ? '#3FE5EA' : e.kind === 'salvage_crate' ? '#FFE159' : '#F4B829';
        ctx.fillRect(ex - bw / 2 + 1, ey - e.radius * sy - 12, (bw - 2) * pct, 4);
      }
    }

    // 5) Projectiles & Voltaic Arcs
    for (const pr of this.projectiles) {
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
    for (const bolt of this.arcBolts) {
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

    // 6) Sonar & Shockwave Rings
    for (const ring of this.sonarRings) {
      const rx = (ring.x - cx) * sx;
      const ry = (ring.y - cy) * sy;
      ctx.save();
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = ring.alpha * 0.9;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(rx, ry, ring.radius * sx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = ring.alpha * 0.42;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(2, (ring.radius - 14) * sx), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7) Pooled Particles & Crisp Floating Combat / Payout Numbers
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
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
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size * 0.55 * sx, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7b) Diegetic Left-Edge Depth Ruler (50m markers)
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

    // 7c) Diegetic Crush-Pressure Arc directly around Bathyscaphe
    const pRatioDiegetic = depthM / Math.max(100, this.pressureRatingM);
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

    // 7d) Non-Intrusive First-Dive Inline Hint
    if (this.oresMined === 0 && this.elapsedSec < 12 && this.save.stats.totalDives === 0) {
      ctx.save();
      ctx.font = '800 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      const hintY = Math.min(this.cssH - 150, subScrY + 64);
      ctx.fillStyle = 'rgba(5, 22, 34, 0.88)';
      ctx.fillRect(subScrX - 136, hintY - 15, 272, 24);
      ctx.strokeStyle = '#C48E24';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(subScrX - 136, hintY - 15, 272, 24);
      ctx.fillStyle = '#FFF5D0';
      ctx.fillText('DRAG TO PILOT · HOLD HARPOON · PURGE SHIELD', subScrX, hintY + 1);
      ctx.restore();
    }

    // 8) Glass-Stress Crack Overlay
    const pressureRatio = depthM / Math.max(100, this.pressureRatingM);
    const hullLow = 1 - this.hull / Math.max(1, this.maxHull);
    const crackIntensity = Math.max(0, Math.max((pressureRatio - 0.88) * 1.8, (hullLow - 0.62) * 1.7));
    if (crackIntensity > 0.05) {
      ctx.save();
      const alpha = Math.min(0.78, crackIntensity);
      ctx.strokeStyle = `rgba(222, 248, 255, ${alpha})`;
      ctx.lineWidth = 1.8;
      const corners = [
        [0, 0, 1, 1],
        [this.cssW, 0, -1, 1],
        [0, this.cssH, 1, -1],
        [this.cssW, this.cssH, -1, -1],
      ];
      for (const [ox, oy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + dx * 52 * alpha, oy + dy * 42 * alpha);
        ctx.lineTo(ox + dx * 92 * alpha, oy + dy * 30 * alpha);
        ctx.moveTo(ox + dx * 52 * alpha, oy + dy * 42 * alpha);
        ctx.lineTo(ox + dx * 66 * alpha, oy + dy * 88 * alpha);
        ctx.stroke();
      }
      if (pressureRatio > 1.0) {
        ctx.fillStyle = `rgba(225, 58, 24, ${Math.min(0.24, (pressureRatio - 1.0) * 0.35)})`;
        ctx.fillRect(0, 0, this.cssW, this.cssH);
      }
      ctx.restore();
    }
  }

  private emitHud(): void {
    const depthM = Math.max(0, (this.py - 54) / PIXELS_PER_METER);
    const stratum = getStratumForDepth(depthM);
    const pressureBar = 1 + depthM / 10;
    const pressureRatio = depthM / Math.max(100, this.pressureRatingM);

    const installedDefs = this.installedIds.map((id) => MODULE_MAP[id]).filter(Boolean);
    const hullDef = HULL_MAP[this.save.selectedHull] ?? HULL_MAP.hull_scout;
    const synergies = computeActiveSynergies(installedDefs, hullDef.starterTag).map((s) => ({
      tag: s.tag,
      count: s.count,
      tier: s.tier,
    }));

    let bossActive: HudTelemetry['bossActive'] = null;
    let beaconArrowDir: number | null = null;
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (e.kind === 'boss' && Math.abs(e.y - this.py) < 430) {
        const bs = this.bossState.get(e.id);
        bossActive = {
          name: e.bossName ?? 'Derelict Rig',
          code: e.bossCode ?? 'BOSS',
          hp: Math.max(0, Math.round(e.hp)),
          maxHp: Math.round(e.maxHp),
          phase: bs?.phase ?? 1,
          vulnerable: bs?.mode === 'vulnerable',
        };
      } else if (e.kind === 'docking_beacon' && !e.beaconUsed) {
        const dy = e.y - this.py;
        if (Math.abs(dy) > 95 && Math.abs(dy) < 520) {
          beaconArrowDir = dy > 0 ? 1 : -1;
        }
      }
    }

    let warningText: string | null = null;
    if (pressureRatio > 1.0) warningText = 'CRUSH DEPTH EXCEEDED — ASCEND NOW';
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
      nearSurface: depthM < 25 && (this.oresMined > 0 || this.runCredits > 0),
      beaconArrowDir,
      stratumBanner: this.stratumBanner,
      miningCombo: this.miningCombo,
      shieldActive: this.shieldTimer > 0,
      inThermalPlume: this.inThermalPlume,
      warningText,
      emergencySealUsed: this.emergencySealUsed,
      fps: this.currentFps,
    });
  }
}
