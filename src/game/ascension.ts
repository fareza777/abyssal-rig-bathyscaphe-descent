export interface AscensionProfile {
  level: number;
  title: string;
  modifierText: string;
  enemyHpMult: number;
  mineFuseMult: number;
  cargoGravityMult: number;
  bossPodHpMult: number;
  o2DrainMult: number;
  payoutBonusPct: number;
}

const MODIFIER_NAMES: Record<number, { title: string; mod: string }> = {
  1: { title: 'Standard Survey', mod: 'Baseline pressure & hazard calibration.' },
  2: { title: 'Hair-Trigger Mines', mod: 'Moored mines detonate 20% faster · +15% CR.' },
  3: { title: 'Dense Basalt Fault', mod: 'Rock & turret armor +28% · +30% CR.' },
  4: { title: 'Superheated Chasm', mod: 'Thermal plumes surge hotter · +45% CR.' },
  5: { title: 'High-Density Ore', mod: 'Cargo mass drags 20% harder · +60% CR.' },
  6: { title: 'Armored Boss Pods', mod: 'Boss hardpoints reinforced +35% · +75% CR.' },
  7: { title: 'Rapid Turret Tracking', mod: 'Defense turrets fire 18% faster · +90% CR.' },
  8: { title: 'Thin Oxygen Seal', mod: 'O2 consumption +24% · +105% CR.' },
  9: { title: 'Seismic Instability', mod: 'Frequent rockslides from 120m+ · +120% CR.' },
  10: { title: 'Extreme Hydrostatic Load', mod: 'Heavy crush pressure & cargo drag · +135% CR.' },
  11: { title: 'Overclocked Patrols', mod: 'Drill-drones charge & lunge faster · +150% CR.' },
  12: { title: 'Reinforced Bulkheads', mod: 'All mechanical units +125% HP · +165% CR.' },
  13: { title: 'Volatile Trench Mines', mod: 'Rapid proximity fuses & dense fields · +180% CR.' },
  14: { title: 'Abyssal Core Protocol', mod: 'Bosses overdrive earlier (65% HP) · +195% CR.' },
  15: { title: 'Hadal Apex Mastery', mod: 'Maximum pressure, maximum payouts · +210% CR.' },
};

export function getAscensionProfile(level: number): AscensionProfile {
  const lv = Math.max(1, Math.min(15, Math.floor(level)));
  const meta = MODIFIER_NAMES[lv] ?? MODIFIER_NAMES[1];
  return {
    level: lv,
    title: meta.title,
    modifierText: meta.mod,
    enemyHpMult: 1 + (lv - 1) * 0.14,
    mineFuseMult: lv >= 13 ? 0.68 : lv >= 2 ? 0.80 : 1.0,
    cargoGravityMult: lv >= 10 ? 1.32 : lv >= 5 ? 1.18 : 1.0,
    bossPodHpMult: lv >= 6 ? 1.35 : 1.0,
    o2DrainMult: 1 + (lv - 1) * 0.038,
    payoutBonusPct: (lv - 1) * 15,
  };
}
