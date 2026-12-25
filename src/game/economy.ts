import type { DiveContract, SaveDataV1 } from './types';

export interface ContractTemplate {
  kind: DiveContract['kind'];
  title: (target: number) => string;
  baseTarget: number;
  targetStep: number;
  rewardCredits: number;
  rewardScrap: number;
}

const TEMPLATES: ContractTemplate[] = [
  { kind: 'mine_ores', title: (n) => `Excavate ${n} Mineral Geodes`, baseTarget: 6, targetStep: 3, rewardCredits: 145, rewardScrap: 5 },
  { kind: 'reach_depth', title: (n) => `Descend Past ${n}m Depth`, baseTarget: 180, targetStep: 140, rewardCredits: 190, rewardScrap: 7 },
  { kind: 'clear_hazards', title: (n) => `Clear ${n} Mines / Turrets / Drones`, baseTarget: 4, targetStep: 2, rewardCredits: 165, rewardScrap: 9 },
  { kind: 'break_crates', title: (n) => `Crack ${n} Salvage Supply Crates`, baseTarget: 2, targetStep: 1, rewardCredits: 150, rewardScrap: 8 },
  { kind: 'dock_beacons', title: (n) => `Dock at ${n} Trench Beacon${n > 1 ? 's' : ''}`, baseTarget: 1, targetStep: 1, rewardCredits: 175, rewardScrap: 6 },
  { kind: 'defeat_boss', title: () => `Neutralize a Stratum Boss Rig`, baseTarget: 1, targetStep: 0, rewardCredits: 420, rewardScrap: 18 },
];

export function generateContracts(completedCount: number, maxDepthM: number): DiveContract[] {
  const tier = Math.floor(completedCount / 3);
  const picks = [
    TEMPLATES[(completedCount) % 3],
    TEMPLATES[3 + (completedCount % 2)],
    maxDepthM >= 160 ? TEMPLATES[5] : TEMPLATES[1],
  ];
  return picks.map((tpl, idx) => {
    const rawTarget =
      tpl.kind === 'reach_depth'
        ? Math.min(2800, Math.max(180, Math.ceil((maxDepthM + 90) / 50) * 50))
        : tpl.baseTarget + tier * tpl.targetStep;
    const mult = 1 + tier * 0.22;
    return {
      id: `c_${completedCount}_${idx}_${tpl.kind}`,
      kind: tpl.kind,
      title: tpl.title(rawTarget),
      target: rawTarget,
      progress: 0,
      rewardCredits: Math.round(tpl.rewardCredits * mult),
      rewardScrap: Math.round(tpl.rewardScrap * mult),
      claimed: false,
    };
  });
}

/**
 * Research Rank derived from Tech Log collection (Modules + Ores + Defeated Bosses).
 * Grants real permanent meta-progression: +2% Salvage Value & +1.5% Drill Power per rank!
 */
export function computeResearchRank(save: SaveDataV1): {
  rank: number;
  points: number;
  nextRankPoints: number;
  oreBonusPct: number;
  drillBonusPct: number;
} {
  const points =
    save.discoveredModules.length +
    save.discoveredOres.length * 4 +
    save.defeatedBosses.length * 10 +
    (save.discoveredApexFusions?.length ?? 0) * 8 +
    (save.completedTrials?.length ?? 0) * 6;
  const rank = Math.max(1, Math.floor(points / 5) + 1);
  const nextRankPoints = rank * 5;
  return {
    rank,
    points,
    nextRankPoints,
    oreBonusPct: (rank - 1) * 2,
    drillBonusPct: Math.round((rank - 1) * 1.5),
  };
}

/** Healthy balanced Drydock upgrade cost curve matched to Stratum 1–5 earnings */
export function getUpgradeCost(baseCost: number, scrapBase: number, level: number): { credits: number; scrap: number } {
  const credits = Math.round(baseCost * (1 + level * 0.55 + level * level * 0.14));
  const scrap = Math.max(2, scrapBase + Math.floor(level * 1.6));
  return { credits, scrap };
}

/** Exchange rates for the Drydock Alloy Refinery so neither currency ever deadlocks */
export const REFINERY_RATES = {
  alloyToCreditsIn: 5,
  alloyToCreditsOut: 95,
  creditsToAlloyIn: 130,
  creditsToAlloyOut: 5,
};
