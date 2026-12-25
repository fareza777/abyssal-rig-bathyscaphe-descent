import React, { useEffect, useRef, useState } from 'react';
import { foleyAudio } from '../audio/foleyAudio';
import { type BeaconChoiceState, DiveEngine } from '../engine/diveEngine';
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
  onDiscoverOre: (oreId: OreId) => void;
  onBossDefeated: (bossId: string) => void;
  onModuleInstalled: (moduleId: string) => void;
  onFinishRun: (
    summary: RunSummary,
    statsDelta: {
      minesCleared: number;
      turretsDisabled: number;
      beaconsDocked: number;
      cratesBroken: number;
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
  nearSurface: false,
  beaconArrowDir: null,
  stratumBanner: null,
  miningCombo: 0,
  inThermalPlume: false,
  shieldActive: false,
  warningText: null,
  emergencySealUsed: false,
  fps: 60,
};

export const DiveScreen: React.FC<DiveScreenProps> = ({
  save,
  mode,
  startDepthM,
  onDiscoverOre,
  onBossDefeated,
  onModuleInstalled,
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
  const [emergencyReason, setEmergencyReason] = useState<string | null>(null);
  const [adBusy, setAdBusy] = useState(false);

  const joyOrigin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ dx: number; dy: number; active: boolean }>({ dx: 0, dy: 0, active: false });

  useEffect(() => {
    void f7Bridge.setBannerVisible(false);

    if (!bgRef.current || !glRef.current || !fxRef.current || !hostRef.current) return;
    const engine = new DiveEngine(bgRef.current, glRef.current, fxRef.current, save, mode, startDepthM, {
      onHudUpdate: (h) => setHud(h),
      onBeaconOpen: (st) => setBeaconState(st),
      onEmergencyOffer: (reason) => setEmergencyReason(reason),
      onRunEnd: (summary) => {
        onFinishRun(summary, engine.getRunStatsDelta());
      },
      onDiscoverOre,
      onBossDefeated,
    });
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

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    foleyAudio.unlock();
    if (paused || beaconState || emergencyReason) return;
    if (save.settings.controlStyle === 'follow') {
      const rect = e.currentTarget.getBoundingClientRect();
      engineRef.current?.setFollowPointer(e.clientX - rect.left, e.clientY - rect.top);
      return;
    }
    if (joyOrigin.current) return;
    joyOrigin.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    setJoyKnob({ dx: 0, dy: 0, active: true });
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
    setJoyKnob({ dx, dy, active: true });
    engineRef.current?.setJoystick(dx / maxR, dy / maxR);
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (save.settings.controlStyle === 'follow') {
      engineRef.current?.setFollowPointer(null, null);
      return;
    }
    if (joyOrigin.current && joyOrigin.current.pointerId === e.pointerId) {
      joyOrigin.current = null;
      setJoyKnob({ dx: 0, dy: 0, active: false });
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
        beaconState.choices.map((c) => c.id)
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
              size={74}
              accentColor="#19C5D6"
            />
            <AnalogBrassGauge
              label="HULL"
              valueText={`${hud.hull}`}
              subText={`/${hud.maxHull}`}
              ratio={hud.hull / Math.max(1, hud.maxHull)}
              warning={hud.hull < hud.maxHull * 0.28}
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

        {/* Stratum Nameplate + Combo / Beacon Radar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, padding: '0 2px' }}>
          <span className="brass-strip" style={{ fontSize: 11 }}>
            S{hud.stratumIndex} · {hud.stratumName}
          </span>
          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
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
                STREAK x{hud.miningCombo}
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
              padding: '6px 12px',
              textAlign: 'center',
              fontSize: 13,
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 900, color: '#FFD980' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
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

      {/* ANIMATED STRATUM TRANSITION BANNER */}
      {hud.stratumBanner && (
        <div
          key={`st-${hud.stratumBanner.index}`}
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
            minWidth: 230,
            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, color: '#5BF0FF', letterSpacing: '0.12em', fontFamily: 'var(--font-mono)' }}>
            STRATUM {hud.stratumBanner.index} · {hud.stratumBanner.depthLabel}
          </div>
          <div style={{ fontSize: 17, fontWeight: 900, color: '#FFFDF5', letterSpacing: '0.04em', marginTop: 2 }}>
            {hud.stratumBanner.name}
          </div>
        </div>
      )}

      {/* RIGHT PRESSURIZED GLASS CARGO HOPPER + SYNERGY PILLS */}
      <div
        style={{
          position: 'absolute',
          right: 8,
          top: hud.bossActive ? 'calc(184px + var(--safe-top))' : 'calc(126px + var(--safe-top))',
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
        />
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

      {/* CONTEXTUAL BEACON DOCK / SURFACE HOIST TRIGGER */}
      {(hud.nearBeacon || hud.nearSurface) && !beaconState && !paused && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 'calc(158px + var(--safe-bottom))',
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
              DOCK BEACON · BANK & MODULE
            </button>
          ) : (
            <button
              type="button"
              className="brass-btn brass-btn-hero"
              style={{ padding: '12px 20px', fontSize: 14, whiteSpace: 'nowrap' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => engineRef.current?.extractNow('Clean Surface Barge Extraction')}
            >
              HOIST EXTRACT (+25% BONUS)
            </button>
          )}
        </div>
      )}

      {/* BOTTOM ERGONOMIC CONTROLS: 1-FINGER THUMB THRUSTER + 3 CUSTOM 3D ICON TRIGGERS */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: '8px 12px calc(14px + var(--safe-bottom))',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          pointerEvents: 'none',
          zIndex: 15,
        }}
      >
        <div
          style={{
            position: 'relative',
            width: 112,
            height: 112,
            borderRadius: '50%',
            border: '2.5px solid rgba(214, 164, 58, 0.78)',
            background: 'radial-gradient(circle, rgba(10,36,52,0.48) 0%, rgba(5,20,30,0.78) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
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
              transform: `translate(${joyKnob.dx * 0.72}px, ${joyKnob.dy * 0.72}px) scale(${joyKnob.active ? 1.08 : 1})`,
              transition: joyKnob.active ? 'none' : 'transform 140ms cubic-bezier(0.22, 1.3, 0.36, 1)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.55)',
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, pointerEvents: 'auto' }}>
          <RotaryTriggerButton
            icon="gui_sonar"
            label="SONAR"
            cooldownRatio={hud.sonarCooldownRatio}
            variant="teal"
            onPress={() => engineRef.current?.triggerSonar()}
          />
          <RotaryTriggerButton
            icon="gui_harpoon"
            label="FIRE"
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
      </div>

      {/* DOCKING BEACON MODULE DRAFT & EXTRACTION CONSOLE */}
      {beaconState && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="marine-plate modal-scroll" style={{ padding: 15 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="brass-strip">BEACON · {beaconState.depthM}M</span>
              <span style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--text-green)', fontFamily: 'var(--font-mono)' }}>
                +{beaconState.bankedCredits} CR BANKED
              </span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 10 }}>
              O2 & Battery refilled · +42% Hull patched · Pick 1 Module or Extract:
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {beaconState.choices.map((mod) => (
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
                    border: '2px solid var(--brass-main)',
                    background: 'var(--bg-plate-alt)',
                    color: 'var(--ink-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <ModuleAtlasIcon category={mod.category} atlasIndex={mod.atlasIndex} size={50} rarity={mod.rarity} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                      <strong style={{ fontSize: 14.5 }}>{mod.name}</strong>
                      <span className={`tag-pill rarity-${mod.rarity}`}>{mod.rarity}</span>
                    </div>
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
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              {!beaconState.bonusChoiceUsed && (
                <button type="button" className="brass-btn brass-btn-teal" disabled={adBusy} onClick={handleBonusBlueprintAd}>
                  {adBusy ? 'VERIFYING...' : '+1 BONUS MODULE CHOICE (AD)'}
                </button>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  type="button"
                  className="brass-btn brass-btn-secondary"
                  onClick={() => {
                    foleyAudio.playSwitchClick();
                    setBeaconState(null);
                    engineRef.current?.installModuleAndResume(null);
                  }}
                >
                  SKIP & DIVE
                </button>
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
              Deploy the one-time Emergency Hull Seal & Oxygen Reserve to continue diving at 72% hull, or end the dive now and recover banked credits plus 35% of carried ore.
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
                END DIVE & SALVAGE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {paused && !beaconState && !emergencyReason && (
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
                ABORT & WINCH BACK (35% CARGO)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
