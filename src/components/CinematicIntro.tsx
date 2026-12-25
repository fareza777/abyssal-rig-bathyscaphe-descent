import React, { useEffect, useRef, useState } from 'react';
import { foleyAudio } from '../audio/foleyAudio';

interface CinematicIntroProps {
  sfxEnabled: boolean;
  onComplete: () => void;
}

interface IntroScene {
  id: number;
  tag: string;
  title: string;
  subtitle: string;
  voSrc: string;
  bgSrc: string;
  overlaySprite?: string;
  durationMs: number;
  accent: string;
  telemetry: string;
}

const SCENES: IntroScene[] = [
  {
    id: 0,
    tag: 'ACT I · 000M SURFACE BARGE',
    title: 'PRESSURE SPHERE SEALED',
    subtitle: 'Surface Research Barge online. Bathyscaphe pressure sphere sealed and cleared for vertical descent.',
    voSrc: './assets/audio/vo_scene1.mp3',
    bgSrc: './assets/art/game_splash_portrait.webp',
    durationMs: 5600,
    accent: '#2CEAE0',
    telemetry: 'HULL SEAL 100% · WINCH LOCKED',
  },
  {
    id: 1,
    tag: 'ACT II · 300M–1500M TRENCH',
    title: 'FIVE UNCHARTED STRATA',
    subtitle: 'Five uncharted oceanic strata descend into crushing darkness—rich in rare crystals, yet guarded by moored mines and derelict deep-sea rigs.',
    voSrc: './assets/audio/vo_scene2.mp3',
    bgSrc: './assets/art/backdrop_twilight_basalt.webp',
    overlaySprite: './assets/baked/world/ore_quartz_albedo.png',
    durationMs: 7400,
    accent: '#FFD447',
    telemetry: 'GEODE VEINS DETECTED · ORDNANCE ACTIVE',
  },
  {
    id: 2,
    tag: 'ACT III · 1500M+ CHASM',
    title: 'RISK, EXTRACT, OR DESCEND',
    subtitle: 'Watch your crush depth and balance your cargo weight. Dock at mid-trench beacons to forge new modules, or risk everything pushing deeper.',
    voSrc: './assets/audio/vo_scene3.mp3',
    bgSrc: './assets/art/backdrop_thermal_chasm.webp',
    overlaySprite: './assets/baked/world/prop_docking_beacon_albedo.png',
    durationMs: 7200,
    accent: '#FF8630',
    telemetry: 'BEACON UPLINK READY · 210 MODULES',
  },
  {
    id: 3,
    tag: 'ACT IV · LAUNCH CLEARANCE',
    title: 'ABYSSAL RIG',
    subtitle: 'Headlamps engaged. Winch unlocked. Begin Bathyscaphe descent.',
    voSrc: './assets/audio/vo_scene4.mp3',
    bgSrc: './assets/art/app_icon_hero.webp',
    durationMs: 4400,
    accent: '#F5C428',
    telemetry: 'HEADLAMPS ON · DESCENT AUTHORIZED',
  },
];

export const CinematicIntro: React.FC<CinematicIntroProps> = ({ sfxEnabled, onComplete }) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const doneRef = useRef(false);

  const scene = SCENES[sceneIdx];

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
  };

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    stopAudio();
    onComplete();
  };

  const advanceScene = () => {
    stopAudio();
    if (sceneIdx < SCENES.length - 1) {
      setSceneIdx((prev) => prev + 1);
    } else {
      finish();
    }
  };

  const startVoiceForScene = (idx: number) => {
    stopAudio();
    if (!sfxEnabled) return;
    const sc = SCENES[idx];
    const audio = new Audio(sc.voSrc);
    audio.volume = 0.95;
    audioRef.current = audio;
    audio
      .play()
      .then(() => setAudioBlocked(false))
      .catch(() => setAudioBlocked(true));
  };

  useEffect(() => {
    foleyAudio.setAmbientMode('underwater');
    if (sceneIdx === 1) foleyAudio.playSonarPing();
    if (sceneIdx === 2) foleyAudio.playDockLatch();
    if (sceneIdx === 3) foleyAudio.playBallastPurge();

    startVoiceForScene(sceneIdx);

    const startMs = performance.now();
    const dur = scene.durationMs;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - startMs) / dur);
      setProgress(p);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        advanceScene();
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      stopAudio();
    };
  }, [sceneIdx]);

  useEffect(() => {
    return () => {
      stopAudio();
      foleyAudio.setAmbientMode('surface');
    };
  }, []);

  const handleEnableAudio = (e: React.MouseEvent) => {
    e.stopPropagation();
    foleyAudio.unlock();
    startVoiceForScene(sceneIdx);
  };

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: '#040F18',
        color: '#F4FAFC',
      }}
    >
      {/* Animated Ken-Burns Full-Screen Cinematic Backdrop */}
      <img
        key={`bg-${scene.id}`}
        src={scene.bgSrc}
        alt={scene.title}
        className="cine-kenburns"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
        }}
      />

      {/* Cinematic Atmospheric Depth Vignette & Volumetric Light Wash */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(3,12,20,0.82) 0%, rgba(4,18,28,0.18) 32%, rgba(4,16,26,0.28) 58%, rgba(3,10,18,0.94) 100%)',
        }}
      />

      {/* Floating Showcase 3D Asset & Sonar Pulse for Middle Acts */}
      {scene.overlaySprite && (
        <div
          key={`ov-${scene.id}`}
          className="cine-sprite-reveal"
          style={{
            position: 'absolute',
            left: '50%',
            top: '44%',
            transform: 'translate(-50%, -50%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div className="sonar-pulse-ring" style={{ borderColor: scene.accent }} />
          <img
            src={scene.overlaySprite}
            alt=""
            className="sub-bob"
            style={{
              width: 158,
              height: 158,
              objectFit: 'contain',
              filter: `drop-shadow(0 0 28px ${scene.accent})`,
            }}
          />
        </div>
      )}

      {/* TOP CINEMATIC LETTERBOX BAR */}
      <div
        style={{
          position: 'relative',
          zIndex: 5,
          padding: 'calc(14px + var(--safe-top)) 16px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="brass-strip" style={{ fontSize: 11 }}>
            {scene.tag}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {audioBlocked && sfxEnabled && (
            <button type="button" className="brass-btn brass-btn-teal" style={{ padding: '7px 12px', fontSize: 12 }} onClick={handleEnableAudio}>
              UNMUTE VO
            </button>
          )}
          <button
            type="button"
            className="brass-btn brass-btn-secondary"
            style={{ padding: '7px 14px', fontSize: 12 }}
            onClick={() => {
              foleyAudio.playSwitchClick();
              finish();
            }}
          >
            SKIP INTRO
          </button>
        </div>
      </div>

      {/* BOTTOM SUBTITLE & CINEMATIC CONTROLS */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 5,
          padding: '18px 18px calc(22px + var(--safe-bottom))',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div key={`title-${scene.id}`} className="card-rise">
          <div
            style={{
              fontSize: 12,
              fontWeight: 800,
              fontFamily: 'var(--font-mono)',
              color: scene.accent,
              letterSpacing: '0.12em',
              marginBottom: 4,
            }}
          >
            {scene.telemetry}
          </div>
          <h1
            style={{
              margin: 0,
              fontSize: scene.id === 3 ? 34 : 26,
              fontWeight: 900,
              letterSpacing: '0.06em',
              color: '#FFFDF5',
              textShadow: '0 4px 16px rgba(0, 0, 0, 0.85)',
              lineHeight: 1.12,
            }}
          >
            {scene.title}
          </h1>
        </div>

        {/* Crisp High-Contrast English Voice-Over Subtitle Plate */}
        <div
          key={`sub-${scene.id}`}
          className="card-rise"
          style={{
            padding: '12px 14px',
            borderRadius: 12,
            background: 'rgba(6, 20, 32, 0.88)',
            border: `2px solid ${scene.accent}`,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.55)',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: 15,
              fontWeight: 600,
              lineHeight: 1.48,
              color: '#F3FAFD',
              letterSpacing: '0.01em',
            }}
          >
            “{scene.subtitle}”
          </p>
        </div>

        {/* 4-Act Progress Segments & Next Action */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {SCENES.map((sc, i) => (
              <div
                key={sc.id}
                style={{
                  height: 6,
                  borderRadius: 4,
                  background: 'rgba(255, 255, 255, 0.22)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: i < sceneIdx ? '100%' : i === sceneIdx ? `${Math.round(progress * 100)}%` : '0%',
                    background: scene.accent,
                    transition: i === sceneIdx ? 'none' : 'width 200ms ease',
                  }}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            className="brass-btn"
            style={{ padding: '9px 16px', fontSize: 13 }}
            onClick={() => {
              foleyAudio.playSwitchClick();
              advanceScene();
            }}
          >
            {sceneIdx < SCENES.length - 1 ? 'NEXT' : 'BOARD BARGE'}
          </button>
        </div>
      </div>
    </div>
  );
};
