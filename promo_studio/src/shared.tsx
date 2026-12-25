import React from 'react';
import { Img, staticFile } from 'remotion';

export const FONT_DISPLAY = "'Impact', 'Arial Black', 'Segoe UI Black', system-ui, sans-serif";
export const FONT_UI = "'Segoe UI', system-ui, -apple-system, Roboto, sans-serif";
export const FONT_MONO = "'Cascadia Mono', 'Consolas', monospace";

export const GoldHeadline: React.FC<{
  lines: string[];
  fontSize?: number;
  align?: 'center' | 'left';
  accentColor?: string;
}> = ({ lines, fontSize = 92, align = 'center', accentColor = '#FFE478' }) => (
  <div style={{ textAlign: align, lineHeight: 0.96, letterSpacing: '0.02em' }}>
    {lines.map((line, i) => (
      <div
        key={i}
        style={{
          fontFamily: FONT_DISPLAY,
          fontSize,
          fontWeight: 900,
          textTransform: 'uppercase',
          background:
            i === lines.length - 1
              ? `linear-gradient(180deg, #FFFDF0 0%, ${accentColor} 46%, #D68706 100%)`
              : 'linear-gradient(180deg, #FFFFFF 0%, #E2F8FF 68%, #9DE4F5 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: 'drop-shadow(0 8px 0 rgba(3, 18, 28, 0.95)) drop-shadow(0 16px 28px rgba(0, 0, 0, 0.72))',
          paddingBottom: 4,
        }}
      >
        {line}
      </div>
    ))}
  </div>
);

export const HookBadge: React.FC<{
  text: string;
  color?: string;
  bg?: string;
  fontSize?: number;
}> = ({ text, color = '#171100', bg = 'linear-gradient(180deg, #FFE882 0%, #F5BB0A 60%, #C28304 100%)', fontSize = 26 }) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 10,
      padding: '10px 26px',
      borderRadius: 999,
      background: bg,
      color,
      fontFamily: FONT_UI,
      fontSize,
      fontWeight: 900,
      letterSpacing: '0.09em',
      textTransform: 'uppercase',
      border: '3px solid rgba(255, 245, 200, 0.72)',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.55), inset 0 2px 2px rgba(255,255,255,0.65)',
    }}
  >
    {text}
  </div>
);

export const PhoneMockup: React.FC<{
  screenSrc: string;
  width?: number;
  rotateDeg?: number;
  scale?: number;
  glowColor?: string;
  style?: React.CSSProperties;
}> = ({ screenSrc, width = 620, rotateDeg = 0, scale = 1, glowColor = '#28E8F4', style }) => {
  const height = Math.round(width * (844 / 390));
  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        borderRadius: 56,
        padding: 15,
        background: 'linear-gradient(145deg, #F3D175 0%, #9E6F16 26%, #1D3546 52%, #0B1B26 80%, #D9A234 100%)',
        boxShadow: `0 32px 72px rgba(0, 0, 0, 0.78), 0 0 60px ${glowColor}55, inset 0 2px 6px rgba(255,255,255,0.55)`,
        transform: `rotate(${rotateDeg}deg) scale(${scale})`,
        flexShrink: 0,
        ...style,
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          borderRadius: 43,
          overflow: 'hidden',
          background: '#051520',
          border: '3px solid #081822',
        }}
      >
        <Img
          src={staticFile(screenSrc)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
        {/* Crisp curved smartphone glass specular reflection */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(125deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.03) 34%, transparent 50%, rgba(255,255,255,0.06) 100%)',
            pointerEvents: 'none',
          }}
        />
      </div>
    </div>
  );
};

export const OceanBackdropFX: React.FC<{
  topHex: string;
  midHex: string;
  botHex: string;
  rayColor?: string;
  gridColor?: string;
  phase?: number;
}> = ({
  topHex,
  midHex,
  botHex,
  rayColor = 'rgba(165, 250, 255, 0.22)',
  gridColor = 'rgba(84, 232, 245, 0.08)',
  phase = 0,
}) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      background: `linear-gradient(180deg, ${topHex} 0%, ${midHex} 48%, ${botHex} 100%)`,
      overflow: 'hidden',
    }}
  >
    {/* Subtle technical sonar telemetry grid */}
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `linear-gradient(${gridColor} 2px, transparent 2px), linear-gradient(90deg, ${gridColor} 2px, transparent 2px)`,
        backgroundSize: '90px 90px',
      }}
    />

    {/* Volumetric Diagonal Sunlit / Biothermal God-Rays */}
    {[0, 1, 2, 3, 4].map((i) => (
      <div
        key={i}
        style={{
          position: 'absolute',
          top: -120,
          left: `${-6 + i * 24 + Math.sin(phase + i * 1.4) * 3}%`,
          width: 185,
          height: '130%',
          background: `linear-gradient(180deg, ${rayColor} 0%, transparent 88%)`,
          transform: `skewX(${-16 + i * 2}deg)`,
          filter: 'blur(20px)',
        }}
      />
    ))}

    {/* Floating Specular Bubbles & Spark Particles */}
    {[
      { x: 9, y: 18, s: 26 },
      { x: 88, y: 14, s: 34 },
      { x: 14, y: 46, s: 18 },
      { x: 91, y: 52, s: 22 },
      { x: 8, y: 76, s: 30 },
      { x: 86, y: 82, s: 28 },
      { x: 24, y: 88, s: 16 },
      { x: 74, y: 24, s: 15 },
    ].map((b, i) => (
      <div
        key={i}
        style={{
          position: 'absolute',
          left: `${b.x}%`,
          top: `${(b.y - phase * 4 + 100) % 100}%`,
          width: b.s,
          height: b.s,
          borderRadius: '50%',
          border: '2.5px solid rgba(220, 252, 255, 0.52)',
          background: 'radial-gradient(circle at 32% 30%, rgba(255,255,255,0.62) 0%, rgba(180,248,255,0.12) 60%, transparent 100%)',
        }}
      />
    ))}
  </div>
);

export const AtlasModuleCard: React.FC<{
  atlasFile: string;
  cols: number;
  rows: number;
  idx: number;
  title: string;
  tag: string;
  accent: string;
  size?: number;
  rotateDeg?: number;
}> = ({ atlasFile, cols, rows, idx, title, tag, accent, size = 112, rotateDeg = 0 }) => {
  const col = idx % cols;
  const row = Math.floor(idx / cols);
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        padding: '14px 16px',
        borderRadius: 22,
        background: 'linear-gradient(180deg, rgba(14, 42, 60, 0.96) 0%, rgba(6, 20, 32, 0.98) 100%)',
        border: `3.5px solid ${accent}`,
        boxShadow: `0 18px 40px rgba(0, 0, 0, 0.65), 0 0 26px ${accent}55`,
        transform: `rotate(${rotateDeg}deg)`,
        width: size + 74,
      }}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius: 16,
          backgroundImage: `url('${staticFile(`assets/sprites/${atlasFile}`)}')`,
          backgroundSize: `${cols * size}px ${rows * size}px`,
          backgroundPosition: `${-col * size}px ${-row * size}px`,
          backgroundRepeat: 'no-repeat',
          filter: 'drop-shadow(0 6px 12px rgba(0,0,0,0.6))',
        }}
      />
      <div style={{ fontFamily: FONT_UI, fontSize: 18, fontWeight: 900, color: '#FFFDF5', textAlign: 'center', lineHeight: 1.1 }}>
        {title}
      </div>
      <div
        style={{
          fontFamily: FONT_MONO,
          fontSize: 14,
          fontWeight: 900,
          color: accent,
          background: 'rgba(0,0,0,0.45)',
          padding: '3px 10px',
          borderRadius: 8,
          border: `1.5px solid ${accent}`,
        }}
      >
        {tag}
      </div>
    </div>
  );
};
