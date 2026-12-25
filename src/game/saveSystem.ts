import { generateContracts } from './economy';
import type { SaveDataV1 } from './types';

const SAVE_KEY = 'abyssal_rig_save_v1';
const BACKUP_KEY = 'abyssal_rig_save_v1_backup';

export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultSave(): SaveDataV1 {
  return {
    version: 1,
    credits: 120,
    scrapAlloy: 10,
    selectedHull: 'hull_scout',
    unlockedHulls: ['hull_scout'],
    winchCheckpointDepthM: 0,
    selectedAscension: 1,
    discoveredModules: ['drills_01', 'hulls_01', 'thrusters_01', 'optics_01'],
    discoveredOres: ['quartz'],
    defeatedBosses: [],
    claimedAchievements: [],
    dailyRewardDay: 0,
    lastDailyClaimDate: null,
    dailySeedPlayedDate: null,
    lastSavedTimestamp: Date.now(),
    onboardingComplete: false,
    introSeen: false,
    removeAdsOwned: false,
    contracts: generateContracts(0, 0),
    contractsCompletedCount: 0,
    hullMastery: {},
    selectedLivery: 'survey_yellow',
    campaignClaimedActs: [],
    starterLoadout: [],
    techTreeUnlocked: [],
    discoveredApexFusions: [],
    completedTrials: [],
    hullRecords: {},
    expeditionChain: {
      chainIndex: 0,
      stage: 1,
      progress: 0,
    },
    settings: {
      theme: 'light', // F7 Developer Standard: Light Mode Default!
      sfxEnabled: true,
      ambientEnabled: true,
      hapticsEnabled: true,
      controlStyle: 'joystick',
      fpsMode: '60',
      autoFire: false,
      leftHanded: false,
      seaState: 'auto',
    },
    stats: {
      totalDives: 0,
      successfulExtractions: 0,
      maxDepthM: 0,
      totalOreMined: 0,
      totalCreditsEarned: 0,
      bossesDefeated: 0,
      minesCleared: 0,
      turretsDisabled: 0,
      beaconsDocked: 0,
      modulesInstalledTotal: 0,
      ascensionUnlocked: 1,
      dailyBestScore: 0,
      endlessBestDepthM: 0,
      vaultsBreached: 0,
      relaysActivated: 0,
      gauntletBestWave: 0,
      branchesTaken: 0,
      locksCracked: 0,
      apexFusionsForged: 0,
    },
    permanentUpgrades: {
      hullReinforcement: 0,
      oxygenTanks: 0,
      drillTorque: 0,
      batteryCells: 0,
      winchMotors: 0,
      cargoCompressors: 0,
    },
  };
}

function mergeWithDefaults(raw: Partial<SaveDataV1> | null | undefined): SaveDataV1 {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;
  return {
    ...def,
    ...raw,
    version: 1,
    credits: Number.isFinite(raw.credits) ? Math.max(0, Math.floor(raw.credits!)) : def.credits,
    scrapAlloy: Number.isFinite(raw.scrapAlloy) ? Math.max(0, Math.floor(raw.scrapAlloy!)) : def.scrapAlloy,
    unlockedHulls: Array.isArray(raw.unlockedHulls) && raw.unlockedHulls.length > 0 ? raw.unlockedHulls : def.unlockedHulls,
    discoveredModules: Array.isArray(raw.discoveredModules) ? raw.discoveredModules : def.discoveredModules,
    discoveredOres: Array.isArray(raw.discoveredOres) ? raw.discoveredOres : def.discoveredOres,
    defeatedBosses: Array.isArray(raw.defeatedBosses) ? raw.defeatedBosses : def.defeatedBosses,
    claimedAchievements: Array.isArray(raw.claimedAchievements) ? raw.claimedAchievements : def.claimedAchievements,
    contracts: Array.isArray(raw.contracts) && raw.contracts.length > 0 ? raw.contracts : def.contracts,
    contractsCompletedCount: Number.isFinite(raw.contractsCompletedCount) ? raw.contractsCompletedCount! : 0,
    hullMastery: raw.hullMastery && typeof raw.hullMastery === 'object' ? raw.hullMastery : {},
    selectedLivery: raw.selectedLivery ?? 'survey_yellow',
    campaignClaimedActs: Array.isArray(raw.campaignClaimedActs) ? raw.campaignClaimedActs : [],
    starterLoadout: Array.isArray(raw.starterLoadout) ? raw.starterLoadout.slice(0, 2) : [],
    techTreeUnlocked: Array.isArray(raw.techTreeUnlocked) ? raw.techTreeUnlocked : [],
    discoveredApexFusions: Array.isArray(raw.discoveredApexFusions) ? raw.discoveredApexFusions : [],
    completedTrials: Array.isArray(raw.completedTrials) ? raw.completedTrials : [],
    hullRecords: raw.hullRecords && typeof raw.hullRecords === 'object' ? raw.hullRecords : {},
    expeditionChain:
      raw.expeditionChain && typeof raw.expeditionChain === 'object'
        ? {
            chainIndex: Math.max(0, Math.floor(raw.expeditionChain.chainIndex ?? 0)),
            stage: Math.max(1, Math.min(3, Math.floor(raw.expeditionChain.stage ?? 1))),
            progress: Math.max(0, Math.floor(raw.expeditionChain.progress ?? 0)),
          }
        : def.expeditionChain,
    settings: { ...def.settings, ...(raw.settings ?? {}) },
    stats: { ...def.stats, ...(raw.stats ?? {}) },
    permanentUpgrades: { ...def.permanentUpgrades, ...(raw.permanentUpgrades ?? {}) },
    lastSavedTimestamp: Number.isFinite(raw.lastSavedTimestamp) ? raw.lastSavedTimestamp! : Date.now(),
  };
}

export function loadSave(): SaveDataV1 {
  try {
    const primary = localStorage.getItem(SAVE_KEY);
    if (primary) {
      const parsed = JSON.parse(primary);
      if (parsed && parsed.version === 1) {
        return mergeWithDefaults(parsed);
      }
    }
  } catch {
    // Fall through to crash-safe backup slot
  }
  try {
    const backup = localStorage.getItem(BACKUP_KEY);
    if (backup) {
      const parsed = JSON.parse(backup);
      if (parsed && parsed.version === 1) {
        return mergeWithDefaults(parsed);
      }
    }
  } catch {
    // Fresh save fallback
  }
  return createDefaultSave();
}

export function writeSave(data: SaveDataV1): void {
  const snapshot: SaveDataV1 = {
    ...data,
    version: 1,
    lastSavedTimestamp: Date.now(),
  };
  const serialized = JSON.stringify(snapshot);
  try {
    const prev = localStorage.getItem(SAVE_KEY);
    if (prev) {
      localStorage.setItem(BACKUP_KEY, prev);
    }
    localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    // Storage quota guard
  }
}

export interface OfflineWinchReward {
  elapsedMinutes: number;
  credits: number;
  scrap: number;
  cappedHours: number;
}

/**
 * Passive Automated Surface Salvage Winch earnings while away.
 * Scales smoothly with winch upgrade level and deepest reached stratum; capped at 12 hours.
 */
export function computeOfflineReward(save: SaveDataV1, nowMs = Date.now()): OfflineWinchReward | null {
  const diffMs = nowMs - (save.lastSavedTimestamp || nowMs);
  const elapsedMinutes = Math.floor(diffMs / 60000);
  if (elapsedMinutes < 5) return null; // Minimum 5 minutes away to show winch payout
  const maxMinutes = 12 * 60;
  const clampedMin = Math.min(elapsedMinutes, maxMinutes);
  const ratePerMin = 1.4 + save.permanentUpgrades.winchMotors * 0.65 + Math.min(2500, save.stats.maxDepthM) * 0.0012;
  const credits = Math.max(15, Math.round(clampedMin * ratePerMin));
  const scrap = Math.max(2, Math.round(clampedMin * (0.08 + save.permanentUpgrades.winchMotors * 0.03)));
  return {
    elapsedMinutes: clampedMin,
    credits,
    scrap,
    cappedHours: Math.round((clampedMin / 60) * 10) / 10,
  };
}

/** Portable Base64 offline Save Transfer Export (zero cloud server required!) */
export function exportSaveCode(save: SaveDataV1): string {
  const json = JSON.stringify(save);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `ABR1:${btoa(bin)}`;
}

/** Validates & imports a portable Save Transfer Code safely */
export function importSaveCode(code: string): SaveDataV1 | null {
  try {
    const trimmed = code.trim();
    if (!trimmed.startsWith('ABR1:')) return null;
    const bin = atob(trimmed.slice(5));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SaveDataV1>;
    if (!parsed || parsed.version !== 1) return null;
    return mergeWithDefaults(parsed);
  } catch {
    return null;
  }
}
