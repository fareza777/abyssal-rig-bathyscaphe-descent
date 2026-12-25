import type { ModuleCategory, ModuleStats, SynergyTag } from './types';

export interface ApexFusionDef {
  id: string;
  code: string;
  name: string;
  pair: [SynergyTag, SynergyTag];
  accentHex: string;
  iconCategory: ModuleCategory;
  iconAtlasIndex: number;
  signatureEffect: string;
  description: string;
  stats: ModuleStats;
  /** Special combat / physics mechanic unlocked in DiveEngine when fused */
  perkKey:
    | 'drill_arc'
    | 'sonar_vacuum'
    | 'twin_steam'
    | 'aegis_shield'
    | 'seismic_shatter'
    | 'ore_overcharge'
    | 'vent_boost'
    | 'drone_volley'
    | 'mega_press'
    | 'melt_bore'
    | 'triple_rail'
    | 'deep_hydrophone'
    | 'tether_glide'
    | 'hadal_furnace';
}

/**
 * 14 Tier-4 Apex Engineering Prototype Fusions.
 * Unlocked mid-dive at Docking Beacons once the player builds matching dual-synergy tags!
 * 100% mechanical / oceanographic engineering — zero fantasy/occult terminology.
 */
export const APEX_FUSIONS: ApexFusionDef[] = [
  {
    id: 'apex_plasma_bore',
    code: 'APX-01',
    name: 'Arc-Plasma Core Bore',
    pair: ['Voltaic-Arc', 'Heavy-Drill'],
    accentHex: '#4CE8FF',
    iconCategory: 'drills',
    iconAtlasIndex: 28,
    signatureEffect: 'Drilling discharges live voltaic arcs into nearby threats',
    description: 'Fuses high-torque rotary heads with capacitor rings so active excavation arcs into adjacent mines and drones.',
    perkKey: 'drill_arc',
    stats: { drillPower: 65, drillRadius: 16, voltaicChains: 2, weaponDamage: 24 },
  },
  {
    id: 'apex_harmonic_tractor',
    code: 'APX-02',
    name: 'Harmonic Tractor Array',
    pair: ['Sonic-Pulse', 'Salvage-Magnet'],
    accentHex: '#24F2D8',
    iconCategory: 'optics',
    iconAtlasIndex: 24,
    signatureEffect: 'Sonar pings magnetically reel in all loose ores across 340px',
    description: 'Modulates acoustic sonar bursts with electromagnetic coils to sweep shattered mineral geodes straight into the hopper.',
    perkKey: 'sonar_vacuum',
    stats: { sonarRadius: 110, sonarCooldownMult: 0.78, magnetRadius: 120, oreValueMult: 25 },
  },
  {
    id: 'apex_steam_cannon',
    code: 'APX-03',
    name: 'Superheated Steam Lance',
    pair: ['Thermal-Vent', 'Hydro-Pressure'],
    accentHex: '#FF7D2E',
    iconCategory: 'weapons',
    iconAtlasIndex: 33,
    signatureEffect: 'Harpoons fire dual pressurized steam bolts with +45% Heat Res',
    description: 'Channels hydrothermal superheated pressure into twin parallel breach cannons that tear through armored boss pods.',
    perkKey: 'twin_steam',
    stats: { weaponDamage: 38, thermalResist: 45, pressureRating: 380, maxHull: 65 },
  },
  {
    id: 'apex_gyro_shield',
    code: 'APX-04',
    name: 'Gyroscopic Pressure Aegis',
    pair: ['Ballast-Drift', 'Hydro-Pressure'],
    accentHex: '#3AC8F8',
    iconCategory: 'hulls',
    iconAtlasIndex: 26,
    signatureEffect: 'Ballast Purge Hydro-Shield lasts 1.8s & patches +14 Hull',
    description: 'Reinforced gyro-stabilized hull plates turn emergency ballast purges into an active defensive pressure dome.',
    perkKey: 'aegis_shield',
    stats: { maxHull: 125, pressureRating: 520, ballastPower: 35, hullRepairRate: 1.4 },
  },
  {
    id: 'apex_seismic_breaker',
    code: 'APX-05',
    name: 'Seismic Resonance Breaker',
    pair: ['Sonic-Pulse', 'Heavy-Drill'],
    accentHex: '#FFD447',
    iconCategory: 'drills',
    iconAtlasIndex: 30,
    signatureEffect: 'Drill Resonance charges 2× faster & releases wide shockwaves',
    description: 'Synchronizes acoustic resonance pulses with rotary carbide impactors to fracture deep rock strata instantly.',
    perkKey: 'seismic_shatter',
    stats: { drillPower: 75, drillRadius: 18, sonarRadius: 80, weaponDamage: 18 },
  },
  {
    id: 'apex_magneto_arc',
    code: 'APX-06',
    name: 'Magneto-Inductive Coil',
    pair: ['Voltaic-Arc', 'Salvage-Magnet'],
    accentHex: '#66D8FF',
    iconCategory: 'relics',
    iconAtlasIndex: 29,
    signatureEffect: 'Every collected ore recharges +6 Battery & resets Harpoon CD',
    description: 'Kinetic crystal induction loops convert mined ore intake directly into high-voltage ordnance discharge.',
    perkKey: 'ore_overcharge',
    stats: { voltaicChains: 3, magnetRadius: 95, maxBattery: 60, oreValueMult: 22 },
  },
  {
    id: 'apex_thermal_turbine',
    code: 'APX-07',
    name: 'Geothermal Ram-Turbine',
    pair: ['Thermal-Vent', 'Ballast-Drift'],
    accentHex: '#FF9A3C',
    iconCategory: 'thrusters',
    iconAtlasIndex: 22,
    signatureEffect: 'Thermal plumes restore O2 & supercharge thruster speed',
    description: 'High-heat intake jets transform dangerous chasm plumes into rapid upward propulsion and oxygen electrolysis.',
    perkKey: 'vent_boost',
    stats: { thrustPower: 38, cargoWeightMitigation: 35, thermalResist: 55, maxOxygen: 45 },
  },
  {
    id: 'apex_voltaic_sentinel',
    code: 'APX-08',
    name: 'Voltaic Escort Relay',
    pair: ['Voltaic-Arc', 'Sonic-Pulse'],
    accentHex: '#5CF8FF',
    iconCategory: 'drones',
    iconAtlasIndex: 21,
    signatureEffect: '+2 Escort Drones firing synchronized chain-lightning arcs',
    description: 'Links acoustic target telemetry with autonomous mechanical drones for rapid high-voltage point defense.',
    perkKey: 'drone_volley',
    stats: { droneCount: 2, voltaicChains: 2, sonarCooldownMult: 0.82, weaponDamage: 20 },
  },
  {
    id: 'apex_titanium_press',
    code: 'APX-09',
    name: 'Abyssal Hydraulic Compactor',
    pair: ['Heavy-Drill', 'Salvage-Magnet'],
    accentHex: '#F5BB0A',
    iconCategory: 'relics',
    iconAtlasIndex: 25,
    signatureEffect: '+75kg Cargo Bay & +40% refined mineral credit valuation',
    description: 'Industrial diamond-press hopper crushes mined ore into ultra-dense ingots worth massive surface payouts.',
    perkKey: 'mega_press',
    stats: { cargoCapacity: 75, oreValueMult: 40, drillPower: 45, cargoWeightMitigation: 25 },
  },
  {
    id: 'apex_magma_cutter',
    code: 'APX-10',
    name: 'Thermobaric Cutter Array',
    pair: ['Thermal-Vent', 'Heavy-Drill'],
    accentHex: '#FF6A24',
    iconCategory: 'drills',
    iconAtlasIndex: 31,
    signatureEffect: 'Superheated drill tip melts hardpoints & causes thermal blasts',
    description: 'Routes vent heat straight into titanium drill blades for devastating close-quarters rock and armor cutting.',
    perkKey: 'melt_bore',
    stats: { drillPower: 80, weaponDamage: 36, thermalResist: 40, drillRadius: 14 },
  },
  {
    id: 'apex_ballast_rail',
    code: 'APX-11',
    name: 'Pneumatic Ballast Railgun',
    pair: ['Ballast-Drift', 'Voltaic-Arc'],
    accentHex: '#FFE055',
    iconCategory: 'weapons',
    iconAtlasIndex: 36,
    signatureEffect: 'Fires a 3-bolt fan volley of accelerated electromagnetic harpoons',
    description: 'Cross-couples high-pressure ballast tanks with inductive rails to fire devastating triple-bolt salvos.',
    perkKey: 'triple_rail',
    stats: { weaponDamage: 32, weaponCooldownMult: 0.82, thrustPower: 22, voltaicChains: 1 },
  },
  {
    id: 'apex_sonar_beacon',
    code: 'APX-12',
    name: 'Deep-Scan Hydrophone Core',
    pair: ['Sonic-Pulse', 'Hydro-Pressure'],
    accentHex: '#38E396',
    iconCategory: 'optics',
    iconAtlasIndex: 26,
    signatureEffect: 'Auto-emits micro-sonar pulses every 5s & patches hull steadily',
    description: 'Passive abyssal hydrophone array illuminates hidden vaults continuously while sealing micro-fractures.',
    perkKey: 'deep_hydrophone',
    stats: { headlampRange: 145, sonarRadius: 135, pressureRating: 450, hullRepairRate: 2.2 },
  },
  {
    id: 'apex_cargo_buoy',
    code: 'APX-13',
    name: 'Automated Tether Winch',
    pair: ['Salvage-Magnet', 'Ballast-Drift'],
    accentHex: '#48E5C2',
    iconCategory: 'thrusters',
    iconAtlasIndex: 24,
    signatureEffect: '-50% Cargo Gravity Drag & +35% Ore Salvage Valuation',
    description: 'Micro-buoyancy stabilizers neutralize dense mineral weight so fully loaded runs glide effortlessly upward.',
    perkKey: 'tether_glide',
    stats: { cargoWeightMitigation: 50, thrustPower: 30, cargoCapacity: 45, oreValueMult: 35 },
  },
  {
    id: 'apex_hadal_furnace',
    code: 'APX-14',
    name: 'Hadal Pressure Furnace',
    pair: ['Thermal-Vent', 'Salvage-Magnet'],
    accentHex: '#FF9828',
    iconCategory: 'relics',
    iconAtlasIndex: 31,
    signatureEffect: 'Smelts ores on pickup for +48% CR & immune to vent heat damage',
    description: 'On-board pressurized smelter refines raw cinnabar, titanium, and osmium immediately during descent.',
    perkKey: 'hadal_furnace',
    stats: { thermalResist: 75, oreValueMult: 48, maxBattery: 75, maxOxygen: 38 },
  },
];

export const APEX_FUSION_MAP: Record<string, ApexFusionDef> = Object.fromEntries(
  APEX_FUSIONS.map((f) => [f.id, f])
);

/**
 * Returns Apex Fusions eligible to appear in the next Docking Beacon draft.
 * Eligible when player has >= 2 synergy count on both tags of the pair (including hull starter tag),
 * OR >= 1 on each tag if at least one matching module is MK-II+.
 */
export function getEligibleApexFusions(
  tagCounts: Record<SynergyTag, number>,
  alreadyFusedIds: string[],
  hasAnyMk2Plus: boolean
): ApexFusionDef[] {
  const fused = new Set(alreadyFusedIds);
  const req = hasAnyMk2Plus ? 1 : 2;
  return APEX_FUSIONS.filter((f) => {
    if (fused.has(f.id)) return false;
    const c0 = tagCounts[f.pair[0]] ?? 0;
    const c1 = tagCounts[f.pair[1]] ?? 0;
    return c0 >= req && c1 >= req && c0 + c1 >= 3;
  });
}
