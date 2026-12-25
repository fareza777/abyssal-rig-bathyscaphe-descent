import React, { useEffect, useRef, useState } from 'react';

interface DualSplashScreenProps {
  onComplete: () => void;
}

/**
 * Mandatory F7 Developer Dual Sequential Splash Screen:
 * 1. First: Abyssal Rig: Bathyscaphe Descent custom visual splash.
 * 2. Second: Official F7 Developer brand splash (silent portrait video from F7 Brand assets, ZERO music/instruments).
 */
export const DualSplashScreen: React.FC<DualSplashScreenProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'game' | 'f7'>('game');
  const [progress, setProgress] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const f7StartRef = useRef<number>(0);
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onComplete();
  };

  const handleF7Skip = () => {
    if (performance.now() - f7StartRef.current < 450) return;
    finish();
  };

  useEffect(() => {
    if (phase === 'game') {
      const start = performance.now();
      const dur = 1750;
      let raf = 0;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / dur);
        setProgress(p);
        if (p < 1) {
          raf = requestAnimationFrame(tick);
        } else {
          f7StartRef.current = performance.now();
          setPhase('f7');
        }
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }

    // Phase 2: F7 Developer official splash safety timeout (4.4s max)
    f7StartRef.current = performance.now();
    const timer = window.setTimeout(() => finish(), 4400);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === 'game') {
    return (
      <div
        onClick={() => setPhase('f7')}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          background: '#083242',
          cursor: 'pointer',
        }}
      >
        <img
          src="./assets/art/game_splash_portrait.webp"
          alt="Abyssal Rig: Bathyscaphe Descent"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(180deg, rgba(6,38,54,0.52) 0%, rgba(6,38,54,0.08) 42%, rgba(4,20,30,0.78) 100%)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: 'calc(44px + var(--safe-top)) 22px calc(34px + var(--safe-bottom))',
          }}
        >
          <div style={{ textAlign: 'center', marginTop: 18 }}>
            <div className="brass-strip" style={{ marginBottom: 10 }}>
              DEEP-SEA EXTRACTION ROGUELITE
            </div>
            <h1
              style={{
                margin: 0,
                fontSize: 34,
                fontWeight: 900,
                letterSpacing: '0.07em',
                color: '#FFF9E8',
                textShadow: '0 4px 16px rgba(4, 22, 34, 0.85), 0 1px 0 #C69028',
                lineHeight: 1.05,
              }}
            >
              ABYSSAL RIG
            </h1>
            <div
              style={{
                marginTop: 6,
                fontSize: 13,
                fontWeight: 800,
                letterSpacing: '0.24em',
                color: '#FFE082',
                textShadow: '0 2px 10px rgba(4, 22, 34, 0.9)',
              }}
            >
              BATHYSCAPHE DESCENT
            </div>
          </div>

          <div style={{ width: '100%', maxWidth: 290 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12,
                fontWeight: 900,
                fontFamily: 'var(--font-mono)',
                color: '#EFFBFD',
                marginBottom: 6,
                letterSpacing: '0.07em',
              }}
            >
              <span>CALIBRATING PRESSURE HULL</span>
              <span>{Math.round(progress * 100)}%</span>
            </div>
            <div
              style={{
                height: 10,
                borderRadius: 6,
                background: 'rgba(5, 22, 32, 0.78)',
                border: '1.5px solid #C69028',
                overflow: 'hidden',
                padding: 1,
              }}
            >
              <div
                style={{
                  width: `${Math.round(progress * 100)}%`,
                  height: '100%',
                  borderRadius: 4,
                  background: 'linear-gradient(90deg, #16C6D4 0%, #F2B705 100%)',
                }}
              />
            </div>
            <div style={{ textAlign: 'center', marginTop: 12, fontSize: 12.5, fontWeight: 700, color: 'rgba(235,250,255,0.88)' }}>
              Tap anywhere to continue
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Phase 2: Official F7 Developer Brand Splash (Silent Video + Final Frame Fallback on #07060C)
  return (
    <div
      onClick={handleF7Skip}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: '#07060C',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        cursor: 'pointer',
      }}
    >
      {!videoFailed ? (
        <video
          autoPlay
          muted
          playsInline
          onEnded={finish}
          onError={() => setVideoFailed(true)}
          poster="./assets/brand/f7_splash_final_frame_portrait.png"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            background: '#07060C',
          }}
        >
          <source src="./assets/brand/f7_splash_portrait_silent.mp4" type="video/mp4" />
          <source src="./assets/brand/f7_splash_portrait_silent.webm" type="video/webm" />
        </video>
      ) : (
        <img
          src="./assets/brand/f7_splash_final_frame_portrait.png"
          alt="F7 Developer"
          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          bottom: 'calc(22px + var(--safe-bottom))',
          fontSize: 10,
          letterSpacing: '0.14em',
          color: 'rgba(255, 238, 194, 0.55)',
          textTransform: 'uppercase',
        }}
      >
        Tap to skip
      </div>
    </div>
  );
};
