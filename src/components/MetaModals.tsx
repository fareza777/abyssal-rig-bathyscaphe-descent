import React, { useState } from 'react';
import { foleyAudio } from '../audio/foleyAudio';
import { APEX_FUSION_MAP } from '../game/apexFusions';
import { MODULE_MAP } from '../game/catalog';
import type { OfflineWinchReward } from '../game/saveSystem';
import type { RunSummary, SaveDataV1 } from '../game/types';
import { DAILY_REWARDS } from '../game/worldData';
import { f7Bridge } from '../native/f7Bridge';
import { AnimatedNumber, GuiIcon, type GuiIconName, ModuleAtlasIcon } from './MarineInstruments';

interface OnboardingModalProps {
  onFinish: () => void;
}

const ONBOARDING_SLIDES: Array<{
  badge: string;
  icon: GuiIconName;
  title: string;
  bullets: string[];
  body: string;
}> = [
  {
    badge: 'GUIDE 1 / 3 · PILOTING',
    icon: 'gui_launch',
    title: 'Dive & Watch Crush Pressure',
    bullets: ['1-Thumb Steering', 'Real Hydrostatic Depth', '5 Ocean Strata'],
    body: 'Steer vertically with one thumb to guide your bathyscaphe into deep basalt trenches. Monitor your brass Depth gauge so pressure never exceeds your hull crush rating.',
  },
  {
    badge: 'GUIDE 2 / 3 · MINING & TOOLS',
    icon: 'gui_harpoon',
    title: 'Excavate & Balance Cargo Mass',
    bullets: ['SONAR Reveals Veins', 'HARPOON Clears Mines', 'PURGE Surges Up'],
    body: 'Drill glowing geodes to fill your pressurized glass cargo hopper. Heavier ore slows ascent and drains battery—use Emergency Ballast Purge to climb fast.',
  },
  {
    badge: 'GUIDE 3 / 3 · EXTRACTION',
    icon: 'gui_bridge',
    title: 'Dock, Upgrade & Hoist Home',
    bullets: ['210 Modules & Relics', '7 Deep Synergies', '+25% Surface Hoist'],
    body: 'Dock at mid-trench emerald beacons to bank ore safely, refill oxygen, and install new modules, or hoist back to the Research Barge for a 25% payout bonus.',
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ onFinish }) => {
  const [step, setStep] = useState(0);
  const slide = ONBOARDING_SLIDES[step];

  return (
    <div className="modal-backdrop">
      <div className="marine-plate" style={{ padding: 18, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span className="brass-strip">{slide.badge}</span>
          <GuiIcon name={slide.icon} size={38} />
        </div>
        <h2 style={{ margin: '0 0 8px', fontSize: 20, color: 'var(--ink-primary)' }}>{slide.title}</h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {slide.bullets.map((b) => (
            <span key={b} className="tag-pill" style={{ color: 'var(--text-teal)' }}>
              {b}
            </span>
          ))}
        </div>
        <p className="justified-copy" style={{ margin: '0 0 16px', color: 'var(--ink-secondary)' }}>
          {slide.body}
        </p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {ONBOARDING_SLIDES.map((_, i) => (
              <span
                key={i}
                style={{
                  width: i === step ? 24 : 9,
                  height: 9,
                  borderRadius: 5,
                  background: i === step ? 'var(--turquoise)' : 'var(--bg-inset)',
                  transition: 'width 180ms ease',
                }}
              />
            ))}
          </div>
          {step < ONBOARDING_SLIDES.length - 1 ? (
            <button
              type="button"
              className="brass-btn"
              onClick={() => {
                foleyAudio.playSwitchClick();
                setStep(step + 1);
              }}
            >
              NEXT
            </button>
          ) : (
            <button
              type="button"
              className="brass-btn brass-btn-hero"
              onClick={() => {
                foleyAudio.playDockLatch();
                onFinish();
              }}
            >
              START EXPEDITION
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface OfflineRewardModalProps {
  reward: OfflineWinchReward;
  onClaim: (mult: 1 | 2) => void;
}

export const OfflineRewardModal: React.FC<OfflineRewardModalProps> = ({ reward, onClaim }) => {
  const [busy, setBusy] = useState(false);

  const handleDouble = async () => {
    setBusy(true);
    const ok = await f7Bridge.showRewardedAd('offline_salvage_2x');
    setBusy(false);
    if (ok) onClaim(2);
  };

  return (
    <div className="modal-backdrop">
      <div className="marine-plate" style={{ padding: 18, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span className="brass-strip">OFFLINE SALVAGE WINCH</span>
          <GuiIcon name="gui_daily" size={32} />
        </div>
        <h3 style={{ margin: '0 0 6px', fontSize: 19, color: 'var(--ink-primary)' }}>Automated Haul Ready</h3>
        <div style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginBottom: 12 }}>
          Winch dredged shallow mineral gravel for <strong>{reward.cappedHours}h</strong> while away.
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            padding: 12,
            borderRadius: 10,
            background: 'var(--bg-plate-alt)',
            border: '1.5px solid var(--brass-main)',
            marginBottom: 14,
            textAlign: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', fontWeight: 800 }}>CREDITS</div>
            <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'var(--font-mono)', color: 'var(--text-gold)' }}>
              +<AnimatedNumber value={reward.credits} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', fontWeight: 800 }}>SCRAP ALLOY</div>
            <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'var(--font-mono)', color: 'var(--text-teal)' }}>
              +<AnimatedNumber value={reward.scrap} />
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" className="brass-btn brass-btn-teal" disabled={busy} onClick={handleDouble}>
            {busy ? 'VERIFYING...' : `CLAIM 2X HAUL (+${reward.credits * 2} CR · AD)`}
          </button>
          <button
            type="button"
            className="brass-btn"
            onClick={() => {
              foleyAudio.playCrystalCollect(2);
              onClaim(1);
            }}
          >
            COLLECT STANDARD HAUL
          </button>
        </div>
      </div>
    </div>
  );
};

interface DailyRewardsModalProps {
  save: SaveDataV1;
  canClaimToday: boolean;
  onClaim: (mult: 1 | 2) => void;
  onClose: () => void;
}

export const DailyRewardsModal: React.FC<DailyRewardsModalProps> = ({ save, canClaimToday, onClaim, onClose }) => {
  const [busy, setBusy] = useState(false);
  const activeDay = save.dailyRewardDay % 7;
  const currentReward = DAILY_REWARDS[activeDay];

  const handleDouble = async () => {
    if (!canClaimToday || busy) return;
    setBusy(true);
    const ok = await f7Bridge.showRewardedAd('daily_reward_2x');
    setBusy(false);
    if (ok) onClaim(2);
  };

  return (
    <div className="modal-backdrop">
      <div className="marine-plate modal-scroll" style={{ padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span className="brass-strip">7-DAY SUPPLY GRANTS</span>
          <button type="button" className="brass-btn brass-btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={onClose}>
            CLOSE
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7, marginBottom: 14 }}>
          {DAILY_REWARDS.map((r, i) => {
            const isPast = i < activeDay;
            const isToday = i === activeDay;
            return (
              <div
                key={r.day}
                style={{
                  gridColumn: i === 6 ? 'span 2' : 'span 1',
                  padding: '9px 6px',
                  borderRadius: 9,
                  border: `2px solid ${isToday ? 'var(--safety-yellow)' : isPast ? 'var(--emerald-ok)' : 'var(--brass-main)'}`,
                  background: isToday ? 'rgba(245,187,10,0.24)' : 'var(--bg-plate-alt)',
                  textAlign: 'center',
                  opacity: isPast ? 0.65 : 1,
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 900, color: 'var(--ink-primary)' }}>{r.label}</div>
                <div style={{ fontSize: 14.5, fontWeight: 900, fontFamily: 'var(--font-mono)', color: 'var(--text-teal)', marginTop: 2 }}>
                  +{r.credits}
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-secondary)' }}>+{r.scrap} AL</div>
                {isPast && <div style={{ fontSize: 10.5, color: 'var(--text-green)', fontWeight: 900 }}>DONE ✓</div>}
              </div>
            );
          })}
        </div>

        {canClaimToday ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" className="brass-btn brass-btn-teal" disabled={busy} onClick={handleDouble}>
              {busy ? 'VERIFYING...' : `CLAIM 2X DAY ${currentReward.day} (+${currentReward.credits * 2} CR · AD)`}
            </button>
            <button
              type="button"
              className="brass-btn"
              onClick={() => {
                foleyAudio.playCrystalCollect(3);
                onClaim(1);
              }}
            >
              CLAIM DAY {currentReward.day} (+{currentReward.credits} CR)
            </button>
          </div>
        ) : (
          <div style={{ textAlign: 'center', fontSize: 13.5, fontWeight: 800, color: 'var(--text-green)', padding: 6 }}>
            Today&apos;s grant logged. Return tomorrow for Day {(activeDay % 7) + 1}.
          </div>
        )}
      </div>
    </div>
  );
};

interface RunSummaryModalProps {
  summary: RunSummary;
  hullName: string;
  onReturnBarge: () => void;
  onDiveAgain: () => void;
}

export const RunSummaryModal: React.FC<RunSummaryModalProps> = ({
  summary,
  hullName,
  onReturnBarge,
  onDiveAgain,
}) => {
  return (
    <div className="modal-backdrop">
      <div className="marine-plate" style={{ padding: 18, width: '100%' }}>
        <div className="brass-strip" style={{ marginBottom: 8 }}>
          {summary.trialId
            ? summary.trialPassed
              ? 'ENGINEERING TRIAL PASSED ★'
              : 'ENGINEERING TRIAL INCOMPLETE'
            : summary.extracted
            ? 'EXTRACTION CONFIRMED'
            : 'WINCH SALVAGE RECOVERY'}
        </div>
        <h2 style={{ margin: '0 0 4px', fontSize: 22, color: summary.extracted || summary.trialPassed ? 'var(--text-green)' : 'var(--text-warn)' }}>
          {summary.trialPassed ? 'Trial Commendation Earned' : summary.extracted ? 'Clean Hoist Complete' : 'Hull Recovered'}
        </h2>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 12 }}>{summary.reason}</div>
        {summary.trialPassed && ((summary.trialBonusCredits ?? 0) > 0 || (summary.trialBonusAlloy ?? 0) > 0) && (
          <div
            style={{
              marginBottom: 12,
              padding: '7px 10px',
              borderRadius: 8,
              border: '1.5px solid var(--emerald-ok)',
              background: 'rgba(20, 175, 110, 0.16)',
              fontSize: 12,
              fontWeight: 900,
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-green)',
            }}
          >
            TRIAL BONUS: +{summary.trialBonusCredits ?? 0} CR · +{summary.trialBonusAlloy ?? 0} AL
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
            padding: 12,
            borderRadius: 10,
            background: 'var(--bg-plate-alt)',
            border: '1.5px solid var(--brass-main)',
            marginBottom: 16,
            fontFamily: 'var(--font-mono)',
          }}
        >
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', fontWeight: 800 }}>MAX DEPTH</div>
            <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--ink-primary)' }}>
              <AnimatedNumber value={summary.maxDepthM} suffix="m" />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', fontWeight: 800 }}>CREDITS BANKED</div>
            <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--text-gold)' }}>
              +<AnimatedNumber value={summary.creditsBanked} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', fontWeight: 800 }}>ORES / ALLOY</div>
            <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--text-teal)' }}>
              {summary.oresMined} / +{summary.scrapGained}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', fontWeight: 800 }}>BOSSES / MODS</div>
            <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--ink-primary)' }}>
              {summary.bossesDestroyed} / {summary.modulesUsed}
            </div>
          </div>
        </div>

        {/* Run Build Loadout Icon Strip + Apex Fusions + Replayable Trench Seed */}
        {((summary.installedModuleIds && summary.installedModuleIds.length > 0) ||
          (summary.apexFusedIds && summary.apexFusedIds.length > 0) ||
          summary.seedCode) && (
          <div style={{ marginBottom: 12 }}>
            {summary.seedCode && (
              <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--text-teal)', marginBottom: 6 }}>
                TRENCH SEED: {summary.seedCode}
              </div>
            )}
            {summary.apexFusedIds && summary.apexFusedIds.length > 0 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 6 }}>
                {summary.apexFusedIds.map((aid) => {
                  const ap = APEX_FUSION_MAP[aid];
                  if (!ap) return null;
                  return (
                    <span key={aid} className="tag-pill" style={{ color: 'var(--text-gold)', borderColor: ap.accentHex }}>
                      ★ {ap.name}
                    </span>
                  );
                })}
              </div>
            )}
            {summary.installedModuleIds && summary.installedModuleIds.length > 0 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {summary.installedModuleIds.slice(0, 8).map((id) => {
                  const mod = MODULE_MAP[id];
                  if (!mod) return null;
                  return <ModuleAtlasIcon key={id} category={mod.category} atlasIndex={mod.atlasIndex} size={34} rarity={mod.rarity} />;
                })}
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button type="button" className="brass-btn brass-btn-hero" onClick={onDiveAgain}>
              DIVE AGAIN
            </button>
            <button type="button" className="brass-btn brass-btn-secondary" onClick={onReturnBarge}>
              BARGE
            </button>
          </div>
          <button
            type="button"
            className="brass-btn brass-btn-teal"
            onClick={() => f7Bridge.shareProgress(summary.maxDepthM, hullName)}
          >
            <GuiIcon name="gui_share" size={20} />
            <span>SHARE EXPEDITION LOG</span>
          </button>
        </div>
      </div>
    </div>
  );
};
