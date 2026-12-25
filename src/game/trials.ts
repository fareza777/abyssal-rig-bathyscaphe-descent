import type { HullId, ModuleStats, SaveDataV1 } from './types';

// ============================================================
// 1) ABYSSAL FORK JUNCTIONS (Branching Trench Routes per Stratum)
// ============================================================
export type TrenchBranchId = 'crystal_fissure' | 'derelict_armory' | 'thermal_express' | 'quiet_shelf';

export interface TrenchBranchDef {
  id: TrenchBranchId;
  name: string;
  tag: string;
  accentHex: string;
  upside: string;
  risk: string;
  oreMult: number;
  valueMult: number;
  crateBonus: number;
  hazardMult: number;
  o2DrainMult: number;
  thrustMult: number;
  alloyBonus: number;
  ventBonus: number;
}

export const TRENCH_BRANCHES: TrenchBranchDef[] = [
  {
    id: 'crystal_fissure',
    name: 'Crystal Fissure Rift',
    tag: 'HIGH YIELD',
    accentHex: '#3FE8EC',
    upside: '+65% Geodes · +25% Ore CR',
    risk: 'Narrow walls · Faster rockslides',
    oreMult: 1.65,
    valueMult: 1.25,
    crateBonus: 0,
    hazardMult: 1.15,
    o2DrainMult: 1.0,
    thrustMult: 1.0,
    alloyBonus: 0,
    ventBonus: 0,
  },
  {
    id: 'derelict_armory',
    name: 'Derelict Armory Vault',
    tag: 'SALVAGE & TECH',
    accentHex: '#F5BB0A',
    upside: '+2 Crates/Benches · +6 Alloy/chunk',
    risk: 'Denser Mines & Defense Turrets',
    oreMult: 0.9,
    valueMult: 1.1,
    crateBonus: 2,
    hazardMult: 1.5,
    o2DrainMult: 1.0,
    thrustMult: 1.0,
    alloyBonus: 6,
    ventBonus: 0,
  },
  {
    id: 'thermal_express',
    name: 'Geothermal Express Rift',
    tag: 'SPEED & ALLOY',
    accentHex: '#FF7B24',
    upside: '+30% Thrust · +40% Alloy Drops',
    risk: 'Extra Thermal Plumes & Drones',
    oreMult: 1.1,
    valueMult: 1.15,
    crateBonus: 1,
    hazardMult: 1.3,
    o2DrainMult: 1.08,
    thrustMult: 1.3,
    alloyBonus: 8,
    ventBonus: 2,
  },
  {
    id: 'quiet_shelf',
    name: 'Pressurized Survey Shelf',
    tag: 'RECOVERY ROUTE',
    accentHex: '#38E396',
    upside: '-28% O2 Drain · Lower Hazards',
    risk: 'Standard mineral payout',
    oreMult: 1.0,
    valueMult: 1.0,
    crateBonus: 1,
    hazardMult: 0.72,
    o2DrainMult: 0.72,
    thrustMult: 1.08,
    alloyBonus: 2,
    ventBonus: 0,
  },
];

export const TRENCH_BRANCH_MAP: Record<TrenchBranchId, TrenchBranchDef> = Object.fromEntries(
  TRENCH_BRANCHES.map((b) => [b.id, b])
) as Record<TrenchBranchId, TrenchBranchDef>;

// ============================================================
// 2) OVERLOADED PROTOTYPE RELICS (High-Risk / High-Reward Mid-Dive)
// ============================================================
export interface OverloadedRelicDef {
  id: string;
  name: string;
  upside: string;
  tradeoff: string;
  accentHex: string;
  stats: ModuleStats;
  o2DrainMult?: number;
  hullMult?: number;
  cargoGravityMult?: number;
  headlampMult?: number;
}

export const OVERLOADED_RELICS: OverloadedRelicDef[] = [
  {
    id: 'ov_turbine',
    name: 'Over-Pressurized Turbine',
    upside: '+42% Thrust & +45% Drill Power',
    tradeoff: '+22% Oxygen Consumption',
    accentHex: '#FF9828',
    stats: { thrustPower: 42, drillPower: 45 },
    o2DrainMult: 1.22,
  },
  {
    id: 'ov_stripped_frame',
    name: 'Stripped Bulkhead Core',
    upside: '+55% Weapon DMG & -20% Fire CD',
    tradeoff: '-22% Max Hull Integrity',
    accentHex: '#FF5A36',
    stats: { weaponDamage: 32, weaponCooldownMult: 0.8 },
    hullMult: 0.78,
  },
  {
    id: 'ov_capacitor',
    name: 'Unshielded Arc Bank',
    upside: '+2 Voltaic Chains & +20 Weapon DMG',
    tradeoff: '+25% Faster O2 Drain',
    accentHex: '#52E8FF',
    stats: { voltaicChains: 2, weaponDamage: 20 },
    o2DrainMult: 1.25,
  },
  {
    id: 'ov_dense_press',
    name: 'Hyper-Dense Ore Press',
    upside: '+45% Ore CR & +55kg Cargo Bay',
    tradeoff: '+28% Heavier Cargo Gravity',
    accentHex: '#F5BB0A',
    stats: { oreValueMult: 45, cargoCapacity: 55 },
    cargoGravityMult: 1.28,
  },
  {
    id: 'ov_sonar_overdrive',
    name: 'Overdriven Piezo Array',
    upside: '-40% Sonar CD & +130px Reach',
    tradeoff: '-28% Headlamp Beam Range',
    accentHex: '#2CEAE0',
    stats: { sonarCooldownMult: 0.6, sonarRadius: 130 },
    headlampMult: 0.72,
  },
  {
    id: 'ov_drill_manifold',
    name: 'Superheated Drill Manifold',
    upside: '+75% Drill Power & +16 Bore Radius',
    tradeoff: '-18% Max Hull Integrity',
    accentHex: '#FFA832',
    stats: { drillPower: 75, drillRadius: 16 },
    hullMult: 0.82,
  },
];

export const OVERLOADED_RELIC_MAP: Record<string, OverloadedRelicDef> = Object.fromEntries(
  OVERLOADED_RELICS.map((r) => [r.id, r])
);

// ============================================================
// 3) 12 HANDCRAFTED ENGINEERING TRIALS (Special Rule-Twist Dives)
// ============================================================
export interface EngineeringTrialDef {
  id: string;
  code: string;
  name: string;
  difficulty: 'STANDARD' | 'HARD' | 'EXTREME';
  startDepthM: number;
  ruleSummary: string;
  goalSummary: string;
  rewardCredits: number;
  rewardAlloy: number;
  modifiers: {
    blackoutHeadlamp?: boolean;
    sonarCooldownMult?: number;
    sonarRadiusMult?: number;
    hullMult?: number;
    damageMult?: number;
    drillMult?: number;
    weaponsDisabled?: boolean;
    maxOxygenOverride?: number;
    o2DrainMult?: number;
    thrustMult?: number;
    mineDensityMult?: number;
    turretDensityMult?: number;
    crushCapOverrideM?: number;
    crushBonusMult?: number;
    ascensionOverride?: number;
  };
  checkGoal: (run: {
    extracted: boolean;
    maxDepthM: number;
    oresMined: number;
    bossesDestroyed: number;
    minesCleared: number;
    turretsDisabled: number;
    durationSec: number;
    apexFusedCount: number;
    cargoKgExtracted: number;
  }) => boolean;
}

export const ENGINEERING_TRIALS: EngineeringTrialDef[] = [
  {
    id: 'trial_blackout',
    code: 'TR-01',
    name: 'Blackout Sonar Run',
    difficulty: 'STANDARD',
    startDepthM: 0,
    ruleSummary: 'Headlamps offline · Sonar 2× faster & +60% wider',
    goalSummary: 'Reach 340m and extract safely',
    rewardCredits: 420,
    rewardAlloy: 20,
    modifiers: { blackoutHeadlamp: true, sonarCooldownMult: 0.5, sonarRadiusMult: 1.6 },
    checkGoal: (r) => r.extracted && r.maxDepthM >= 340,
  },
  {
    id: 'trial_glass_rig',
    code: 'TR-02',
    name: 'Glass Prototype Rig',
    difficulty: 'HARD',
    startDepthM: 0,
    ruleSummary: '28% Max Hull · +210% Weapon & Drill Power',
    goalSummary: 'Neutralize 1 Stratum Boss & extract',
    rewardCredits: 580,
    rewardAlloy: 26,
    modifiers: { hullMult: 0.28, damageMult: 3.1, drillMult: 2.4 },
    checkGoal: (r) => r.extracted && r.bossesDestroyed >= 1,
  },
  {
    id: 'trial_heavy_haul',
    code: 'TR-03',
    name: 'Titan Freight Quota',
    difficulty: 'STANDARD',
    startDepthM: 0,
    ruleSummary: 'Heavy ballast survey run',
    goalSummary: 'Mine 16+ Mineral Geodes & extract safely',
    rewardCredits: 480,
    rewardAlloy: 22,
    modifiers: { thrustMult: 1.05 },
    checkGoal: (r) => r.extracted && r.oresMined >= 16,
  },
  {
    id: 'trial_pure_excavator',
    code: 'TR-04',
    name: 'Zero-Ordnance Excavator',
    difficulty: 'HARD',
    startDepthM: 0,
    ruleSummary: 'Harpoons disabled · +65% Drill Power · Rely on Purge Shield',
    goalSummary: 'Reach 450m and extract safely',
    rewardCredits: 640,
    rewardAlloy: 28,
    modifiers: { weaponsDisabled: true, drillMult: 1.65 },
    checkGoal: (r) => r.extracted && r.maxDepthM >= 450,
  },
  {
    id: 'trial_oxygen_blitz',
    code: 'TR-05',
    name: 'Compressed-Air Sprint',
    difficulty: 'HARD',
    startDepthM: 0,
    ruleSummary: '68s Max Oxygen · +45% Thruster Acceleration',
    goalSummary: 'Descend past 550m before air expires',
    rewardCredits: 620,
    rewardAlloy: 28,
    modifiers: { maxOxygenOverride: 68, thrustMult: 1.45, drillMult: 1.35 },
    checkGoal: (r) => r.maxDepthM >= 550,
  },
  {
    id: 'trial_minefield',
    code: 'TR-06',
    name: 'Mine-Sweeper Corridor',
    difficulty: 'STANDARD',
    startDepthM: 0,
    ruleSummary: '2.2× Naval Mines density · +35% Harpoon DMG',
    goalSummary: 'Clear 8 Moored Mines in one dive',
    rewardCredits: 520,
    rewardAlloy: 24,
    modifiers: { mineDensityMult: 2.2, damageMult: 1.35 },
    checkGoal: (r) => r.minesCleared >= 8,
  },
  {
    id: 'trial_crush_overclock',
    code: 'TR-07',
    name: 'Hyperbaric Overclock',
    difficulty: 'HARD',
    startDepthM: 0,
    ruleSummary: 'Crush limit capped at 175m · Overclock pays +85% CR',
    goalSummary: 'Mine 10 Geodes & reach 280m safely',
    rewardCredits: 700,
    rewardAlloy: 32,
    modifiers: { crushCapOverrideM: 175, crushBonusMult: 1.85 },
    checkGoal: (r) => r.extracted && r.maxDepthM >= 280 && r.oresMined >= 10,
  },
  {
    id: 'trial_freighter_siege',
    code: 'TR-08',
    name: 'Freighter Bulkhead Siege',
    difficulty: 'HARD',
    startDepthM: 800,
    ruleSummary: 'Drop straight into 800m Graveyard · 2× Defense Turrets',
    goalSummary: 'Disable 5 Defense Turrets in one dive',
    rewardCredits: 780,
    rewardAlloy: 36,
    modifiers: { turretDensityMult: 2.0, damageMult: 1.35 },
    checkGoal: (r) => r.turretsDisabled >= 5,
  },
  {
    id: 'trial_speed_scout',
    code: 'TR-09',
    name: 'Micro-Scout Time Trial',
    difficulty: 'HARD',
    startDepthM: 0,
    ruleSummary: '+40% Thrusters · Rapid Survey Clock',
    goalSummary: 'Reach 420m & extract in under 95 seconds',
    rewardCredits: 740,
    rewardAlloy: 34,
    modifiers: { thrustMult: 1.4, drillMult: 1.3 },
    checkGoal: (r) => r.extracted && r.maxDepthM >= 420 && r.durationSec <= 95,
  },
  {
    id: 'trial_thermal_audit',
    code: 'TR-10',
    name: 'Geothermal Core Audit',
    difficulty: 'EXTREME',
    startDepthM: 1500,
    ruleSummary: 'Launch at 1500m Thermal Chasm · +35% Drill & DMG',
    goalSummary: 'Reach 2050m and extract safely',
    rewardCredits: 980,
    rewardAlloy: 46,
    modifiers: { drillMult: 1.35, damageMult: 1.35 },
    checkGoal: (r) => r.extracted && r.maxDepthM >= 2050,
  },
  {
    id: 'trial_apex_lab',
    code: 'TR-11',
    name: 'Prototype Synthesis Test',
    difficulty: 'EXTREME',
    startDepthM: 0,
    ruleSummary: 'Engineered for synergy stacking & Beacon fusion',
    goalSummary: 'Forge 1 Apex Prototype Fusion in-dive',
    rewardCredits: 920,
    rewardAlloy: 44,
    modifiers: { drillMult: 1.25, thrustMult: 1.15 },
    checkGoal: (r) => r.apexFusedCount >= 1,
  },
  {
    id: 'trial_hadal_protocol',
    code: 'TR-12',
    name: 'Hadal Zero-Margin Protocol',
    difficulty: 'EXTREME',
    startDepthM: 2500,
    ruleSummary: '2500m Hadal Drop · Ascension 5 Pressure & Boss',
    goalSummary: 'Neutralize the Hadal Colossus Rig',
    rewardCredits: 1650,
    rewardAlloy: 75,
    modifiers: { ascensionOverride: 5, damageMult: 1.3, drillMult: 1.3 },
    checkGoal: (r) => r.bossesDestroyed >= 1 && r.maxDepthM >= 2900,
  },
];

export const TRIAL_MAP: Record<string, EngineeringTrialDef> = Object.fromEntries(
  ENGINEERING_TRIALS.map((t) => [t.id, t])
);

// ============================================================
// 4) MULTI-DIVE CHAINED EXPEDITION CONTRACTS (3-Stage Escalation)
// ============================================================
export interface ExpeditionChainStage {
  stage: number; // 1..3
  kind: 'vaults_or_locks' | 'ores_mined' | 'bosses_or_trials' | 'branches_taken' | 'depth_total';
  title: string;
  target: number;
  rewardCredits: number;
  rewardAlloy: number;
}

export function getExpeditionChainStage(chainIndex: number, stage: number): ExpeditionChainStage {
  const tier = Math.max(0, chainIndex);
  const mult = 1 + tier * 0.35;
  if (stage === 1) {
    const target = 2 + tier;
    return {
      stage: 1,
      kind: 'branches_taken',
      title: `Navigate ${target} Abyssal Trench Fork${target > 1 ? 's' : ''}`,
      target,
      rewardCredits: Math.round(280 * mult),
      rewardAlloy: Math.round(14 * mult),
    };
  }
  if (stage === 2) {
    const target = 18 + tier * 8;
    return {
      stage: 2,
      kind: 'ores_mined',
      title: `Excavate ${target} Mineral Geodes Across Dives`,
      target,
      rewardCredits: Math.round(420 * mult),
      rewardAlloy: Math.round(22 * mult),
    };
  }
  const target = 2 + Math.floor(tier / 2);
  return {
    stage: 3,
    kind: 'bosses_or_trials',
    title: `Clear ${target} Stratum Bosses or Trials`,
    target,
    rewardCredits: Math.round(740 * mult),
    rewardAlloy: Math.round(38 * mult),
  };
}

// ============================================================
// 5) PER-HULL MASTERY MILESTONES (Incentivizes Mastering All 5 Hulls!)
// ============================================================
export interface HullRecord {
  maxDepthM: number;
  bossesDefeated: number;
  extractions: number;
}

export function computeHullMilestoneTier(rec?: HullRecord): {
  tier: number; // 0..4
  bonusPct: number; // +5% per tier to all core hull stats!
  nextGoalText: string;
} {
  const d = rec?.maxDepthM ?? 0;
  const b = rec?.bossesDefeated ?? 0;
  const ex = rec?.extractions ?? 0;
  let tier = 0;
  if (d >= 300) tier += 1;
  if (ex >= 3) tier += 1;
  if (d >= 1200) tier += 1;
  if (b >= 2) tier += 1;

  let nextGoalText = 'ALL HULL MILESTONES COMPLETE (+20% BONUS)';
  if (d < 300) nextGoalText = `Reach 300m with this hull (${Math.round(d)}/300m)`;
  else if (ex < 3) nextGoalText = `Complete 3 clean extractions (${ex}/3)`;
  else if (d < 1200) nextGoalText = `Reach 1200m with this hull (${Math.round(d)}/1200m)`;
  else if (b < 2) nextGoalText = `Defeat 2 Bosses with this hull (${b}/2)`;

  return { tier, bonusPct: tier * 5, nextGoalText };
}

export function getHullRecord(save: SaveDataV1, hullId: HullId): HullRecord {
  return save.hullRecords?.[hullId] ?? { maxDepthM: 0, bossesDefeated: 0, extractions: 0 };
}
