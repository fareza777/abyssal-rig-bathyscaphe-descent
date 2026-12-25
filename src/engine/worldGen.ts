import type { TrenchBranchDef } from '../game/trials';
import type { DiveMode, OreId } from '../game/types';
import { getStratumForDepth, ORE_MAP, STRATA } from '../game/worldData';

export const WORLD_WIDTH = 520;
export const PIXELS_PER_METER = 3.6;
export const CHUNK_HEIGHT = 420;

export type EntityKind =
  | 'rock'
  | 'cracked_wall'
  | 'ore'
  | 'sunken_hull'
  | 'salvage_crate'
  | 'docking_beacon'
  | 'relay_pod'
  | 'fab_bench'
  | 'lock_vault'
  | 'thermal_vent'
  | 'naval_mine'
  | 'defense_turret'
  | 'drill_drone'
  | 'rockslide'
  | 'boss'
  | 'boss_hardpoint';

export interface WorldEntity {
  id: number;
  kind: EntityKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  spriteKey: string;
  rotation: number;
  oreId?: OreId;
  stratumIndex: number;
  revealedTimer: number;
  beaconUsed?: boolean;
  relayUsed?: boolean;
  fabUsed?: boolean;
  lockProgress?: number; // 0..7s hold timer for Pressurized Extraction Lock
  lockCompleted?: boolean;
  parentBossId?: number;
  hardpointSlot?: -1 | 1;
  fireCooldown: number;
  phaseTimer: number;
  originX: number;
  originY: number;
  bossName?: string;
  bossCode?: string;
  hitFlash: number;
  alive: boolean;
}

export class SeededRng {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 123456789;
  }
  public next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s / 4294967296;
  }
  public range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
  public int(min: number, maxInclusive: number): number {
    return Math.floor(this.range(min, maxInclusive + 0.9999));
  }
}

export function hashSeedString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 987654321;
}

function pickOreForStratum(stratum: number, rng: SeededRng): OreId {
  const roll = rng.next();
  if (stratum === 1) return roll < 0.64 ? 'quartz' : 'pyrite';
  if (stratum === 2) return roll < 0.28 ? 'pyrite' : roll < 0.82 ? 'cobalt' : 'manganese';
  if (stratum === 3) return roll < 0.25 ? 'cobalt' : roll < 0.78 ? 'manganese' : 'cinnabar';
  if (stratum === 4) return roll < 0.45 ? 'cinnabar' : roll < 0.88 ? 'titanium' : 'osmium';
  return roll < 0.35 ? 'titanium' : 'osmium';
}

export class TrenchWorldGenerator {
  private baseSeed: number;
  private mode: DiveMode;
  private ascension: number;
  private generatedChunks = new Set<number>();
  private nextEntityId = 1;
  private spawnedBossIndices = new Set<number>();
  private activeBranch: TrenchBranchDef | null = null;
  private mineDensityMult = 1.0;
  private turretDensityMult = 1.0;

  constructor(
    seed: number,
    mode: DiveMode,
    ascension: number,
    opts?: { mineDensityMult?: number; turretDensityMult?: number }
  ) {
    this.baseSeed = seed;
    this.mode = mode;
    this.ascension = Math.max(1, ascension);
    this.mineDensityMult = opts?.mineDensityMult ?? 1.0;
    this.turretDensityMult = opts?.turretDensityMult ?? 1.0;
  }

  public setBranchModifier(branch: TrenchBranchDef | null): void {
    this.activeBranch = branch;
  }

  public ensureChunksAround(worldY: number, entities: WorldEntity[]): void {
    if (this.mode === 'gauntlet') return;
    const currentChunk = Math.max(0, Math.floor(worldY / CHUNK_HEIGHT));
    const start = Math.max(0, currentChunk - 1);
    const end = currentChunk + 3;
    for (let c = start; c <= end; c++) {
      if (!this.generatedChunks.has(c)) {
        this.generatedChunks.add(c);
        this.generateChunk(c, entities);
      }
    }
  }

  /** Spawns a dedicated Deep-Core Gauntlet Boss Rush wave arena with 2 destructible hardpoints! */
  public spawnGauntletWave(waveIdx: number, out: WorldEntity[]): WorldEntity {
    const sDef = STRATA[Math.min(STRATA.length - 1, waveIdx)];
    const ascHpMult = 1 + (this.ascension - 1) * 0.14 + waveIdx * 0.08;
    const arenaY = 340 + waveIdx * 420;
    const bossId = this.nextEntityId++;
    const bhp = Math.round(sDef.bossHp * 0.88 * ascHpMult);
    const boss: WorldEntity = {
      id: bossId,
      kind: 'boss',
      x: WORLD_WIDTH * 0.5,
      y: arenaY,
      vx: 52 + waveIdx * 8,
      vy: 0,
      radius: 54,
      hp: bhp,
      maxHp: bhp,
      spriteKey: sDef.bossSprite,
      rotation: 0,
      stratumIndex: sDef.index,
      revealedTimer: 0,
      fireCooldown: 1.5,
      phaseTimer: 0,
      originX: WORLD_WIDTH * 0.5,
      originY: arenaY,
      bossName: sDef.bossName,
      bossCode: `GAUNTLET ${waveIdx + 1}/5`,
      hitFlash: 0,
      alive: true,
    };
    out.push(boss);
    this.spawnBossHardpoints(boss, out);

    // Tactical cover rocks + bonus supply crate
    for (const side of [-1, 1]) {
      out.push({
        id: this.nextEntityId++,
        kind: 'rock',
        x: WORLD_WIDTH * 0.5 + side * 142,
        y: arenaY - 96,
        vx: 0,
        vy: 0,
        radius: 30,
        hp: 80,
        maxHp: 80,
        spriteKey: sDef.rockSprite,
        rotation: side * 0.6,
        stratumIndex: sDef.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: WORLD_WIDTH * 0.5 + side * 142,
        originY: arenaY - 96,
        hitFlash: 0,
        alive: true,
      });
    }
    out.push({
      id: this.nextEntityId++,
      kind: 'salvage_crate',
      x: WORLD_WIDTH * 0.5 + (waveIdx % 2 === 0 ? -125 : 125),
      y: arenaY + 86,
      vx: 0,
      vy: 0,
      radius: 25,
      hp: 34,
      maxHp: 34,
      spriteKey: 'prop_salvage_crate',
      rotation: 0.14,
      stratumIndex: sDef.index,
      revealedTimer: 0,
      fireCooldown: 0,
      phaseTimer: 0,
      originX: WORLD_WIDTH * 0.5,
      originY: arenaY + 86,
      hitFlash: 0,
      alive: true,
    });
    return boss;
  }

  private spawnBossHardpoints(boss: WorldEntity, out: WorldEntity[]): void {
    const podHp = Math.max(55, Math.round(boss.maxHp * 0.24));
    for (const slot of [-1, 1] as const) {
      out.push({
        id: this.nextEntityId++,
        kind: 'boss_hardpoint',
        x: boss.x + slot * 66,
        y: boss.y + 8,
        vx: 0,
        vy: 0,
        radius: 21,
        hp: podHp,
        maxHp: podHp,
        spriteKey: 'boss_hardpoint',
        rotation: 0,
        stratumIndex: boss.stratumIndex,
        revealedTimer: 0,
        parentBossId: boss.id,
        hardpointSlot: slot,
        fireCooldown: 1.4,
        phaseTimer: 0,
        originX: boss.x + slot * 66,
        originY: boss.y + 8,
        hitFlash: 0,
        alive: true,
      });
    }
  }

  private generateChunk(chunkIdx: number, out: WorldEntity[]): void {
    const rng = new SeededRng(this.baseSeed ^ Math.imul(chunkIdx + 17, 2654435761));
    const yTop = chunkIdx * CHUNK_HEIGHT;
    const midDepthM = (yTop + CHUNK_HEIGHT * 0.5) / PIXELS_PER_METER;
    const stratum = getStratumForDepth(midDepthM);
    const ascHpMult = 1 + (this.ascension - 1) * 0.14;

    // Surface launch zone: rich starter crystals + 1 early moored mine near bottom of chunk 0 for instant tension!
    if (chunkIdx === 0) {
      for (let i = 0; i < 4; i++) {
        const oreId: OreId = i < 3 ? 'quartz' : 'pyrite';
        const ore = ORE_MAP[oreId];
        out.push({
          id: this.nextEntityId++,
          kind: 'ore',
          x: i % 2 === 0 ? rng.range(105, 195) : rng.range(325, 415),
          y: 195 + i * 54,
          vx: 0,
          vy: 0,
          radius: 26,
          hp: 26 * ore.hardness,
          maxHp: 26 * ore.hardness,
          spriteKey: ore.spriteKey,
          rotation: rng.range(0, Math.PI * 2),
          oreId,
          stratumIndex: 1,
          revealedTimer: 0,
          fireCooldown: 0,
          phaseTimer: 0,
          originX: 0,
          originY: 0,
          hitFlash: 0,
          alive: true,
        });
      }
      // Early shallow moored contact mine at ~95m + starter Riveted Alloy Salvage Crate!
      const mx = rng.range(175, 345);
      out.push({
        id: this.nextEntityId++,
        kind: 'naval_mine',
        x: mx,
        y: 355,
        vx: 0,
        vy: 0,
        radius: 23,
        hp: 30 * ascHpMult,
        maxHp: 30 * ascHpMult,
        spriteKey: 'hazard_naval_mine',
        rotation: 0.4,
        stratumIndex: 1,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: mx,
        originY: 355,
        hitFlash: 0,
        alive: true,
      });
      const cx = mx < 260 ? rng.range(320, 415) : rng.range(105, 195);
      out.push({
        id: this.nextEntityId++,
        kind: 'salvage_crate',
        x: cx,
        y: 288,
        vx: 0,
        vy: 0,
        radius: 25,
        hp: 32,
        maxHp: 32,
        spriteKey: 'prop_salvage_crate',
        rotation: 0.12,
        stratumIndex: 1,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: cx,
        originY: 288,
        hitFlash: 0,
        alive: true,
      });
      return;
    }

    // Channel meander center keeps a playable winding canyon corridor
    const channelCenterX = WORLD_WIDTH * 0.5 + Math.sin(chunkIdx * 0.85 + (this.baseSeed % 7)) * 92;
    const halfCorridor = 108;

    // 1) Destructible Canyon Wall Rocks & Inner Shelves
    const rockCount = 8 + Math.min(4, stratum.index);
    for (let i = 0; i < rockCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const y = yTop + rng.range(24, CHUNK_HEIGHT - 24);
      const isObstacle = i >= rockCount - 2;
      const x = isObstacle
        ? Math.max(70, Math.min(WORLD_WIDTH - 70, channelCenterX + rng.range(-65, 65)))
        : side < 0
        ? rng.range(26, Math.max(46, channelCenterX - halfCorridor))
        : rng.range(Math.min(WORLD_WIDTH - 46, channelCenterX + halfCorridor), WORLD_WIDTH - 26);
      const radius = isObstacle ? rng.range(28, 38) : rng.range(34, 48);
      const hp = (36 + stratum.index * 22) * ascHpMult;
      out.push({
        id: this.nextEntityId++,
        kind: 'rock',
        x,
        y,
        vx: 0,
        vy: 0,
        radius,
        hp,
        maxHp: hp,
        spriteKey: stratum.rockSprite,
        rotation: rng.range(0, Math.PI * 2),
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: x,
        originY: y,
        hitFlash: 0,
        alive: true,
      });
    }

    // 2) Mineral Geodes (4 to 6 rich veins per chunk, boosted by Crystal Fissure Branch!)
    const branchOreMult = this.activeBranch?.oreMult ?? 1.0;
    const oreCount = Math.max(3, Math.round(rng.int(4, 6) * branchOreMult));
    for (let i = 0; i < oreCount; i++) {
      const oreId = pickOreForStratum(stratum.index, rng);
      const ore = ORE_MAP[oreId];
      const x = rng.range(64, WORLD_WIDTH - 64);
      const y = yTop + rng.range(36, CHUNK_HEIGHT - 36);
      const hp = (26 + stratum.index * 16) * ore.hardness * ascHpMult;
      out.push({
        id: this.nextEntityId++,
        kind: 'ore',
        x,
        y,
        vx: 0,
        vy: 0,
        radius: 25,
        hp,
        maxHp: hp,
        spriteKey: ore.spriteKey,
        rotation: rng.range(0, Math.PI * 2),
        oreId,
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: rng.range(0, 6.28),
        originX: x,
        originY: y,
        hitFlash: 0,
        alive: true,
      });
    }

    // 3) Docking & Extraction Beacons every 2 chunks (starting chunk 1 ~165m so first roguelite draft happens fast!)
    if ((chunkIdx === 1 || chunkIdx % 2 === 0) && chunkIdx >= 1) {
      const bx = Math.max(120, Math.min(WORLD_WIDTH - 120, channelCenterX));
      const by = yTop + CHUNK_HEIGHT * 0.5;
      out.push({
        id: this.nextEntityId++,
        kind: 'docking_beacon',
        x: bx,
        y: by,
        vx: 0,
        vy: 0,
        radius: 36,
        hp: 99999,
        maxHp: 99999,
        spriteKey: 'prop_docking_beacon',
        rotation: 0,
        stratumIndex: stratum.index,
        revealedTimer: 0,
        beaconUsed: false,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: bx,
        originY: by,
        hitFlash: 0,
        alive: true,
      });
    }

    // 3b) Riveted Sunken Alloy Salvage Crates (guaranteed Scrap Alloy + Hull Patch + Credits!)
    const extraCrates = this.activeBranch?.crateBonus ?? 0;
    const crateRolls = (rng.next() < 0.72 ? 1 : 0) + (extraCrates > 0 && rng.next() < 0.65 ? 1 : 0);
    for (let cr = 0; cr < crateRolls; cr++) {
      const crX = rng.range(90, WORLD_WIDTH - 90);
      const crY = yTop + rng.range(60, CHUNK_HEIGHT - 60);
      const crHp = (34 + stratum.index * 16) * ascHpMult;
      out.push({
        id: this.nextEntityId++,
        kind: 'salvage_crate',
        x: crX,
        y: crY,
        vx: 0,
        vy: 0,
        radius: 25,
        hp: crHp,
        maxHp: crHp,
        spriteKey: 'prop_salvage_crate',
        rotation: rng.range(-0.25, 0.25),
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: crX,
        originY: crY,
        hitFlash: 0,
        alive: true,
      });
    }

    // 3c) Sonar-Revealed Destructible Cracked Secret Vault Walls!
    if (chunkIdx >= 1 && rng.next() < 0.62) {
      const side = rng.next() < 0.5 ? -1 : 1;
      const wx = side < 0 ? rng.range(62, 108) : rng.range(WORLD_WIDTH - 108, WORLD_WIDTH - 62);
      const wy = yTop + rng.range(85, CHUNK_HEIGHT - 85);
      const whp = (46 + stratum.index * 22) * ascHpMult;
      out.push({
        id: this.nextEntityId++,
        kind: 'cracked_wall',
        x: wx,
        y: wy,
        vx: 0,
        vy: 0,
        radius: 34,
        hp: whp,
        maxHp: whp,
        spriteKey: 'prop_cracked_wall',
        rotation: side < 0 ? 0.14 : -0.14,
        oreId: pickOreForStratum(Math.min(5, stratum.index + 1), rng),
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: wx,
        originY: wy,
        hitFlash: 0,
        alive: true,
      });
    }

    // 3d) Mid-Dive Tactical Sunken Research Relay Pod OR Derelict Fabrication Bench!
    if (chunkIdx >= 1 && chunkIdx % 2 === 1 && rng.next() < 0.82) {
      const isFabBench = chunkIdx >= 3 && (chunkIdx % 4 === 3 || (this.activeBranch?.id === 'derelict_armory' && rng.next() < 0.55));
      const rx = Math.max(105, Math.min(WORLD_WIDTH - 105, channelCenterX + rng.range(-65, 65)));
      const ry = yTop + rng.range(115, CHUNK_HEIGHT - 115);
      out.push({
        id: this.nextEntityId++,
        kind: isFabBench ? 'fab_bench' : 'relay_pod',
        x: rx,
        y: ry,
        vx: 0,
        vy: 0,
        radius: 30,
        hp: 99999,
        maxHp: 99999,
        spriteKey: isFabBench ? 'prop_docking_beacon' : 'prop_relay_pod',
        rotation: 0,
        stratumIndex: stratum.index,
        revealedTimer: 0,
        relayUsed: false,
        fabUsed: false,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: rx,
        originY: ry,
        hitFlash: 0,
        alive: true,
      });
    }

    // 3e) Pressurized Extraction Lock Vault (Hold-the-Zone 7s while drones converge for mega payout!)
    if (chunkIdx >= 2 && chunkIdx % 3 === 2 && rng.next() < 0.72) {
      const lx = Math.max(125, Math.min(WORLD_WIDTH - 125, channelCenterX + rng.range(-55, 55)));
      const ly = yTop + CHUNK_HEIGHT * 0.62;
      out.push({
        id: this.nextEntityId++,
        kind: 'lock_vault',
        x: lx,
        y: ly,
        vx: 0,
        vy: 0,
        radius: 32,
        hp: 99999,
        maxHp: 99999,
        spriteKey: 'prop_salvage_crate',
        rotation: 0,
        stratumIndex: stratum.index,
        revealedTimer: 0,
        lockProgress: 0,
        lockCompleted: false,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: lx,
        originY: ly,
        hitFlash: 0,
        alive: true,
      });
    }

    // 4) Sunken Freighter Bulkhead Wrecks (Stratum 3+)
    if (stratum.index >= 3 && rng.next() < 0.72) {
      const side = rng.next() < 0.5 ? 1 : -1;
      const sx = side < 0 ? rng.range(72, 130) : rng.range(WORLD_WIDTH - 130, WORLD_WIDTH - 72);
      const sy = yTop + rng.range(90, CHUNK_HEIGHT - 90);
      const hp = 140 * ascHpMult;
      out.push({
        id: this.nextEntityId++,
        kind: 'sunken_hull',
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        radius: 42,
        hp,
        maxHp: hp,
        spriteKey: 'prop_sunken_hull',
        rotation: rng.range(-0.35, 0.35),
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: 0,
        originX: sx,
        originY: sy,
        hitFlash: 0,
        alive: true,
      });
    }

    // 5) Hydrothermal Vent Chimneys (Stratum 4+ or occasional deep Stratum 3 / Geothermal Express branch)
    const ventCount =
      (stratum.index >= 4 || (stratum.index === 3 && rng.next() < 0.35) ? 1 : 0) +
      (this.activeBranch?.ventBonus ? (rng.next() < 0.7 ? 1 : 0) : 0);
    for (let v = 0; v < ventCount; v++) {
      const vx = rng.range(95, WORLD_WIDTH - 95);
      const vy = yTop + rng.range(120, CHUNK_HEIGHT - 60);
      out.push({
        id: this.nextEntityId++,
        kind: 'thermal_vent',
        x: vx,
        y: vy,
        vx: 0,
        vy: 0,
        radius: 28,
        hp: 99999,
        maxHp: 99999,
        spriteKey: 'prop_thermal_vent',
        rotation: 0,
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: rng.range(0, 6.0),
        originX: vx,
        originY: vy,
        hitFlash: 0,
        alive: true,
      });
    }

    // 6) 100% Mechanical & Geological Hazards
    const hazMult = (this.activeBranch?.hazardMult ?? 1.0) * this.mineDensityMult;
    const baseMines = stratum.index === 1 ? rng.int(1, 2) : rng.int(2, 2 + Math.floor(stratum.index / 2));
    const mineCount = Math.max(1, Math.min(6, Math.round(baseMines * hazMult)));
    for (let i = 0; i < mineCount; i++) {
      const mx = rng.range(85, WORLD_WIDTH - 85);
      const my = yTop + rng.range(55, CHUNK_HEIGHT - 55);
      const mhp = (26 + stratum.index * 14) * ascHpMult;
      out.push({
        id: this.nextEntityId++,
        kind: 'naval_mine',
        x: mx,
        y: my,
        vx: 0,
        vy: 0,
        radius: 23,
        hp: mhp,
        maxHp: mhp,
        spriteKey: 'hazard_naval_mine',
        rotation: rng.range(0, 6.28),
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: rng.range(0, 6.28),
        originX: mx,
        originY: my,
        hitFlash: 0,
        alive: true,
      });
    }

    // Autonomous Sunken Defense Turrets (Stratum 2+)
    const turretRolls =
      stratum.index >= 2
        ? Math.round((rng.next() < 0.78 * (this.activeBranch?.hazardMult ?? 1) ? 1 : 0) * this.turretDensityMult)
        : 0;
    for (let tr = 0; tr < Math.min(3, turretRolls); tr++) {
      const side = (tr + (rng.next() < 0.5 ? 0 : 1)) % 2 === 0 ? -1 : 1;
      const tx = side < 0 ? rng.range(64, 118) : rng.range(WORLD_WIDTH - 118, WORLD_WIDTH - 64);
      const ty = yTop + rng.range(80, CHUNK_HEIGHT - 80);
      const thp = (48 + stratum.index * 26) * ascHpMult;
      out.push({
        id: this.nextEntityId++,
        kind: 'defense_turret',
        x: tx,
        y: ty,
        vx: 0,
        vy: 0,
        radius: 25,
        hp: thp,
        maxHp: thp,
        spriteKey: 'hazard_defense_turret',
        rotation: 0,
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: rng.range(1.2, 2.4),
        phaseTimer: 0,
        originX: tx,
        originY: ty,
        hitFlash: 0,
        alive: true,
      });
    }

    // Rogue Derelict Mining Drones (early patrol from chunk 1 onward!)
    if ((chunkIdx >= 1 && rng.next() < 0.62) || (stratum.index >= 2 && rng.next() < 0.78)) {
      const dx = rng.range(115, WORLD_WIDTH - 115);
      const dy = yTop + rng.range(70, CHUNK_HEIGHT - 70);
      const dhp = (42 + stratum.index * 24) * ascHpMult;
      out.push({
        id: this.nextEntityId++,
        kind: 'drill_drone',
        x: dx,
        y: dy,
        vx: rng.range(-48, 48),
        vy: 0,
        radius: 22,
        hp: dhp,
        maxHp: dhp,
        spriteKey: 'hazard_drill_drone',
        rotation: 0,
        stratumIndex: stratum.index,
        revealedTimer: 0,
        fireCooldown: 0,
        phaseTimer: rng.range(0, 6.28),
        originX: dx,
        originY: dy,
        hitFlash: 0,
        alive: true,
      });
    }

    // 7) Stratum Mechanical Boss Encounters at landmark trench depths!
    const bossDepthsM = [285, 760, 1440, 2400, 3150];
    const yStartM = yTop / PIXELS_PER_METER;
    const yEndM = (yTop + CHUNK_HEIGHT) / PIXELS_PER_METER;

    for (let bIdx = 0; bIdx < bossDepthsM.length; bIdx++) {
      const targetM = bossDepthsM[bIdx];
      if (!this.spawnedBossIndices.has(bIdx) && targetM >= yStartM && targetM < yEndM) {
        this.spawnedBossIndices.add(bIdx);
        const sDef = STRATA[bIdx];
        const bhp = Math.round(sDef.bossHp * ascHpMult);
        const bossEnt: WorldEntity = {
          id: this.nextEntityId++,
          kind: 'boss',
          x: WORLD_WIDTH * 0.5,
          y: targetM * PIXELS_PER_METER,
          vx: 46,
          vy: 0,
          radius: 54,
          hp: bhp,
          maxHp: bhp,
          spriteKey: sDef.bossSprite,
          rotation: 0,
          stratumIndex: sDef.index,
          revealedTimer: 0,
          fireCooldown: 1.8,
          phaseTimer: 0,
          originX: WORLD_WIDTH * 0.5,
          originY: targetM * PIXELS_PER_METER,
          bossName: sDef.bossName,
          bossCode: sDef.bossCode,
          hitFlash: 0,
          alive: true,
        };
        out.push(bossEnt);
        this.spawnBossHardpoints(bossEnt, out);
      }
    }

    // Endless Hadal repeatable Dredger Bosses every 900m beyond 3500m
    if (this.mode === 'endless' && yStartM >= 3500) {
      const endlessTier = Math.floor((yStartM - 3500) / 900);
      const bossKey = 100 + endlessTier;
      if (!this.spawnedBossIndices.has(bossKey)) {
        this.spawnedBossIndices.add(bossKey);
        const sDef = STRATA[4];
        const bhp = Math.round(sDef.bossHp * (1.35 + endlessTier * 0.4) * ascHpMult);
        const bossEnt: WorldEntity = {
          id: this.nextEntityId++,
          kind: 'boss',
          x: WORLD_WIDTH * 0.5,
          y: yTop + CHUNK_HEIGHT * 0.5,
          vx: 58,
          vy: 0,
          radius: 56,
          hp: bhp,
          maxHp: bhp,
          spriteKey: sDef.bossSprite,
          rotation: 0,
          stratumIndex: 5,
          revealedTimer: 0,
          fireCooldown: 1.4,
          phaseTimer: 0,
          originX: WORLD_WIDTH * 0.5,
          originY: yTop + CHUNK_HEIGHT * 0.5,
          bossName: `HD-X Abyssal Dredger MK-${endlessTier + 2}`,
          bossCode: 'ENDLESS DREDGER',
          hitFlash: 0,
          alive: true,
        };
        out.push(bossEnt);
        this.spawnBossHardpoints(bossEnt, out);
      }
    }
  }
}
