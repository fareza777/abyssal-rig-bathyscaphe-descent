import type { HullLiveryId, SaveDataV1 } from './types';
import type { VoiceCalloutKey } from '../audio/foleyAudio';

export interface HullLiveryDef {
  id: HullLiveryId;
  name: string;
  swatchHex: string;
  accentHex: string;
  /** RGB tint multiplier passed directly to the WebGL2 PBR shader (u_tintColor) */
  tintRgb: [number, number, number];
  /** CSS filter fallback for 2D Barge / Drydock hull previews */
  cssFilter: string;
  unlockRequirementText: string;
  checkUnlocked: (save: SaveDataV1) => boolean;
}

/**
 * 100% Earned Industrial Maritime Hull Liveries (ZERO gacha, ZERO lootbox).
 * Purely engineering paint finishes unlocked through exploration & survey milestones.
 */
export const HULL_LIVERIES: HullLiveryDef[] = [
  {
    id: 'survey_yellow',
    name: 'Survey Yellow',
    swatchHex: '#F5BB0A',
    accentHex: '#C48E24',
    tintRgb: [1.0, 1.0, 1.0],
    cssFilter: 'none',
    unlockRequirementText: 'Default Fleet Finish',
    checkUnlocked: () => true,
  },
  {
    id: 'coastguard_orange',
    name: 'Coast Guard Orange',
    swatchHex: '#F06418',
    accentHex: '#FFF4E6',
    tintRgb: [1.14, 0.78, 0.56],
    cssFilter: 'hue-rotate(-24deg) saturate(1.22)',
    unlockRequirementText: 'Complete Campaign Act I or reach 250m',
    checkUnlocked: (s) => s.campaignClaimedActs.includes(1) || s.stats.maxDepthM >= 250,
  },
  {
    id: 'arctic_white',
    name: 'Arctic Survey White',
    swatchHex: '#E6F5FA',
    accentHex: '#15B4C8',
    tintRgb: [1.08, 1.14, 1.24],
    cssFilter: 'saturate(0.35) brightness(1.14)',
    unlockRequirementText: 'Complete Campaign Act II or reach 600m',
    checkUnlocked: (s) => s.campaignClaimedActs.includes(2) || s.stats.maxDepthM >= 600,
  },
  {
    id: 'titanium_matte',
    name: 'Deep Titanium Matte',
    swatchHex: '#5E7C8F',
    accentHex: '#3AE8F0',
    tintRgb: [0.76, 0.90, 1.08],
    cssFilter: 'hue-rotate(152deg) saturate(0.65) brightness(0.96)',
    unlockRequirementText: 'Complete Campaign Act III or reach 1200m',
    checkUnlocked: (s) => s.campaignClaimedActs.includes(3) || s.stats.maxDepthM >= 1200,
  },
  {
    id: 'vintage_brass',
    name: 'Vintage Marine Brass',
    swatchHex: '#C98A28',
    accentHex: '#FFE08A',
    tintRgb: [1.15, 0.96, 0.64],
    cssFilter: 'sepia(0.35) saturate(1.25) brightness(1.02)',
    unlockRequirementText: 'Complete Campaign Act IV or defeat 3 Bosses',
    checkUnlocked: (s) => s.campaignClaimedActs.includes(4) || s.stats.bossesDefeated >= 3,
  },
];

export const LIVERY_MAP: Record<HullLiveryId, HullLiveryDef> = Object.fromEntries(
  HULL_LIVERIES.map((l) => [l.id, l])
) as Record<HullLiveryId, HullLiveryDef>;

export interface CampaignActDef {
  act: number;
  code: string;
  title: string;
  stratumLabel: string;
  briefing: string;
  voKey: VoiceCalloutKey;
  objectives: Array<{
    label: string;
    current: (save: SaveDataV1) => number;
    target: number;
  }>;
  rewardCredits: number;
  rewardScrap: number;
  rewardLiveryId?: HullLiveryId;
}

/**
 * 5-Act Geological & Engineering Survey Campaign (100% Manhaj Salaf compliant:
 * pure oceanographic instrumentation, seismic arrays, sunken steel hulls, and derelict rigs).
 */
export const CAMPAIGN_ACTS: CampaignActDef[] = [
  {
    act: 1,
    code: 'ACT I',
    title: 'Sunlit Shelf Black-Box',
    stratumLabel: 'Stratum 1 · 0–300m',
    briefing:
      'Recover telemetry from the upper shelf survey corridor by reaching 250 meters and clearing moored contact mines obstructing the winch path.',
    voKey: 'vo_act1',
    objectives: [
      { label: 'Reach 250m Depth', current: (s) => Math.round(s.stats.maxDepthM), target: 250 },
      { label: 'Clear 4 Moored Mines', current: (s) => s.stats.minesCleared, target: 4 },
    ],
    rewardCredits: 320,
    rewardScrap: 14,
    rewardLiveryId: 'coastguard_orange',
  },
  {
    act: 2,
    code: 'ACT II',
    title: 'Basalt Seismic Array',
    stratumLabel: 'Stratum 2 · 300–800m',
    briefing:
      'Locate hidden mineral vaults behind cracked basalt walls using your Sonar Pulse, breach a chamber, and establish beacon uplinks past 550 meters.',
    voKey: 'vo_act2',
    objectives: [
      { label: 'Reach 550m Depth', current: (s) => Math.round(s.stats.maxDepthM), target: 550 },
      { label: 'Breach 1 Cracked Vault Wall', current: (s) => s.stats.vaultsBreached, target: 1 },
      { label: 'Dock at 3 Trench Beacons', current: (s) => s.stats.beaconsDocked, target: 3 },
    ],
    rewardCredits: 540,
    rewardScrap: 22,
    rewardLiveryId: 'arctic_white',
  },
  {
    act: 3,
    code: 'ACT III',
    title: 'Freighter Vault Breach',
    stratumLabel: 'Stratum 3 · 800–1500m',
    briefing:
      'Enter the Sunken Freighter Graveyard where steel bulkheads pull iron cargo. Disable autonomous defense turrets and tap a sunken relay pod.',
    voKey: 'vo_act3',
    objectives: [
      { label: 'Reach 950m Depth', current: (s) => Math.round(s.stats.maxDepthM), target: 950 },
      { label: 'Disable 4 Defense Turrets', current: (s) => s.stats.turretsDisabled, target: 4 },
      { label: 'Use 1 Sunken Relay Pod', current: (s) => s.stats.relaysActivated, target: 1 },
    ],
    rewardCredits: 880,
    rewardScrap: 36,
    rewardLiveryId: 'titanium_matte',
  },
  {
    act: 4,
    code: 'ACT IV',
    title: 'Geothermal Valve Cap',
    stratumLabel: 'Stratum 4 · 1500–2500m',
    briefing:
      'Navigate the Thermal Vent Chasm while managing superheated plume surges. Dismantle 2 Stratum Boss Rigs and excavate 40 total mineral geodes.',
    voKey: 'vo_act4',
    objectives: [
      { label: 'Reach 1600m Depth', current: (s) => Math.round(s.stats.maxDepthM), target: 1600 },
      { label: 'Defeat 2 Boss Rigs', current: (s) => s.stats.bossesDefeated, target: 2 },
      { label: 'Mine 40 Total Geodes', current: (s) => s.stats.totalOreMined, target: 40 },
    ],
    rewardCredits: 1450,
    rewardScrap: 55,
    rewardLiveryId: 'vintage_brass',
  },
  {
    act: 5,
    code: 'ACT V',
    title: 'Hadal Trench Protocol',
    stratumLabel: 'Stratum 5 · 2500m+',
    briefing:
      'Cross the 2500-meter Hadal threshold into total pressure darkness and neutralize derelict deep-core dredgers to complete the Abyssal Survey.',
    voKey: 'vo_act5',
    objectives: [
      { label: 'Reach 2500m Depth', current: (s) => Math.round(s.stats.maxDepthM), target: 2500 },
      { label: 'Defeat 4 Boss Rigs', current: (s) => s.stats.bossesDefeated, target: 4 },
    ],
    rewardCredits: 2600,
    rewardScrap: 95,
  },
];

export function isCampaignActComplete(act: CampaignActDef, save: SaveDataV1): boolean {
  return act.objectives.every((o) => o.current(save) >= o.target);
}
