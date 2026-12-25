import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {
  AtlasModuleCard,
  FONT_DISPLAY,
  FONT_MONO,
  FONT_UI,
  GoldHeadline,
  HookBadge,
  OceanBackdropFX,
  PhoneMockup,
} from './shared';

interface TrailerProps {
  orientation: 'portrait' | 'landscape';
}

/* ============================================================================
   SCENE 1 (0..96f | 0.0s–3.2s): EXPLOSIVE HOOK — "HOW DEEP WILL YOU RISK?"
   ============================================================================ */
const Scene1Hook: React.FC<{ isLand: boolean }> = ({ isLand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const subPop = spring({ frame, fps, config: { damping: 11, stiffness: 120 } });
  const textPop = spring({ frame: Math.max(0, frame - 8), fps, config: { damping: 12, stiffness: 145 } });
  const ringR = interpolate(frame, [4, 52], [80, isLand ? 1280 : 1080], { extrapolateRight: 'clamp' });
  const ringOp = interpolate(frame, [4, 24, 52], [0, 0.9, 0], { extrapolateRight: 'clamp' });
  const sweepDeg = Math.sin(frame * 0.14) * 14;
  const subBob = Math.sin(frame * 0.12) * 14;

  return (
    <AbsoluteFill>
      <OceanBackdropFX topHex="#16C4DC" midHex="#075B78" botHex="#031624" phase={frame * 0.08} />
      {/* Expanding Cyan Sonar Shockwave */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? '66%' : '50%',
          top: isLand ? '52%' : '56%',
          width: ringR,
          height: ringR,
          transform: 'translate(-50%, -50%)',
          borderRadius: '50%',
          border: '7px solid #58F8FF',
          boxShadow: '0 0 44px rgba(88, 248, 255, 0.7)',
          opacity: ringOp,
        }}
      />

      {/* Giant 3D Golden Hero Bathyscaphe Plunging In with Sweeping Headlamp Beam */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? '66%' : '50%',
          top: isLand ? '52%' : '57%',
          transform: `translate(-50%, -50%) translateY(${(1 - subPop) * -280 + subBob}px) scale(${0.55 + subPop * 0.45})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '38%',
            width: 440,
            height: 620,
            transform: `translateX(-50%) rotate(${sweepDeg}deg)`,
            transformOrigin: 'top center',
            background: 'linear-gradient(180deg, rgba(255,244,155,0.52) 0%, rgba(88,244,255,0) 100%)',
            clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
            filter: 'blur(18px)',
          }}
        />
        <Img
          src={staticFile('assets/sprites/hero_sub_popout.png')}
          style={{
            width: isLand ? 540 : 620,
            filter: 'drop-shadow(0 30px 44px rgba(0,0,0,0.85)) drop-shadow(0 0 46px rgba(56,244,255,0.45))',
          }}
        />
      </div>

      {/* Kinetic Slam Headline */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? 88 : 48,
          right: isLand ? undefined : 48,
          top: isLand ? '50%' : 120,
          width: isLand ? 780 : undefined,
          transform: isLand
            ? `translateY(-50%) scale(${0.75 + textPop * 0.25})`
            : `scale(${0.75 + textPop * 0.25})`,
          opacity: textPop,
          display: 'flex',
          flexDirection: 'column',
          alignItems: isLand ? 'flex-start' : 'center',
          gap: 20,
        }}
      >
        <HookBadge text="DEEP-SEA MINING ROGUELITE" fontSize={isLand ? 24 : 26} />
        <GoldHeadline
          lines={['HOW DEEP', 'WILL YOU RISK?']}
          fontSize={isLand ? 106 : 104}
          align={isLand ? 'left' : 'center'}
        />
        <div
          style={{
            fontFamily: FONT_MONO,
            fontSize: isLand ? 28 : 30,
            fontWeight: 900,
            color: '#7CF8FF',
            letterSpacing: '0.12em',
            textShadow: '0 4px 16px rgba(0,0,0,0.9)',
          }}
        >
          DIVE · MINE · FIGHT · EXTRACT
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
   SCENE 2 (96..228f | 3.2s–7.6s): 5 STRATA & REAL HYDROSTATIC PHYSICS
   ============================================================================ */
const Scene2Descent: React.FC<{ isLand: boolean }> = ({ isLand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 115 } });
  const depthNum = Math.round(interpolate(frame, [0, 125], [24, 2540], { extrapolateRight: 'clamp' }));
  const swapShield = frame > 66;

  return (
    <AbsoluteFill>
      <OceanBackdropFX topHex="#0E88A2" midHex="#073F58" botHex="#03121E" phase={frame * 0.1} />

      {/* Scrolling Parallax Megastructure Depth */}
      <Img
        src={staticFile('assets/sprites/mega_ship_bow.webp')}
        style={{
          position: 'absolute',
          left: -40,
          top: interpolate(frame, [0, 132], [120, -140]),
          width: isLand ? 760 : 540,
          opacity: 0.26,
        }}
      />

      {/* Live Angled Gameplay Phone (transitions from Sunlit Reef -> Hydro-Shield Descent!) */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? '68%' : '50%',
          top: isLand ? '50%' : '58%',
          transform: `translate(-50%, -50%) translateY(${(1 - enter) * 260}px)`,
        }}
      >
        <PhoneMockup
          screenSrc={swapShield ? 'assets/screens/dive_shield.png' : 'assets/screens/dive_sunlit.png'}
          width={isLand ? 420 : 575}
          rotateDeg={isLand ? -4 + Math.sin(frame * 0.05) * 2 : -2.5}
          glowColor={swapShield ? '#5CF8FF' : '#28E8F4'}
        />
      </div>

      {/* Orbiting 3D Crystal Geodes */}
      <Img
        src={staticFile('assets/sprites/ore_quartz_albedo.png')}
        style={{
          position: 'absolute',
          left: isLand ? 920 : 40,
          bottom: isLand ? 95 : 190,
          width: isLand ? 200 : 230,
          transform: `translateY(${Math.sin(frame * 0.12) * 16}px) rotate(${frame * 0.6}deg)`,
          filter: 'drop-shadow(0 18px 28px rgba(0,0,0,0.8))',
        }}
      />
      <Img
        src={staticFile('assets/sprites/ore_osmium_albedo.png')}
        style={{
          position: 'absolute',
          right: isLand ? 68 : 36,
          top: isLand ? 120 : 610,
          width: isLand ? 185 : 210,
          transform: `translateY(${Math.cos(frame * 0.14) * 14}px) rotate(${-frame * 0.5}deg)`,
          filter: 'drop-shadow(0 18px 28px rgba(0,0,0,0.8))',
        }}
      />

      {/* Typography + Live Racing Depth Telemetry Counter */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? 82 : 48,
          right: isLand ? undefined : 48,
          top: isLand ? '50%' : 86,
          width: isLand ? 780 : undefined,
          transform: isLand ? 'translateY(-50%)' : undefined,
          display: 'flex',
          flexDirection: 'column',
          alignItems: isLand ? 'flex-start' : 'center',
          gap: 18,
        }}
      >
        <HookBadge text="REAL BUOYANCY & PRESSURE" fontSize={isLand ? 22 : 24} />
        <GoldHeadline
          lines={['5 UNCHARTED', 'OCEAN STRATA']}
          fontSize={isLand ? 92 : 90}
          align={isLand ? 'left' : 'center'}
          accentColor="#5CF8FF"
        />
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 20,
            padding: '14px 28px',
            borderRadius: 18,
            background: 'rgba(4, 22, 34, 0.92)',
            border: '3px solid #D9A234',
            boxShadow: '0 14px 34px rgba(0,0,0,0.65)',
          }}
        >
          <span style={{ fontFamily: FONT_MONO, fontSize: isLand ? 46 : 48, fontWeight: 900, color: '#5CF8FF' }}>
            {depthNum.toLocaleString()}m
          </span>
          <span style={{ fontFamily: FONT_UI, fontSize: isLand ? 22 : 24, fontWeight: 900, color: '#FFE478' }}>
            {depthNum < 300 ? 'SUNLIT REEF' : depthNum < 800 ? 'TWILIGHT BASALT' : depthNum < 1500 ? 'FREIGHTER WRECKS' : depthNum < 2400 ? 'THERMAL CHASM' : 'HADAL ABYSS'}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
   SCENE 3 (228..390f | 7.6s–13.0s): SKILL COMBAT & ARMORED BOSS HARDPOINTS
   ============================================================================ */
const Scene3BossCombat: React.FC<{ isLand: boolean }> = ({ isLand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 12, stiffness: 135 } });
  const critPop = spring({ frame: Math.max(0, frame - 42), fps, config: { damping: 9, stiffness: 170 } });
  const shakeX = frame > 40 && frame < 58 ? Math.sin(frame * 2.8) * 12 : 0;
  const shakeY = frame > 40 && frame < 58 ? Math.cos(frame * 3.1) * 9 : 0;

  return (
    <AbsoluteFill style={{ transform: `translate(${shakeX}px, ${shakeY}px)` }}>
      <OceanBackdropFX
        topHex="#6A1B12"
        midHex="#241320"
        botHex="#060E18"
        rayColor="rgba(255, 134, 48, 0.28)"
        phase={frame * 0.14}
      />

      {/* Live Gauntlet Boss Arena Phone */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? '68%' : '50%',
          top: isLand ? '50%' : '58%',
          transform: `translate(-50%, -50%) scale(${0.82 + enter * 0.18})`,
        }}
      >
        <PhoneMockup screenSrc="assets/screens/gauntlet_pods.png" width={isLand ? 425 : 585} rotateDeg={isLand ? 4 : 2.5} glowColor="#FF6B2E" />
      </div>

      {/* Colossal 3D Boss + Orbiting Hardpoint Pod Popping Out */}
      <Img
        src={staticFile('assets/sprites/boss_hadal_colossus_albedo.png')}
        style={{
          position: 'absolute',
          left: isLand ? 860 : -18,
          bottom: isLand ? 68 : 115,
          width: isLand ? 320 : 370,
          transform: `translateY(${Math.sin(frame * 0.14) * 14}px)`,
          filter: 'drop-shadow(0 26px 38px rgba(0,0,0,0.9)) drop-shadow(0 0 38px rgba(255,112,38,0.65))',
        }}
      />
      <Img
        src={staticFile('assets/sprites/boss_hardpoint_albedo.png')}
        style={{
          position: 'absolute',
          right: isLand ? 54 : 32,
          top: isLand ? 96 : 560,
          width: isLand ? 175 : 210,
          transform: `rotate(${frame * 2.5}deg) scale(${frame > 42 ? 1.12 : 1})`,
          filter: 'drop-shadow(0 16px 26px rgba(0,0,0,0.85)) drop-shadow(0 0 34px #5CF8FF)',
        }}
      />

      {/* Explosive 1.5x CRIT Popout */}
      <div
        style={{
          position: 'absolute',
          right: isLand ? 78 : 42,
          bottom: isLand ? 115 : 240,
          padding: '18px 34px',
          borderRadius: 24,
          background: 'linear-gradient(180deg, #5CF8FF 0%, #098BA2 100%)',
          border: '4px solid #FFFFFF',
          color: '#031722',
          fontFamily: FONT_DISPLAY,
          fontSize: isLand ? 52 : 56,
          fontWeight: 900,
          transform: `rotate(-7deg) scale(${critPop})`,
          boxShadow: '0 22px 46px rgba(0,0,0,0.82), 0 0 46px rgba(92,248,255,0.85)',
        }}
      >
        1.5× CRIT!
      </div>

      {/* Left / Top Combat Hook Copy */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? 82 : 48,
          right: isLand ? undefined : 48,
          top: isLand ? '50%' : 86,
          width: isLand ? 760 : undefined,
          transform: isLand ? 'translateY(-50%)' : undefined,
          display: 'flex',
          flexDirection: 'column',
          alignItems: isLand ? 'flex-start' : 'center',
          gap: 18,
        }}
      >
        <HookBadge
          text="DEEP-CORE BOSS GAUNTLET"
          bg="linear-gradient(180deg, #FF9E44 0%, #DF3E1C 100%)"
          color="#FFFFFF"
          fontSize={isLand ? 22 : 24}
        />
        <GoldHeadline
          lines={['CRUSH ARMORED', 'BOSS RIGS']}
          fontSize={isLand ? 92 : 90}
          align={isLand ? 'left' : 'center'}
          accentColor="#FFAE42"
        />
        <div
          style={{
            fontFamily: FONT_UI,
            fontSize: isLand ? 28 : 30,
            fontWeight: 900,
            color: '#FFE6C4',
            textShadow: '0 4px 16px rgba(0,0,0,0.9)',
          }}
        >
          BREAK HARDPOINTS · DEFLECT WITH HYDRO-SHIELD
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
   SCENE 4 (390..534f | 13.0s–17.8s): 210+ MODULES & 7 DEEP SYNERGIES
   ============================================================================ */
const Scene4Modules: React.FC<{ isLand: boolean }> = ({ isLand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const c1 = spring({ frame: Math.max(0, frame - 6), fps, config: { damping: 12, stiffness: 130 } });
  const c2 = spring({ frame: Math.max(0, frame - 16), fps, config: { damping: 12, stiffness: 130 } });
  const c3 = spring({ frame: Math.max(0, frame - 26), fps, config: { damping: 12, stiffness: 130 } });

  return (
    <AbsoluteFill>
      <OceanBackdropFX topHex="#0C688A" midHex="#072D4A" botHex="#03101D" rayColor="rgba(68, 240, 255, 0.25)" phase={frame * 0.11} />

      {/* Live 210-Icon Tech Log Phone */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? '24%' : '50%',
          top: isLand ? '52%' : '54%',
          transform: 'translate(-50%, -50%)',
        }}
      >
        <PhoneMockup screenSrc="assets/screens/techlog_mods.png" width={isLand ? 405 : 540} rotateDeg={isLand ? -4 : -2} glowColor="#40F4FF" />
      </div>

      {/* Headline */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? '47%' : 48,
          right: isLand ? 68 : 48,
          top: isLand ? 110 : 82,
          display: 'flex',
          flexDirection: 'column',
          alignItems: isLand ? 'flex-start' : 'center',
          gap: 16,
        }}
      >
        <HookBadge text="OVERCLOCK TO MK-III" fontSize={isLand ? 22 : 24} />
        <GoldHeadline
          lines={['210+ MODULES', '7 SYNERGIES']}
          fontSize={isLand ? 90 : 88}
          align={isLand ? 'left' : 'center'}
          accentColor="#6CF8FF"
        />
      </div>

      {/* 3 Spring-Animated 3D Module Blueprint Cards */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? '47%' : 0,
          right: isLand ? 68 : 0,
          bottom: isLand ? 105 : 95,
          display: 'flex',
          justifyContent: isLand ? 'flex-start' : 'center',
          alignItems: 'flex-end',
          gap: isLand ? 26 : 18,
        }}
      >
        <div style={{ transform: `translateY(${(1 - c1) * 180}px)`, opacity: c1 }}>
          <AtlasModuleCard atlasFile="atlas_drills.webp" cols={6} rows={6} idx={4} title="Sonic Bore" tag="DRILL MK-III" accent="#FF9A3C" size={isLand ? 120 : 110} rotateDeg={-6} />
        </div>
        <div style={{ transform: `translateY(${(1 - c2) * 180}px)`, opacity: c2 }}>
          <AtlasModuleCard atlasFile="atlas_weapons.webp" cols={7} rows={6} idx={12} title="Voltaic Arc" tag="CHAIN ★3" accent="#5CF8FF" size={isLand ? 132 : 124} />
        </div>
        <div style={{ transform: `translateY(${(1 - c3) * 180}px)`, opacity: c3 }}>
          <AtlasModuleCard atlasFile="atlas_relics.webp" cols={6} rows={6} idx={7} title="Core Magnet" tag="SALVAGE +65%" accent="#FFE066" size={isLand ? 120 : 110} rotateDeg={6} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
   SCENE 5 (534..666f | 17.8s–22.2s): 3D BARGE & 5 CUSTOM BATHYSCAPHES
   ============================================================================ */
const Scene5BargeFleet: React.FC<{ isLand: boolean }> = ({ isLand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const bargeBob = Math.sin(frame * 0.14) * 10;

  return (
    <AbsoluteFill>
      <OceanBackdropFX topHex="#22C6DC" midHex="#0A6E88" botHex="#052032" phase={frame * 0.08} />

      {/* Dual Light Mode Bridge + Drydock Livery Showcase */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? '56%' : '33%',
          top: isLand ? '52%' : '56%',
          transform: `translate(-50%, -50%) translateY(${(1 - enter) * 200}px)`,
        }}
      >
        <PhoneMockup screenSrc="assets/screens/bridge_light.png" width={isLand ? 370 : 465} rotateDeg={-5} glowColor="#46F0FF" />
      </div>
      <div
        style={{
          position: 'absolute',
          left: isLand ? '78%' : '68%',
          top: isLand ? '56%' : '60%',
          transform: `translate(-50%, -50%) translateY(${(1 - enter) * 240}px)`,
        }}
      >
        <PhoneMockup screenSrc="assets/screens/drydock_livery.png" width={isLand ? 370 : 465} rotateDeg={5} glowColor="#FF9E3C" />
      </div>

      {/* Real 3D Research Barge Rocking Smoothly */}
      <Img
        src={staticFile('assets/sprites/barge_vessel_day.webp')}
        style={{
          position: 'absolute',
          left: isLand ? 68 : '50%',
          bottom: isLand ? 68 : 74,
          width: isLand ? 620 : 620,
          transform: isLand
            ? `translateY(${bargeBob}px) rotate(${Math.sin(frame * 0.1) * 1.6}deg)`
            : `translateX(-50%) translateY(${bargeBob}px) rotate(${Math.sin(frame * 0.1) * 1.6}deg)`,
          filter: 'drop-shadow(0 24px 36px rgba(0,0,0,0.82))',
          zIndex: 25,
        }}
      />

      {/* Headline */}
      <div
        style={{
          position: 'absolute',
          left: isLand ? 82 : 48,
          right: isLand ? undefined : 48,
          top: isLand ? 120 : 82,
          width: isLand ? 740 : undefined,
          display: 'flex',
          flexDirection: 'column',
          alignItems: isLand ? 'flex-start' : 'center',
          gap: 16,
        }}
      >
        <HookBadge text="5-ACT VO CAMPAIGN · LIVERIES" fontSize={isLand ? 22 : 24} />
        <GoldHeadline
          lines={['UPGRADE 5 HULLS', 'ON YOUR BARGE']}
          fontSize={isLand ? 88 : 84}
          align={isLand ? 'left' : 'center'}
          accentColor="#FFE478"
        />
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
   SCENE 6 (666..840f | 22.2s–28.0s): PLAY STORE CTA + F7 DEVELOPER END CARD
   ============================================================================ */
const Scene6Finale: React.FC<{ isLand: boolean }> = ({ isLand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const iconPop = spring({ frame, fps, config: { damping: 11, stiffness: 140 } });
  const ctaPop = spring({ frame: Math.max(0, frame - 16), fps, config: { damping: 13, stiffness: 120 } });
  const f7Phase = interpolate(frame, [122, 136], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill>
      <OceanBackdropFX topHex="#109AB6" midHex="#073D56" botHex="#03111C" phase={frame * 0.09} />

      {/* Main Play Store Call-To-Action Card */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: isLand ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: isLand ? 72 : 34,
          padding: 64,
          opacity: 1 - f7Phase,
        }}
      >
        <Img
          src={staticFile('assets/sprites/app_icon.png')}
          style={{
            width: isLand ? 380 : 410,
            height: isLand ? 380 : 410,
            borderRadius: 84,
            border: '8px solid #FFE478',
            boxShadow: '0 32px 72px rgba(0,0,0,0.82), 0 0 80px rgba(56,244,255,0.55)',
            transform: `scale(${iconPop})`,
          }}
        />
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: isLand ? 'flex-start' : 'center',
            gap: 18,
            transform: `translateY(${(1 - ctaPop) * 50}px)`,
            opacity: ctaPop,
          }}
        >
          <GoldHeadline
            lines={['ABYSSAL RIG']}
            fontSize={isLand ? 124 : 118}
            align={isLand ? 'left' : 'center'}
          />
          <div
            style={{
              fontFamily: FONT_UI,
              fontSize: isLand ? 34 : 34,
              fontWeight: 900,
              letterSpacing: '0.22em',
              color: '#7CF8FF',
              textShadow: '0 4px 16px rgba(0,0,0,0.9)',
            }}
          >
            BATHYSCAPHE DESCENT
          </div>
          <div style={{ marginTop: 14 }}>
            <HookBadge text="FREE ON GOOGLE PLAY · 60 FPS" fontSize={isLand ? 30 : 30} />
          </div>
          <div
            style={{
              fontFamily: FONT_MONO,
              fontSize: 22,
              fontWeight: 800,
              color: '#E6FAFF',
              marginTop: 6,
            }}
          >
            LIGHT &amp; DARK MODE · ZERO PAYWALLS · OFFLINE READY
          </div>
        </div>
      </div>

      {/* Official F7 Developer Brand End Slate (last ~1.8s) */}
      {f7Phase > 0.01 && (
        <AbsoluteFill
          style={{
            background: '#07060C',
            opacity: f7Phase,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 28,
          }}
        >
          <Img
            src={staticFile('assets/brand/f7_mark.svg')}
            style={{ width: isLand ? 290 : 320, filter: 'drop-shadow(0 0 42px rgba(245, 187, 10, 0.45))' }}
          />
          <div
            style={{
              fontFamily: FONT_UI,
              fontSize: isLand ? 36 : 40,
              fontWeight: 900,
              letterSpacing: '0.28em',
              color: '#F5E6B8',
            }}
          >
            F7 DEVELOPER
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

export const TrailerVideo: React.FC<TrailerProps> = ({ orientation }) => {
  const isLand = orientation === 'landscape';
  return (
    <AbsoluteFill style={{ background: '#03111C' }}>
      {/* Studio Mastered English VO + 100% Non-Musical Underwater Foley Soundscape */}
      <Audio src={staticFile('audio/trailer_master_audio.mp3')} />

      <Sequence from={0} durationInFrames={96}>
        <Scene1Hook isLand={isLand} />
      </Sequence>
      <Sequence from={96} durationInFrames={132}>
        <Scene2Descent isLand={isLand} />
      </Sequence>
      <Sequence from={228} durationInFrames={162}>
        <Scene3BossCombat isLand={isLand} />
      </Sequence>
      <Sequence from={390} durationInFrames={144}>
        <Scene4Modules isLand={isLand} />
      </Sequence>
      <Sequence from={534} durationInFrames={132}>
        <Scene5BargeFleet isLand={isLand} />
      </Sequence>
      <Sequence from={666} durationInFrames={174}>
        <Scene6Finale isLand={isLand} />
      </Sequence>
    </AbsoluteFill>
  );
};
