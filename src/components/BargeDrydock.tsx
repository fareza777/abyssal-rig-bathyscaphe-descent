import React, { useMemo, useState } from 'react';
import { foleyAudio } from '../audio/foleyAudio';
import { CATEGORY_LABELS, MODULE_CATALOG } from '../game/catalog';
import { SYNERGY_LIST, SYNERGY_MAP } from '../game/synergies';
import type { DiveMode, HullId, ModuleCategory, SaveDataV1 } from '../game/types';
import { ACHIEVEMENTS, HULL_MAP, HULLS, ORES, STRATA, WINCH_CHECKPOINTS } from '../game/worldData';
import { AD_CONFIG, f7Bridge } from '../native/f7Bridge';
import {
  AnalogBrassGauge,
  AnimatedNumber,
  GuiIcon,
  MarineToggleSwitch,
  ModuleAtlasIcon,
} from './MarineInstruments';

type BargeTab = 'bridge' | 'drydock' | 'logbook' | 'ops';
type LogSubTab = 'modules' | 'specimens' | 'synergies';

interface BargeDrydockProps {
  save: SaveDataV1;
  canClaimDaily: boolean;
  bannerVisible: boolean;
  onLaunchDive: (mode: DiveMode, startDepthM: number) => void;
  onUpdateSave: (updater: (prev: SaveDataV1) => SaveDataV1) => void;
  onOpenDaily: () => void;
  onReplayOnboarding: () => void;
  onReplayCinematic: () => void;
}

const UPGRADE_META: Array<{
  key: keyof SaveDataV1['permanentUpgrades'];
  name: string;
  effect: string;
  baseCost: number;
  scrapCost: number;
}> = [
  { key: 'hullReinforcement', name: 'Titanium Hull Ribs', effect: '+24 Hull · +140m Crush Depth', baseCost: 85, scrapCost: 3 },
  { key: 'oxygenTanks', name: 'Pressurized O2 Tanks', effect: '+24s Oxygen Reserve', baseCost: 75, scrapCost: 3 },
  { key: 'drillTorque', name: 'Rotary Drill Torque', effect: '+12% Excavation Speed', baseCost: 80, scrapCost: 3 },
  { key: 'batteryCells', name: 'Marine Battery Bank', effect: '+22 Battery Capacity', baseCost: 70, scrapCost: 3 },
  { key: 'winchMotors', name: 'Winch & Hydro-Thrusters', effect: '+7% Thrust · +Offline Salvage', baseCost: 95, scrapCost: 4 },
  { key: 'cargoCompressors', name: 'Hopper Ore Compactor', effect: '+16kg Bay · -4% Cargo Drag', baseCost: 90, scrapCost: 4 },
];

export const BargeDrydock: React.FC<BargeDrydockProps> = ({
  save,
  canClaimDaily,
  bannerVisible,
  onLaunchDive,
  onUpdateSave,
  onOpenDaily,
  onReplayOnboarding,
  onReplayCinematic,
}) => {
  const [tab, setTab] = useState<BargeTab>('bridge');
  const [diveMode, setDiveMode] = useState<DiveMode>('expedition');
  const [launchDepthM, setLaunchDepthM] = useState<number>(0);

  const [logSub, setLogSub] = useState<LogSubTab>('modules');
  const [catFilter, setCatFilter] = useState<ModuleCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [iapStatus, setIapStatus] = useState<string | null>(null);
  const [iapBusy, setIapBusy] = useState(false);

  const selectedHull = HULL_MAP[save.selectedHull] ?? HULLS[0];
  const up = save.permanentUpgrades;
  const effectiveCrushM = selectedHull.basePressureDepth + up.hullReinforcement * 140;
  const effectiveO2 = selectedHull.baseOxygen + up.oxygenTanks * 24;
  const effectiveCargo = selectedHull.baseCargoKg + up.cargoCompressors * 16;

  const discoveredSet = useMemo(() => new Set(save.discoveredModules), [save.discoveredModules]);
  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MODULE_CATALOG.filter((m) => {
      if (catFilter !== 'all' && m.category !== catFilter) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q) && !m.tags.some((t) => t.toLowerCase().includes(q))) {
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
    const cost = Math.round(baseCost * Math.pow(1.38, lvl));
    const scrapNeed = scrapBase + lvl * 2;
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
    if (res.purchased) {
      onUpdateSave((prev) => ({ ...prev, removeAdsOwned: true }));
    }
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
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', overflow: 'hidden' }}>
      {/* TOP SURFACE RESEARCH BARGE HEADER WITH CUSTOM 3D CURRENCY ICONS */}
      <header
        style={{
          padding: 'calc(10px + var(--safe-top)) 12px 9px',
          background: 'var(--bg-deck)',
          borderBottom: '2.5px solid var(--brass-main)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <img
            src="./assets/art/app_icon_192.png"
            alt="Abyssal Rig"
            style={{ width: 42, height: 42, borderRadius: 10, border: '2px solid var(--brass-main)' }}
          />
          <div>
            <div style={{ fontSize: 16, fontWeight: 900, letterSpacing: '0.04em', lineHeight: 1.1 }}>ABYSSAL RIG</div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-teal)', letterSpacing: '0.05em' }}>
              RESEARCH BARGE
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 9px',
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
              padding: '5px 9px',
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

      {/* MAIN CONSOLE VIEWPORT */}
      <main className="clean-scroll" style={{ flex: 1, padding: '10px 10px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* TAB 1: LAUNCH BRIDGE */}
        {tab === 'bridge' && (
          <>
            <section className="marine-plate" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                <span className="brass-strip">
                  {selectedHull.code} · {selectedHull.name}
                </span>
                <button
                  type="button"
                  className="brass-btn brass-btn-secondary"
                  style={{ padding: '6px 10px', fontSize: 12, position: 'relative' }}
                  onClick={() => {
                    foleyAudio.playSwitchClick();
                    onOpenDaily();
                  }}
                >
                  <GuiIcon name="gui_daily" size={18} />
                  <span>DAILY</span>
                  {canClaimDaily && (
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: '#E84420',
                        border: '1.5px solid #FFFFFF',
                        position: 'absolute',
                        top: -4,
                        right: -4,
                      }}
                    />
                  )}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Animated Floating Bathyscaphe Bay */}
                <div
                  style={{
                    position: 'relative',
                    width: 108,
                    height: 108,
                    borderRadius: 12,
                    border: '2px solid var(--brass-main)',
                    backgroundImage: "url('./assets/art/backdrop_sunlit_shelf.jpg')",
                    backgroundSize: 'cover',
                    backgroundPosition: 'center top',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    overflow: 'hidden',
                    boxShadow: 'inset 0 0 18px rgba(4,28,42,0.55)',
                  }}
                >
                  <div className="sonar-pulse-ring" style={{ width: 92, height: 92, borderWidth: 2 }} />
                  <img
                    src={`./assets/baked/hulls/${selectedHull.spriteKey}_albedo.png`}
                    alt={selectedHull.name}
                    className="sub-bob"
                    style={{ width: 88, height: 88, objectFit: 'contain', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.48))' }}
                  />
                </div>

                {/* High-Contrast Analog Readiness Gauges */}
                <div style={{ flex: 1, display: 'flex', justifyContent: 'space-around', alignItems: 'center', gap: 2 }}>
                  <AnalogBrassGauge
                    label="CRUSH"
                    valueText={`${effectiveCrushM}m`}
                    ratio={Math.min(1, effectiveCrushM / 3500)}
                    size={74}
                    accentColor="#0D8ABC"
                  />
                  <AnalogBrassGauge
                    label="OXYGEN"
                    valueText={`${effectiveO2}s`}
                    ratio={Math.min(1, effectiveO2 / 420)}
                    size={74}
                    accentColor="#15A972"
                  />
                  <AnalogBrassGauge
                    label="CARGO"
                    valueText={`${effectiveCargo}k`}
                    ratio={Math.min(1, effectiveCargo / 260)}
                    size={74}
                    accentColor="#D69A12"
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 10,
                  paddingTop: 8,
                  borderTop: '1px solid rgba(196, 142, 36, 0.35)',
                  fontSize: 13,
                  fontWeight: 700,
                  color: 'var(--ink-secondary)',
                }}
              >
                <span>
                  Max Depth: <strong style={{ color: 'var(--text-teal)', fontFamily: 'var(--font-mono)' }}>{Math.round(save.stats.maxDepthM)}m</strong>
                </span>
                <span>
                  Logged: <strong style={{ color: 'var(--text-gold)', fontFamily: 'var(--font-mono)' }}>{save.discoveredModules.length}/{MODULE_CATALOG.length}</strong>
                </span>
              </div>
            </section>

            {/* Launch Deck: Dive Mode, Ascension 1–15, Winch Checkpoint & Hero Launch CTA */}
            <section className="marine-plate-compact" style={{ padding: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7, marginBottom: 10 }}>
                {(
                  [
                    ['expedition', 'EXPEDITION', '5 Strata'],
                    ['daily', 'DAILY SEED', 'Fixed Map'],
                    ['endless', 'ENDLESS', '2500m+'],
                  ] as Array<[DiveMode, string, string]>
                ).map(([m, label, sub]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      foleyAudio.playRatchetTick();
                      setDiveMode(m);
                    }}
                    style={{
                      padding: '8px 4px',
                      borderRadius: 9,
                      border: `2px solid ${diveMode === m ? 'var(--safety-yellow)' : 'var(--brass-main)'}`,
                      background: diveMode === m ? 'rgba(245,187,10,0.24)' : 'var(--bg-plate-alt)',
                      color: 'var(--ink-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 900 }}>{label}</div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-secondary)', marginTop: 1 }}>{sub}</div>
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div style={{ padding: 8, borderRadius: 9, background: 'var(--bg-plate-alt)', border: '1.5px solid var(--brass-main)' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-secondary)', letterSpacing: '0.04em' }}>
                    ASCENSION (1–15)
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 }}>
                    <button
                      type="button"
                      className="brass-btn brass-btn-secondary"
                      style={{ padding: '4px 11px', fontSize: 14 }}
                      disabled={save.selectedAscension <= 1}
                      onClick={() => {
                        foleyAudio.playRatchetTick();
                        onUpdateSave((p) => ({ ...p, selectedAscension: Math.max(1, p.selectedAscension - 1) }));
                      }}
                    >
                      −
                    </button>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 900, fontSize: 15, color: 'var(--ink-primary)' }}>
                      A{save.selectedAscension}
                    </span>
                    <button
                      type="button"
                      className="brass-btn brass-btn-secondary"
                      style={{ padding: '4px 11px', fontSize: 14 }}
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

                <div style={{ padding: 8, borderRadius: 9, background: 'var(--bg-plate-alt)', border: '1.5px solid var(--brass-main)' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-secondary)', letterSpacing: '0.04em' }}>
                    WINCH DROP
                  </div>
                  <div style={{ display: 'flex', gap: 5, marginTop: 5, flexWrap: 'wrap' }}>
                    {availableCheckpoints.map((cp) => (
                      <button
                        key={cp}
                        type="button"
                        onClick={() => {
                          foleyAudio.playRatchetTick();
                          setLaunchDepthM(cp);
                        }}
                        style={{
                          padding: '4px 8px',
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

              <button
                type="button"
                className="brass-btn brass-btn-hero"
                style={{ width: '100%', marginTop: 12, padding: '14px 16px', fontSize: 15.5 }}
                onClick={() => {
                  foleyAudio.unlock();
                  foleyAudio.playDockLatch();
                  f7Bridge.impact('heavy');
                  onLaunchDive(diveMode, diveMode === 'daily' ? 0 : launchDepthM);
                }}
              >
                <GuiIcon name="gui_launch" size={24} />
                <span>LAUNCH BATHYSCAPHE DESCENT</span>
              </button>
            </section>

            {/* Concise Visual Depth Strata Chart */}
            <section className="marine-plate-compact" style={{ padding: 11 }}>
              <div className="brass-strip" style={{ marginBottom: 8 }}>
                5 OCEANIC DEPTH STRATA
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {STRATA.map((st) => {
                  const reached = save.stats.maxDepthM >= st.minDepthM;
                  const bossCleared = save.defeatedBosses.includes(st.bossId);
                  return (
                    <div
                      key={st.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '7px 10px',
                        borderRadius: 8,
                        background: 'var(--bg-plate-alt)',
                        borderLeft: `5px solid ${st.waterTopHex}`,
                        opacity: reached ? 1 : 0.72,
                        fontSize: 13,
                      }}
                    >
                      <div>
                        <strong style={{ color: 'var(--ink-primary)' }}>
                          S{st.index} · {st.name}
                        </strong>
                        <div style={{ color: 'var(--ink-secondary)', fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
                          {st.minDepthM}m{st.index < 5 ? `–${st.maxDepthM}m` : '+'}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 900,
                          color: bossCleared ? 'var(--text-green)' : 'var(--text-gold)',
                          textAlign: 'right',
                        }}
                      >
                        {bossCleared ? 'CLEARED ✓' : st.bossName}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* TAB 2: SURFACE BARGE DRYDOCK (5 Hulls + 6 Upgrades) */}
        {tab === 'drydock' && (
          <>
            <section className="marine-plate-compact" style={{ padding: 11 }}>
              <div className="brass-strip" style={{ marginBottom: 10 }}>
                BATHYSCAPHE FLEET (5 HULLS)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {HULLS.map((h) => {
                  const unlocked = save.unlockedHulls.includes(h.id);
                  const active = save.selectedHull === h.id;
                  return (
                    <div
                      key={h.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: 10,
                        borderRadius: 11,
                        border: `2px solid ${active ? 'var(--safety-yellow)' : 'var(--brass-main)'}`,
                        background: active ? 'rgba(245,187,10,0.18)' : 'var(--bg-plate-alt)',
                      }}
                    >
                      <img
                        src={`./assets/baked/hulls/${h.spriteKey}_albedo.png`}
                        alt={h.name}
                        style={{ width: 68, height: 68, objectFit: 'contain', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 14.5, color: 'var(--ink-primary)' }}>
                            {h.code} {h.name}
                          </strong>
                          <span className="tag-pill" style={{ color: SYNERGY_MAP[h.starterTag].color }}>
                            {h.starterTag}
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 3, lineHeight: 1.35 }}>
                          {h.description}
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--text-teal)' }}>
                          <span>HP {h.baseHull}</span>
                          <span>· {h.basePressureDepth}m</span>
                          <span>· {h.baseCargoKg}kg</span>
                          <span>· {Math.round(h.baseDrillPower * 100)}% DRILL</span>
                        </div>
                        <div style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            className={`brass-btn ${active ? 'brass-btn-teal' : unlocked ? 'brass-btn-secondary' : ''}`}
                            style={{ padding: '7px 14px', fontSize: 12.5 }}
                            disabled={!unlocked && save.credits < h.unlockCost}
                            onClick={() => selectOrUnlockHull(h.id, h.unlockCost)}
                          >
                            {active ? 'EQUIPPED ✓' : unlocked ? 'SELECT HULL' : `COMMISSION (${h.unlockCost} CR)`}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="marine-plate-compact" style={{ padding: 11 }}>
              <div className="brass-strip" style={{ marginBottom: 10 }}>
                PERMANENT DRYDOCK UPGRADES
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {UPGRADE_META.map((u) => {
                  const lvl = save.permanentUpgrades[u.key];
                  const cost = Math.round(u.baseCost * Math.pow(1.38, lvl));
                  const scrapNeed = u.scrapCost + lvl * 2;
                  const maxed = lvl >= 10;
                  const canAfford = !maxed && save.credits >= cost && save.scrapAlloy >= scrapNeed;
                  return (
                    <div
                      key={u.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: 10,
                        borderRadius: 10,
                        background: 'var(--bg-plate-alt)',
                        border: '1.5px solid var(--brass-main)',
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink-primary)' }}>
                          {u.name}{' '}
                          <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-teal)', fontSize: 12.5 }}>
                            LV {lvl}/10
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>{u.effect}</div>
                      </div>
                      <button
                        type="button"
                        className="brass-btn"
                        style={{ padding: '8px 11px', fontSize: 12, whiteSpace: 'nowrap' }}
                        disabled={!canAfford}
                        onClick={() => buyUpgrade(u.key, u.baseCost, u.scrapCost)}
                      >
                        {maxed ? 'MAXED' : `${cost} CR · ${scrapNeed} AL`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* TAB 3: TECH LOG (210 MODULES, ORES & 7 SYNERGIES) */}
        {tab === 'logbook' && (
          <section className="marine-plate-compact" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="brass-strip">TECH LOG ({MODULE_CATALOG.length})</span>
              <span style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--text-gold)', whiteSpace: 'nowrap' }}>
                {save.discoveredModules.length}/{MODULE_CATALOG.length} LOGGED
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {(
                [
                  ['modules', `MODULES`],
                  ['specimens', `ORES (${ORES.length})`],
                  ['synergies', `SYNERGIES`],
                ] as Array<[LogSubTab, string]>
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`brass-btn ${logSub === k ? '' : 'brass-btn-secondary'}`}
                  style={{ padding: '8px 4px', fontSize: 12 }}
                  onClick={() => {
                    foleyAudio.playRatchetTick();
                    setLogSub(k);
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {logSub === 'modules' && (
              <>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 210 modules, relics, or synergies..."
                  style={{
                    width: '100%',
                    padding: '10px 12px',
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
                      {CATEGORY_LABELS[c]}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {filteredModules.map((m) => {
                    const seen = discoveredSet.has(m.id);
                    return (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          gap: 10,
                          padding: 9,
                          borderRadius: 10,
                          border: '1.5px solid var(--brass-main)',
                          background: 'var(--bg-plate-alt)',
                        }}
                      >
                        <ModuleAtlasIcon category={m.category} atlasIndex={m.atlasIndex} size={48} rarity={m.rarity} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <strong style={{ fontSize: 14, color: 'var(--ink-primary)' }}>{m.name}</strong>
                            <span className={`tag-pill rarity-${m.rarity}`}>{m.rarity}</span>
                          </div>
                          <div style={{ display: 'flex', gap: 5, marginTop: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                            {m.tags.map((t) => (
                              <span key={t} className="tag-pill" style={{ color: SYNERGY_MAP[t].color }}>
                                {t}
                              </span>
                            ))}
                            <span style={{ fontSize: 11, fontWeight: 800, color: seen ? 'var(--text-green)' : 'var(--ink-muted)', marginLeft: 'auto' }}>
                              S{m.minStratum}+ · {seen ? 'LOGGED' : 'LOCKED'}
                            </span>
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4, lineHeight: 1.35 }}>
                            {m.description}
                          </div>
                        </div>
                      </div>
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
          </section>
        )}

        {/* TAB 4: OPERATIONS — SETTINGS, IAP USD 4.99, CINEMATIC INTRO, RATE, SHARE, ABOUT, ACHIEVEMENTS */}
        {tab === 'ops' && (
          <>
            <section className="marine-plate-compact" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="brass-strip">BRIDGE INSTRUMENT SETTINGS</div>

              <MarineToggleSwitch
                label="Dark Mode (Night Bridge)"
                description="Toggle Sunlit Marine Light Mode (Default) vs. Deep-Sea Night Console."
                checked={save.settings.theme === 'dark'}
                onChange={(isDark) =>
                  onUpdateSave((p) => ({ ...p, settings: { ...p.settings, theme: isDark ? 'dark' : 'light' } }))
                }
              />
              <MarineToggleSwitch
                label="Underwater Foley SFX & VO"
                description="Non-musical sonar, rock drilling, hull creaks & English bridge VO."
                checked={save.settings.sfxEnabled}
                onChange={(v) => onUpdateSave((p) => ({ ...p, settings: { ...p.settings, sfxEnabled: v } }))}
              />
              <MarineToggleSwitch
                label="Ocean & Deep-Water Ambient"
                description="Surface wave swell and muffled deep-water rumble."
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
                description="ON: Steer toward finger. OFF: Virtual Thumb-Thruster joystick."
                checked={save.settings.controlStyle === 'follow'}
                onChange={(v) =>
                  onUpdateSave((p) => ({ ...p, settings: { ...p.settings, controlStyle: v ? 'follow' : 'joystick' } }))
                }
              />
            </section>

            <section className="marine-plate-compact" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div className="brass-strip">REMOVE ADS · FLEET LICENSE</div>
              <div style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.4 }}>
                Permanently remove Banner & Interstitial ads with one purchase ({AD_CONFIG.REMOVE_ADS_PRICE_DISPLAY}). Optional Rewarded bonuses stay available.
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

      {/* ABOUT F7 DEVELOPER MODAL (Concise Justified Copy + Official Brand Mark) */}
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
