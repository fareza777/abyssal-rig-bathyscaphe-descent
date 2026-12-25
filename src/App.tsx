import { App as CapacitorApp } from '@capacitor/app';
import React, { useCallback, useEffect, useState } from 'react';
import { foleyAudio } from './audio/foleyAudio';
import { BargeDrydock } from './components/BargeDrydock';
import { CinematicIntro } from './components/CinematicIntro';
import { DiveScreen } from './components/DiveScreen';
import { DualSplashScreen } from './components/DualSplashScreen';
import { DailyRewardsModal, OfflineRewardModal, OnboardingModal, RunSummaryModal } from './components/MetaModals';
import { CAMPAIGN_ACTS, isCampaignActComplete } from './game/campaign';
import { generateContracts } from './game/economy';
import { computeOfflineReward, getTodayDateStr, loadSave, type OfflineWinchReward, writeSave } from './game/saveSystem';
import { getExpeditionChainStage } from './game/trials';
import type { DiveMode, OreId, RunSummary, SaveDataV1 } from './game/types';
import { DAILY_REWARDS, HULL_MAP, WINCH_CHECKPOINTS } from './game/worldData';
import { f7Bridge } from './native/f7Bridge';

export const App: React.FC = () => {
  const [save, setSave] = useState<SaveDataV1>(() => loadSave());
  const [screen, setScreen] = useState<'splash' | 'intro' | 'barge' | 'dive'>('splash');
  const [activeDive, setActiveDive] = useState<{ mode: DiveMode; startDepthM: number; customSeed?: string; trialId?: string }>({
    mode: 'expedition',
    startDepthM: 0,
  });
  const [divePauseSignal, setDivePauseSignal] = useState(0);

  const [bannerVisible, setBannerVisible] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [offlineReward, setOfflineReward] = useState<OfflineWinchReward | null>(null);
  const [lastSummary, setLastSummary] = useState<RunSummary | null>(null);

  const updateSave = useCallback((updater: (prev: SaveDataV1) => SaveDataV1) => {
    setSave((prev) => {
      const next = updater(prev);
      writeSave(next);
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', save.settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', save.settings.theme === 'dark' ? '#06131E' : '#DCF4FA');
    }
    foleyAudio.configure(save.settings.sfxEnabled, save.settings.ambientEnabled);
    f7Bridge.setHapticsEnabled(save.settings.hapticsEnabled);
    f7Bridge.setRemoveAdsOwned(save.removeAdsOwned);
  }, [save.settings, save.removeAdsOwned]);

  useEffect(() => {
    const unsub = f7Bridge.subscribeBanner((vis) => setBannerVisible(vis));
    void f7Bridge.initialize((owned) => {
      if (owned) {
        updateSave((p) => (p.removeAdsOwned ? p : { ...p, removeAdsOwned: true }));
      }
    });
    const onVis = () => {
      if (document.hidden) {
        foleyAudio.stopAmbient();
      } else if (screen === 'barge') {
        foleyAudio.setAmbientMode('surface');
      } else if (screen === 'dive' || screen === 'intro') {
        foleyAudio.setAmbientMode('underwater');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    // Android Hardware Back Button: pauses active dive or dismisses modals safely!
    const backListener = CapacitorApp.addListener('backButton', () => {
      if (screen === 'dive') {
        setDivePauseSignal((n) => n + 1);
      } else if (lastSummary) {
        setLastSummary(null);
      } else if (showDaily) {
        setShowDaily(false);
      } else if (showOfflineModal) {
        setShowOfflineModal(false);
      } else if (showOnboarding) {
        setShowOnboarding(false);
      }
    });
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
      void backListener.then((h) => h.remove());
    };
  }, [screen, updateSave, lastSummary, showDaily, showOfflineModal, showOnboarding]);

  const today = getTodayDateStr();
  const canClaimDaily = save.lastDailyClaimDate !== today;

  // Streamlined zero-modal-spam entry directly onto the Living Animated Barge Deck!
  const enterBarge = () => {
    setScreen('barge');
    void f7Bridge.setBannerVisible(true);
    foleyAudio.setAmbientMode('surface');
    const off = computeOfflineReward(save);
    if (off) setOfflineReward(off);
  };

  const handleSplashComplete = () => {
    if (!save.introSeen) {
      void f7Bridge.setBannerVisible(false);
      setScreen('intro');
    } else {
      enterBarge();
    }
  };

  const handleIntroComplete = () => {
    updateSave((p) => (p.introSeen && p.onboardingComplete ? p : { ...p, introSeen: true, onboardingComplete: true }));
    enterBarge();
  };

  const handleLaunchDive = (mode: DiveMode, startDepthM: number, customSeed?: string, trialId?: string) => {
    setLastSummary(null);
    setActiveDive({ mode, startDepthM, customSeed, trialId });
    setScreen('dive');
  };

  const handleDiscoverOre = useCallback(
    (oreId: OreId) => {
      updateSave((prev) =>
        prev.discoveredOres.includes(oreId) ? prev : { ...prev, discoveredOres: [...prev.discoveredOres, oreId] }
      );
    },
    [updateSave]
  );

  const handleBossDefeated = useCallback(
    (bossId: string) => {
      updateSave((prev) =>
        prev.defeatedBosses.includes(bossId) ? prev : { ...prev, defeatedBosses: [...prev.defeatedBosses, bossId] }
      );
    },
    [updateSave]
  );

  const handleModuleInstalled = useCallback(
    (moduleId: string) => {
      updateSave((prev) => ({
        ...prev,
        discoveredModules: prev.discoveredModules.includes(moduleId)
          ? prev.discoveredModules
          : [...prev.discoveredModules, moduleId],
        stats: { ...prev.stats, modulesInstalledTotal: prev.stats.modulesInstalledTotal + 1 },
      }));
    },
    [updateSave]
  );

  const handleDiscoverApexFusion = useCallback(
    (apexId: string) => {
      updateSave((prev) => ({
        ...prev,
        discoveredApexFusions: (prev.discoveredApexFusions ?? []).includes(apexId)
          ? prev.discoveredApexFusions
          : [...(prev.discoveredApexFusions ?? []), apexId],
      }));
    },
    [updateSave]
  );

  const handleFinishRun = (
    summary: RunSummary,
    delta: {
      minesCleared: number;
      turretsDisabled: number;
      beaconsDocked: number;
      cratesBroken: number;
      vaultsBreached: number;
      relaysActivated: number;
      branchesTaken: number;
      locksCracked: number;
      apexFusionsForged: number;
      gauntletWavesCleared: number;
      installedModules: string[];
    }
  ) => {
    let nextTotalDives = save.stats.totalDives + 1;
    updateSave((prev) => {
      nextTotalDives = prev.stats.totalDives + 1;
      const newMaxDepth = Math.max(prev.stats.maxDepthM, summary.maxDepthM);
      let newCheckpoint = prev.winchCheckpointDepthM;
      for (const cp of WINCH_CHECKPOINTS) {
        if (newMaxDepth >= cp) newCheckpoint = Math.max(newCheckpoint, cp);
      }
      const nextAscUnlocked =
        summary.extracted && summary.maxDepthM >= 300 && summary.ascension >= prev.stats.ascensionUnlocked
          ? Math.min(15, prev.stats.ascensionUnlocked + 1)
          : prev.stats.ascensionUnlocked;

      const updatedContracts = (prev.contracts ?? []).map((c) => {
        if (c.claimed) return c;
        let nextProg = c.progress;
        if (c.kind === 'mine_ores') nextProg += summary.oresMined;
        else if (c.kind === 'reach_depth') nextProg = Math.max(c.progress, Math.round(summary.maxDepthM));
        else if (c.kind === 'clear_hazards') nextProg += delta.minesCleared + delta.turretsDisabled;
        else if (c.kind === 'break_crates') nextProg += delta.cratesBroken;
        else if (c.kind === 'dock_beacons') nextProg += delta.beaconsDocked;
        else if (c.kind === 'defeat_boss') nextProg += summary.bossesDestroyed;
        return { ...c, progress: Math.min(c.target, nextProg) };
      });

      // Update Per-Hull Personal Best Records & Mastery Milestones!
      const prevRec = prev.hullRecords?.[prev.selectedHull] ?? { maxDepthM: 0, bossesDefeated: 0, extractions: 0 };
      const nextHullRecords = {
        ...(prev.hullRecords ?? {}),
        [prev.selectedHull]: {
          maxDepthM: Math.max(prevRec.maxDepthM, Math.round(summary.maxDepthM)),
          bossesDefeated: prevRec.bossesDefeated + summary.bossesDestroyed,
          extractions: prevRec.extractions + (summary.extracted ? 1 : 0),
        },
      };

      // Update 12 Engineering Trials completion medals!
      const nextCompletedTrials =
        summary.trialPassed && summary.trialId && !(prev.completedTrials ?? []).includes(summary.trialId)
          ? [...(prev.completedTrials ?? []), summary.trialId]
          : (prev.completedTrials ?? []);

      // Advance Multi-Dive Chained Expedition Contract progress!
      const chain = prev.expeditionChain ?? { chainIndex: 0, stage: 1, progress: 0 };
      const stageDef = getExpeditionChainStage(chain.chainIndex, chain.stage);
      let chainAdd = 0;
      if (stageDef.kind === 'branches_taken') chainAdd = delta.branchesTaken + (delta.locksCracked > 0 ? 1 : 0);
      else if (stageDef.kind === 'ores_mined') chainAdd = summary.oresMined;
      else if (stageDef.kind === 'bosses_or_trials') chainAdd = summary.bossesDestroyed + (summary.trialPassed ? 1 : 0);
      const nextChain = {
        ...chain,
        progress: Math.min(stageDef.target, chain.progress + chainAdd),
      };

      return {
        ...prev,
        credits: prev.credits + summary.creditsBanked,
        scrapAlloy: prev.scrapAlloy + summary.scrapGained,
        winchCheckpointDepthM: newCheckpoint,
        dailySeedPlayedDate: summary.mode === 'daily' ? today : prev.dailySeedPlayedDate,
        contracts: updatedContracts,
        hullRecords: nextHullRecords,
        completedTrials: nextCompletedTrials,
        expeditionChain: nextChain,
        stats: {
          ...prev.stats,
          totalDives: nextTotalDives,
          successfulExtractions: prev.stats.successfulExtractions + (summary.extracted ? 1 : 0),
          maxDepthM: newMaxDepth,
          totalOreMined: prev.stats.totalOreMined + summary.oresMined,
          totalCreditsEarned: prev.stats.totalCreditsEarned + summary.creditsBanked,
          bossesDefeated: prev.stats.bossesDefeated + summary.bossesDestroyed,
          minesCleared: prev.stats.minesCleared + delta.minesCleared,
          turretsDisabled: prev.stats.turretsDisabled + delta.turretsDisabled,
          beaconsDocked: prev.stats.beaconsDocked + delta.beaconsDocked,
          vaultsBreached: (prev.stats.vaultsBreached ?? 0) + delta.vaultsBreached,
          relaysActivated: (prev.stats.relaysActivated ?? 0) + delta.relaysActivated,
          branchesTaken: (prev.stats.branchesTaken ?? 0) + delta.branchesTaken,
          locksCracked: (prev.stats.locksCracked ?? 0) + delta.locksCracked,
          apexFusionsForged: (prev.stats.apexFusionsForged ?? 0) + delta.apexFusionsForged,
          gauntletBestWave: Math.max(prev.stats.gauntletBestWave ?? 0, delta.gauntletWavesCleared),
          ascensionUnlocked: nextAscUnlocked,
          dailyBestScore: summary.dailyScore
            ? Math.max(prev.stats.dailyBestScore, summary.dailyScore)
            : prev.stats.dailyBestScore,
          endlessBestDepthM:
            summary.mode === 'endless'
              ? Math.max(prev.stats.endlessBestDepthM, summary.maxDepthM)
              : prev.stats.endlessBestDepthM,
        },
      };
    });

    setLastSummary(summary);
    setScreen('barge');
    void f7Bridge.setBannerVisible(true);
    void f7Bridge.showInterstitialIfReady(nextTotalDives);
  };

  const handleClaimExpeditionChain = () => {
    updateSave((prev) => {
      const chain = prev.expeditionChain ?? { chainIndex: 0, stage: 1, progress: 0 };
      const stageDef = getExpeditionChainStage(chain.chainIndex, chain.stage);
      if (chain.progress < stageDef.target) return prev;
      const nextStage = chain.stage >= 3 ? 1 : chain.stage + 1;
      const nextChainIdx = chain.stage >= 3 ? chain.chainIndex + 1 : chain.chainIndex;
      return {
        ...prev,
        credits: prev.credits + stageDef.rewardCredits,
        scrapAlloy: prev.scrapAlloy + stageDef.rewardAlloy,
        expeditionChain: { chainIndex: nextChainIdx, stage: nextStage, progress: 0 },
        stats: {
          ...prev.stats,
          totalCreditsEarned: prev.stats.totalCreditsEarned + stageDef.rewardCredits,
        },
      };
    });
  };

  const handleClaimCampaignAct = (actNumber: number) => {
    updateSave((prev) => {
      const act = CAMPAIGN_ACTS.find((a) => a.act === actNumber);
      if (!act || prev.campaignClaimedActs.includes(actNumber) || !isCampaignActComplete(act, prev)) {
        return prev;
      }
      return {
        ...prev,
        credits: prev.credits + act.rewardCredits,
        scrapAlloy: prev.scrapAlloy + act.rewardScrap,
        campaignClaimedActs: [...prev.campaignClaimedActs, actNumber],
        selectedLivery: act.rewardLiveryId ?? prev.selectedLivery,
        stats: {
          ...prev.stats,
          totalCreditsEarned: prev.stats.totalCreditsEarned + act.rewardCredits,
        },
      };
    });
  };

  const handleClaimContract = (contractId: string) => {
    updateSave((prev) => {
      const target = (prev.contracts ?? []).find((c) => c.id === contractId);
      if (!target || target.claimed || target.progress < target.target) return prev;
      const marked = prev.contracts.map((c) => (c.id === contractId ? { ...c, claimed: true } : c));
      const nextCompleted = (prev.contractsCompletedCount ?? 0) + 1;
      const allClaimed = marked.every((c) => c.claimed);
      return {
        ...prev,
        credits: prev.credits + target.rewardCredits,
        scrapAlloy: prev.scrapAlloy + target.rewardScrap,
        contractsCompletedCount: nextCompleted,
        contracts: allClaimed ? generateContracts(nextCompleted, prev.stats.maxDepthM) : marked,
        stats: {
          ...prev.stats,
          totalCreditsEarned: prev.stats.totalCreditsEarned + target.rewardCredits,
        },
      };
    });
  };

  const handleClaimOffline = (mult: 1 | 2) => {
    if (!offlineReward) return;
    const credits = offlineReward.credits * mult;
    const scrap = offlineReward.scrap * mult;
    updateSave((p) => ({
      ...p,
      credits: p.credits + credits,
      scrapAlloy: p.scrapAlloy + scrap,
      stats: { ...p.stats, totalCreditsEarned: p.stats.totalCreditsEarned + credits },
    }));
    setOfflineReward(null);
    setShowOfflineModal(false);
  };

  const handleClaimDaily = (mult: 1 | 2) => {
    if (!canClaimDaily) return;
    const r = DAILY_REWARDS[save.dailyRewardDay % 7];
    const credits = r.credits * mult;
    const scrap = r.scrap * mult;
    updateSave((p) => ({
      ...p,
      credits: p.credits + credits,
      scrapAlloy: p.scrapAlloy + scrap,
      dailyRewardDay: (p.dailyRewardDay + 1) % 7,
      lastDailyClaimDate: today,
      stats: { ...p.stats, totalCreditsEarned: p.stats.totalCreditsEarned + credits },
    }));
    setShowDaily(false);
  };

  const hullName = (HULL_MAP[save.selectedHull] ?? HULL_MAP.hull_scout).name;

  return (
    <div className="app-shell">
      {screen === 'splash' && <DualSplashScreen onComplete={handleSplashComplete} />}

      {screen === 'intro' && (
        <CinematicIntro sfxEnabled={save.settings.sfxEnabled} onComplete={handleIntroComplete} />
      )}

      {screen === 'barge' && (
        <BargeDrydock
          save={save}
          canClaimDaily={canClaimDaily}
          offlineReward={offlineReward}
          bannerVisible={bannerVisible}
          onLaunchDive={handleLaunchDive}
          onUpdateSave={updateSave}
          onClaimContract={handleClaimContract}
          onClaimExpeditionChain={handleClaimExpeditionChain}
          onClaimCampaignAct={handleClaimCampaignAct}
          onOpenDaily={() => setShowDaily(true)}
          onOpenOffline={() => setShowOfflineModal(true)}
          onReplayOnboarding={() => setShowOnboarding(true)}
          onReplayCinematic={() => {
            void f7Bridge.setBannerVisible(false);
            setScreen('intro');
          }}
        />
      )}

      {screen === 'dive' && (
        <DiveScreen
          save={save}
          mode={activeDive.mode}
          startDepthM={activeDive.startDepthM}
          customSeedCode={activeDive.customSeed}
          trialId={activeDive.trialId}
          pauseSignal={divePauseSignal}
          onDiscoverOre={handleDiscoverOre}
          onBossDefeated={handleBossDefeated}
          onModuleInstalled={handleModuleInstalled}
          onDiscoverApexFusion={handleDiscoverApexFusion}
          onFinishRun={handleFinishRun}
        />
      )}

      {showOnboarding && screen === 'barge' && (
        <OnboardingModal
          onFinish={() => {
            setShowOnboarding(false);
            updateSave((p) => ({ ...p, onboardingComplete: true }));
          }}
        />
      )}

      {offlineReward && showOfflineModal && screen === 'barge' && (
        <OfflineRewardModal reward={offlineReward} onClaim={handleClaimOffline} />
      )}

      {showDaily && screen === 'barge' && (
        <DailyRewardsModal
          save={save}
          canClaimToday={canClaimDaily}
          onClaim={handleClaimDaily}
          onClose={() => setShowDaily(false)}
        />
      )}

      {lastSummary && screen === 'barge' && (
        <RunSummaryModal
          summary={lastSummary}
          hullName={hullName}
          onReturnBarge={() => setLastSummary(null)}
          onDiveAgain={() => handleLaunchDive(activeDive.mode, activeDive.startDepthM, activeDive.customSeed, activeDive.trialId)}
        />
      )}
    </div>
  );
};
