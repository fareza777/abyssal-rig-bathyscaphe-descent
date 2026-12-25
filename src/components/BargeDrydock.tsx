import React, { useMemo, useState } from 'react';
import { foleyAudio } from '../audio/foleyAudio';
import { APEX_FUSIONS } from '../game/apexFusions';
import { getAscensionProfile } from '../game/ascension';
import { CAMPAIGN_ACTS, HULL_LIVERIES, isCampaignActComplete, LIVERY_MAP } from '../game/campaign';
import { CATEGORY_LABELS, MODULE_CATALOG, MODULE_MAP } from '../game/catalog';
import { computeResearchRank, getUpgradeCost, REFINERY_RATES } from '../game/economy';
import { exportSaveCode, importSaveCode, type OfflineWinchReward } from '../game/saveSystem';
import { SYNERGY_LIST, SYNERGY_MAP } from '../game/synergies';
import { TECH_BRANCH_META, TECH_TREE_NODES, type TechBranchId } from '../game/techTree';
import { computeHullMilestoneTier, ENGINEERING_TRIALS, getExpeditionChainStage, getHullRecord } from '../game/trials';
import type { DiveMode, HullId, HullLiveryId, ModuleCategory, ModuleDef, SaveDataV1, SeaStateMode } from '../game/types';
import { ACHIEVEMENTS, HULL_MAP, HULLS, ORES, STRATA, WINCH_CHECKPOINTS } from '../game/worldData';
import { AD_CONFIG, f7Bridge } from '../native/f7Bridge';
import { BargeOceanCanvas } from './BargeOceanCanvas';
import {
  AnalogBrassGauge,
  AnimatedNumber,
  GuiIcon,
  MarineToggleSwitch,
  ModuleAtlasIcon,
} from './MarineInstruments';

type BargeTab = 'bridge' | 'drydock' | 'logbook' | 'ops';
type LogSubTab = 'modules' | 'apex' | 'specimens' | 'synergies' | 'bosses' | 'depthmap';

interface BargeDrydockProps {
  save: SaveDataV1;
  canClaimDaily: boolean;
  offlineReward: OfflineWinchReward | null;
  bannerVisible: boolean;
  onLaunchDive: (mode: DiveMode, startDepthM: number, customSeed?: string, trialId?: string) => void;
  onUpdateSave: (updater: (prev: SaveDataV1) => SaveDataV1) => void;
  onClaimContract: (contractId: string) => void;
  onClaimExpeditionChain: () => void;
  onClaimCampaignAct: (actNumber: number) => void;
  onOpenDaily: () => void;
  onOpenOffline: () => void;
  onReplayOnboarding: () => void;
  onReplayCinematic: () => void;
}

const UPGRADE_META: Array<{
  key: keyof SaveDataV1['permanentUpgrades'];
  name: string;
  shortBonus: string;
  baseCost: number;
  scrapCost: number;
}> = [
  { key: 'hullReinforcement', name: 'Hull Ribs', shortBonus: '+24 HP · +140m', baseCost: 85, scrapCost: 3 },
  { key: 'oxygenTanks', name: 'O2 Tanks', shortBonus: '+24s Oxygen', baseCost: 75, scrapCost: 3 },
  { key: 'drillTorque', name: 'Drill Torque', shortBonus: '+12% Mining', baseCost: 80, scrapCost: 3 },
  { key: 'batteryCells', name: 'Battery Bank', shortBonus: '+22 Power', baseCost: 70, scrapCost: 3 },
  { key: 'winchMotors', name: 'Winch & Jets', shortBonus: '+7% Thrust', baseCost: 95, scrapCost: 4 },
  { key: 'cargoCompressors', name: 'Ore Compactor', shortBonus: '+16kg Cargo', baseCost: 90, scrapCost: 4 },
];

function formatStatBadges(mod: ModuleDef): string[] {
  const s = mod.stats;
  const out: string[] = [];
  if (s.drillPower) out.push(`+${s.drillPower}% DRILL`);
  if (s.drillRadius) out.push(`+${s.drillRadius} BORE`);
  if (s.maxHull) out.push(`+${s.maxHull} HULL`);
  if (s.pressureRating) out.push(`+${s.pressureRating}m CRUSH`);
  if (s.maxOxygen) out.push(`+${s.maxOxygen}s O2`);
  if (s.maxBattery) out.push(`+${s.maxBattery} BAT`);
  if (s.thrustPower) out.push(`+${s.thrustPower}% THRUST`);
  if (s.cargoWeightMitigation) out.push(`-${s.cargoWeightMitigation}% DRAG`);
  if (s.ballastPower) out.push(`+${s.ballastPower}% PURGE`);
  if (s.sonarRadius) out.push(`+${s.sonarRadius} SONAR`);
  if (s.headlampRange) out.push(`+${s.headlampRange} LAMP`);
  if (s.weaponDamage) out.push(`+${s.weaponDamage} DMG`);
  if (s.voltaicChains) out.push(`+${s.voltaicChains} ARC`);
  if (s.magnetRadius) out.push(`+${s.magnetRadius} MAGNET`);
  if (s.cargoCapacity) out.push(`+${s.cargoCapacity}kg BAY`);
  if (s.droneCount) out.push(`+${s.droneCount} DRONE`);
  if (s.oreValueMult) out.push(`+${s.oreValueMult}% CR`);
  if (s.thermalResist) out.push(`+${s.thermalResist}% HEAT RES`);
  if (s.hullRepairRate) out.push(`+${s.hullRepairRate}/s SEAL`);
  return out;
}

export const BargeDrydock: React.FC<BargeDrydockProps> = ({
  save,
  canClaimDaily,
  offlineReward,
  bannerVisible,
  onLaunchDive,
  onUpdateSave,
  onClaimContract,
  onClaimExpeditionChain,
  onClaimCampaignAct,
  onOpenDaily,
  onOpenOffline,
  onReplayOnboarding,
  onReplayCinematic,
}) => {
  const [tab, setTab] = useState<BargeTab>('bridge');
  const [diveMode, setDiveMode] = useState<DiveMode>('expedition');
  const [launchDepthM, setLaunchDepthM] = useState<number>(0);
  const [showContracts, setShowContracts] = useState(false);
  const [showCampaign, setShowCampaign] = useState(false);
  const [showTrials, setShowTrials] = useState(false);
  const [techBranch, setTechBranch] = useState<TechBranchId>('excavation');
  const [liveryHint, setLiveryHint] = useState<string | null>(null);
  const [showLoadoutPicker, setShowLoadoutPicker] = useState(false);
  const [customSeedInput, setCustomSeedInput] = useState('');
  const [transferText, setTransferText] = useState('');
  const [transferMsg, setTransferMsg] = useState<string | null>(null);

  // Drydock 5-Hull Carousel index
  const [hullCarouselIdx, setHullCarouselIdx] = useState<number>(() =>
    Math.max(0, HULLS.findIndex((h) => h.id === save.selectedHull))
  );

  // Tech Log visual museum state
  const [logSub, setLogSub] = useState<LogSubTab>('modules');
  const [catFilter, setCatFilter] = useState<ModuleCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedMod, setInspectedMod] = useState<ModuleDef | null>(null);

  // Ops modals
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [iapStatus, setIapStatus] = useState<string | null>(null);
  const [iapBusy, setIapBusy] = useState(false);

  const selectedHull = HULL_MAP[save.selectedHull] ?? HULLS[0];
  const carouselHull = HULLS[hullCarouselIdx] ?? HULLS[0];
  const up = save.permanentUpgrades;
  const selectedMastery = save.hullMastery?.[selectedHull.id] ?? 0;
  const selectedMasteryMult = 1 + selectedMastery * 0.08;
  const effectiveCrushM = Math.round((selectedHull.basePressureDepth + up.hullReinforcement * 150) * selectedMasteryMult);
  const effectiveO2 = Math.round((selectedHull.baseOxygen + up.oxygenTanks * 26) * selectedMasteryMult);
  const effectiveCargo = Math.round((selectedHull.baseCargoKg + up.cargoCompressors * 18) * selectedMasteryMult);

  const researchRank = useMemo(() => computeResearchRank(save), [save]);
  const activeContracts = save.contracts ?? [];
  const expChain = save.expeditionChain ?? { chainIndex: 0, stage: 1, progress: 0 };
  const expChainStageDef = useMemo(
    () => getExpeditionChainStage(expChain.chainIndex, expChain.stage),
    [expChain.chainIndex, expChain.stage]
  );
  const chainReadyToClaim = expChain.progress >= expChainStageDef.target;
  const claimableContractCount = useMemo(
    () =>
      activeContracts.filter((c) => !c.claimed && c.progress >= c.target).length +
      (chainReadyToClaim ? 1 : 0),
    [activeContracts, chainReadyToClaim]
  );
  const unlockedTechSet = useMemo(() => new Set(save.techTreeUnlocked ?? []), [save.techTreeUnlocked]);

  const unlockTechNode = (nodeId: string, costCr: number, costAl: number) => {
    if (unlockedTechSet.has(nodeId) || save.credits < costCr || save.scrapAlloy < costAl) return;
    foleyAudio.playApexFusionForge();
    f7Bridge.impact('heavy');
    onUpdateSave((p) => ({
      ...p,
      credits: p.credits - costCr,
      scrapAlloy: p.scrapAlloy - costAl,
      techTreeUnlocked: [...(p.techTreeUnlocked ?? []), nodeId],
    }));
  };

  const cycleSeaState = () => {
    const order: SeaStateMode[] = ['noon', 'morning', 'golden', 'night'];
    const cur = save.settings.seaState && save.settings.seaState !== 'auto' ? save.settings.seaState : 'noon';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    foleyAudio.playSwitchClick();
    onUpdateSave((p) => ({ ...p, settings: { ...p.settings, seaState: next } }));
  };
  const claimableCampaignCount = useMemo(
    () => CAMPAIGN_ACTS.filter((a) => !save.campaignClaimedActs.includes(a.act) && isCampaignActComplete(a, save)).length,
    [save]
  );
  const activeLivery = LIVERY_MAP[save.selectedLivery] ?? LIVERY_MAP.survey_yellow;
  const ascProfile = useMemo(() => getAscensionProfile(save.selectedAscension), [save.selectedAscension]);
  const maxStarterSlots = researchRank.rank >= 8 ? 2 : 1;

  const toggleStarterModule = (modId: string) => {
    foleyAudio.playDockLatch();
    onUpdateSave((p) => {
      const cur = p.starterLoadout ?? [];
      if (cur.includes(modId)) {
        return { ...p, starterLoadout: cur.filter((x) => x !== modId) };
      }
      if (cur.length >= maxStarterSlots) {
        return { ...p, starterLoadout: [...cur.slice(1), modId] };
      }
      return { ...p, starterLoadout: [...cur, modId] };
    });
  };

  const selectLivery = (liveryId: HullLiveryId) => {
    const def = LIVERY_MAP[liveryId];
    if (!def) return;
    if (!def.checkUnlocked(save)) {
      foleyAudio.playRatchetTick();
      setLiveryHint(`${def.name}: ${def.unlockRequirementText}`);
      return;
    }
    foleyAudio.playSwitchClick();
    f7Bridge.impact('light');
    setLiveryHint(null);
    onUpdateSave((p) => ({ ...p, selectedLivery: liveryId }));
  };

  // Next Clear Expedition Milestone (drives instant player goal!)
  const nextMilestone = useMemo(() => {
    const nextStratum = STRATA.find((s) => save.stats.maxDepthM < s.maxDepthM && s.index < 5);
    if (nextStratum) {
      return {
        label: `NEXT STRATUM: S${nextStratum.index + 1} (${nextStratum.maxDepthM}m)`,
        pct: Math.min(100, Math.round((save.stats.maxDepthM / nextStratum.maxDepthM) * 100)),
        rightText: `${Math.round(save.stats.maxDepthM)}/${nextStratum.maxDepthM}m`,
      };
    }
    return {
      label: 'HADAL ABYSS REACHED — ENDLESS RECORD',
      pct: 100,
      rightText: `${Math.round(save.stats.maxDepthM)}m`,
    };
  }, [save.stats.maxDepthM]);

  const discoveredSet = useMemo(() => new Set(save.discoveredModules), [save.discoveredModules]);
  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MODULE_CATALOG.filter((m) => {
      if (catFilter !== 'all' && m.category !== catFilter) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.tags.some((t) => t.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [catFilter, searchQuery]);

  const unclaimedAchCount = useMemo(() => {
    return ACHIEVEMENTS.filter(
      (a) => !save.claimedAchievements.includes(a.id) && (save.stats[a.statKey] as number) >= a.target
    ).length;
  }, [save.claimedAchievements, save.stats]);

  const buyUpgrade = (key: keyof SaveDataV1['permanentUpgrades'], baseCost: number, scrapBase: number) => {
    const lvl = save.permanentUpgrades[key];
    if (lvl >= 10) return;
    const { credits: cost, scrap: scrapNeed } = getUpgradeCost(baseCost, scrapBase, lvl);
    if (save.credits < cost || save.scrapAlloy < scrapNeed) return;
    foleyAudio.playDockLatch();
    f7Bridge.impact('medium');
    onUpdateSave((prev) => ({
      ...prev,
      credits: prev.credits - cost,
      scrapAlloy: prev.scrapAlloy - scrapNeed,
      permanentUpgrades: { ...prev.permanentUpgrades, [key]: prev.permanentUpgrades[key] + 1 },
    }));
  };

  const forgeHullMastery = (hullId: HullId) => {
    const curStars = save.hullMastery?.[hullId] ?? 0;
    if (curStars >= 5 || !save.unlockedHulls.includes(hullId)) return;
    const scrapCost = 6 + curStars * 6;
    if (save.scrapAlloy < scrapCost) return;
    foleyAudio.playDockLatch();
    f7Bridge.impact('heavy');
    onUpdateSave((prev) => ({
      ...prev,
      scrapAlloy: prev.scrapAlloy - scrapCost,
      hullMastery: {
        ...(prev.hullMastery ?? {
          hull_scout: 0,
          hull_borer: 0,
          hull_titan: 0,
          hull_surveyor: 0,
          hull_harvester: 0,
        }),
        [hullId]: curStars + 1,
      },
    }));
  };

  const tradeAlloyForCredits = () => {
    if (save.scrapAlloy < REFINERY_RATES.alloyToCreditsIn) return;
    foleyAudio.playCrystalCollect(2);
    f7Bridge.impact('light');
    onUpdateSave((prev) => ({
      ...prev,
      scrapAlloy: prev.scrapAlloy - REFINERY_RATES.alloyToCreditsIn,
      credits: prev.credits + REFINERY_RATES.alloyToCreditsOut,
      stats: { ...prev.stats, totalCreditsEarned: prev.stats.totalCreditsEarned + REFINERY_RATES.alloyToCreditsOut },
    }));
  };

  const tradeCreditsForAlloy = () => {
    if (save.credits < REFINERY_RATES.creditsToAlloyIn) return;
    foleyAudio.playDockLatch();
    f7Bridge.impact('light');
    onUpdateSave((prev) => ({
      ...prev,
      credits: prev.credits - REFINERY_RATES.creditsToAlloyIn,
      scrapAlloy: prev.scrapAlloy + REFINERY_RATES.creditsToAlloyOut,
    }));
  };

  const selectOrUnlockHull = (hullId: HullId, cost: number) => {
    const unlocked = save.unlockedHulls.includes(hullId);
    if (unlocked) {
      foleyAudio.playSwitchClick();
      onUpdateSave((prev) => ({ ...prev, selectedHull: hullId }));
      return;
    }
    if (save.credits < cost) return;
    foleyAudio.playDockLatch();
    f7Bridge.impact('heavy');
    onUpdateSave((prev) => ({
      ...prev,
      credits: prev.credits - cost,
      selectedHull: hullId,
      unlockedHulls: [...prev.unlockedHulls, hullId],
    }));
  };

  const claimAchievement = (achId: string, reward: number) => {
    foleyAudio.playCrystalCollect(3);
    f7Bridge.impact('medium');
    onUpdateSave((prev) => ({
      ...prev,
      credits: prev.credits + reward,
      claimedAchievements: [...prev.claimedAchievements, achId],
      stats: { ...prev.stats, totalCreditsEarned: prev.stats.totalCreditsEarned + reward },
    }));
  };

  const handleBuyRemoveAds = async () => {
    if (iapBusy || save.removeAdsOwned) return;
    setIapBusy(true);
    const res = await f7Bridge.purchaseRemoveAds();
    setIapBusy(false);
    setIapStatus(res.message);
    if (res.purchased) onUpdateSave((prev) => ({ ...prev, removeAdsOwned: true }));
  };

  const handleRestorePurchases = async () => {
    if (iapBusy) return;
    setIapBusy(true);
    const res = await f7Bridge.restorePurchases();
    setIapBusy(false);
    setIapStatus(res.message);
    if (res.removeAdsOwned && !save.removeAdsOwned) {
      onUpdateSave((prev) => ({ ...prev, removeAdsOwned: true }));
    }
  };

  const availableCheckpoints = WINCH_CHECKPOINTS.filter((d) => d <= save.winchCheckpointDepthM);

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', height: '100%', overflow: 'hidden' }}>
      {/* TOP RESEARCH BARGE TELEMETRY HEADER */}
      <header
        style={{
          padding: 'calc(8px + var(--safe-top)) 12px 8px',
          background: 'var(--bg-deck)',
          borderBottom: '2.5px solid var(--brass-main)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexShrink: 0,
          zIndex: 4,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img
            src="./assets/art/app_icon_192.png"
            alt="Abyssal Rig"
            style={{ width: 38, height: 38, borderRadius: 9, border: '2px solid var(--brass-main)' }}
          />
          <div>
            <div style={{ fontSize: 15.5, fontWeight: 900, letterSpacing: '0.04em', lineHeight: 1.05 }}>ABYSSAL RIG</div>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-teal)', letterSpacing: '0.06em' }}>
              {selectedHull.code} · {selectedHull.name.toUpperCase()}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 9px',
              borderRadius: 8,
              background: 'var(--bg-plate-alt)',
              border: '1.5px solid var(--brass-main)',
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              fontWeight: 900,
              color: 'var(--text-gold)',
            }}
          >
            <GuiIcon name="gui_credits" size={18} />
            <AnimatedNumber value={save.credits} />
          </div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 9px',
              borderRadius: 8,
              background: 'var(--bg-plate-alt)',
              border: '1.5px solid var(--turquoise)',
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              fontWeight: 900,
              color: 'var(--text-teal)',
            }}
          >
            <GuiIcon name="gui_alloy" size={18} />
            <AnimatedNumber value={save.scrapAlloy} />
          </div>
        </div>
      </header>

      {/* TAB 1: ZERO-SCROLL LIVING SURFACE RESEARCH BARGE BRIDGE */}
      {tab === 'bridge' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* UPPER HALF: LIVE 60 FPS ANIMATED OCEAN, ROCKING 3D BARGE & BOBBING 3D BATHYSCAPHE */}
          <div style={{ position: 'relative', flex: '1 1 48%', minHeight: 205, overflow: 'hidden', borderBottom: '3px solid var(--brass-main)' }}>
            <BargeOceanCanvas
              hullId={selectedHull.id}
              theme={save.settings.theme}
              seaState={save.settings.seaState ?? 'auto'}
              liveryCssFilter={activeLivery.cssFilter}
            />

            {/* Floating Action Badges Over Ocean Canvas (Daily, Campaign Missions, Orders, Winch, Intro VO) */}
            {/* Clean 4-Column Responsive Top Bar Over Ocean Sky (100% unclipped even at 360px, zero overlap over 3D Barge!) */}
            <div
              style={{
                position: 'absolute',
                top: 7,
                left: 8,
                right: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                pointerEvents: 'none',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5, pointerEvents: 'auto' }}>
                <button
                  type="button"
                  className="brass-btn brass-btn-secondary"
                  style={{ padding: '5px 3px', fontSize: 10, gap: 3, minWidth: 0 }}
                  onClick={() => {
                    foleyAudio.playSwitchClick();
                    onOpenDaily();
                  }}
                >
                  <GuiIcon name="gui_daily" size={14} />
                  <span>DAILY</span>
                  {canClaimDaily && (
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: '#E84420',
                        border: '1px solid #FFFFFF',
                        flexShrink: 0,
                      }}
                    />
                  )}
                </button>
                <button
                  type="button"
                  className={`brass-btn ${claimableCampaignCount > 0 ? '' : 'brass-btn-secondary'}`}
                  style={{ padding: '5px 3px', fontSize: 10, gap: 3, minWidth: 0 }}
                  onClick={() => {
                    foleyAudio.playSwitchClick();
                    setShowCampaign(true);
                  }}
                >
                  <GuiIcon name="gui_sonar" size={14} />
                  <span>SURVEY</span>
                  {claimableCampaignCount > 0 && (
                    <span
                      style={{
                        minWidth: 14,
                        height: 14,
                        borderRadius: 7,
                        background: '#E84420',
                        color: '#FFFFFF',
                        fontSize: 9,
                        fontWeight: 900,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 3px',
                        flexShrink: 0,
                      }}
                    >
                      {claimableCampaignCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={`brass-btn ${claimableContractCount > 0 ? '' : 'brass-btn-secondary'}`}
                  style={{ padding: '5px 3px', fontSize: 10, gap: 3, minWidth: 0 }}
                  onClick={() => {
                    foleyAudio.playSwitchClick();
                    setShowContracts(true);
                  }}
                >
                  <GuiIcon name="gui_trophy" size={14} />
                  <span>ORDERS</span>
                  {claimableContractCount > 0 && (
                    <span
                      style={{
                        minWidth: 14,
                        height: 14,
                        borderRadius: 7,
                        background: '#E84420',
                        color: '#FFFFFF',
                        fontSize: 9,
                        fontWeight: 900,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 3px',
                        flexShrink: 0,
                      }}
                    >
                      {claimableContractCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className="brass-btn brass-btn-secondary"
                  style={{ padding: '5px 3px', fontSize: 10, gap: 3, minWidth: 0 }}
                  onClick={() => {
                    foleyAudio.playSwitchClick();
                    onReplayCinematic();
                  }}
                >
                  <GuiIcon name="gui_play" size={14} />
                  <span>INTRO</span>
                </button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pointerEvents: 'none' }}>
                <div>
                  {offlineReward && (
                    <button
                      type="button"
                      className="brass-btn brass-btn-teal"
                      style={{ padding: '4px 9px', fontSize: 10.5, pointerEvents: 'auto' }}
                      onClick={() => {
                        foleyAudio.playSwitchClick();
                        onOpenOffline();
                      }}
                    >
                      <GuiIcon name="gui_credits" size={14} />
                      <span>WINCH +{offlineReward.credits}</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={cycleSeaState}
                  style={{
                    pointerEvents: 'auto',
                    padding: '3px 8px',
                    borderRadius: 6,
                    border: '1.5px solid rgba(196, 142, 36, 0.85)',
                    background: 'rgba(6, 22, 34, 0.78)',
                    color: '#F4FCFF',
                    fontSize: 9.5,
                    fontWeight: 900,
                    fontFamily: 'var(--font-mono)',
                    cursor: 'pointer',
                  }}
                >
                  SKY:{' '}
                  {(save.settings.theme === 'dark'
                    ? 'night'
                    : save.settings.seaState && save.settings.seaState !== 'auto'
                    ? save.settings.seaState
                    : 'noon'
                  ).toUpperCase()}
                </button>
              </div>
            </div>

            {/* 3 Machined Brass Readiness Analog Dials Anchored Along Lower Ocean Rim */}
            <div
              style={{
                position: 'absolute',
                left: 10,
                right: 10,
                bottom: 8,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                pointerEvents: 'none',
              }}
            >
              <AnalogBrassGauge
                label="CRUSH"
                valueText={`${effectiveCrushM}m`}
                ratio={Math.min(1, effectiveCrushM / 3500)}
                size={76}
                accentColor="#19C5D6"
              />
              <AnalogBrassGauge
                label="OXYGEN"
                valueText={`${effectiveO2}s`}
                ratio={Math.min(1, effectiveO2 / 420)}
                size={76}
                accentColor="#23C97F"
              />
              <AnalogBrassGauge
                label="CARGO"
                valueText={`${effectiveCargo}kg`}
                ratio={Math.min(1, effectiveCargo / 260)}
                size={76}
                accentColor="#F5BB0A"
              />
            </div>
          </div>

          {/* LOWER HALF: ZERO-SCROLL RIVETED MARINE LAUNCH COMMAND DECK */}
          <div style={{ padding: '10px 10px 10px', display: 'flex', flexDirection: 'column', gap: 9, background: 'var(--bg-deck)' }}>
            {/* Next Expedition Milestone Progress Bar */}
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 9,
                background: 'var(--bg-plate-alt)',
                border: '1.5px solid var(--brass-main)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 900, color: 'var(--ink-primary)' }}>
                <span>{nextMilestone.label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-teal)' }}>{nextMilestone.rightText}</span>
              </div>
              <div style={{ height: 6, borderRadius: 4, background: 'var(--bg-inset)', marginTop: 5, overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${Math.max(4, nextMilestone.pct)}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #0FAFC4 0%, #F5BB0A 100%)',
                    transition: 'width 300ms ease',
                  }}
                />
              </div>
            </div>

            {/* 5-Mode Selector (Expedition, Daily Seed, Endless, Deep-Core Gauntlet, 12 Engineering Trials!) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
              {(
                [
                  ['expedition', 'SURVEY', '5 Strata'],
                  ['daily', 'DAILY', 'Fixed'],
                  ['endless', 'ENDLESS', '2500m+'],
                  ['gauntlet', 'GAUNTLET', '5 Bosses'],
                  ['trial', 'TRIALS', `${(save.completedTrials ?? []).length}/12`],
                ] as Array<[DiveMode, string, string]>
              ).map(([m, label, sub]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    foleyAudio.playRatchetTick();
                    if (m === 'trial') {
                      setShowTrials(true);
                    } else {
                      setDiveMode(m);
                    }
                  }}
                  style={{
                    padding: '6px 2px',
                    borderRadius: 9,
                    minWidth: 0,
                    border: `2px solid ${diveMode === m ? 'var(--safety-yellow)' : m === 'trial' ? 'var(--turquoise)' : 'var(--brass-main)'}`,
                    background: diveMode === m ? 'rgba(245,187,10,0.24)' : 'var(--bg-plate-alt)',
                    color: 'var(--ink-primary)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</div>
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: m === 'trial' ? 'var(--text-teal)' : 'var(--ink-secondary)' }}>{sub}</div>
                </button>
              ))}
            </div>

            {/* Compact Ascension (with Named Modifier) + Winch Checkpoint Row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{ padding: '6px 9px', borderRadius: 9, background: 'var(--bg-plate-alt)', border: '1.5px solid var(--brass-main)', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 11, fontWeight: 900, color: 'var(--ink-secondary)' }}>ASC</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="brass-btn brass-btn-secondary"
                      style={{ padding: '2px 8px', fontSize: 13 }}
                      disabled={save.selectedAscension <= 1}
                      onClick={() => {
                        foleyAudio.playRatchetTick();
                        onUpdateSave((p) => ({ ...p, selectedAscension: Math.max(1, p.selectedAscension - 1) }));
                      }}
                    >
                      −
                    </button>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 900, fontSize: 13.5 }}>{save.selectedAscension}</span>
                    <button
                      type="button"
                      className="brass-btn brass-btn-secondary"
                      style={{ padding: '2px 8px', fontSize: 13 }}
                      disabled={save.selectedAscension >= Math.min(15, save.stats.ascensionUnlocked)}
                      onClick={() => {
                        foleyAudio.playRatchetTick();
                        onUpdateSave((p) => ({
                          ...p,
                          selectedAscension: Math.min(15, p.stats.ascensionUnlocked, p.selectedAscension + 1),
                        }));
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--text-teal)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {ascProfile.title}
                </div>
              </div>

              <div style={{ padding: '6px 9px', borderRadius: 9, background: 'var(--bg-plate-alt)', border: '1.5px solid var(--brass-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <span style={{ fontSize: 11.5, fontWeight: 900, color: 'var(--ink-secondary)' }}>DROP</span>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {availableCheckpoints.map((cp) => (
                    <button
                      key={cp}
                      type="button"
                      onClick={() => {
                        foleyAudio.playRatchetTick();
                        setLaunchDepthM(cp);
                      }}
                      style={{
                        padding: '3px 7px',
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 900,
                        fontFamily: 'var(--font-mono)',
                        border: `1.5px solid ${launchDepthM === cp ? 'var(--turquoise)' : 'var(--brass-main)'}`,
                        background: launchDepthM === cp ? 'var(--turquoise)' : 'var(--bg-plate)',
                        color: launchDepthM === cp ? '#FFFFFF' : 'var(--ink-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      {cp}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Hero Launch Lever CTA */}
            <button
              type="button"
              className="brass-btn brass-btn-hero"
              style={{ width: '100%', padding: '14px 16px', fontSize: 16 }}
              onClick={() => {
                foleyAudio.unlock();
                foleyAudio.playDockLatch();
                f7Bridge.impact('heavy');
                onLaunchDive(
                  diveMode,
                  diveMode === 'daily' || diveMode === 'gauntlet' ? 0 : launchDepthM,
                  diveMode === 'expedition' ? customSeedInput : undefined
                );
              }}
            >
              <GuiIcon name="gui_launch" size={26} />
              <span>{diveMode === 'gauntlet' ? 'ENTER DEEP-CORE GAUNTLET' : 'LAUNCH BATHYSCAPHE DESCENT'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TABS 2–4: SCROLLABLE CLEAN CONSOLES */}
      {tab !== 'bridge' && (
        <main className="clean-scroll" style={{ flex: 1, padding: '10px 10px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* TAB 2: DRYDOCK — RESEARCH RANK, 5-HULL MASTERY CAROUSEL, BALANCED UPGRADES & ALLOY REFINERY */}
          {tab === 'drydock' && (
            <>
              {/* Permanent Research Rank Bonus Banner (links Tech Log -> Power!) */}
              <section className="marine-plate-compact" style={{ padding: '9px 11px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span className="brass-strip">RESEARCH RANK {researchRank.rank}</span>
                  <span style={{ fontSize: 12, fontWeight: 900, fontFamily: 'var(--font-mono)', color: 'var(--text-teal)' }}>
                    +{researchRank.oreBonusPct}% CR · +{researchRank.drillBonusPct}% DRILL
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <div style={{ flex: 1, height: 6, borderRadius: 4, background: 'var(--bg-inset)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, Math.round(((researchRank.points % 5) / 5) * 100))}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #12B8C9 0%, #F5BB0A 100%)',
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)' }}>
                    {researchRank.points}/{researchRank.nextRankPoints} PTS
                  </span>
                </div>
              </section>

              <section className="marine-plate-compact" style={{ padding: 11 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="brass-strip">
                    HULL BAY {hullCarouselIdx + 1} / {HULLS.length}
                  </span>
                  <span className="tag-pill" style={{ color: SYNERGY_MAP[carouselHull.starterTag].color }}>
                    {carouselHull.starterTag}
                  </span>
                </div>

                {/* Carousel Hero Selector */}
                {(() => {
                  const stars = save.hullMastery?.[carouselHull.id] ?? 0;
                  const mult = 1 + stars * 0.08;
                  const unlocked = save.unlockedHulls.includes(carouselHull.id);
                  const active = save.selectedHull === carouselHull.id;
                  const forgeCost = 6 + stars * 6;
                  return (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          className="brass-btn brass-btn-secondary"
                          style={{ padding: '14px 10px', fontSize: 16 }}
                          onClick={() => {
                            foleyAudio.playRatchetTick();
                            setHullCarouselIdx((hullCarouselIdx + HULLS.length - 1) % HULLS.length);
                          }}
                        >
                          ‹
                        </button>

                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div
                            style={{
                              width: 94,
                              height: 94,
                              borderRadius: 12,
                              border: '2px solid var(--brass-main)',
                              background: 'radial-gradient(circle, rgba(22,124,148,0.45) 0%, rgba(7,26,38,0.92) 100%)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <img
                              src={`./assets/baked/hulls/${carouselHull.spriteKey}_albedo.png`}
                              alt={carouselHull.name}
                              className="sub-bob"
                              style={{ width: 80, height: 80, objectFit: 'contain', filter: activeLivery.cssFilter }}
                            />
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--ink-primary)' }}>
                              {carouselHull.code} {carouselHull.name}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 3, marginTop: 2 }}>
                              {Array.from({ length: 5 }).map((_, idx) => (
                                <span
                                  key={idx}
                                  className="mastery-star"
                                  style={{ color: idx < stars ? '#F5BB0A' : 'var(--bg-inset)' }}
                                >
                                  ★
                                </span>
                              ))}
                              <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-gold)', fontFamily: 'var(--font-mono)', marginLeft: 4 }}>
                                {stars > 0 ? `+${stars * 8}% ALL` : 'BASE TIER'}
                              </span>
                            </div>

                            {/* 4 Visual Spec Progress Bars (dynamically boosted by Mastery Stars!) */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginTop: 6 }}>
                              {[
                                ['HP', Math.round(carouselHull.baseHull * mult), 340, '#23C97F'],
                                ['CRUSH', Math.round(carouselHull.basePressureDepth * mult), 3800, '#19C5D6'],
                                ['CARGO', Math.round(carouselHull.baseCargoKg * mult), 180, '#F5BB0A'],
                                ['DRILL', Math.round(carouselHull.baseDrillPower * mult * 100), 210, '#FF8C24'],
                              ].map(([lbl, val, max, col]) => (
                                <div key={String(lbl)}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 800, fontFamily: 'var(--font-mono)' }}>
                                    <span style={{ color: 'var(--ink-secondary)' }}>{lbl}</span>
                                    <span style={{ color: 'var(--ink-primary)' }}>{val}</span>
                                  </div>
                                  <div style={{ height: 5, borderRadius: 3, background: 'var(--bg-inset)', overflow: 'hidden' }}>
                                    <div style={{ width: `${Math.min(100, Math.round((Number(val) / Number(max)) * 100))}%`, height: '100%', background: String(col), transition: 'width 260ms ease' }} />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="brass-btn brass-btn-secondary"
                          style={{ padding: '14px 10px', fontSize: 16 }}
                          onClick={() => {
                            foleyAudio.playRatchetTick();
                            setHullCarouselIdx((hullCarouselIdx + 1) % HULLS.length);
                          }}
                        >
                          ›
                        </button>
                      </div>

                      {/* Hull Equip + Mastery Forge Row */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {HULLS.map((h, i) => (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => setHullCarouselIdx(i)}
                              style={{
                                width: i === hullCarouselIdx ? 20 : 8,
                                height: 8,
                                borderRadius: 4,
                                border: 'none',
                                background: i === hullCarouselIdx ? 'var(--safety-yellow)' : 'var(--bg-inset)',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            />
                          ))}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {unlocked && stars < 5 && (
                            <button
                              type="button"
                              className="brass-btn brass-btn-secondary"
                              style={{ padding: '7px 10px', fontSize: 11.5 }}
                              disabled={save.scrapAlloy < forgeCost}
                              onClick={() => forgeHullMastery(carouselHull.id)}
                            >
                              FORGE ★{stars + 1} ({forgeCost} AL)
                            </button>
                          )}
                          <button
                            type="button"
                            className={`brass-btn ${active ? 'brass-btn-teal' : unlocked ? 'brass-btn-secondary' : ''}`}
                            style={{ padding: '7px 13px', fontSize: 12 }}
                            disabled={!unlocked && save.credits < carouselHull.unlockCost}
                            onClick={() => selectOrUnlockHull(carouselHull.id, carouselHull.unlockCost)}
                          >
                            {active ? 'EQUIPPED ✓' : unlocked ? 'EQUIP' : `UNLOCK (${carouselHull.unlockCost} CR)`}
                          </button>
                        </div>
                      </div>
                      {/* Industrial Hull Livery Paint Swatches (100% Earned via Exploration — Zero Gacha!) */}
                      <div style={{ marginTop: 10, paddingTop: 9, borderTop: '1px solid rgba(196,142,36,0.35)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 900, color: 'var(--ink-secondary)', letterSpacing: '0.05em' }}>
                            HULL LIVERY · {activeLivery.name.toUpperCase()}
                          </span>
                          <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-teal)' }}>EARNED FINISH</span>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          {HULL_LIVERIES.map((liv) => {
                            const livUnlocked = liv.checkUnlocked(save);
                            const isPicked = save.selectedLivery === liv.id;
                            return (
                              <button
                                key={liv.id}
                                type="button"
                                title={`${liv.name} (${liv.unlockRequirementText})`}
                                onClick={() => selectLivery(liv.id)}
                                style={{
                                  flex: 1,
                                  height: 28,
                                  borderRadius: 7,
                                  border: `2.5px solid ${isPicked ? '#24E6F0' : livUnlocked ? 'var(--brass-main)' : 'var(--bg-inset)'}`,
                                  background: `linear-gradient(135deg, ${liv.swatchHex} 0%, ${liv.accentHex} 100%)`,
                                  opacity: livUnlocked ? 1 : 0.42,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 11,
                                  fontWeight: 900,
                                  color: '#081822',
                                  boxShadow: isPicked ? '0 0 10px rgba(36, 230, 240, 0.55)' : 'none',
                                }}
                              >
                                {isPicked ? '✓' : livUnlocked ? '' : '🔒'}
                              </button>
                            );
                          })}
                        </div>
                        {liveryHint && (
                          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-warn)', marginTop: 5 }}>
                            {liveryHint}
                          </div>
                        )}
                      </div>

                      {/* B6: Per-Hull Personal Best & Mastery Milestones (incentivizes mastering all 5 hulls!) */}
                      {(() => {
                        const hRec = getHullRecord(save, carouselHull.id);
                        const hMil = computeHullMilestoneTier(hRec);
                        return (
                          <div style={{ marginTop: 9, paddingTop: 8, borderTop: '1px solid rgba(196,142,36,0.35)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 900 }}>
                              <span style={{ color: 'var(--ink-secondary)' }}>
                                HULL SERVICE RECORD · {hMil.tier}/4 MEDALS
                              </span>
                              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-green)' }}>
                                +{hMil.bonusPct}% MASTERY
                              </span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--ink-primary)', marginTop: 3 }}>
                              <span>DEPTH: {hRec.maxDepthM}m</span>
                              <span>EXTRACTS: {hRec.extractions}</span>
                              <span>BOSSES: {hRec.bossesDefeated}</span>
                            </div>
                            <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-teal)', marginTop: 3 }}>
                              NEXT: {hMil.nextGoalText}
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  );
                })()}
              </section>

              {/* B3: 18-NODE BARGE ENGINEERING TECH TREE (3 BRANCHES x 6 TIERS!) */}
              <section className="marine-plate-compact" style={{ padding: 11 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="brass-strip">
                    ENGINEERING TECH TREE ({unlockedTechSet.size}/18)
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--text-teal)' }}>PERMANENT PERKS</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5, marginBottom: 9 }}>
                  {(['excavation', 'pressure', 'ordnance'] as TechBranchId[]).map((bKey) => {
                    const meta = TECH_BRANCH_META[bKey];
                    const bNodes = TECH_TREE_NODES.filter((n) => n.branch === bKey);
                    const bOwned = bNodes.filter((n) => unlockedTechSet.has(n.id)).length;
                    const active = techBranch === bKey;
                    return (
                      <button
                        key={bKey}
                        type="button"
                        onClick={() => {
                          foleyAudio.playRatchetTick();
                          setTechBranch(bKey);
                        }}
                        style={{
                          padding: '6px 4px',
                          borderRadius: 8,
                          border: `2px solid ${active ? meta.color : 'var(--brass-main)'}`,
                          background: active ? 'rgba(245, 187, 10, 0.22)' : 'var(--bg-plate-alt)',
                          color: 'var(--ink-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontSize: 10.5, fontWeight: 900 }}>{meta.shortLabel}</div>
                        <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--text-teal)' }}>
                          {bOwned}/6
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {TECH_TREE_NODES.filter((n) => n.branch === techBranch).map((node) => {
                    const owned = unlockedTechSet.has(node.id);
                    const reqMet = !node.requires || unlockedTechSet.has(node.requires);
                    const bossMet = !node.minBossesDefeated || save.stats.bossesDefeated >= node.minBossesDefeated;
                    const canBuy = !owned && reqMet && bossMet && save.credits >= node.costCredits && save.scrapAlloy >= node.costAlloy;
                    return (
                      <div
                        key={node.id}
                        className="recessed-readout"
                        style={{
                          padding: '8px 10px',
                          borderRadius: 9,
                          borderColor: owned ? 'var(--emerald-ok)' : node.isCapstone ? 'var(--safety-yellow)' : 'var(--brass-main)',
                          opacity: owned || reqMet ? 1 : 0.68,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 900, color: 'var(--ink-primary)' }}>
                              T{node.tier} · {node.name}
                            </div>
                            <div style={{ fontSize: 11, fontWeight: 800, color: owned ? 'var(--text-green)' : 'var(--text-teal)' }}>
                              {node.shortEffect}
                            </div>
                          </div>
                          {owned ? (
                            <span style={{ fontSize: 11, fontWeight: 900, color: 'var(--text-green)', flexShrink: 0 }}>ACTIVE ✓</span>
                          ) : (
                            <button
                              type="button"
                              className="brass-btn"
                              style={{ padding: '5px 8px', fontSize: 10.5, flexShrink: 0 }}
                              disabled={!canBuy}
                              onClick={() => unlockTechNode(node.id, node.costCredits, node.costAlloy)}
                            >
                              {!reqMet
                                ? `REQ T${node.tier - 1}`
                                : !bossMet
                                ? `${node.minBossesDefeated} BOSSES`
                                : `${node.costCredits} CR · ${node.costAlloy} AL`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 2-COLUMN BALANCED PERMANENT UPGRADE GRID */}
              <section className="marine-plate-compact" style={{ padding: 11 }}>
                <div className="brass-strip" style={{ marginBottom: 9 }}>
                  PERMANENT BARGE UPGRADES
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {UPGRADE_META.map((u) => {
                    const lvl = save.permanentUpgrades[u.key];
                    const { credits: cost, scrap: scrapNeed } = getUpgradeCost(u.baseCost, u.scrapCost, lvl);
                    const maxed = lvl >= 10;
                    const canAfford = !maxed && save.credits >= cost && save.scrapAlloy >= scrapNeed;
                    return (
                      <div
                        key={u.key}
                        className="recessed-readout"
                        style={{
                          padding: 9,
                          borderRadius: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: 13.5, color: 'var(--ink-primary)' }}>{u.name}</strong>
                            <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--text-teal)' }}>
                              L{lvl}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 2 }}>{u.shortBonus}</div>
                          <div style={{ height: 5, borderRadius: 3, background: 'var(--bg-inset)', marginTop: 5, overflow: 'hidden' }}>
                            <div style={{ width: `${lvl * 10}%`, height: '100%', background: 'var(--turquoise)' }} />
                          </div>
                        </div>
                        <button
                          type="button"
                          className="brass-btn"
                          style={{ width: '100%', padding: '7px 6px', fontSize: 11.5 }}
                          disabled={!canAfford}
                          onClick={() => buyUpgrade(u.key, u.baseCost, u.scrapCost)}
                        >
                          {maxed ? 'MAXED ✓' : `${cost} CR · ${scrapNeed} AL`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* PRE-DIVE STARTER MODULE LOADOUT DECK (1 Slot Base · 2 Slots at Research Rank 8+) */}
              <section className="marine-plate-compact" style={{ padding: 11 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="brass-strip">
                    STARTER LOADOUT ({(save.starterLoadout ?? []).length}/{maxStarterSlots})
                  </span>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 11 }}
                    onClick={() => {
                      foleyAudio.playSwitchClick();
                      setShowLoadoutPicker(true);
                    }}
                  >
                    EDIT SLOTS
                  </button>
                </div>
                {(save.starterLoadout ?? []).length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                    Pin any discovered Tech Log blueprint to start every dive equipped. (2nd slot unlocks at Research Rank 8.)
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {(save.starterLoadout ?? []).map((id) => {
                      const mod = MODULE_MAP[id];
                      if (!mod) return null;
                      return (
                        <div key={id} className="recessed-readout" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 7, borderRadius: 9 }}>
                          <ModuleAtlasIcon category={mod.category} atlasIndex={mod.atlasIndex} size={36} rarity={mod.rarity} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--ink-primary)' }}>{mod.name}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-teal)', fontWeight: 800 }}>{mod.tags.join(' · ')}</div>
                          </div>
                          <button
                            type="button"
                            className="brass-btn brass-btn-secondary"
                            style={{ padding: '4px 8px', fontSize: 10.5 }}
                            onClick={() => toggleStarterModule(id)}
                          >
                            CLEAR
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* ALLOY REFINERY EXCHANGE — PREVENTS CURRENCY DEADLOCK FOREVER */}
              <section className="marine-plate-compact" style={{ padding: 11 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="brass-strip">ALLOY REFINERY EXCHANGE</span>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--ink-secondary)' }}>ZERO LOCKOUT</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    style={{ padding: '9px 8px', fontSize: 12 }}
                    disabled={save.scrapAlloy < REFINERY_RATES.alloyToCreditsIn}
                    onClick={tradeAlloyForCredits}
                  >
                    <GuiIcon name="gui_credits" size={18} />
                    <span>
                      {REFINERY_RATES.alloyToCreditsIn} AL → +{REFINERY_RATES.alloyToCreditsOut} CR
                    </span>
                  </button>
                  <button
                    type="button"
                    className="brass-btn brass-btn-teal"
                    style={{ padding: '9px 8px', fontSize: 12 }}
                    disabled={save.credits < REFINERY_RATES.creditsToAlloyIn}
                    onClick={tradeCreditsForAlloy}
                  >
                    <GuiIcon name="gui_alloy" size={18} />
                    <span>
                      {REFINERY_RATES.creditsToAlloyIn} CR → +{REFINERY_RATES.creditsToAlloyOut} AL
                    </span>
                  </button>
                </div>
              </section>
            </>
          )}

          {/* TAB 3: VISUAL 210-ITEM COLLECTIBLE ICON GRID + TAP-TO-INSPECT BLUEPRINT */}
          {tab === 'logbook' && (
            <section className="marine-plate-compact" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="brass-strip">TECH LOG ({MODULE_CATALOG.length})</span>
                <span style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--text-gold)', whiteSpace: 'nowrap' }}>
                  {save.discoveredModules.length}/{MODULE_CATALOG.length} LOGGED
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 3 }}>
                {(
                  [
                    ['modules', 'MODS'],
                    ['apex', 'APEX'],
                    ['specimens', 'ORES'],
                    ['synergies', 'SYN'],
                    ['bosses', 'BOSS'],
                    ['depthmap', 'MAP'],
                  ] as Array<[LogSubTab, string]>
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`brass-btn ${logSub === k ? '' : 'brass-btn-secondary'}`}
                    style={{ padding: '7px 1px', fontSize: 10, minWidth: 0 }}
                    onClick={() => {
                      foleyAudio.playRatchetTick();
                      setLogSub(k);
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {logSub === 'apex' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, fontWeight: 800, color: 'var(--ink-secondary)' }}>
                    <span>TIER-4 APEX PROTOTYPE FUSIONS</span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-gold)' }}>
                      {(save.discoveredApexFusions ?? []).length}/14 FORGED
                    </span>
                  </div>
                  {APEX_FUSIONS.map((ap) => {
                    const forged = (save.discoveredApexFusions ?? []).includes(ap.id);
                    return (
                      <div
                        key={ap.id}
                        className="recessed-readout"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: 9,
                          borderRadius: 10,
                          borderColor: forged ? ap.accentHex : 'var(--brass-main)',
                          opacity: forged ? 1 : 0.84,
                        }}
                      >
                        <ModuleAtlasIcon category={ap.iconCategory} atlasIndex={ap.iconAtlasIndex} size={46} rarity="prototype" />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                            <strong style={{ fontSize: 13.5, color: 'var(--ink-primary)' }}>{ap.name}</strong>
                            <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', fontWeight: 900, color: forged ? 'var(--text-green)' : 'var(--text-gold)' }}>
                              {forged ? 'FORGED ✓' : ap.code}
                            </span>
                          </div>
                          <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--text-teal)', marginTop: 2 }}>
                            {ap.pair[0]} + {ap.pair[1]}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 2, lineHeight: 1.3 }}>
                            {ap.signatureEffect}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {logSub === 'modules' && (
                <>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter 210 blueprints... (tap any icon)"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: 9,
                      border: '2px solid var(--brass-main)',
                      background: 'var(--bg-plate)',
                      color: 'var(--ink-primary)',
                      fontSize: 13.5,
                      fontWeight: 600,
                    }}
                  />
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="tag-pill"
                      style={{
                        cursor: 'pointer',
                        color: catFilter === 'all' ? 'var(--safety-yellow-ink)' : 'var(--ink-primary)',
                        background: catFilter === 'all' ? 'var(--safety-yellow)' : 'var(--bg-plate-alt)',
                      }}
                      onClick={() => setCatFilter('all')}
                    >
                      ALL ({MODULE_CATALOG.length})
                    </button>
                    {(Object.keys(CATEGORY_LABELS) as ModuleCategory[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className="tag-pill"
                        style={{
                          cursor: 'pointer',
                          color: catFilter === c ? '#FFFFFF' : 'var(--ink-primary)',
                          background: catFilter === c ? 'var(--turquoise)' : 'var(--bg-plate-alt)',
                        }}
                        onClick={() => setCatFilter(c)}
                      >
                        {CATEGORY_LABELS[c].split(' ')[0]}
                      </button>
                    ))}
                  </div>

                  {/* Clean 4-Column Collectible Visual Blueprint Museum Grid — minmax(0,1fr) prevents any horizontal overflow! */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                    {filteredModules.map((m) => {
                      const seen = discoveredSet.has(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          title={m.name}
                          onClick={() => {
                            foleyAudio.playSwitchClick();
                            setInspectedMod(m);
                          }}
                          style={{
                            position: 'relative',
                            minWidth: 0,
                            width: '100%',
                            overflow: 'hidden',
                            padding: 4,
                            borderRadius: 10,
                            border: 'none',
                            background: 'transparent',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer',
                            opacity: seen ? 1 : 0.78,
                          }}
                        >
                          <ModuleAtlasIcon category={m.category} atlasIndex={m.atlasIndex} size={54} rarity={m.rarity} />
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 800,
                              color: 'var(--ink-primary)',
                              textAlign: 'center',
                              lineHeight: 1.15,
                              width: '100%',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {m.name.split(' ').slice(0, 2).join(' ')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {logSub === 'specimens' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {ORES.map((ore) => {
                    const found = save.discoveredOres.includes(ore.id);
                    return (
                      <div
                        key={ore.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: 10,
                          borderRadius: 10,
                          border: `2px solid ${ore.colorHex}`,
                          background: 'var(--bg-plate-alt)',
                        }}
                      >
                        <img
                          src={`./assets/baked/world/${ore.spriteKey}_albedo.png`}
                          alt={ore.name}
                          style={{ width: 58, height: 58, objectFit: 'contain' }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: 15, color: 'var(--ink-primary)' }}>{ore.name}</strong>
                            <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 800, color: found ? 'var(--text-green)' : 'var(--ink-muted)' }}>
                              {ore.formula} · {found ? 'SAMPLED' : 'UNSEEN'}
                            </span>
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', margin: '3px 0' }}>{ore.notes}</div>
                          <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--text-teal)' }}>
                            Stratum {ore.stratum}+ · {ore.value} CR · {ore.weightKg} kg
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {logSub === 'synergies' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  {SYNERGY_LIST.map((syn) => (
                    <div
                      key={syn.tag}
                      style={{
                        padding: 11,
                        borderRadius: 10,
                        border: `2px solid ${syn.color}`,
                        background: 'var(--bg-plate-alt)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: 15, color: syn.color }}>{syn.tag}</strong>
                        <span className="tag-pill" style={{ color: syn.color }}>
                          {syn.code}
                        </span>
                      </div>
                      <div style={{ margin: '5px 0 7px', fontSize: 13, color: 'var(--ink-secondary)' }}>{syn.description}</div>
                      {syn.tiers.map((t) => (
                        <div key={t.threshold} style={{ fontSize: 12, fontFamily: 'var(--font-mono)', marginTop: 3, color: 'var(--ink-primary)' }}>
                          <strong>({t.threshold})</strong> {t.summary}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* INTERACTIVE 5-BOSS SCHEMATIC DOSSIER */}
              {logSub === 'bosses' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  {STRATA.map((st) => {
                    const cleared = save.defeatedBosses.includes(st.bossId);
                    return (
                      <div
                        key={st.bossId}
                        className="recessed-readout"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: 10,
                          borderRadius: 10,
                          borderColor: cleared ? 'var(--emerald-ok)' : 'var(--brass-main)',
                        }}
                      >
                        <div
                          style={{
                            width: 68,
                            height: 68,
                            borderRadius: 10,
                            background: 'radial-gradient(circle, rgba(25,74,94,0.85) 0%, rgba(6,20,30,0.96) 100%)',
                            border: '2px solid var(--brass-main)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <img
                            src={`./assets/baked/hazards/${st.bossSprite}_albedo.png`}
                            alt={st.bossName}
                            style={{ width: 58, height: 58, objectFit: 'contain' }}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                            <strong style={{ fontSize: 14, color: 'var(--ink-primary)' }}>{st.bossName}</strong>
                            <span style={{ fontSize: 10.5, fontWeight: 900, fontFamily: 'var(--font-mono)', color: cleared ? 'var(--text-green)' : 'var(--text-warn)' }}>
                              {cleared ? 'CLEARED ✓' : `S${st.index}`}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-teal)', marginTop: 2 }}>
                            {st.bossCode} · {st.bossHp} HP · 2 Hardpoint Pods
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 3, lineHeight: 1.3 }}>
                            Destroy side pods to expose reactor core for 1.5× CRIT damage.
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* INTERACTIVE VERTICAL GEOLOGICAL DEPTH CROSS-SECTION MAP */}
              {logSub === 'depthmap' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800, color: 'var(--ink-secondary)' }}>
                    <span>OCEANIC CORE CROSS-SECTION</span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-teal)' }}>
                      RECORD: {Math.round(save.stats.maxDepthM)}m
                    </span>
                  </div>
                  {STRATA.map((st) => {
                    const reached = save.stats.maxDepthM >= st.minDepthM;
                    const checkpointUnlocked = save.winchCheckpointDepthM >= st.minDepthM;
                    const stratumOres = ORES.filter((o) => o.stratum === st.index || (st.index === 1 && o.stratum === 1));
                    return (
                      <div
                        key={st.id}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          background: `linear-gradient(135deg, ${st.waterTopHex} 0%, ${st.waterBotHex} 100%)`,
                          border: `2px solid ${reached ? '#F5BB0A' : 'rgba(180,220,235,0.35)'}`,
                          color: '#F4FCFF',
                          position: 'relative',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: 13.5, textShadow: '0 1px 4px rgba(0,0,0,0.75)' }}>
                            S{st.index} · {st.name}
                          </strong>
                          <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 900, color: '#FFE478' }}>
                            {st.minDepthM}m–{st.index < 5 ? `${st.maxDepthM}m` : '∞'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                          {stratumOres.map((ore) => (
                            <span
                              key={ore.id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'rgba(4, 18, 28, 0.78)',
                                border: `1px solid ${ore.colorHex}`,
                                borderRadius: 6,
                                padding: '2px 6px',
                                fontSize: 10.5,
                                fontWeight: 800,
                              }}
                            >
                              <img src={ore.chunkSprite} alt="" style={{ width: 13, height: 13 }} />
                              {ore.name.split(' ')[0]}
                            </span>
                          ))}
                          {checkpointUnlocked && st.minDepthM > 0 && (
                            <span
                              style={{
                                background: 'rgba(10, 88, 62, 0.88)',
                                border: '1px solid #4DF0A6',
                                borderRadius: 6,
                                padding: '2px 6px',
                                fontSize: 10,
                                fontWeight: 900,
                                color: '#80FFCA',
                              }}
                            >
                              WINCH DROP ✓
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 4: OPS — SETTINGS, IAP USD 4.99, ACTIONS, ACHIEVEMENTS */}
          {tab === 'ops' && (
            <>
              <section className="marine-plate-compact" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="brass-strip">BRIDGE SETTINGS</div>
                <MarineToggleSwitch
                  label="Dark Mode (Night Bridge)"
                  description="Sunlit Marine Light Mode (Default) vs. Deep-Sea Night Console."
                  checked={save.settings.theme === 'dark'}
                  onChange={(isDark) =>
                    onUpdateSave((p) => ({ ...p, settings: { ...p.settings, theme: isDark ? 'dark' : 'light' } }))
                  }
                />
                <MarineToggleSwitch
                  label="Underwater Foley SFX & VO"
                  description="Zero-music sonar, drilling, hull creaks & English VO callouts."
                  checked={save.settings.sfxEnabled}
                  onChange={(v) => onUpdateSave((p) => ({ ...p, settings: { ...p.settings, sfxEnabled: v } }))}
                />
                <MarineToggleSwitch
                  label="Ocean & Deep-Water Ambient"
                  description="Surface wave swell and muffled deep-water hydrodynamic rumble."
                  checked={save.settings.ambientEnabled}
                  onChange={(v) => onUpdateSave((p) => ({ ...p, settings: { ...p.settings, ambientEnabled: v } }))}
                />
                <MarineToggleSwitch
                  label="Tactile Haptics"
                  description="Vibration pulse on drilling, sonar sweep, and ballast purge."
                  checked={save.settings.hapticsEnabled}
                  onChange={(v) => onUpdateSave((p) => ({ ...p, settings: { ...p.settings, hapticsEnabled: v } }))}
                />
                <MarineToggleSwitch
                  label="Touch-Follow Piloting"
                  description="ON: Steer toward finger. OFF: Floating dynamic thumbstick."
                  checked={save.settings.controlStyle === 'follow'}
                  onChange={(v) =>
                    onUpdateSave((p) => ({ ...p, settings: { ...p.settings, controlStyle: v ? 'follow' : 'joystick' } }))
                  }
                />
                <MarineToggleSwitch
                  label="Auto-Fire on Lock-On"
                  description="ON: Automatically fires harpoons when yellow reticle locks a threat (great for 1-hand play)."
                  checked={Boolean(save.settings.autoFire)}
                  onChange={(v) => onUpdateSave((p) => ({ ...p, settings: { ...p.settings, autoFire: v } }))}
                />
                <MarineToggleSwitch
                  label="Left-Handed Controls"
                  description="Swaps Thumb-Thruster to bottom-right and Action Triggers to bottom-left."
                  checked={Boolean(save.settings.leftHanded)}
                  onChange={(v) => onUpdateSave((p) => ({ ...p, settings: { ...p.settings, leftHanded: v } }))}
                />
                <MarineToggleSwitch
                  label="Battery Saver (30 FPS Eco)"
                  description="ON: 30 FPS eco render for cooler battery life. OFF: Full 60 FPS."
                  checked={save.settings.fpsMode === '30'}
                  onChange={(v) =>
                    onUpdateSave((p) => ({ ...p, settings: { ...p.settings, fpsMode: v ? '30' : '60' } }))
                  }
                />
              </section>

              {/* CUSTOM TRENCH SEED & OFFLINE SAVE TRANSFER */}
              <section className="marine-plate-compact" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="brass-strip">CUSTOM SEED &amp; SAVE BACKUP</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    value={customSeedInput}
                    onChange={(e) => setCustomSeedInput(e.target.value)}
                    placeholder="Optional Trench Seed (e.g. TRENCH-7741)"
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1.5px solid var(--brass-main)',
                      background: 'var(--bg-plate)',
                      color: 'var(--ink-primary)',
                      fontSize: 12.5,
                      fontFamily: 'var(--font-mono)',
                    }}
                  />
                  {customSeedInput && (
                    <button type="button" className="brass-btn brass-btn-secondary" style={{ padding: '6px 10px', fontSize: 11 }} onClick={() => setCustomSeedInput('')}>
                      CLEAR
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    style={{ padding: '7px 8px', fontSize: 11.5 }}
                    onClick={() => {
                      const code = exportSaveCode(save);
                      setTransferText(code);
                      navigator.clipboard?.writeText(code).catch(() => {});
                      setTransferMsg('Backup code copied & ready below.');
                    }}
                  >
                    EXPORT SAVE
                  </button>
                  <button
                    type="button"
                    className="brass-btn brass-btn-teal"
                    style={{ padding: '7px 8px', fontSize: 11.5 }}
                    onClick={() => {
                      const imported = importSaveCode(transferText);
                      if (!imported) {
                        setTransferMsg('Invalid ABR1 backup code.');
                        return;
                      }
                      onUpdateSave(() => imported);
                      setTransferMsg('Save imported successfully!');
                    }}
                  >
                    IMPORT SAVE
                  </button>
                </div>
                <input
                  type="text"
                  value={transferText}
                  onChange={(e) => setTransferText(e.target.value)}
                  placeholder="Paste ABR1:... backup code here"
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    borderRadius: 8,
                    border: '1.5px solid var(--brass-main)',
                    background: 'var(--bg-plate)',
                    color: 'var(--ink-primary)',
                    fontSize: 11.5,
                    fontFamily: 'var(--font-mono)',
                  }}
                />
                {transferMsg && <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-teal)' }}>{transferMsg}</div>}
              </section>

              <section className="marine-plate-compact" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div className="brass-strip">REMOVE ADS · FLEET LICENSE</div>
                <div style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                  Permanently remove Banner & Interstitial ads ({AD_CONFIG.REMOVE_ADS_PRICE_DISPLAY}). Optional Rewarded bonuses stay available.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    className="brass-btn"
                    disabled={save.removeAdsOwned || iapBusy}
                    onClick={handleBuyRemoveAds}
                  >
                    <GuiIcon name="gui_shield" size={20} />
                    <span>{save.removeAdsOwned ? 'OWNED ✓' : AD_CONFIG.REMOVE_ADS_PRICE_DISPLAY}</span>
                  </button>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    disabled={iapBusy}
                    onClick={handleRestorePurchases}
                  >
                    RESTORE
                  </button>
                </div>
                {iapStatus && (
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text-teal)', textAlign: 'center' }}>
                    {iapStatus}
                  </div>
                )}
              </section>

              <section className="marine-plate-compact" style={{ padding: 11 }}>
                <div className="brass-strip" style={{ marginBottom: 9 }}>
                  ACTIONS & INFO
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    className="brass-btn brass-btn-teal"
                    onClick={() => {
                      foleyAudio.playSwitchClick();
                      void f7Bridge.rateApp();
                    }}
                  >
                    <GuiIcon name="gui_star" size={20} />
                    <span>RATE APP</span>
                  </button>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    onClick={() => {
                      foleyAudio.playSwitchClick();
                      void f7Bridge.shareProgress(save.stats.maxDepthM, selectedHull.name);
                    }}
                  >
                    <GuiIcon name="gui_share" size={20} />
                    <span>SHARE</span>
                  </button>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    onClick={() => {
                      foleyAudio.playSwitchClick();
                      onReplayCinematic();
                    }}
                  >
                    <GuiIcon name="gui_play" size={20} />
                    <span>INTRO VO</span>
                  </button>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    onClick={() => {
                      foleyAudio.playSwitchClick();
                      setShowAbout(true);
                    }}
                  >
                    ABOUT F7
                  </button>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    onClick={() => {
                      foleyAudio.playSwitchClick();
                      onReplayOnboarding();
                    }}
                  >
                    GUIDE
                  </button>
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    onClick={() => {
                      foleyAudio.playSwitchClick();
                      setShowPrivacy(true);
                    }}
                  >
                    PRIVACY
                  </button>
                </div>
              </section>

              <section className="marine-plate-compact" style={{ padding: 11 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 9 }}>
                  <GuiIcon name="gui_trophy" size={22} />
                  <span className="brass-strip">
                    ACHIEVEMENTS ({save.claimedAchievements.length}/{ACHIEVEMENTS.length})
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {ACHIEVEMENTS.map((ach) => {
                    const val = Math.round(save.stats[ach.statKey] as number);
                    const reached = val >= ach.target;
                    const claimed = save.claimedAchievements.includes(ach.id);
                    const pct = Math.min(100, Math.round((val / ach.target) * 100));
                    return (
                      <div
                        key={ach.id}
                        style={{
                          padding: 10,
                          borderRadius: 9,
                          background: 'var(--bg-plate-alt)',
                          border: `1.5px solid ${claimed ? 'var(--emerald-ok)' : reached ? 'var(--safety-yellow)' : 'var(--brass-main)'}`,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <strong style={{ fontSize: 13.5, color: 'var(--ink-primary)' }}>{ach.title}</strong>
                          {claimed ? (
                            <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--text-green)' }}>CLAIMED ✓</span>
                          ) : reached ? (
                            <button
                              type="button"
                              className="brass-btn"
                              style={{ padding: '5px 10px', fontSize: 12 }}
                              onClick={() => claimAchievement(ach.id, ach.rewardCredits)}
                            >
                              +{ach.rewardCredits} CR
                            </button>
                          ) : (
                            <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--ink-secondary)' }}>
                              {val}/{ach.target}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>{ach.description}</div>
                        {!claimed && (
                          <div style={{ height: 5, borderRadius: 3, background: 'var(--bg-inset)', marginTop: 6, overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--turquoise)' }} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </main>
      )}

      {/* BOTTOM MARINE CONSOLE NAVIGATION WITH CUSTOM 3D BLENDER ICONS */}
      <nav className="console-nav" style={{ paddingBottom: bannerVisible ? 6 : 'calc(6px + var(--safe-bottom))' }}>
        {(
          [
            ['bridge', 'BRIDGE', 'gui_bridge'],
            ['drydock', 'DRYDOCK', 'gui_drydock'],
            ['logbook', 'TECH LOG', 'gui_logbook'],
            ['ops', 'OPS', 'gui_ops'],
          ] as const
        ).map(([k, lbl, iconName]) => (
          <button
            key={k}
            type="button"
            className={`console-tab ${tab === k ? 'active' : ''}`}
            onClick={() => {
              foleyAudio.playRatchetTick();
              setTab(k);
            }}
          >
            <GuiIcon name={iconName} size={24} />
            <span>{lbl}</span>
            {k === 'ops' && unclaimedAchCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 3,
                  right: 10,
                  background: '#E03B1D',
                  color: '#FFFFFF',
                  fontSize: 10.5,
                  fontWeight: 900,
                  borderRadius: 10,
                  padding: '1px 6px',
                }}
              >
                {unclaimedAchCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* SAFE-AREA BANNER AD SLOT (Barge/Menus Only) */}
      {bannerVisible && !save.removeAdsOwned && (
        <div className="ad-banner-dock" role="region" aria-label="Advertisement banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="brass-strip" style={{ fontSize: 10, padding: '2px 6px' }}>
              AD
            </span>
            <span>AdMob Banner · Remove Ads ({AD_CONFIG.REMOVE_ADS_PRICE_DISPLAY})</span>
          </div>
          <button
            type="button"
            className="brass-btn"
            style={{ padding: '6px 10px', fontSize: 11.5 }}
            onClick={() => setTab('ops')}
          >
            UPGRADE
          </button>
        </div>
      )}

      {/* STARTER MODULE LOADOUT PICKER MODAL */}
      {showLoadoutPicker && (
        <div className="modal-backdrop" onClick={() => setShowLoadoutPicker(false)}>
          <div className="marine-plate modal-scroll" style={{ padding: 15 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="brass-strip">
                PIN STARTER MODULES ({(save.starterLoadout ?? []).length}/{maxStarterSlots})
              </span>
              <button type="button" className="brass-btn brass-btn-secondary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => setShowLoadoutPicker(false)}>
                DONE
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {save.discoveredModules.map((id) => {
                const m = MODULE_MAP[id];
                if (!m) return null;
                const equipped = (save.starterLoadout ?? []).includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleStarterModule(id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: 9,
                      borderRadius: 9,
                      border: `2px solid ${equipped ? '#38E396' : 'var(--brass-main)'}`,
                      background: equipped ? 'rgba(20, 175, 110, 0.16)' : 'var(--bg-plate-alt)',
                      color: 'var(--ink-primary)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <ModuleAtlasIcon category={m.category} atlasIndex={m.atlasIndex} size={42} rarity={m.rarity} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ fontSize: 13.5 }}>{m.name}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>{m.description}</div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 900, color: equipped ? 'var(--text-green)' : 'var(--ink-muted)' }}>
                      {equipped ? 'PINNED ✓' : 'PIN'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 5-ACT GEOLOGICAL SURVEY CAMPAIGN MODAL WITH ENGLISH VO BRIEFINGS */}
      {showCampaign && (
        <div className="modal-backdrop" onClick={() => setShowCampaign(false)}>
          <div className="marine-plate modal-scroll" style={{ padding: 15 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="brass-strip">5-ACT SURVEY CAMPAIGN ({save.campaignClaimedActs.length}/5)</span>
              <button
                type="button"
                className="brass-btn brass-btn-secondary"
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => setShowCampaign(false)}
              >
                CLOSE
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {CAMPAIGN_ACTS.map((act) => {
                const claimed = save.campaignClaimedActs.includes(act.act);
                const ready = !claimed && isCampaignActComplete(act, save);
                return (
                  <div
                    key={act.act}
                    className="recessed-readout"
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      borderColor: claimed ? 'var(--emerald-ok)' : ready ? 'var(--safety-yellow)' : 'var(--brass-main)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div>
                        <span style={{ fontSize: 10.5, fontWeight: 900, fontFamily: 'var(--font-mono)', color: 'var(--text-teal)' }}>
                          {act.code} · {act.stratumLabel}
                        </span>
                        <div style={{ fontSize: 14.5, fontWeight: 900, color: 'var(--ink-primary)' }}>{act.title}</div>
                      </div>
                      <button
                        type="button"
                        className="brass-btn brass-btn-secondary"
                        style={{ padding: '5px 9px', fontSize: 11 }}
                        onClick={() => {
                          foleyAudio.unlock();
                          foleyAudio.playVoiceCallout(act.voKey, 400);
                        }}
                      >
                        <GuiIcon name="gui_play" size={14} />
                        <span>VO</span>
                      </button>
                    </div>
                    <p className="justified-copy" style={{ margin: '6px 0 8px', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                      {act.briefing}
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
                      {act.objectives.map((obj) => {
                        const cur = Math.min(obj.target, obj.current(save));
                        const pct = Math.round((cur / obj.target) * 100);
                        return (
                          <div key={obj.label}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 800 }}>
                              <span style={{ color: 'var(--ink-primary)' }}>{obj.label}</span>
                              <span style={{ fontFamily: 'var(--font-mono)', color: cur >= obj.target ? 'var(--text-green)' : 'var(--text-teal)' }}>
                                {cur}/{obj.target}
                              </span>
                            </div>
                            <div style={{ height: 5, borderRadius: 3, background: 'var(--bg-inset)', overflow: 'hidden', marginTop: 2 }}>
                              <div style={{ width: `${pct}%`, height: '100%', background: cur >= obj.target ? '#23C97F' : 'var(--turquoise)' }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--text-gold)' }}>
                        +{act.rewardCredits} CR · +{act.rewardScrap} AL
                        {act.rewardLiveryId ? ` · LIVERY` : ''}
                      </span>
                      {claimed ? (
                        <span style={{ fontSize: 11.5, fontWeight: 900, color: 'var(--text-green)' }}>COMPLETED ✓</span>
                      ) : ready ? (
                        <button
                          type="button"
                          className="brass-btn"
                          style={{ padding: '6px 12px', fontSize: 11.5 }}
                          onClick={() => {
                            foleyAudio.playCrystalCollect(4);
                            f7Bridge.impact('heavy');
                            onClaimCampaignAct(act.act);
                          }}
                        >
                          CLAIM REWARD
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)' }}>IN PROGRESS</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE ROTATING DIVE CONTRACTS / WORK ORDERS MODAL */}
      {showContracts && (
        <div className="modal-backdrop" onClick={() => setShowContracts(false)}>
          <div className="marine-plate modal-scroll" style={{ padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="brass-strip">DIVE WORK ORDERS · COMPLETED {save.contractsCompletedCount ?? 0}</span>
              <button
                type="button"
                className="brass-btn brass-btn-secondary"
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => setShowContracts(false)}
              >
                CLOSE
              </button>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginBottom: 10 }}>
              Complete marine contracts and 3-stage chained expeditions across dives for steady Credits &amp; Scrap Alloy.
            </div>

            {/* B6: MULTI-DIVE 3-STAGE CHAINED EXPEDITION CONTRACT */}
            <div
              className="recessed-readout"
              style={{
                padding: 11,
                borderRadius: 10,
                border: `2px solid ${chainReadyToClaim ? 'var(--safety-yellow)' : 'var(--turquoise)'}`,
                marginBottom: 10,
                background: 'linear-gradient(135deg, rgba(18,184,201,0.12) 0%, rgba(245,187,10,0.10) 100%)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="brass-strip" style={{ fontSize: 10 }}>
                  EXPEDITION CHAIN #{expChain.chainIndex + 1} · STAGE {expChain.stage}/3
                </span>
                {chainReadyToClaim ? (
                  <button
                    type="button"
                    className="brass-btn"
                    style={{ padding: '5px 10px', fontSize: 11 }}
                    onClick={() => {
                      foleyAudio.playCrystalCollect(5);
                      f7Bridge.impact('heavy');
                      onClaimExpeditionChain();
                    }}
                  >
                    CLAIM +{expChainStageDef.rewardCredits} CR
                  </button>
                ) : (
                  <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--text-teal)' }}>
                    {expChain.progress}/{expChainStageDef.target}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--ink-primary)', marginTop: 6 }}>
                {expChainStageDef.title}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5 }}>
                <div style={{ flex: 1, height: 6, borderRadius: 4, background: 'var(--bg-inset)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.round((expChain.progress / Math.max(1, expChainStageDef.target)) * 100))}%`,
                      height: '100%',
                      background: chainReadyToClaim ? '#23C97F' : '#F5BB0A',
                    }}
                  />
                </div>
                <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--text-gold)' }}>
                  +{expChainStageDef.rewardCredits} CR · +{expChainStageDef.rewardAlloy} AL
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeContracts.map((c) => {
                const done = c.progress >= c.target;
                const pct = Math.min(100, Math.round((c.progress / Math.max(1, c.target)) * 100));
                return (
                  <div
                    key={c.id}
                    className="recessed-readout"
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      borderColor: c.claimed ? 'var(--emerald-ok)' : done ? 'var(--safety-yellow)' : 'var(--brass-main)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 13.5, color: 'var(--ink-primary)' }}>{c.title}</strong>
                      {c.claimed ? (
                        <span style={{ fontSize: 11.5, fontWeight: 900, color: 'var(--text-green)' }}>DONE ✓</span>
                      ) : done ? (
                        <button
                          type="button"
                          className="brass-btn"
                          style={{ padding: '5px 10px', fontSize: 11.5 }}
                          onClick={() => {
                            foleyAudio.playCrystalCollect(3);
                            f7Bridge.impact('medium');
                            onClaimContract(c.id);
                          }}
                        >
                          CLAIM +{c.rewardCredits}
                        </button>
                      ) : (
                        <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--text-teal)' }}>
                          {c.progress}/{c.target}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 5, gap: 8 }}>
                      <div style={{ flex: 1, height: 6, borderRadius: 4, background: 'var(--bg-inset)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: done ? '#23C97F' : 'var(--turquoise)' }} />
                      </div>
                      <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--text-gold)' }}>
                        +{c.rewardCredits} CR · +{c.rewardScrap} AL
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* B4: 12 HANDCRAFTED ENGINEERING TRIALS MODAL */}
      {showTrials && (
        <div className="modal-backdrop" onClick={() => setShowTrials(false)}>
          <div className="marine-plate modal-scroll" style={{ padding: 15 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="brass-strip">
                ENGINEERING TRIALS ({(save.completedTrials ?? []).length}/12 MEDALS)
              </span>
              <button
                type="button"
                className="brass-btn brass-btn-secondary"
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => setShowTrials(false)}
              >
                CLOSE
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginBottom: 10 }}>
              12 handcrafted rule-twist expeditions awarding Commendation Medals, large Alloy payouts, and Research Rank points.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {ENGINEERING_TRIALS.map((tr) => {
                const done = (save.completedTrials ?? []).includes(tr.id);
                const diffCol =
                  tr.difficulty === 'EXTREME'
                    ? 'var(--text-danger)'
                    : tr.difficulty === 'HARD'
                    ? 'var(--text-warn)'
                    : 'var(--text-teal)';
                return (
                  <div
                    key={tr.id}
                    className="recessed-readout"
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      borderColor: done ? 'var(--emerald-ok)' : 'var(--brass-main)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div>
                        <span style={{ fontSize: 10, fontWeight: 900, fontFamily: 'var(--font-mono)', color: diffCol }}>
                          {tr.code} · {tr.difficulty}
                        </span>
                        <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--ink-primary)' }}>{tr.name}</div>
                      </div>
                      {done ? (
                        <span style={{ fontSize: 11, fontWeight: 900, color: 'var(--text-green)' }}>MEDAL ★</span>
                      ) : (
                        <span style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--text-gold)' }}>
                          +{tr.rewardCredits} CR · +{tr.rewardAlloy} AL
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', marginTop: 4 }}>{tr.ruleSummary}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-teal)' }}>GOAL: {tr.goalSummary}</span>
                      <button
                        type="button"
                        className="brass-btn"
                        style={{ padding: '6px 11px', fontSize: 11, flexShrink: 0 }}
                        onClick={() => {
                          foleyAudio.unlock();
                          foleyAudio.playDockLatch();
                          f7Bridge.impact('heavy');
                          setShowTrials(false);
                          onLaunchDive('trial', tr.startDepthM, undefined, tr.id);
                        }}
                      >
                        LAUNCH
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* BLUEPRINT SCHEMATIC INSPECTOR MODAL (Tapping any of the 210 icons in Tech Log!) */}
      {inspectedMod && (
        <div className="modal-backdrop" onClick={() => setInspectedMod(null)}>
          <div className="marine-plate" style={{ padding: 18, width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className={`tag-pill rarity-${inspectedMod.rarity}`}>{inspectedMod.rarity}</span>
              <button
                type="button"
                className="brass-btn brass-btn-secondary"
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => setInspectedMod(null)}
              >
                CLOSE
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <ModuleAtlasIcon category={inspectedMod.category} atlasIndex={inspectedMod.atlasIndex} size={76} rarity={inspectedMod.rarity} />
              <div>
                <h3 style={{ margin: 0, fontSize: 18, color: 'var(--ink-primary)' }}>{inspectedMod.name}</h3>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-teal)', marginTop: 2 }}>
                  {CATEGORY_LABELS[inspectedMod.category]} · Stratum {inspectedMod.minStratum}+
                </div>
                <div style={{ display: 'flex', gap: 5, marginTop: 6, flexWrap: 'wrap' }}>
                  {inspectedMod.tags.map((t) => (
                    <span key={t} className="tag-pill" style={{ color: SYNERGY_MAP[t].color }}>
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              {formatStatBadges(inspectedMod).map((st) => (
                <span key={st} className="brass-strip" style={{ fontSize: 11.5 }}>
                  {st}
                </span>
              ))}
            </div>

            <p className="justified-copy" style={{ margin: 0, color: 'var(--ink-secondary)' }}>
              {inspectedMod.description}
            </p>
          </div>
        </div>
      )}

      {/* ABOUT F7 DEVELOPER MODAL */}
      {showAbout && (
        <div className="modal-backdrop">
          <div className="marine-plate modal-scroll" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span className="brass-strip">ABOUT F7 DEVELOPER</span>
              <button type="button" className="brass-btn brass-btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setShowAbout(false)}>
                CLOSE
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{ padding: 10, borderRadius: 10, background: '#07060C', border: '2px solid var(--brass-main)' }}>
                <img src="./assets/brand/f7_mark.svg" alt="F7 Developer Mark" style={{ width: 56, height: 42 }} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, color: 'var(--ink-primary)' }}>Abyssal Rig</h3>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-teal)', marginTop: 2 }}>
                  Version 1.0.0 · F7 Developer
                </div>
              </div>
            </div>
            <p className="justified-copy" style={{ margin: '0 0 10px', color: 'var(--ink-secondary)' }}>
              Abyssal Rig: Bathyscaphe Descent is a portrait deep-sea mining and extraction roguelite engineered to F7 Developer Global Standards with custom 3D-baked PBR normal-mapped lighting and locked 60 FPS Android performance.
            </p>
            <p className="justified-copy" style={{ margin: 0, color: 'var(--ink-secondary)' }}>
              Built purely around marine engineering and deep-ocean geology, this game delivers zero-music underwater foley audio, English mission voice-overs, fair progression with zero gambling or lootboxes, and passive offline winch salvage.
            </p>
          </div>
        </div>
      )}

      {/* PRIVACY POLICY MODAL */}
      {showPrivacy && (
        <div className="modal-backdrop">
          <div className="marine-plate modal-scroll" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="brass-strip">PRIVACY POLICY</span>
              <button type="button" className="brass-btn brass-btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setShowPrivacy(false)}>
                CLOSE
              </button>
            </div>
            <p className="justified-copy" style={{ margin: '0 0 10px', color: 'var(--ink-secondary)' }}>
              F7 Developer stores your progression, unlocked hulls, and preferences locally on your device. No personal identity, contacts, or location telemetry is collected on our servers.
            </p>
            <p className="justified-copy" style={{ margin: 0, color: 'var(--ink-secondary)' }}>
              On Android, optional Google AdMob ads and Google Play Billing operate under Google privacy policies. Purchasing Remove Ads permanently disables banner and interstitial ads.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
