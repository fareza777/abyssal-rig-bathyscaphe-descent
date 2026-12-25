import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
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

/**
 * GOOGLE PLAY FEATURE GRAPHIC BANNER (1024 x 500, All English)
 */
export const FeatureGraphic: React.FC = () => (
  <AbsoluteFill>
    <OceanBackdropFX topHex="#10A4BE" midHex="#074B66" botHex="#031320" rayColor="rgba(180,252,255,0.26)" />

    {/* Parallax sunken megastructure silhouette depth */}
    <Img
      src={staticFile('assets/sprites/mega_ship_bow.webp')}
      style={{ position: 'absolute', left: -30, bottom: -25, width: 430, opacity: 0.24 }}
    />
    <Img
      src={staticFile('assets/sprites/mega_bridge_truss.webp')}
      style={{ position: 'absolute', right: 160, top: 65, width: 390, opacity: 0.20 }}
    />

    {/* 3D Surface Research Barge rocking along top-right waterline */}
    <Img
      src={staticFile('assets/sprites/barge_vessel_day.webp')}
      style={{
        position: 'absolute',
        right: 34,
        top: 10,
        width: 255,
        filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.45))',
      }}
    />

    {/* Glowing Crystal Geodes & Boss Silhouette along right-bottom depth */}
    <Img
      src={staticFile('assets/sprites/boss_hadal_colossus_albedo.png')}
      style={{ position: 'absolute', right: 18, bottom: -22, width: 175, opacity: 0.72, filter: 'drop-shadow(0 0 24px #FF7A1C)' }}
    />
    <Img
      src={staticFile('assets/sprites/ore_quartz_albedo.png')}
      style={{ position: 'absolute', right: 328, bottom: 16, width: 120, filter: 'drop-shadow(0 0 22px #40F4FF)' }}
    />
    <Img
      src={staticFile('assets/sprites/ore_pyrite_albedo.png')}
      style={{ position: 'absolute', right: 190, bottom: 14, width: 108, filter: 'drop-shadow(0 0 22px #FFD042)' }}
    />

    {/* Giant 3D Golden Hero Bathyscaphe plunging with twin volumetric headlamp cones! */}
    <div
      style={{
        position: 'absolute',
        right: 175,
        top: 155,
        width: 240,
        height: 360,
        background: 'linear-gradient(180deg, rgba(255,244,160,0.52) 0%, rgba(100,240,255,0) 100%)',
        clipPath: 'polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)',
        transform: 'rotate(-16deg)',
        filter: 'blur(12px)',
      }}
    />
    <Img
      src={staticFile('assets/sprites/hero_sub_popout.png')}
      style={{
        position: 'absolute',
        right: 140,
        top: 88,
        width: 325,
        filter: 'drop-shadow(0 20px 32px rgba(0, 0, 0, 0.78)) drop-shadow(0 0 36px rgba(52, 240, 255, 0.38))',
      }}
    />

    {/* Left Flagship Typography Lockup */}
    <div
      style={{
        position: 'absolute',
        left: 44,
        top: 46,
        bottom: 40,
        width: 560,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        gap: 14,
      }}
    >
      <div>
        <HookBadge text="DEEP-SEA EXTRACTION ROGUELITE" fontSize={15} />
      </div>
      <div
        style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 94,
          lineHeight: 0.9,
          fontWeight: 900,
          letterSpacing: '0.03em',
          background: 'linear-gradient(180deg, #FFFDF2 0%, #FFE066 48%, #D48506 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: 'drop-shadow(0 6px 0 #041522) drop-shadow(0 14px 24px rgba(0,0,0,0.75))',
        }}
      >
        ABYSSAL RIG
      </div>
      <div
        style={{
          fontFamily: FONT_UI,
          fontSize: 27,
          fontWeight: 900,
          letterSpacing: '0.22em',
          color: '#7CF8FF',
          textShadow: '0 3px 12px rgba(0,0,0,0.85)',
        }}
      >
        BATHYSCAPHE DESCENT
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
        {['210+ MODULES', '5 COLOSSAL BOSSES', 'LOCKED 60 FPS'].map((pill) => (
          <div
            key={pill}
            style={{
              padding: '7px 14px',
              borderRadius: 10,
              background: 'rgba(5, 22, 34, 0.88)',
              border: '2px solid #D9A234',
              color: '#FFF6D8',
              fontFamily: FONT_MONO,
              fontSize: 13.5,
              fontWeight: 900,
            }}
          >
            {pill}
          </div>
        ))}
      </div>
    </div>
  </AbsoluteFill>
);

const ShotShell: React.FC<{
  topHex: string;
  midHex: string;
  botHex: string;
  rayColor?: string;
  kicker: string;
  kickerBg?: string;
  kickerColor?: string;
  headlines: string[];
  accentColor?: string;
  subline: string;
  children: React.ReactNode;
}> = ({
  topHex,
  midHex,
  botHex,
  rayColor,
  kicker,
  kickerBg,
  kickerColor,
  headlines,
  accentColor,
  subline,
  children,
}) => (
  <AbsoluteFill>
    <OceanBackdropFX topHex={topHex} midHex={midHex} botHex={botHex} rayColor={rayColor} />
    {/* Top Hook Typography Block */}
    <div
      style={{
        position: 'relative',
        zIndex: 20,
        padding: '72px 48px 0',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 18,
      }}
    >
      <HookBadge text={kicker} bg={kickerBg} color={kickerColor} fontSize={26} />
      <GoldHeadline lines={headlines} fontSize={94} accentColor={accentColor} />
      <div
        style={{
          fontFamily: FONT_UI,
          fontSize: 34,
          fontWeight: 800,
          color: '#E6FAFF',
          textAlign: 'center',
          letterSpacing: '0.03em',
          textShadow: '0 4px 16px rgba(0, 0, 0, 0.85)',
        }}
      >
        {subline}
      </div>
    </div>

    {/* Custom Art-Directed Hero Composition */}
    <div style={{ position: 'relative', flex: 1, zIndex: 10 }}>{children}</div>
  </AbsoluteFill>
);

/* 1. DIVE INTO THE ABYSS — Hero 3D Pop-Out + Live Sunlit Trench */
export const PlayShot01: React.FC = () => (
  <ShotShell
    topHex="#12B6CE"
    midHex="#085D78"
    botHex="#041A2A"
    kicker="DEEP-SEA EXTRACTION ROGUELITE"
    headlines={['DIVE INTO', 'THE ABYSS']}
    subline="MINE RARE GEODES · FIGHT · EXTRACT ALIVE"
  >
    {/* Expanding Sonar Ring behind phone */}
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: 380,
        width: 960,
        height: 960,
        transform: 'translate(-50%, -50%)',
        borderRadius: '50%',
        border: '6px solid rgba(68, 250, 245, 0.45)',
        boxShadow: '0 0 60px rgba(68, 250, 245, 0.25)',
      }}
    />
    <div style={{ position: 'absolute', left: '50%', top: 75, transform: 'translateX(-50%)' }}>
      <PhoneMockup screenSrc="assets/screens/dive_sunlit.png" width={615} rotateDeg={-3} glowColor="#34F4EC" />
    </div>
    {/* Giant 3D Golden Bathyscaphe Popping Out Lower-Right! */}
    <Img
      src={staticFile('assets/sprites/hero_sub_popout.png')}
      style={{
        position: 'absolute',
        right: -18,
        bottom: 58,
        width: 470,
        filter: 'drop-shadow(0 28px 36px rgba(0,0,0,0.85)) drop-shadow(0 0 42px rgba(56,244,255,0.45))',
      }}
    />
    {/* Popping 3D Geodes Lower-Left */}
    <Img
      src={staticFile('assets/sprites/ore_quartz_albedo.png')}
      style={{ position: 'absolute', left: 16, bottom: 130, width: 250, filter: 'drop-shadow(0 18px 26px rgba(0,0,0,0.8))' }}
    />
    <Img
      src={staticFile('assets/sprites/ore_pyrite_albedo.png')}
      style={{ position: 'absolute', left: 145, bottom: 42, width: 200, filter: 'drop-shadow(0 18px 26px rgba(0,0,0,0.8))' }}
    />
  </ShotShell>
);

/* 2. CRUSH COLOSSAL BOSSES — Gauntlet Arena + Tethered Hardpoint Pods + 1.5x CRIT! */
export const PlayShot02: React.FC = () => (
  <ShotShell
    topHex="#6E1D14"
    midHex="#241522"
    botHex="#060F1A"
    rayColor="rgba(255, 134, 52, 0.24)"
    kicker="SKILL-BASED MECHANIC COMBAT"
    kickerBg="linear-gradient(180deg, #FF9E44 0%, #DF3E1C 100%)"
    kickerColor="#FFFFFF"
    headlines={['CRUSH COLOSSAL', 'BOSS RIGS']}
    accentColor="#FFAE42"
    subline="DESTROY ARMORED PODS · EXPOSE 1.5× CRIT CORE"
  >
    <div style={{ position: 'absolute', left: '50%', top: 75, transform: 'translateX(-50%)' }}>
      <PhoneMockup screenSrc="assets/screens/gauntlet_pods.png" width={615} rotateDeg={3} glowColor="#FF6B2E" />
    </div>
    {/* Giant 3D Boss Rig + Hardpoint Pods Popping Out */}
    <Img
      src={staticFile('assets/sprites/boss_hadal_colossus_albedo.png')}
      style={{
        position: 'absolute',
        left: -26,
        bottom: 64,
        width: 410,
        filter: 'drop-shadow(0 26px 38px rgba(0,0,0,0.9)) drop-shadow(0 0 38px rgba(255,112,38,0.55))',
      }}
    />
    <Img
      src={staticFile('assets/sprites/boss_hardpoint_albedo.png')}
      style={{
        position: 'absolute',
        right: 36,
        top: 185,
        width: 215,
        filter: 'drop-shadow(0 16px 26px rgba(0,0,0,0.85)) drop-shadow(0 0 30px #5CF8FF)',
      }}
    />
    {/* Huge Explosive 1.5x CRIT Badge */}
    <div
      style={{
        position: 'absolute',
        right: 26,
        bottom: 180,
        padding: '18px 34px',
        borderRadius: 22,
        background: 'linear-gradient(180deg, #4CF8FF 0%, #098BA2 100%)',
        border: '4px solid #FFFFFF',
        color: '#031722',
        fontFamily: FONT_DISPLAY,
        fontSize: 54,
        fontWeight: 900,
        transform: 'rotate(-7deg)',
        boxShadow: '0 20px 44px rgba(0,0,0,0.8), 0 0 42px rgba(76,248,255,0.85)',
      }}
    >
      1.5× CRIT!
    </div>
  </ShotShell>
);

/* 3. 210+ MODULES & 7 SYNERGIES — Live 210-Icon Grid + Fanned 3D Module Cards */
export const PlayShot03: React.FC = () => (
  <ShotShell
    topHex="#0C688A"
    midHex="#082E4A"
    botHex="#04111E"
    rayColor="rgba(68, 240, 255, 0.24)"
    kicker="INFINITE ROGUELITE BUILDS"
    headlines={['210+ MODULES', '7 SYNERGIES']}
    accentColor="#6CF8FF"
    subline="OVERCLOCK TO MK-III · PIN STARTER LOADOUTS"
  >
    <div style={{ position: 'absolute', left: '50%', top: 70, transform: 'translateX(-50%)' }}>
      <PhoneMockup screenSrc="assets/screens/techlog_mods.png" width={600} rotateDeg={-2} glowColor="#34E8F5" />
    </div>
    {/* 3 Fanned 3D PBR Module Cards Popping Over the Bottom */}
    <div style={{ position: 'absolute', left: 32, bottom: 72, zIndex: 25 }}>
      <AtlasModuleCard atlasFile="atlas_drills.webp" cols={6} rows={6} idx={4} title="Sonic Core Bore" tag="HEAVY-DRILL MK-III" accent="#FF9A3C" rotateDeg={-9} />
    </div>
    <div style={{ position: 'absolute', left: '50%', bottom: 48, transform: 'translateX(-50%)', zIndex: 30 }}>
      <AtlasModuleCard atlasFile="atlas_weapons.webp" cols={7} rows={6} idx={12} title="Voltaic Harpoon" tag="VOLTAIC-ARC ★3" accent="#5CF8FF" size={126} />
    </div>
    <div style={{ position: 'absolute', right: 32, bottom: 72, zIndex: 25 }}>
      <AtlasModuleCard atlasFile="atlas_relics.webp" cols={6} rows={6} idx={7} title="Abyssal Magnet" tag="SALVAGE +65%" accent="#FFE066" rotateDeg={9} />
    </div>
  </ShotShell>
);

/* 4. MASTER CRUSH & CARGO — Hydro-Shield Bubble + Analog Brass Gauges + Salvage Buoy */
export const PlayShot04: React.FC = () => (
  <ShotShell
    topHex="#0C8288"
    midHex="#063F52"
    botHex="#041522"
    kicker="REAL HYDROSTATIC PHYSICS"
    headlines={['MASTER CRUSH', '& CARGO MASS']}
    accentColor="#58F8C6"
    subline="HYDRO-SHIELD PURGE · +35% CRUSH OVERCLOCK"
  >
    <div style={{ position: 'absolute', left: '50%', top: 75, transform: 'translateX(-50%)' }}>
      <PhoneMockup screenSrc="assets/screens/dive_shield.png" width={615} rotateDeg={2} glowColor="#58F6FF" />
    </div>
    {/* Popping Brass Analog Gauge & Glowing Tactical Callouts */}
    <div
      style={{
        position: 'absolute',
        left: 24,
        top: 175,
        width: 240,
        height: 240,
        borderRadius: '50%',
        background: 'radial-gradient(circle, #FFFFFF 0%, #D9EFF6 66%, #0B2536 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 22px 46px rgba(0,0,0,0.8), 0 0 34px rgba(56,244,255,0.45)',
      }}
    >
      <Img src={staticFile('assets/sprites/ui_dial_bezel.png')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <div style={{ fontFamily: FONT_MONO, fontSize: 42, fontWeight: 900, color: '#08202E' }}>2500m</div>
      <div style={{ fontFamily: FONT_UI, fontSize: 18, fontWeight: 900, color: '#C82A14' }}>CRUSH ZONE</div>
    </div>
    <div
      style={{
        position: 'absolute',
        right: 22,
        bottom: 240,
        padding: '16px 26px',
        borderRadius: 20,
        background: 'rgba(6, 36, 52, 0.96)',
        border: '4px solid #5CF8FF',
        color: '#84FCFF',
        fontFamily: FONT_DISPLAY,
        fontSize: 38,
        transform: 'rotate(-4deg)',
        boxShadow: '0 18px 36px rgba(0,0,0,0.8)',
      }}
    >
      HYDRO-SHIELD
    </div>
    <div
      style={{
        position: 'absolute',
        left: 30,
        bottom: 110,
        padding: '16px 26px',
        borderRadius: 20,
        background: 'linear-gradient(180deg, #FFE678 0%, #D98E04 100%)',
        border: '4px solid #FFFFFF',
        color: '#171100',
        fontFamily: FONT_DISPLAY,
        fontSize: 36,
        transform: 'rotate(4deg)',
        boxShadow: '0 18px 36px rgba(0,0,0,0.8)',
      }}
    >
      +35% OVERCLOCK
    </div>
  </ShotShell>
);

/* 5. 5 CUSTOM BATHYSCAPHES — Live Drydock + Coast Guard Orange Fleet Showcase */
export const PlayShot05: React.FC = () => (
  <ShotShell
    topHex="#D96B16"
    midHex="#1B445A"
    botHex="#061724"
    rayColor="rgba(255, 210, 120, 0.25)"
    kicker="DRYDOCK FLEET ENGINEERING"
    headlines={['5 CUSTOM', 'BATHYSCAPHES']}
    accentColor="#FFE066"
    subline="FORGE ★★★★★ MASTERY · EARN INDUSTRIAL LIVERIES"
  >
    <div style={{ position: 'absolute', left: '50%', top: 75, transform: 'translateX(-50%)' }}>
      <PhoneMockup screenSrc="assets/screens/drydock_livery.png" width={605} rotateDeg={-3} glowColor="#FF9E3C" />
    </div>
    {/* 3 Distinct 3D Hulls Popping Out Around the Phone! */}
    <Img
      src={staticFile('assets/sprites/hull_borer_albedo.png')}
      style={{
        position: 'absolute',
        right: -12,
        top: 190,
        width: 310,
        filter: 'hue-rotate(-24deg) saturate(1.22) drop-shadow(0 24px 32px rgba(0,0,0,0.85))',
      }}
    />
    <Img
      src={staticFile('assets/sprites/hull_titan_albedo.png')}
      style={{
        position: 'absolute',
        left: -18,
        bottom: 95,
        width: 320,
        filter: 'drop-shadow(0 24px 32px rgba(0,0,0,0.85))',
      }}
    />
    <Img
      src={staticFile('assets/sprites/hull_harvester_albedo.png')}
      style={{
        position: 'absolute',
        right: 16,
        bottom: 60,
        width: 280,
        filter: 'hue-rotate(152deg) saturate(0.75) drop-shadow(0 24px 32px rgba(0,0,0,0.85))',
      }}
    />
  </ShotShell>
);

/* 6. 5 DEADLY OCEAN STRATA — Interactive Depth Cross-Section Map + Megastructures & Geodes */
export const PlayShot06: React.FC = () => (
  <ShotShell
    topHex="#1298AE"
    midHex="#0E3446"
    botHex="#1E0C08"
    rayColor="rgba(255, 134, 48, 0.20)"
    kicker="PROCEDURAL TRENCH WORLDS"
    headlines={['5 DEADLY', 'OCEAN STRATA']}
    accentColor="#FF9C3C"
    subline="0M SUNLIT REEF → 2500M+ HADAL TRENCH"
  >
    <Img
      src={staticFile('assets/sprites/mega_ship_bow.webp')}
      style={{ position: 'absolute', left: -30, top: 200, width: 420, opacity: 0.32 }}
    />
    <Img
      src={staticFile('assets/sprites/mega_fault_arch.webp')}
      style={{ position: 'absolute', right: -30, bottom: 260, width: 420, opacity: 0.32 }}
    />
    <div style={{ position: 'absolute', left: '50%', top: 75, transform: 'translateX(-50%)' }}>
      <PhoneMockup screenSrc="assets/screens/techlog_depth.png" width={605} rotateDeg={2.5} glowColor="#FF8830" />
    </div>
    {/* 4 Rare 3D Crystal Geodes Popping Across Lower Arc */}
    {[
      { file: 'ore_cobalt_albedo.png', left: 26, bottom: 135, w: 205 },
      { file: 'ore_cinnabar_albedo.png', left: 215, bottom: 52, w: 205 },
      { file: 'ore_osmium_albedo.png', right: 215, bottom: 52, w: 205 },
      { file: 'prop_cracked_wall_albedo.png', right: 16, bottom: 135, w: 225 },
    ].map((o, i) => (
      <Img
        key={i}
        src={staticFile(`assets/sprites/${o.file}`)}
        style={{
          position: 'absolute',
          left: o.left,
          right: o.right,
          bottom: o.bottom,
          width: o.w,
          filter: 'drop-shadow(0 18px 28px rgba(0,0,0,0.88))',
        }}
      />
    ))}
  </ShotShell>
);

/* 7. COMMAND YOUR RESEARCH BARGE — Live Bridge + 3D Research Vessel + 5-Act VO Campaign */
export const PlayShot07: React.FC = () => (
  <ShotShell
    topHex="#22BFD4"
    midHex="#0B6D88"
    botHex="#062234"
    kicker="5-ACT VO CAMPAIGN & WORK ORDERS"
    headlines={['COMMAND YOUR', 'RESEARCH BARGE']}
    accentColor="#FFE478"
    subline="ENGLISH VO BRIEFINGS · DAILY ORDERS · OFFLINE WINCH"
  >
    <div style={{ position: 'absolute', left: 55, top: 82 }}>
      <PhoneMockup screenSrc="assets/screens/bridge_light.png" width={540} rotateDeg={-4} glowColor="#40F4FF" />
    </div>
    <div style={{ position: 'absolute', right: 44, top: 245, zIndex: 18 }}>
      <PhoneMockup screenSrc="assets/screens/campaign_acts.png" width={455} rotateDeg={5} glowColor="#FFE066" />
    </div>
    {/* Real 3D Blender Surface Research Barge Floating Heroically Across Lower-Left! */}
    <Img
      src={staticFile('assets/sprites/barge_vessel_day.webp')}
      style={{
        position: 'absolute',
        left: 16,
        bottom: 62,
        width: 585,
        zIndex: 30,
        filter: 'drop-shadow(0 24px 36px rgba(0,0,0,0.88))',
      }}
    />
  </ShotShell>
);

/* 8. LOCKED 60 FPS · LIGHT & DARK MODE — Dual Theme Showcase + Sharp New App Icon + F7 Brand */
export const PlayShot08: React.FC = () => (
  <ShotShell
    topHex="#0C3850"
    midHex="#072032"
    botHex="#040D16"
    kicker="ENGINEERED BY F7 DEVELOPER"
    headlines={['60 FPS · LIGHT', '& DARK MODE']}
    accentColor="#FFE066"
    subline="ZERO PAYWALLS · ZERO GACHA · PURE UNDERWATER FOLEY"
  >
    {/* Side-by-side Dual Light Mode & Dark Mode Night Bridge Phones! */}
    <div style={{ position: 'absolute', left: 42, top: 96 }}>
      <PhoneMockup screenSrc="assets/screens/bridge_light.png" width={495} rotateDeg={-5} glowColor="#46F0FF" />
    </div>
    <div style={{ position: 'absolute', right: 42, top: 158, zIndex: 18 }}>
      <PhoneMockup screenSrc="assets/screens/bridge_dark.png" width={495} rotateDeg={5} glowColor="#F5BB0A" />
    </div>

    {/* Sharp New 3D App Icon + F7 Seal Footer */}
    <div
      style={{
        position: 'absolute',
        left: '50%',
        bottom: 64,
        transform: 'translateX(-50%)',
        zIndex: 30,
        display: 'flex',
        alignItems: 'center',
        gap: 24,
        padding: '18px 34px',
        borderRadius: 30,
        background: 'rgba(6, 20, 32, 0.94)',
        border: '4px solid #D9A234',
        boxShadow: '0 24px 54px rgba(0,0,0,0.88)',
      }}
    >
      <Img
        src={staticFile('assets/sprites/app_icon.png')}
        style={{ width: 132, height: 132, borderRadius: 30, border: '3px solid #FFE478' }}
      />
      <div>
        <div style={{ fontFamily: FONT_DISPLAY, fontSize: 44, color: '#FFFDF5', letterSpacing: '0.04em', lineHeight: 1 }}>
          ABYSSAL RIG
        </div>
        <div style={{ fontFamily: FONT_UI, fontSize: 22, fontWeight: 900, color: '#5CF8FF', marginTop: 4 }}>
          FREE ON GOOGLE PLAY
        </div>
      </div>
    </div>
  </ShotShell>
);
