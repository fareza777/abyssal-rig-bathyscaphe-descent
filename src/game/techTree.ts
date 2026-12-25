export type TechBranchId = 'excavation' | 'pressure' | 'ordnance';

export interface TechNodeDef {
  id: string;
  branch: TechBranchId;
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  shortEffect: string;
  description: string;
  requires?: string;
  minBossesDefeated?: number;
  costCredits: number;
  costAlloy: number;
  isCapstone?: boolean;
}

export interface TechTreeBonuses {
  drillPowerPct: number;
  magnetRadiusAdd: number;
  oreValuePct: number;
  cargoKgAdd: number;
  weightMitPct: number;
  freeFirstReroll: boolean;
  resonanceSplash: boolean;
  maxCapsules: number;
  maxHullAdd: number;
  pressureRatingAdd: number;
  maxOxygenAdd: number;
  headlampRangeAdd: number;
  sonarRadiusAdd: number;
  thermalResistPct: number;
  batteryRegenMult: number;
  purgeMagnetSweep: boolean;
  autoBulkheadSeal: boolean;
  weaponDamageAdd: number;
  weaponCooldownMult: number;
  voltaicChainsAdd: number;
  bossCritBonus: number;
  bonusDrones: number;
  sonarShockMult: number;
  droneRateMult: number;
}

export const TECH_BRANCH_META: Record<
  TechBranchId,
  { label: string; shortLabel: string; color: string; summary: string }
> = {
  excavation: {
    label: 'Excavation & Salvage',
    shortLabel: 'EXCAVATE',
    color: '#F5BB0A',
    summary: 'Drill torque, ore compaction, beacon fabrication & twin salvage buoys.',
  },
  pressure: {
    label: 'Pressure & Optics',
    shortLabel: 'PRESSURE',
    color: '#19C5D6',
    summary: 'Deep crush ribs, cryo-O2 cylinders, purge ore sweep & auto-seal bulkhead.',
  },
  ordnance: {
    label: 'Ordnance & Automation',
    shortLabel: 'ORDNANCE',
    color: '#FF8C36',
    summary: 'High-voltage harpoons, hardpoint crit chips & dual autonomous escort drones.',
  },
};

/**
 * 18-Node Barge Engineering Tech Tree (3 Branches x 6 Tiers).
 * Gives Credits, Scrap Alloy & Boss clears long-term gameplay-changing meta progression.
 */
export const TECH_TREE_NODES: TechNodeDef[] = [
  // BRANCH 1: EXCAVATION & SALVAGE
  {
    id: 'exc_1',
    branch: 'excavation',
    tier: 1,
    name: 'Carbide Tip Geometry',
    shortEffect: '+14% Drill Power',
    description: 'Diamond-fluted rotary bits slice reef quartz and basalt formations 14% faster.',
    costCredits: 180,
    costAlloy: 8,
  },
  {
    id: 'exc_2',
    branch: 'excavation',
    tier: 2,
    name: 'Dual-Stage Intake Scoop',
    shortEffect: '+32px Magnet · +10% Ore CR',
    description: 'Widens the electromagnetic ore intake funnel and refines mineral sorting yield.',
    requires: 'exc_1',
    costCredits: 320,
    costAlloy: 14,
  },
  {
    id: 'exc_3',
    branch: 'excavation',
    tier: 3,
    name: 'Hydraulic Cargo Press',
    shortEffect: '+24kg Bay · -12% Weight Drag',
    description: 'Compresses loose crystal chunks inside the hopper to curb deep-trench cargo drag.',
    requires: 'exc_2',
    costCredits: 520,
    costAlloy: 22,
  },
  {
    id: 'exc_4',
    branch: 'excavation',
    tier: 4,
    name: 'Beacon Auto-Fabricator',
    shortEffect: '1st Beacon Reroll FREE',
    description: 'Overrides docking beacon catalog locks so your first module draft reroll each dive costs 0 CR.',
    requires: 'exc_3',
    costCredits: 780,
    costAlloy: 32,
  },
  {
    id: 'exc_5',
    branch: 'excavation',
    tier: 5,
    name: 'Resonance Chain-Shatter',
    shortEffect: 'Drill Burst Splashes 115px',
    description: 'Every full Drill Resonance Shatter sends a kinetic fracture pulse into surrounding geodes and rocks.',
    requires: 'exc_4',
    costCredits: 1120,
    costAlloy: 46,
  },
  {
    id: 'exc_6',
    branch: 'excavation',
    tier: 6,
    name: 'Twin Salvage Buoy Rack',
    shortEffect: 'CAPSTONE · 2× Salvage Capsules',
    description: 'Mounts a secondary pressurized recovery rack allowing two mid-dive cargo buoy launches per expedition.',
    requires: 'exc_5',
    minBossesDefeated: 2,
    costCredits: 1650,
    costAlloy: 68,
    isCapstone: true,
  },

  // BRANCH 2: PRESSURE & OPTICS
  {
    id: 'pre_1',
    branch: 'pressure',
    tier: 1,
    name: 'Forged Titanium Ribs',
    shortEffect: '+32 Hull · +180m Crush',
    description: 'Internal ribbed frame braces against deep hydrostatic squeeze across lower strata.',
    costCredits: 180,
    costAlloy: 8,
  },
  {
    id: 'pre_2',
    branch: 'pressure',
    tier: 2,
    name: 'Cryo-Compressed O2',
    shortEffect: '+32s Max Oxygen',
    description: 'High-pressure reserve cylinders extend safe descent endurance for deeper branching routes.',
    requires: 'pre_1',
    costCredits: 320,
    costAlloy: 14,
  },
  {
    id: 'pre_3',
    branch: 'pressure',
    tier: 3,
    name: 'Wide-Beam Halogen Optics',
    shortEffect: '+65px Lamp · +35px Sonar',
    description: 'Multi-coated quartz headlamp domes pierce twilight silt and widen acoustic echo telemetry.',
    requires: 'pre_2',
    costCredits: 520,
    costAlloy: 22,
  },
  {
    id: 'pre_4',
    branch: 'pressure',
    tier: 4,
    name: 'Thermal Recovery Coils',
    shortEffect: '+28% Heat Res · +30% Bat Regen',
    description: 'Thermocouple hull plating harvests stray hydrothermal vent heat into thruster capacitor charge.',
    requires: 'pre_3',
    costCredits: 780,
    costAlloy: 32,
  },
  {
    id: 'pre_5',
    branch: 'pressure',
    tier: 5,
    name: 'Magnetic Purge Sweep',
    shortEffect: 'Purge Vacuums All Visible Ores',
    description: 'Firing Emergency Ballast Purge triggers a 260px electromagnetic vacuum pulse collecting loose drops.',
    requires: 'pre_4',
    costCredits: 1120,
    costAlloy: 46,
  },
  {
    id: 'pre_6',
    branch: 'pressure',
    tier: 6,
    name: 'Auto-Seal Emergency Bulkhead',
    shortEffect: 'CAPSTONE · Auto-Shield at <22% HP',
    description: 'Once per dive, critical hull stress automatically deploys a 1.8s Hydro-Shield and patches 26% Hull.',
    requires: 'pre_5',
    minBossesDefeated: 2,
    costCredits: 1650,
    costAlloy: 68,
    isCapstone: true,
  },

  // BRANCH 3: ORDNANCE & AUTOMATION
  {
    id: 'ord_1',
    branch: 'ordnance',
    tier: 1,
    name: 'Pneumatic Breach Loader',
    shortEffect: '+10 Harpoon DMG · -10% CD',
    description: 'High-pressure cycling valves speed harpoon reload cadence against moored mines and turrets.',
    costCredits: 180,
    costAlloy: 8,
  },
  {
    id: 'ord_2',
    branch: 'ordnance',
    tier: 2,
    name: 'High-Voltage Capacitor',
    shortEffect: '+1 Voltaic Arc Chain',
    description: 'Charges tungsten bolts with saltwater-conductive arcs jumping between adjacent mechanical threats.',
    requires: 'ord_1',
    costCredits: 320,
    costAlloy: 14,
  },
  {
    id: 'ord_3',
    branch: 'ordnance',
    tier: 3,
    name: 'Hardpoint Targeting Chip',
    shortEffect: '+25% Crit vs Bosses & Pods',
    description: 'Acoustic lock-on calibrator pinpoints armored seam joints on Boss Rigs and hardpoint pods.',
    requires: 'ord_2',
    costCredits: 520,
    costAlloy: 22,
  },
  {
    id: 'ord_4',
    branch: 'ordnance',
    tier: 4,
    name: 'Escort Drone Cradle',
    shortEffect: '+1 Permanent Helper Drone',
    description: 'Deploys an autonomous mechanical escort probe from launch to intercept mines and drill-drones.',
    requires: 'ord_3',
    costCredits: 780,
    costAlloy: 32,
  },
  {
    id: 'ord_5',
    branch: 'ordnance',
    tier: 5,
    name: 'Acoustic Disruptor Pulse',
    shortEffect: '+85% Sonar Shock Damage',
    description: 'Overdrives piezoelectric sonar bursts to shatter moored mines and stun derelict turrets.',
    requires: 'ord_4',
    costCredits: 1120,
    costAlloy: 46,
  },
  {
    id: 'ord_6',
    branch: 'ordnance',
    tier: 6,
    name: 'Dual Escort Drone Bay',
    shortEffect: 'CAPSTONE · +1 Drone & +30% Rate',
    description: 'Expands automated wingman telemetry with a second permanent escort drone and rapid arc-fire cadence.',
    requires: 'ord_5',
    minBossesDefeated: 2,
    costCredits: 1650,
    costAlloy: 68,
    isCapstone: true,
  },
];

export const TECH_NODE_MAP: Record<string, TechNodeDef> = Object.fromEntries(
  TECH_TREE_NODES.map((n) => [n.id, n])
);

export function computeTechTreeBonuses(unlockedIds: string[] = []): TechTreeBonuses {
  const has = new Set(unlockedIds);
  return {
    drillPowerPct: has.has('exc_1') ? 14 : 0,
    magnetRadiusAdd: has.has('exc_2') ? 32 : 0,
    oreValuePct: has.has('exc_2') ? 10 : 0,
    cargoKgAdd: has.has('exc_3') ? 24 : 0,
    weightMitPct: has.has('exc_3') ? 12 : 0,
    freeFirstReroll: has.has('exc_4'),
    resonanceSplash: has.has('exc_5'),
    maxCapsules: has.has('exc_6') ? 2 : 1,
    maxHullAdd: has.has('pre_1') ? 32 : 0,
    pressureRatingAdd: has.has('pre_1') ? 180 : 0,
    maxOxygenAdd: has.has('pre_2') ? 32 : 0,
    headlampRangeAdd: has.has('pre_3') ? 65 : 0,
    sonarRadiusAdd: has.has('pre_3') ? 35 : 0,
    thermalResistPct: has.has('pre_4') ? 28 : 0,
    batteryRegenMult: has.has('pre_4') ? 1.3 : 1.0,
    purgeMagnetSweep: has.has('pre_5'),
    autoBulkheadSeal: has.has('pre_6'),
    weaponDamageAdd: has.has('ord_1') ? 10 : 0,
    weaponCooldownMult: has.has('ord_1') ? 0.9 : 1.0,
    voltaicChainsAdd: has.has('ord_2') ? 1 : 0,
    bossCritBonus: has.has('ord_3') ? 0.25 : 0,
    bonusDrones: (has.has('ord_4') ? 1 : 0) + (has.has('ord_6') ? 1 : 0),
    sonarShockMult: has.has('ord_5') ? 1.85 : 1.0,
    droneRateMult: has.has('ord_6') ? 1.3 : 1.0,
  };
}
