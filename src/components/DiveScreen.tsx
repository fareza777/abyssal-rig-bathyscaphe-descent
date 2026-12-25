import React, { useEffect, useRef, useState } from 'react';
import { foleyAudio } from '../audio/foleyAudio';
import {
  type BeaconChoiceState,
  type BranchForkState,
  DiveEngine,
  type FabBenchState,
  type RelayEventState,
} from '../engine/diveEngine';
import { SYNERGY_MAP } from '../game/synergies';
import type { DiveMode, HudTelemetry, OreId, RunSummary, SaveDataV1 } from '../game/types';
import { f7Bridge } from '../native/f7Bridge';
import {
  AnalogBrassGauge,
  GuiIcon,
  ModuleAtlasIcon,
  PressurizedCargoHopper,
  RotaryTriggerButton,
} from './MarineInstruments';

interface DiveScreenProps {
  save: SaveDataV1;
  mode: DiveMode;
  startDepthM: number;
  customSeedCode?: string;
  trialId?: string;
  pauseSignal?: number;
  onDiscoverOre: (oreId: OreId) => void;
  onBossDefeated: (bossId: string) => void;
  onModuleInstalled: (moduleId: string) => void;
  onDiscoverApexFusion: (apexId: string) => void;
  onFinishRun: (
    summary: RunSummary,
    statsDelta: {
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
  ) => void;
}

const INITIAL_HUD: HudTelemetry = {
  depthM: 0,
  stratumIndex: 1,
  stratumName: 'Sunlit Reef Shelf',
  hull: 115,
  maxHull: 115,
  pressureBar: 1,
  pressureRatio: 0,
  oxygen: 135,
  maxOxygen: 135,
  battery: 115,
  maxBattery: 115,
  cargoKg: 0,
  maxCargoKg: 52,
  cargoValue: 0,
  runCredits: 0,
  sonarCooldownRatio: 0,
  weaponCooldownRatio: 0,
  ballastCooldownRatio: 0,
  activeSynergies: [],
  installedModules: [],
  cargoChunks: [],
  bossActive: null,
  nearBeacon: false,
  nearRelay: false,
  nearFabBench: false,
  nearSurface: false,
  beaconArrowDir: null,
  stratumBanner: null,
  bossIntroCard: null,
  activeBranchName: null,
  activeTrialName: null,
  lockVaultProgress: null,
  activeApexIds: [],
  subTiltNorm: 0,
  recoilPulse: 0,
  miningCombo: 0,
  shieldActive: false,
  inThermalPlume: false,
  crushOverclock: false,
  capsuleAvailable: false,
  capsulesLeft: 1,
  weaponsDisabled: false,
  stratumMechanic: 'CROSS-CURRENT DRIFT',
  drillHeatRatio: 0,
  hoisting: false,
  gauntletWave: null,
  warningText: null,
  emergencySealUsed: false,
  fps: 60,
};

export const DiveScreen: React.FC<DiveScreenProps> = ({
  save,
  mode,
  startDepthM,
  customSeedCode,
  trialId,
  pauseSignal = 0,
  onDiscoverOre,
  onBossDefeated,
  onModuleInstalled,
  onDiscoverApexFusion,
  onFinishRun,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const bgRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<HTMLCanvasElement | null>(null);
  const fxRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<DiveEngine | null>(null);

  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const [beaconState, setBeaconState] = useState<BeaconChoiceState | null>(null);
  const [relayState, setRelayState] = useState<RelayEventState | null>(null);
  const [branchForkState, setBranchForkState] = useState<BranchForkState | null>(null);
  const [fabBenchState, setFabBenchState] = useState<FabBenchState | null>(null);
  const [emergencyReason, setEmergencyReason] = useState<string | null>(null);
  const [adBusy, setAdBusy] = useState(false);

  // Floating Dynamic Thumb-Joystick state (centers smoothly wherever left thumb touches!)
  const joyOrigin = useRef<{ x: number; y: number; localX: number; localY: number; pointerId: number } | null>(null);
  const [joyState, setJoyState] = useState<{
    dx: number;
    dy: number;
    active: boolean;
    anchorX: number | null;
    anchorY: number | null;
  }>({ dx: 0, dy: 0, active: false, anchorX: null, anchorY: null });

  useEffect(() => {
    void f7Bridge.setBannerVisible(false);

    if (!bgRef.current || !glRef.current || !fxRef.current || !hostRef.current) return;
    const engine = new DiveEngine(
      bgRef.current,
      glRef.current,
      fxRef.current,
      save,
      mode,
      startDepthM,
      {
        onHudUpdate: (h) => setHud(h),
        onBeaconOpen: (st) => setBeaconState(st),
        onRelayOpen: (st) => setRelayState(st),
        onBranchForkOpen: (st) => setBranchForkState(st),
        onFabBenchOpen: (st) => setFabBenchState(st),
        onEmergencyOffer: (reason) => setEmergencyReason(reason),
        onRunEnd: (summary) => {
          onFinishRun(summary, engine.getRunStatsDelta());
        },
        onDiscoverOre,
        onDiscoverModule: onModuleInstalled,
        onDiscoverApexFusion,
        onBossDefeated,
      },
      customSeedCode,
      trialId
    );
    engineRef.current = engine;

    const handleResize = () => {
      if (!hostRef.current) return;
      const r = hostRef.current.getBoundingClientRect();
      engine.resize(r.width, r.height);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    engine.start();

    return () => {
      window.removeEventListener('resize', handleResize);
      engine.stop();
      engineRef.current = null;
      foleyAudio.setAmbientMode('surface');
    };
  }, []);

  // Android Hardware Back Button triggers safe in-dive pause
  useEffect(() => {
    if (pauseSignal > 0 && !paused && !beaconState && !relayState && !branchForkState && !fabBenchState && !emergencyReason) {
      setPaused(true);
      engineRef.current?.setHoldingFire(false);
      engineRef.current?.setPaused(true);
    }
  }, [pauseSignal]);

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    foleyAudio.unlock();
    if (paused || beaconState || relayState || branchForkState || fabBenchState || emergencyReason) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;

    if (save.settings.controlStyle === 'follow') {
      engineRef.current?.setFollowPointer(lx, ly);
      return;
    }
    if (joyOrigin.current) return;
    joyOrigin.current = { x: e.clientX, y: e.clientY, localX: lx, localY: ly, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    setJoyState({ dx: 0, dy: 0, active: true, anchorX: lx, anchorY: ly });
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (save.settings.controlStyle === 'follow') {
      if (e.buttons === 0 && e.pointerType === 'mouse') return;
      const rect = e.currentTarget.getBoundingClientRect();
      engineRef.current?.setFollowPointer(e.clientX - rect.left, e.clientY - rect.top);
      return;
    }
    const orig = joyOrigin.current;
    if (!orig || orig.pointerId !== e.pointerId) return;
    const maxR = 46;
    let dx = e.clientX - orig.x;
    let dy = e.clientY - orig.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    // Adaptive 6px deadzone prevents thumb tremor drift
    const normX = dist < 6 ? 0 : dx / maxR;
    const normY = dist < 6 ? 0 : dy / maxR;
    setJoyState({ dx, dy, active: true, anchorX: orig.localX, anchorY: orig.localY });
    engineRef.current?.setJoystick(normX, normY);
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (save.settings.controlStyle === 'follow') {
      engineRef.current?.setFollowPointer(null, null);
      return;
    }
    if (joyOrigin.current && joyOrigin.current.pointerId === e.pointerId) {
      joyOrigin.current = null;
      setJoyState({ dx: 0, dy: 0, active: false, anchorX: null, anchorY: null });
      engineRef.current?.setJoystick(0, 0);
    }
  };

  const handlePickModule = (moduleId: string) => {
    foleyAudio.playDockLatch();
    onModuleInstalled(moduleId);
    setBeaconState(null);
    engineRef.current?.installModuleAndResume(moduleId);
  };

  const handleBonusBlueprintAd = async () => {
    if (!beaconState || beaconState.bonusChoiceUsed || adBusy) return;
    setAdBusy(true);
    const ok = await f7Bridge.showRewardedAd('bonus_blueprint_module');
    setAdBusy(false);
    if (ok && engineRef.current) {
      const extra = engineRef.current.rollModuleChoices(
        Math.min(5, hud.stratumIndex + 1),
        1,
        beaconState.choices.map((c) => c.module.id)
      );
      if (extra.length > 0) {
        setBeaconState({
          ...beaconState,
          choices: [...beaconState.choices, extra[0]],
          bonusChoiceUsed: true,
        });
      }
    }
  };

  const handleEmergencySealAd = async () => {
    if (adBusy) return;
    setAdBusy(true);
    const ok = await f7Bridge.showRewardedAd('emergency_oxygen_seal');
    setAdBusy(false);
    if (ok) {
      setEmergencyReason(null);
      engineRef.current?.applyEmergencySealAndResume();
    }
  };

  const togglePause = () => {
    foleyAudio.playSwitchClick();
    const next = !paused;
    setPaused(next);
    if (next) engineRef.current?.setHoldingFire(false);
    engineRef.current?.setPaused(next);
  };

  return (
    <div
      ref={hostRef}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#041724' }}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
    >
      <canvas ref={bgRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <canvas ref={glRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <canvas ref={fxRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />

      {/* TOP MARINE ANALOG INSTRUMENTATION BAR */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          padding: 'calc(6px + var(--safe-top)) 8px 6px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <AnalogBrassGauge
              label="DEPTH"
              valueText={`${hud.depthM}m`}
              subText={`${hud.pressureBar}b`}
              ratio={Math.min(1, hud.pressureRatio)}
              warning={hud.pressureRatio > 0.88}
              tremor={Math.max(hud.recoilPulse * 0.7, hud.pressureRatio > 0.9 ? 0.65 : 0)}
              size={74}
              accentColor="#19C5D6"
            />
            <AnalogBrassGauge
              label="HULL"
              valueText={`${hud.hull}`}
              subText={`/${hud.maxHull}`}
              ratio={hud.hull / Math.max(1, hud.maxHull)}
              warning={hud.hull < hud.maxHull * 0.28}
              tremor={hud.recoilPulse * 0.45}
              size={74}
              accentColor="#23C97F"
              invertDanger
            />
            <AnalogBrassGauge
              label="O2"
              valueText={`${hud.oxygen}s`}
              subText={`B:${Math.round((hud.battery / Math.max(1, hud.maxBattery)) * 100)}%`}
              ratio={hud.oxygen / Math.max(1, hud.maxOxygen)}
              warning={hud.oxygen < hud.maxOxygen * 0.25}
              size={74}
              accentColor="#F2B705"
              invertDanger
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5, pointerEvents: 'auto' }}>
            <button
              type="button"
              className="brass-btn brass-btn-secondary"
              style={{ padding: '7px 11px', fontSize: 11.5 }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={togglePause}
            >
              {paused ? 'RESUME' : 'PAUSE'}
            </button>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: 'rgba(6, 20, 32, 0.88)',
                border: '1.5px solid var(--brass-main)',
                borderRadius: 7,
                padding: '3px 8px',
                fontSize: 12,
                fontWeight: 900,
                fontFamily: 'var(--font-mono)',
                color: '#FFE478',
              }}
            >
              <GuiIcon name="gui_credits" size={15} />
              <span>{hud.runCredits + hud.cargoValue}</span>
            </div>
          </div>
        </div>

        {/* Stratum Nameplate + Active Branch / Trial / Status Pills */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, padding: '0 2px', flexWrap: 'wrap' }}>
          <span className="brass-strip" style={{ fontSize: 10.5 }}>
            {hud.gauntletWave
              ? `GAUNTLET ${hud.gauntletWave.current}/${hud.gauntletWave.total} · ${hud.stratumName}`
              : hud.activeTrialName
              ? `TRIAL · ${hud.activeTrialName}`
              : `S${hud.stratumIndex} · ${hud.stratumName}`}
          </span>
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
            {hud.activeBranchName && (
              <span
                style={{
                  background: 'rgba(10, 42, 54, 0.92)',
                  border: '1.5px solid #3FE8EC',
                  borderRadius: 6,
                  padding: '2px 6px',
                  fontSize: 10,
                  fontWeight: 900,
                  color: '#7CF8FF',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                {hud.activeBranchName.split(' ')[0].toUpperCase()}
              </span>
            )}
            {hud.activeApexIds.length > 0 && (
              <span
                style={{
                  background: 'rgba(72, 42, 6, 0.94)',
                  border: '1.5px solid #FFE066',
                  borderRadius: 6,
                  padding: '2px 6px',
                  fontSize: 10,
                  fontWeight: 900,
                  color: '#FFE678',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                APEX ×{hud.activeApexIds.length}
              </span>
            )}
            {hud.crushOverclock && (
              <span
                style={{
                  background: 'rgba(130, 34, 12, 0.94)',
                  border: '1.5px solid #FF9A3C',
                  borderRadius: 6,
                  padding: '2px 6px',
                  fontSize: 10.5,
                  fontWeight: 900,
                  color: '#FFE27A',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                +35% CR
              </span>
            )}
            {hud.shieldActive && (
              <span
                style={{
                  background: 'rgba(6, 44, 58, 0.94)',
                  border: '1.5px solid #4CF8FF',
                  borderRadius: 6,
                  padding: '2px 7px',
                  fontSize: 11,
                  fontWeight: 900,
                  color: '#80FCFF',
                  fontFamily: 'var(--font-mono)',
                  boxShadow: '0 0 10px rgba(76, 248, 255, 0.55)',
                }}
              >
                SHIELD
              </span>
            )}
            {hud.miningCombo >= 2 && (
              <span
                style={{
                  background: 'rgba(6, 22, 34, 0.9)',
                  border: '1.5px solid #38E396',
                  borderRadius: 6,
                  padding: '2px 7px',
                  fontSize: 11,
                  fontWeight: 900,
                  color: '#5BFFB8',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                x{hud.miningCombo}
              </span>
            )}
            {hud.beaconArrowDir !== null && !hud.nearBeacon && (
              <span
                style={{
                  background: 'rgba(6, 32, 28, 0.9)',
                  border: '1.5px solid #26F5A5',
                  borderRadius: 6,
                  padding: '2px 7px',
                  fontSize: 11,
                  fontWeight: 900,
                  color: '#5BFFB8',
                }}
              >
                BEACON {hud.beaconArrowDir > 0 ? '↓' : '↑'}
              </span>
            )}
          </div>
        </div>

        {hud.warningText && (
          <div
            className="warning-strobe"
            style={{
              background: 'rgba(186, 30, 14, 0.92)',
              border: '2px solid #FFC45A',
              borderRadius: 8,
              padding: '5px 10px',
              textAlign: 'center',
              fontSize: 12,
              fontWeight: 900,
              letterSpacing: '0.06em',
              color: '#FFFDF5',
            }}
          >
            {hud.warningText}
          </div>
        )}

        {hud.bossActive && (
          <div
            className={`card-rise ${hud.bossActive.vulnerable ? 'boss-vulnerable-bar' : ''}`}
            style={{
              background: 'rgba(8, 20, 30, 0.95)',
              border: `2px solid ${hud.bossActive.vulnerable ? '#4CF8FF' : hud.bossActive.phase === 2 ? '#FF5232' : '#F09428'}`,
              borderRadius: 9,
              padding: '7px 11px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 900, color: '#FFD980' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hud.bossActive.name}</span>
                <span
                  style={{
                    fontSize: 10,
                    padding: '1px 5px',
                    borderRadius: 4,
                    background: hud.bossActive.phase === 2 ? '#D9381E' : '#8C5E14',
                    color: '#FFFFFF',
                    fontFamily: 'var(--font-mono)',
                    flexShrink: 0,
                  }}
                >
                  P{hud.bossActive.phase}
                </span>
                {hud.bossActive.hardpointsAlive > 0 && (
                  <span
                    style={{
                      fontSize: 10,
                      padding: '1px 5px',
                      borderRadius: 4,
                      background: 'rgba(24, 96, 124, 0.9)',
                      color: '#80FCFF',
                      fontFamily: 'var(--font-mono)',
                      flexShrink: 0,
                    }}
                  >
                    PODS:{hud.bossActive.hardpointsAlive}
                  </span>
                )}
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', flexShrink: 0, color: hud.bossActive.vulnerable ? '#72FAFF' : '#FFD980' }}>
                {hud.bossActive.vulnerable ? 'VULNERABLE 1.5x!' : `${hud.bossActive.hp} / ${hud.bossActive.maxHp}`}
              </span>
            </div>
            <div style={{ height: 9, background: '#1D2C36', borderRadius: 5, marginTop: 5, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.round((hud.bossActive.hp / Math.max(1, hud.bossActive.maxHp)) * 100)}%`,
                  height: '100%',
                  background: hud.bossActive.vulnerable
                    ? 'linear-gradient(90deg, #2CEAE0 0%, #8CFFFF 100%)'
                    : hud.bossActive.phase === 2
                    ? 'linear-gradient(90deg, #D41C1C 0%, #FF8424 100%)'
                    : 'linear-gradient(90deg, #E84A24 0%, #FFD042 100%)',
                  transition: 'width 120ms ease',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ANIMATED STRATUM / GAUNTLET TRANSITION BANNER */}
      {hud.stratumBanner && (
        <div
          key={`st-${hud.stratumBanner.index}-${hud.stratumBanner.name}`}
          className="stratum-banner-tween"
          style={{
            position: 'absolute',
            left: '50%',
            top: 'calc(154px + var(--safe-top))',
            zIndex: 18,
            pointerEvents: 'none',
            background: 'rgba(6, 20, 32, 0.92)',
            border: '2px solid var(--brass-main)',
            borderRadius: 10,
            padding: '8px 18px',
            textAlign: 'center',
            minWidth: 235,
            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, color: '#5BF0FF', letterSpacing: '0.12em', fontFamily: 'var(--font-mono)' }}>
            {hud.stratumBanner.depthLabel}
          </div>
          <div style={{ fontSize: 17, fontWeight: 900, color: '#FFFDF5', letterSpacing: '0.04em', marginTop: 2 }}>
            {hud.stratumBanner.name}
          </div>
          <div style={{ fontSize: 10, fontWeight: 800, color: '#FFE082', letterSpacing: '0.08em', marginTop: 2 }}>
            {hud.stratumMechanic}
          </div>
        </div>
      )}

      {/* A4: CINEMATIC BOSS ENTRANCE STENCIL NAMEPLATE SLASH */}
      {hud.bossIntroCard && (
        <div
          className="boss-slash-banner"
          style={{
            position: 'absolute',
            left: 12,
            right: 12,
            top: '36%',
            zIndex: 25,
            pointerEvents: 'none',
            background: 'linear-gradient(90deg, rgba(6,18,28,0.06) 0%, rgba(16,28,38,0.96) 15%, rgba(16,28,38,0.96) 85%, rgba(6,18,28,0.06) 100%)',
            borderTop: '3px solid #FF8C24',
            borderBottom: '3px solid #FFD042',
            padding: '12px 16px',
            textAlign: 'center',
            boxShadow: '0 10px 30px rgba(0,0,0,0.75)',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.18em', color: '#FF9A3C', fontFamily: 'var(--font-mono)' }}>
            ▲ MECHANICAL HOSTILE DETECTED · {hud.bossIntroCard.code} ▲
          </div>
          <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: '0.06em', color: '#FFFDF5', marginTop: 3, textShadow: '0 2px 10px rgba(255,140,36,0.65)' }}>
            {hud.bossIntroCard.name.toUpperCase()}
          </div>
          <div style={{ fontSize: 10.5, fontWeight: 800, color: '#6CF8FF', letterSpacing: '0.1em', marginTop: 3 }}>
            DESTROY SIDE HARDPOINT PODS TO EXPOSE REACTOR CORE
          </div>
        </div>
      )}

      {/* LOCK VAULT HOLD PROGRESS BANNER */}
      {hud.lockVaultProgress !== null && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 'calc(142px + var(--safe-top))',
            transform: 'translateX(-50%)',
            zIndex: 19,
            pointerEvents: 'none',
            background: 'rgba(6, 26, 32, 0.94)',
            border: '2px solid #4DF0A6',
            borderRadius: 9,
            padding: '6px 14px',
            minWidth: 210,
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 900, color: '#6EFFC0', fontFamily: 'var(--font-mono)' }}>
            PRESSURIZED VAULT LOCK · {Math.round(hud.lockVaultProgress * 100)}%
          </div>
          <div style={{ height: 6, background: '#102832', borderRadius: 4, marginTop: 4, overflow: 'hidden' }}>
            <div style={{ width: `${Math.round(hud.lockVaultProgress * 100)}%`, height: '100%', background: '#4DF0A6' }} />
          </div>
        </div>
      )}

      {/* RIGHT PRESSURIZED GLASS CARGO HOPPER + SALVAGE CAPSULE + SYNERGY PILLS */}
      <div
        style={{
          position: 'absolute',
          right: 8,
          top: `calc(${126 + (hud.bossActive ? 60 : 0) + (hud.warningText ? 36 : 0)}px + var(--safe-top))`,
          transition: 'top 180ms ease',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 6,
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <PressurizedCargoHopper
          cargoKg={hud.cargoKg}
          maxCargoKg={hud.maxCargoKg}
          cargoValue={hud.cargoValue}
          chunks={hud.cargoChunks}
          tiltNorm={hud.subTiltNorm}
        />

        {/* Deployable Salvage Capsule (1x base, 2x with Excavation Capstone!) */}
        {hud.capsuleAvailable && (
          <button
            type="button"
            className="brass-btn"
            style={{ padding: '5px 8px', fontSize: 10, pointerEvents: 'auto', borderRadius: 7 }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => engineRef.current?.launchSalvageCapsule()}
          >
            BUOY{hud.capsulesLeft > 1 ? ` ×${hud.capsulesLeft}` : ''} +{hud.cargoValue}
          </button>
        )}

        {hud.activeSynergies.slice(0, 3).map((s) => (
          <div
            key={s.tag}
            style={{
              fontSize: 11,
              fontWeight: 900,
              fontFamily: 'var(--font-mono)',
              color: '#F4FCFF',
              background: 'rgba(7, 24, 36, 0.9)',
              border: `1.5px solid ${SYNERGY_MAP[s.tag].color}`,
              borderRadius: 6,
              padding: '2px 7px',
            }}
          >
            {SYNERGY_MAP[s.tag].code} {s.count}
            {s.tier > 0 ? ` ★${s.tier}` : ''}
          </div>
        ))}
      </div>

      {/* CONTEXTUAL BEACON DOCK / RELAY POD / FAB BENCH / SURFACE HOIST TRIGGER */}
      {(hud.nearBeacon || hud.nearRelay || hud.nearFabBench || hud.nearSurface) && !beaconState && !relayState && !branchForkState && !fabBenchState && !paused && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 'calc(154px + var(--safe-bottom))',
            transform: 'translateX(-50%)',
            zIndex: 20,
          }}
        >
          {hud.nearBeacon ? (
            <button
              type="button"
              className="brass-btn brass-btn-teal brass-btn-hero"
              style={{ padding: '12px 20px', fontSize: 14, whiteSpace: 'nowrap' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => engineRef.current?.dockAtNearbyBeacon()}
            >
              DOCK BEACON · BANK &amp; MODULE
            </button>
          ) : hud.nearFabBench ? (
            <button
              type="button"
              className="brass-btn brass-btn-hero"
              style={{ padding: '12px 20px', fontSize: 14, whiteSpace: 'nowrap' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => engineRef.current?.openNearbyFabBench()}
            >
              USE FABRICATION BENCH
            </button>
          ) : hud.nearRelay ? (
            <button
              type="button"
              className="brass-btn brass-btn-hero"
              style={{ padding: '12px 20px', fontSize: 14, whiteSpace: 'nowrap' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => engineRef.current?.openNearbyRelay()}
            >
              TAP SUNKEN RELAY POD
            </button>
          ) : (
            <button
              type="button"
              className="brass-btn brass-btn-hero"
              style={{ padding: '12px 20px', fontSize: 14, whiteSpace: 'nowrap' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => engineRef.current?.extractNow('Clean Surface Barge Extraction')}
            >
              HOIST EXTRACT (+30% BONUS)
            </button>
          )}
        </div>
      )}

      {/* FLOATING DYNAMIC THUMB-THRUSTER BASE (supports Left-Handed flip!) */}
      <div
        style={{
          position: 'absolute',
          left: joyState.active && joyState.anchorX !== null ? joyState.anchorX - 56 : save.settings.leftHanded ? undefined : 12,
          right: !joyState.active && save.settings.leftHanded ? 12 : undefined,
          top: joyState.active && joyState.anchorY !== null ? joyState.anchorY - 56 : undefined,
          bottom: joyState.active && joyState.anchorY !== null ? undefined : 'calc(14px + var(--safe-bottom))',
          width: 112,
          height: 112,
          borderRadius: '50%',
          border: `2.5px solid ${joyState.active ? 'rgba(92, 248, 255, 0.88)' : 'rgba(214, 164, 58, 0.72)'}`,
          background: 'radial-gradient(circle, rgba(10,36,52,0.46) 0%, rgba(5,20,30,0.78) 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          zIndex: 15,
          opacity: joyState.active ? 1 : 0.84,
        }}
      >
        <span
          style={{
            position: 'absolute',
            bottom: 6,
            fontSize: 10,
            fontWeight: 900,
            letterSpacing: '0.07em',
            color: 'rgba(235,250,255,0.78)',
          }}
        >
          {save.settings.controlStyle === 'follow' ? 'FOLLOW' : 'THRUST'}
        </span>
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: '50%',
            backgroundImage: "url('./assets/baked/ui/ui_rotary_knob.png')",
            backgroundSize: 'cover',
            transform: `translate(${joyState.dx * 0.72}px, ${joyState.dy * 0.72}px) scale(${joyState.active ? 1.08 : 1})`,
            transition: joyState.active ? 'none' : 'transform 140ms cubic-bezier(0.22, 1.3, 0.36, 1)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.55)',
          }}
        />
      </div>

      {/* 3 CUSTOM 3D ICON TRIGGERS (flips to bottom-left when Left-Handed Mode is ON!) */}
      <div
        style={{
          position: 'absolute',
          right: save.settings.leftHanded ? undefined : 12,
          left: save.settings.leftHanded ? 12 : undefined,
          bottom: 'calc(14px + var(--safe-bottom))',
          display: 'flex',
          alignItems: 'flex-end',
          gap: 8,
          pointerEvents: 'auto',
          zIndex: 15,
        }}
      >
        <RotaryTriggerButton
          icon="gui_sonar"
          label="SONAR"
          cooldownRatio={hud.sonarCooldownRatio}
          variant="teal"
          onPress={() => engineRef.current?.triggerSonar()}
        />
        <RotaryTriggerButton
          icon="gui_harpoon"
          label={hud.weaponsDisabled ? 'SURGE' : 'FIRE'}
          cooldownRatio={hud.weaponCooldownRatio}
          variant="gold"
          onPress={() => engineRef.current?.setHoldingFire(true)}
          onRelease={() => engineRef.current?.setHoldingFire(false)}
        />
        <RotaryTriggerButton
          icon="gui_ballast"
          label="PURGE"
          cooldownRatio={hud.ballastCooldownRatio}
          variant="amber"
          activeGlow={hud.shieldActive}
          onPress={() => engineRef.current?.triggerBallastPurge()}
        />
      </div>

      {/* B1: ABYSSAL FORK JUNCTION MODAL (2 Divergent Trench Branches at Stratum Gates!) */}
      {branchForkState && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="marine-plate" style={{ padding: 16, width: '100%' }}>
            <div className="brass-strip" style={{ marginBottom: 8 }}>
              STRATUM {branchForkState.stratumIndex} GATE · {branchForkState.depthM}M FORK
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--ink-primary)' }}>
              Choose Trench Descent Route
            </h3>
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginBottom: 12 }}>
              Hydraulic bulkhead sonar detected two distinct geological canyons ahead. Pick your route for this stratum:
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {branchForkState.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setBranchForkState(null);
                    engineRef.current?.selectTrenchBranch(opt.id);
                  }}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border: `2px solid ${opt.accentHex}`,
                    background: 'var(--bg-plate-alt)',
                    color: 'var(--ink-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 15 }}>{opt.name}</strong>
                    <span className="tag-pill" style={{ color: opt.accentHex, borderColor: opt.accentHex }}>
                      {opt.tag}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text-green)', marginTop: 5 }}>
                    ▲ {opt.upside}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-warn)', marginTop: 2 }}>
                    ▼ {opt.risk}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* B5: DERELICT FABRICATION BENCH MODAL (Overclock / Convert Cargo / Overloaded Relics!) */}
      {fabBenchState && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="marine-plate modal-scroll" style={{ padding: 16 }}>
            <div className="brass-strip" style={{ marginBottom: 8 }}>
              DERELICT FABRICATION BENCH · {fabBenchState.depthM}M
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: 17.5, color: 'var(--ink-primary)' }}>
              Field Engineering Workbench
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
              {fabBenchState.upgradeableModule && (
                <button
                  type="button"
                  className="brass-btn"
                  style={{ justifyContent: 'space-between', padding: '10px 12px', fontSize: 12 }}
                  onClick={() => {
                    const id = fabBenchState.upgradeableModule!.id;
                    setFabBenchState(null);
                    engineRef.current?.resolveFabBench('overclock', id);
                  }}
                >
                  <span>FORGE {fabBenchState.upgradeableModule.name.toUpperCase()}</span>
                  <span>MK-{fabBenchState.upgradeableModule.nextTier === 3 ? 'III' : 'II'} FREE</span>
                </button>
              )}
              {fabBenchState.cargoValue > 0 && (
                <button
                  type="button"
                  className="brass-btn brass-btn-teal"
                  style={{ justifyContent: 'space-between', padding: '10px 12px', fontSize: 12 }}
                  onClick={() => {
                    setFabBenchState(null);
                    engineRef.current?.resolveFabBench('convert_cargo');
                  }}
                >
                  <span>SMELT {fabBenchState.cargoKg}kg CARGO</span>
                  <span>+55% HULL · FULL O2</span>
                </button>
              )}

              <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--text-warn)', marginTop: 4, letterSpacing: '0.06em' }}>
                OR INSTALL OVERLOADED PROTOTYPE RELIC (HIGH RISK / REWARD):
              </div>
              {fabBenchState.relicOptions.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => {
                    setFabBenchState(null);
                    engineRef.current?.resolveFabBench('relic', rel.id);
                  }}
                  style={{
                    padding: 10,
                    borderRadius: 9,
                    border: `2px solid ${rel.accentHex}`,
                    background: 'var(--bg-plate-alt)',
                    color: 'var(--ink-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <strong style={{ fontSize: 13.5 }}>{rel.name}</strong>
                  <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-green)', marginTop: 3 }}>▲ {rel.upside}</div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-danger)', marginTop: 2 }}>▼ {rel.tradeoff}</div>
                </button>
              ))}

              <button
                type="button"
                className="brass-btn brass-btn-secondary"
                style={{ marginTop: 4 }}
                onClick={() => {
                  setFabBenchState(null);
                  engineRef.current?.resolveFabBench('skip');
                }}
              >
                LEAVE BENCH &amp; CONTINUE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MID-DIVE TACTICAL RELAY POD EVENT MODAL (2 Engineering Choices) */}
      {relayState && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="marine-plate" style={{ padding: 17, width: '100%' }}>
            <div className="brass-strip" style={{ marginBottom: 8 }}>
              SUNKEN RESEARCH RELAY · {relayState.depthM}M
            </div>
            <h3 style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--ink-primary)' }}>Autonomous Telemetry Relay</h3>
            <p className="justified-copy" style={{ margin: '0 0 14px', color: 'var(--ink-secondary)' }}>
              An intact oceanographic relay pod is transmitting on backup power. Choose how to interface with its sealed core before moving deeper:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button
                type="button"
                className="brass-btn"
                onClick={() => {
                  setRelayState(null);
                  engineRef.current?.resolveRelayChoice('data');
                }}
              >
                <GuiIcon name="gui_credits" size={20} />
                <span>EXTRACT DATA CORE (+{relayState.dataCredits} CR + BLUEPRINT)</span>
              </button>
              <button
                type="button"
                className="brass-btn brass-btn-teal"
                onClick={() => {
                  setRelayState(null);
                  engineRef.current?.resolveRelayChoice('power');
                }}
              >
                <GuiIcon name="gui_shield" size={20} />
                <span>SIPHON RESERVE CELL (FULL O2 · BAT · +42% HULL)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DOCKING BEACON / GAUNTLET MODULE DRAFT WITH SYNERGY PREVIEW & MK-II/III OVERCLOCK */}
      {beaconState && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="marine-plate modal-scroll" style={{ padding: 15 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="brass-strip">
                {beaconState.isGauntletIntermission
                  ? `GAUNTLET INTERMISSION → WAVE ${beaconState.gauntletNextWave}/5`
                  : `BEACON · ${beaconState.depthM}M`}
              </span>
              <span style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--text-green)', fontFamily: 'var(--font-mono)' }}>
                +{beaconState.bankedCredits} CR
              </span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 10 }}>
              O2 &amp; Battery refilled · Hull patched · Pick 1 Module (or Overclock to MK-II/III):
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {/* B2: TIER-4 APEX ENGINEERING PROTOTYPE FUSION CARD! */}
              {beaconState.apexFusion && (
                <button
                  type="button"
                  className="apex-card-glow"
                  onClick={() => {
                    const apId = beaconState.apexFusion!.id;
                    setBeaconState(null);
                    engineRef.current?.installApexFusionAndResume(apId);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: 11,
                    borderRadius: 11,
                    border: `2.5px solid ${beaconState.apexFusion.accentHex}`,
                    background: 'linear-gradient(135deg, rgba(245,187,10,0.22) 0%, rgba(25,197,214,0.18) 100%)',
                    color: 'var(--ink-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <ModuleAtlasIcon
                    category={beaconState.apexFusion.iconCategory}
                    atlasIndex={beaconState.apexFusion.iconAtlasIndex}
                    size={54}
                    rarity="prototype"
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                      <strong style={{ fontSize: 15, color: 'var(--text-gold)' }}>
                        ★ {beaconState.apexFusion.name}
                      </strong>
                      <span className="brass-strip" style={{ fontSize: 9.5, padding: '2px 6px' }}>
                        APEX FUSION
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 900, color: 'var(--text-teal)', marginTop: 3 }}>
                      {beaconState.apexFusion.pair[0]} + {beaconState.apexFusion.pair[1]}
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-primary)', marginTop: 3, lineHeight: 1.3 }}>
                      {beaconState.apexFusion.signatureEffect}
                    </div>
                  </div>
                </button>
              )}

              {beaconState.choices.map((ch) => {
                const mod = ch.module;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => handlePickModule(mod.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: 10,
                      borderRadius: 10,
                      border: `2px solid ${ch.nextTier > 1 ? '#38E396' : ch.synergyUnlockHint ? '#F5BB0A' : 'var(--brass-main)'}`,
                      background: 'var(--bg-plate-alt)',
                      color: 'var(--ink-primary)',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <ModuleAtlasIcon category={mod.category} atlasIndex={mod.atlasIndex} size={50} rarity={mod.rarity} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                        <strong style={{ fontSize: 14.5 }}>
                          {mod.name} {ch.nextTier > 1 ? `MK-${ch.nextTier === 3 ? 'III' : 'II'}` : ''}
                        </strong>
                        <span className={`tag-pill rarity-${mod.rarity}`}>{mod.rarity}</span>
                      </div>
                      {ch.synergyUnlockHint && (
                        <div
                          style={{
                            marginTop: 4,
                            display: 'inline-block',
                            padding: '2px 7px',
                            borderRadius: 5,
                            background: ch.nextTier > 1 ? 'rgba(20, 180, 110, 0.22)' : 'rgba(245, 187, 10, 0.26)',
                            color: ch.nextTier > 1 ? 'var(--text-green)' : 'var(--text-gold)',
                            fontSize: 11,
                            fontWeight: 900,
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          ★ {ch.synergyUnlockHint}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
                        {mod.tags.map((t) => (
                          <span key={t} className="tag-pill" style={{ color: SYNERGY_MAP[t].color }}>
                            {t}
                          </span>
                        ))}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4, lineHeight: 1.35 }}>
                        {mod.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: !beaconState.bonusChoiceUsed && !beaconState.rerollUsed ? '1fr 1fr' : '1fr', gap: 8 }}>
                {!beaconState.rerollUsed && (
                  <button
                    type="button"
                    className="brass-btn brass-btn-secondary"
                    style={{ fontSize: 11.5, padding: '9px 6px' }}
                    disabled={!beaconState.freeRerollAvailable && hud.runCredits < 40}
                    onClick={() => {
                      const next = engineRef.current?.rerollBeaconChoices(beaconState);
                      if (next) setBeaconState(next);
                    }}
                  >
                    {beaconState.freeRerollAvailable ? 'REROLL (FREE!)' : 'REROLL (40 CR)'}
                  </button>
                )}
                {!beaconState.bonusChoiceUsed && (
                  <button
                    type="button"
                    className="brass-btn brass-btn-teal"
                    style={{ fontSize: 11.5, padding: '9px 6px' }}
                    disabled={adBusy}
                    onClick={handleBonusBlueprintAd}
                  >
                    {adBusy ? 'WAIT...' : '+1 CHOICE (AD)'}
                  </button>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: beaconState.isGauntletIntermission ? '1fr' : '1fr 1fr', gap: 8 }}>
                <button
                  type="button"
                  className="brass-btn brass-btn-secondary"
                  onClick={() => {
                    foleyAudio.playSwitchClick();
                    setBeaconState(null);
                    engineRef.current?.installModuleAndResume(null);
                  }}
                >
                  {beaconState.isGauntletIntermission ? `START WAVE ${beaconState.gauntletNextWave}/5` : 'SKIP & DIVE'}
                </button>
                {!beaconState.isGauntletIntermission && (
                  <button
                    type="button"
                    className="brass-btn"
                    onClick={() => {
                      foleyAudio.playSwitchClick();
                      setBeaconState(null);
                      engineRef.current?.extractNow(`Beacon Winch Extraction (${beaconState.depthM}m)`);
                    }}
                  >
                    EXTRACT NOW
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ONE-TIME OPT-IN EMERGENCY OXYGEN & HULL SEAL */}
      {emergencyReason && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="marine-plate" style={{ padding: 18, width: '100%' }}>
            <div className="brass-strip" style={{ marginBottom: 8 }}>
              DISTRESS BEACON TRIGGERED
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: 19, color: 'var(--text-danger)' }}>{emergencyReason}</h3>
            <p className="justified-copy" style={{ margin: '0 0 14px', color: 'var(--ink-secondary)' }}>
              Deploy the one-time Emergency Hull Seal &amp; Oxygen Reserve to continue diving at 76% hull, or end the dive now and recover banked credits plus 45% of carried ore.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button type="button" className="brass-btn brass-btn-teal" disabled={adBusy} onClick={handleEmergencySealAd}>
                {adBusy ? 'SEALING HULL...' : 'EMERGENCY O2 & HULL SEAL (AD)'}
              </button>
              <button
                type="button"
                className="brass-btn brass-btn-danger"
                onClick={() => {
                  const r = emergencyReason;
                  setEmergencyReason(null);
                  engineRef.current?.finalizeFailure(r);
                }}
              >
                END DIVE &amp; SALVAGE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {paused && !beaconState && !relayState && !emergencyReason && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="marine-plate" style={{ padding: 18, width: '100%', maxWidth: 360 }}>
            <div className="brass-strip" style={{ marginBottom: 10 }}>
              BRIDGE PAUSED
            </div>
            <div style={{ fontSize: 14, color: 'var(--ink-secondary)', marginBottom: 14, fontFamily: 'var(--font-mono)' }}>
              Depth <strong>{hud.depthM}m</strong> · Banked <strong>{hud.runCredits}</strong> · Cargo <strong>{hud.cargoValue}</strong>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button type="button" className="brass-btn" onClick={togglePause}>
                RESUME DESCENT
              </button>
              <button
                type="button"
                className="brass-btn brass-btn-secondary"
                onClick={() => {
                  setPaused(false);
                  engineRef.current?.finalizeFailure('Emergency Winch Abort');
                }}
              >
                ABORT &amp; WINCH BACK (45% CARGO)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
