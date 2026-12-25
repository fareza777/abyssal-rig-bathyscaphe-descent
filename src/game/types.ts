export type ThemeMode = 'light' | 'dark';

export type ModuleCategory =
  | 'drills'
  | 'hulls'
  | 'thrusters'
  | 'optics'
  | 'weapons'
  | 'drones'
  | 'relics';

export type SynergyTag =
  | 'Hydro-Pressure'
  | 'Sonic-Pulse'
  | 'Thermal-Vent'
  | 'Heavy-Drill'
  | 'Ballast-Drift'
  | 'Voltaic-Arc'
  | 'Salvage-Magnet';

export type ModuleRarity = 'common' | 'uncommon' | 'rare' | 'prototype';

export interface ModuleStats {
  drillPower?: number;        // +% drill excavation speed
  drillRadius?: number;       // +px drill bore radius
  maxHull?: number;           // +flat hull integrity
  pressureRating?: number;    // +meters safe crush depth
  maxOxygen?: number;         // +seconds oxygen supply
  maxBattery?: number;        // +battery capacity
  thrustPower?: number;       // +% thruster acceleration
  cargoWeightMitigation?: number; // % reduction in cargo weight drag
  ballastPower?: number;      // +% emergency ascent boost
  sonarRadius?: number;       // +px sonar ping reach
  sonarCooldownMult?: number; // multiplier (<1 = faster)
  headlampRange?: number;     // +px headlamp illumination distance
  headlampSpread?: number;    // +radians cone half-angle
  weaponDamage?: number;      // +flat harpoon/torpedo damage
  weaponCooldownMult?: number;// multiplier (<1 = faster fire)
  voltaicChains?: number;     // +chain lightning arcs on mechanical targets
  magnetRadius?: number;      // +px ore magnet pull radius
  cargoCapacity?: number;     // +flat kg cargo bay capacity
  droneCount?: number;        // +autonomous helper drones
  oreValueMult?: number;      // +% mineral value multiplier
  thermalResist?: number;     // % thermal vent damage reduction & energy harvest
  hullRepairRate?: number;    // hull HP/sec trickle repair
}

export interface ModuleDef {
  id: string;
  name: string;
  category: ModuleCategory;
  rarity: ModuleRarity;
  tags: [SynergyTag, SynergyTag];
  cost: number;
  minStratum: number; // 1..5
  atlasIndex: number; // 0-based index in category atlas
  description: string;
  stats: ModuleStats;
}

export type OreId =
  | 'quartz'
  | 'pyrite'
  | 'cobalt'
  | 'manganese'
  | 'cinnabar'
  | 'titanium'
  | 'osmium';

export interface OreDef {
  id: OreId;
  name: string;
  formula: string;
  stratum: number;
  value: number;
  weightKg: number;
  hardness: number;
  colorHex: string;
  colorRgb: [number, number, number];
  spriteKey: string;
  chunkSprite: string;
  notes: string;
}

export interface StratumDef {
  index: number; // 1..5
  id: string;
  name: string;
  minDepthM: number;
  maxDepthM: number;
  ambientLight: number;
  waterTopHex: string;
  waterBotHex: string;
  fogRgb: [number, number, number];
  backdropUrl: string;
  rockSprite: string;
  bossId: string;
  bossName: string;
  bossCode: string;
  bossSprite: string;
  bossHp: number;
  description: string;
}

export type HullId =
  | 'hull_scout'
  | 'hull_borer'
  | 'hull_titan'
  | 'hull_surveyor'
  | 'hull_harvester';

export interface HullDef {
  id: HullId;
  code: string;
  name: string;
  tagline: string;
  description: string;
  unlockCost: number;
  spriteKey: string;
  baseHull: number;
  baseOxygen: number;
  baseBattery: number;
  basePressureDepth: number;
  baseThrust: number;
  baseDrillPower: number;
  baseCargoKg: number;
  baseSonarRadius: number;
  baseWeaponDamage: number;
  starterTag: SynergyTag;
}

export type DiveMode = 'expedition' | 'daily' | 'endless' | 'gauntlet' | 'trial';

export type SeaStateMode = 'auto' | 'morning' | 'noon' | 'golden' | 'night';

export type HullLiveryId =
  | 'survey_yellow'
  | 'coastguard_orange'
  | 'arctic_white'
  | 'titanium_matte'
  | 'vintage_brass';

export interface GameSettings {
  theme: ThemeMode;
  sfxEnabled: boolean;
  ambientEnabled: boolean;
  hapticsEnabled: boolean;
  controlStyle: 'joystick' | 'follow';
  fpsMode?: '60' | '30';
  autoFire?: boolean;
  leftHanded?: boolean;
  seaState?: SeaStateMode;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCredits: number;
  target: number;
  statKey: keyof PlayerStats;
}

export interface PlayerStats {
  totalDives: number;
  successfulExtractions: number;
  maxDepthM: number;
  totalOreMined: number;
  totalCreditsEarned: number;
  bossesDefeated: number;
  minesCleared: number;
  turretsDisabled: number;
  beaconsDocked: number;
  modulesInstalledTotal: number;
  ascensionUnlocked: number;
  dailyBestScore: number;
  endlessBestDepthM: number;
  vaultsBreached: number;
  relaysActivated: number;
  gauntletBestWave: number;
  branchesTaken?: number;
  locksCracked?: number;
  apexFusionsForged?: number;
}

export interface DiveContract {
  id: string;
  kind: 'mine_ores' | 'reach_depth' | 'clear_hazards' | 'break_crates' | 'dock_beacons' | 'defeat_boss';
  title: string;
  target: number;
  progress: number;
  rewardCredits: number;
  rewardScrap: number;
  claimed: boolean;
}

export interface SaveDataV1 {
  version: 1;
  credits: number;
  scrapAlloy: number;
  selectedHull: HullId;
  unlockedHulls: HullId[];
  winchCheckpointDepthM: number; // permanent winch depth checkpoints (0, 300, 800, 1500, 2500)
  selectedAscension: number; // 1..15
  discoveredModules: string[];
  discoveredOres: OreId[];
  defeatedBosses: string[];
  claimedAchievements: string[];
  dailyRewardDay: number; // 0..6
  lastDailyClaimDate: string | null; // YYYY-MM-DD
  dailySeedPlayedDate: string | null;
  lastSavedTimestamp: number;
  onboardingComplete: boolean;
  introSeen?: boolean;
  removeAdsOwned: boolean;
  contracts: DiveContract[];
  contractsCompletedCount: number;
  hullMastery: Partial<Record<HullId, number>>; // 0..5 mastery stars per hull
  selectedLivery: HullLiveryId;
  campaignClaimedActs: number[];
  starterLoadout: string[]; // 1-2 pinned permanent starter modules from discovered Tech Log!
  techTreeUnlocked: string[]; // 18-node Barge Engineering Tech Tree
  discoveredApexFusions: string[]; // 14 Tier-4 Apex Prototype Fusions
  completedTrials: string[]; // 12 Handcrafted Engineering Trials
  hullRecords: Partial<Record<HullId, { maxDepthM: number; bossesDefeated: number; extractions: number }>>;
  expeditionChain: {
    chainIndex: number;
    stage: number; // 1..3
    progress: number;
  };
  settings: GameSettings;
  stats: PlayerStats;
  permanentUpgrades: {
    hullReinforcement: number;   // 0..10
    oxygenTanks: number;         // 0..10
    drillTorque: number;         // 0..10
    batteryCells: number;        // 0..10
    winchMotors: number;         // 0..10
    cargoCompressors: number;    // 0..10
  };
}

export interface CargoChunkItem {
  id: number;
  oreId: OreId;
  xNorm: number; // 0..1 visual slot in hopper
  yNorm: number; // 0..1 visual stack height
  rotDeg: number;
}

export interface HudTelemetry {
  depthM: number;
  stratumIndex: number;
  stratumName: string;
  hull: number;
  maxHull: number;
  pressureBar: number;
  pressureRatio: number; // >1 means crush zone!
  oxygen: number;
  maxOxygen: number;
  battery: number;
  maxBattery: number;
  cargoKg: number;
  maxCargoKg: number;
  cargoValue: number;
  runCredits: number;
  sonarCooldownRatio: number; // 0 ready .. 1 cooling
  weaponCooldownRatio: number;
  ballastCooldownRatio: number;
  activeSynergies: Array<{ tag: SynergyTag; count: number; tier: number }>;
  installedModules: string[];
  cargoChunks: CargoChunkItem[];
  bossActive: null | {
    name: string;
    code: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2;
    vulnerable: boolean;
    hardpointsAlive: number;
  };
  nearBeacon: boolean;
  nearRelay: boolean;
  nearFabBench: boolean;
  nearSurface: boolean;
  beaconArrowDir: number | null;
  stratumBanner: { index: number; name: string; depthLabel: string } | null;
  bossIntroCard: { name: string; code: string; stratumIndex: number } | null;
  activeBranchName: string | null;
  activeTrialName: string | null;
  lockVaultProgress: number | null; // 0..1 when holding inside Pressurized Extraction Lock!
  activeApexIds: string[];
  subTiltNorm: number; // -1..1 for Pressurized Cargo Hopper liquid slosh physics
  recoilPulse: number; // 0..1 for analog dial tremor feedback
  miningCombo: number;
  shieldActive: boolean;
  inThermalPlume: boolean;
  crushOverclock: boolean;
  capsuleAvailable: boolean;
  capsulesLeft: number;
  weaponsDisabled: boolean;
  stratumMechanic: string;
  drillHeatRatio: number;
  hoisting: boolean;
  gauntletWave: { current: number; total: number } | null;
  warningText: string | null;
  emergencySealUsed: boolean;
  fps: number;
}

export interface RunSummary {
  extracted: boolean;
  reason: string;
  mode: DiveMode;
  ascension: number;
  maxDepthM: number;
  oresMined: number;
  creditsBanked: number;
  scrapGained: number;
  bossesDestroyed: number;
  modulesUsed: number;
  installedModuleIds?: string[];
  apexFusedIds?: string[];
  trialId?: string;
  trialPassed?: boolean;
  trialBonusCredits?: number;
  trialBonusAlloy?: number;
  seedCode?: string;
  durationSec: number;
  dailyScore?: number;
}
