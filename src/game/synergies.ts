import type { ModuleDef, ModuleStats, SynergyTag } from './types';

export interface SynergyTier {
  threshold: 2 | 4 | 6;
  summary: string;
  bonus: ModuleStats;
}

export interface SynergyInfo {
  tag: SynergyTag;
  color: string;
  code: string;
  description: string;
  tiers: [SynergyTier, SynergyTier, SynergyTier];
}

export const SYNERGY_LIST: SynergyInfo[] = [
  {
    tag: 'Hydro-Pressure',
    color: '#0D8ABC',
    code: 'HYD',
    description: 'Converts ambient hydrostatic crush-pressure into reinforced plating and pressurized drill force.',
    tiers: [
      { threshold: 2, summary: '+220m Crush Depth, +18% Drill Power', bonus: { pressureRating: 220, drillPower: 18 } },
      { threshold: 4, summary: '+520m Crush Depth, +35 Hull, +36% Drill Power', bonus: { pressureRating: 520, maxHull: 35, drillPower: 36 } },
      { threshold: 6, summary: '+1100m Crush Depth, +80 Hull, +65% Drill Power, 1.5/s Hull Seal', bonus: { pressureRating: 1100, maxHull: 80, drillPower: 65, hullRepairRate: 1.5 } },
    ],
  },
  {
    tag: 'Sonic-Pulse',
    color: '#0EB8A6',
    code: 'SON',
    description: 'Amplifies broadband acoustic sonar pings to reveal buried veins and stun mechanical turrets.',
    tiers: [
      { threshold: 2, summary: '+90 Sonar Reach, -18% Sonar Cooldown', bonus: { sonarRadius: 90, sonarCooldownMult: 0.82 } },
      { threshold: 4, summary: '+190 Sonar Reach, -32% Sonar Cooldown, +22 Weapon Dmg', bonus: { sonarRadius: 190, sonarCooldownMult: 0.68, weaponDamage: 22 } },
      { threshold: 6, summary: '+320 Sonar Reach, -45% Cooldown, +55 Weapon Dmg, +45% Ore Value', bonus: { sonarRadius: 320, sonarCooldownMult: 0.55, weaponDamage: 55, oreValueMult: 45 } },
    ],
  },
  {
    tag: 'Thermal-Vent',
    color: '#E66316',
    code: 'THM',
    description: 'Shields hull bulkheads against geothermal plumes and siphons vent heat into battery cells.',
    tiers: [
      { threshold: 2, summary: '+35% Thermal Resist, +24 Battery', bonus: { thermalResist: 35, maxBattery: 24 } },
      { threshold: 4, summary: '+68% Thermal Resist, +55 Battery, +30% Drill Power', bonus: { thermalResist: 68, maxBattery: 55, drillPower: 30 } },
      { threshold: 6, summary: '100% Thermal Resist, +110 Battery, +60% Drill Power, +48 Weapon Dmg', bonus: { thermalResist: 100, maxBattery: 110, drillPower: 60, weaponDamage: 48 } },
    ],
  },
  {
    tag: 'Heavy-Drill',
    color: '#D69A12',
    code: 'DRL',
    description: 'High-torque rotary boring systems that carve wider trenches and fracture dense basalt.',
    tiers: [
      { threshold: 2, summary: '+24% Drill Power, +10 Bore Radius', bonus: { drillPower: 24, drillRadius: 10 } },
      { threshold: 4, summary: '+52% Drill Power, +22 Bore Radius, +30 Cargo kg', bonus: { drillPower: 52, drillRadius: 22, cargoCapacity: 30 } },
      { threshold: 6, summary: '+95% Drill Power, +38 Bore Radius, +65 Cargo kg, +35% Ore Value', bonus: { drillPower: 95, drillRadius: 38, cargoCapacity: 65, oreValueMult: 35 } },
    ],
  },
  {
    tag: 'Ballast-Drift',
    color: '#3A7BD5',
    code: 'BAL',
    description: 'Precision buoyancy valves and vectored thrusters neutralizing heavy mineral cargo drag.',
    tiers: [
      { threshold: 2, summary: '+18% Thrust, 22% Cargo Weight Mitigation', bonus: { thrustPower: 18, cargoWeightMitigation: 22 } },
      { threshold: 4, summary: '+36% Thrust, 48% Weight Mitigation, +45% Ballast Purge', bonus: { thrustPower: 36, cargoWeightMitigation: 48, ballastPower: 45 } },
      { threshold: 6, summary: '+60% Thrust, 78% Weight Mitigation, +95% Ballast Purge, +45s O2', bonus: { thrustPower: 60, cargoWeightMitigation: 78, ballastPower: 95, maxOxygen: 45 } },
    ],
  },
  {
    tag: 'Voltaic-Arc',
    color: '#5C6BFF',
    code: 'VLT',
    description: 'High-voltage marine capacitor discharge that arcs across sunken turrets, mines, and drill-rigs.',
    tiers: [
      { threshold: 2, summary: '+1 Voltaic Arc Chain, +14 Weapon Dmg', bonus: { voltaicChains: 1, weaponDamage: 14 } },
      { threshold: 4, summary: '+2 Voltaic Chains, +36 Weapon Dmg, -20% Weapon Cooldown', bonus: { voltaicChains: 2, weaponDamage: 36, weaponCooldownMult: 0.80 } },
      { threshold: 6, summary: '+4 Voltaic Chains, +72 Weapon Dmg, -35% Weapon Cooldown, +60 Battery', bonus: { voltaicChains: 4, weaponDamage: 72, weaponCooldownMult: 0.65, maxBattery: 60 } },
    ],
  },
  {
    tag: 'Salvage-Magnet',
    color: '#199E68',
    code: 'MAG',
    description: 'Electromagnetic retrieval winches and autonomous drones expanding ore pull and salvage payout.',
    tiers: [
      { threshold: 2, summary: '+65 Magnet Reach, +20% Ore Value', bonus: { magnetRadius: 65, oreValueMult: 20 } },
      { threshold: 4, summary: '+135 Magnet Reach, +45% Ore Value, +1 Helper Drone', bonus: { magnetRadius: 135, oreValueMult: 45, droneCount: 1 } },
      { threshold: 6, summary: '+220 Magnet Reach, +85% Ore Value, +2 Helper Drones, +80 Cargo kg', bonus: { magnetRadius: 220, oreValueMult: 85, droneCount: 2, cargoCapacity: 80 } },
    ],
  },
];

export const SYNERGY_MAP: Record<SynergyTag, SynergyInfo> = Object.fromEntries(
  SYNERGY_LIST.map((s) => [s.tag, s])
) as Record<SynergyTag, SynergyInfo>;

export function computeActiveSynergies(installed: ModuleDef[], starterTag?: SynergyTag) {
  const counts: Record<SynergyTag, number> = {
    'Hydro-Pressure': 0,
    'Sonic-Pulse': 0,
    'Thermal-Vent': 0,
    'Heavy-Drill': 0,
    'Ballast-Drift': 0,
    'Voltaic-Arc': 0,
    'Salvage-Magnet': 0,
  };
  if (starterTag) counts[starterTag] += 1;
  for (const mod of installed) {
    counts[mod.tags[0]] += 1;
    if (mod.tags[1] !== mod.tags[0]) {
      counts[mod.tags[1]] += 1;
    }
  }
  const active: Array<{ tag: SynergyTag; count: number; tier: number; bonus: ModuleStats }> = [];
  for (const info of SYNERGY_LIST) {
    const count = counts[info.tag];
    let tier = 0;
    let bonus: ModuleStats = {};
    for (let i = 0; i < info.tiers.length; i++) {
      if (count >= info.tiers[i].threshold) {
        tier = i + 1;
        bonus = info.tiers[i].bonus;
      }
    }
    if (count > 0) {
      active.push({ tag: info.tag, count, tier, bonus });
    }
  }
  active.sort((a, b) => b.tier - a.tier || b.count - a.count);
  return active;
}
