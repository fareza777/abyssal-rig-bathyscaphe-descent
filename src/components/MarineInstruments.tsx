import React, { useEffect, useRef, useState } from 'react';
import { foleyAudio } from '../audio/foleyAudio';
import type { CargoChunkItem, ModuleCategory, ModuleDef } from '../game/types';
import { ATLAS_META, ORE_MAP } from '../game/worldData';

export type GuiIconName =
  | 'gui_bridge'
  | 'gui_drydock'
  | 'gui_logbook'
  | 'gui_ops'
  | 'gui_sonar'
  | 'gui_harpoon'
  | 'gui_ballast'
  | 'gui_credits'
  | 'gui_alloy'
  | 'gui_daily'
  | 'gui_trophy'
  | 'gui_launch'
  | 'gui_shield'
  | 'gui_star'
  | 'gui_share'
  | 'gui_play';

export const GuiIcon: React.FC<{ name: GuiIconName; size?: number; alt?: string }> = ({
  name,
  size = 22,
  alt = '',
}) => (
  <img
    src={`./assets/baked/gui/${name}.png`}
    alt={alt}
    draggable={false}
    style={{
      width: size,
      height: size,
      objectFit: 'contain',
      flexShrink: 0,
      filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.32))',
    }}
  />
);

/** Smooth spring-eased numeric counter for Credits, Alloy & Extraction payouts */
export const AnimatedNumber: React.FC<{ value: number; prefix?: string; suffix?: string }> = ({
  value,
  prefix = '',
  suffix = '',
}) => {
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const startVal = currentRef.current;
    const diff = value - startVal;
    if (diff === 0) return;
    const startMs = performance.now();
    const dur = 360;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startMs) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + diff * eased);
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <>
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </>
  );
};

interface AnalogBrassGaugeProps {
  label: string;
  valueText: string;
  subText?: string;
  ratio: number;
  warning?: boolean;
  tremor?: number; // 0..1 subtle dial needle tremor on recoil/crush
  size?: number;
  accentColor?: string;
  invertDanger?: boolean;
}

export const AnalogBrassGauge: React.FC<AnalogBrassGaugeProps> = ({
  label,
  valueText,
  subText,
  ratio,
  warning = false,
  tremor = 0,
  size = 76,
  accentColor = '#0E9CB0',
  invertDanger = false,
}) => {
  const clamped = Math.max(0, Math.min(1, ratio));
  const jitterDeg = tremor > 0.05 ? Math.sin(Date.now() * 0.06) * tremor * 5.5 : 0;
  const deg = -128 + clamped * 256 + jitterDeg;
  const dangerStart = invertDanger ? -128 : 56;
  const dangerEnd = invertDanger ? -56 : 128;

  const arcPath = (startDeg: number, endDeg: number, r: number) => {
    const rad = (d: number) => ((d - 90) * Math.PI) / 180;
    const x1 = 50 + r * Math.cos(rad(startDeg));
    const y1 = 50 + r * Math.sin(rad(startDeg));
    const x2 = 50 + r * Math.cos(rad(endDeg));
    const y2 = 50 + r * Math.sin(rad(endDeg));
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
  };

  return (
    <div className={`analog-gauge ${warning ? 'jitter' : ''}`} style={{ width: size, height: size }}>
      <div className="analog-gauge-face">
        <svg viewBox="0 0 100 100" width="100%" height="100%">
          <path d={arcPath(-128, 128, 38)} fill="none" stroke="rgba(128,150,165,0.28)" strokeWidth="6" strokeLinecap="round" />
          <path d={arcPath(dangerStart, dangerEnd, 38)} fill="none" stroke="rgba(220,70,38,0.72)" strokeWidth="6" strokeLinecap="round" />
          <path d={arcPath(-128, deg, 38)} fill="none" stroke={warning ? '#E85325' : accentColor} strokeWidth="4.6" strokeLinecap="round" />

          {Array.from({ length: 11 }).map((_, idx) => {
            const a = (-128 + idx * 25.6 - 90) * (Math.PI / 180);
            const r1 = idx % 2 === 0 ? 32 : 35;
            const r2 = 42;
            return (
              <line
                key={idx}
                x1={50 + Math.cos(a) * r1}
                y1={50 + Math.sin(a) * r1}
                x2={50 + Math.cos(a) * r2}
                y2={50 + Math.sin(a) * r2}
                stroke="var(--dial-tick)"
                strokeWidth={idx % 2 === 0 ? 2 : 1.1}
              />
            );
          })}

          <g transform={`rotate(${deg} 50 50)`} style={{ transition: 'transform 110ms cubic-bezier(0.22, 1.2, 0.36, 1)' }}>
            <polygon points="50,13 53.5,54 46.5,54" fill={warning ? '#FF4B2B' : '#D93B22'} />
            <circle cx="50" cy="50" r="6.8" fill="#C9942E" stroke="#5A3D0A" strokeWidth="1.8" />
          </g>

          <text x="50" y="71" textAnchor="middle" fontSize="13.5" fontWeight="900" fill="var(--ink-primary)" fontFamily="var(--font-mono)">
            {valueText}
          </text>
          <text x="50" y="84" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="var(--ink-secondary)" letterSpacing="0.06em">
            {label}
          </text>
          {subText && (
            <text x="50" y="34" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="var(--ink-secondary)" fontFamily="var(--font-mono)">
              {subText}
            </text>
          )}
        </svg>
      </div>
      <div className="analog-gauge-glass" />
      <img className="analog-gauge-bezel" src="./assets/baked/ui/ui_dial_bezel.png" alt="" draggable={false} />
      <span className={`warning-bulb ${warning ? 'lit' : ''}`} style={{ bottom: 5, right: 7 }} />
    </div>
  );
};

interface PressurizedCargoHopperProps {
  cargoKg: number;
  maxCargoKg: number;
  cargoValue: number;
  chunks: CargoChunkItem[];
  tiltNorm?: number; // -1..1 liquid slosh physics matching submersible bank!
}

export const PressurizedCargoHopper: React.FC<PressurizedCargoHopperProps> = ({
  cargoKg,
  maxCargoKg,
  cargoValue,
  chunks,
  tiltNorm = 0,
}) => {
  const fillPct = Math.min(100, Math.round((cargoKg / Math.max(1, maxCargoKg)) * 100));
  const sloshDeg = Math.max(-14, Math.min(14, -tiltNorm * 13));
  const chunkShiftPx = Math.round(tiltNorm * 4);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
      <div className="cargo-hopper" aria-label={`Cargo Bay ${cargoKg} of ${maxCargoKg} kg`}>
        <div className="cargo-hopper-tube">
          <div
            style={{
              position: 'absolute',
              left: -10,
              right: -10,
              bottom: -8,
              height: `${Math.min(108, fillPct + 8)}%`,
              background: 'linear-gradient(180deg, rgba(96,248,246,0.42) 0%, rgba(16,136,154,0.58) 28%, rgba(8,82,102,0.72) 100%)',
              transform: `rotate(${sloshDeg}deg)`,
              transformOrigin: '50% 0%',
              borderTop: fillPct > 2 ? '2px solid rgba(185, 252, 255, 0.85)' : 'none',
              transition: 'height 220ms cubic-bezier(0.22, 1.2, 0.36, 1), transform 140ms ease-out',
            }}
          />
          {chunks.map((c) => {
            const ore = ORE_MAP[c.oreId];
            return (
              <img
                key={c.id}
                src={ore.chunkSprite}
                alt=""
                draggable={false}
                style={{
                  position: 'absolute',
                  width: 18,
                  height: 18,
                  left: `calc(${Math.round(c.xNorm * 100)}% - 9px + ${chunkShiftPx}px)`,
                  bottom: `calc(${Math.round(c.yNorm * 100)}% - 6px)`,
                  transform: `rotate(${c.rotDeg + Math.round(sloshDeg * 0.5)}deg)`,
                  transition: 'left 140ms ease-out, transform 140ms ease-out',
                  filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.6))',
                }}
              />
            );
          })}
          <div className="cargo-hopper-shine" />
        </div>
        <img className="cargo-hopper-frame" src="./assets/baked/ui/ui_hopper_frame.png" alt="" draggable={false} />
      </div>
      <div
        style={{
          fontSize: 11.5,
          fontWeight: 900,
          fontFamily: 'var(--font-mono)',
          color: '#F4FCFF',
          background: 'rgba(6, 20, 32, 0.88)',
          border: '1.5px solid var(--brass-main)',
          borderRadius: 6,
          padding: '2px 7px',
          textAlign: 'center',
          lineHeight: 1.25,
        }}
      >
        <div>
          {Math.round(cargoKg)}/{maxCargoKg}kg
        </div>
        <div style={{ color: '#FFE066' }}>{cargoValue} CR</div>
      </div>
    </div>
  );
};

interface MarineToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}

export const MarineToggleSwitch: React.FC<MarineToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
}) => {
  return (
    <button
      type="button"
      onClick={() => {
        foleyAudio.playSwitchClick();
        onChange(!checked);
      }}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 12px',
        borderRadius: 10,
        border: '1.5px solid var(--brass-main)',
        background: 'var(--bg-plate-alt)',
        color: 'var(--ink-primary)',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--ink-primary)' }}>{label}</div>
        {description && (
          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2, lineHeight: 1.35 }}>
            {description}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span
          style={{
            fontSize: 12,
            fontWeight: 900,
            fontFamily: 'var(--font-mono)',
            color: checked ? 'var(--text-green)' : 'var(--ink-muted)',
          }}
        >
          {checked ? 'ON' : 'OFF'}
        </span>
        <img
          src={checked ? './assets/baked/ui/ui_switch_on.png' : './assets/baked/ui/ui_switch_off.png'}
          alt={checked ? 'On' : 'Off'}
          style={{ width: 34, height: 44, objectFit: 'contain' }}
          draggable={false}
        />
      </div>
    </button>
  );
};

interface ModuleAtlasIconProps {
  category: ModuleCategory;
  atlasIndex: number;
  size?: number;
  rarity?: ModuleDef['rarity'];
}

export const ModuleAtlasIcon: React.FC<ModuleAtlasIconProps> = ({
  category,
  atlasIndex,
  size = 50,
  rarity = 'common',
}) => {
  const meta = ATLAS_META[category];
  const col = atlasIndex % meta.cols;
  const row = Math.floor(atlasIndex / meta.cols);
  const bgW = meta.cols * size;
  const bgH = meta.rows * size;
  const ringColors: Record<ModuleDef['rarity'], string> = {
    common: '#7C9DAE',
    uncommon: '#17B47B',
    rare: '#2A8CF5',
    prototype: '#F07D20',
  };

  return (
    <div
      style={{
        width: size + 8,
        height: size + 8,
        borderRadius: 10,
        border: `2px solid ${ringColors[rarity]}`,
        background: 'radial-gradient(circle at 35% 30%, rgba(25,74,94,0.88) 0%, rgba(8,24,36,0.96) 100%)',
        boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.22)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: size,
          height: size,
          backgroundImage: `url('${meta.url}')`,
          backgroundSize: `${bgW}px ${bgH}px`,
          backgroundPosition: `${-col * size}px ${-row * size}px`,
          backgroundRepeat: 'no-repeat',
        }}
      />
    </div>
  );
};

interface RotaryTriggerButtonProps {
  icon: GuiIconName;
  label: string;
  cooldownRatio: number;
  variant: 'teal' | 'gold' | 'amber';
  activeGlow?: boolean;
  onPress: () => void;
  onRelease?: () => void;
}

export const RotaryTriggerButton: React.FC<RotaryTriggerButtonProps> = ({
  icon,
  label,
  cooldownRatio,
  variant,
  activeGlow = false,
  onPress,
  onRelease,
}) => {
  const ready = cooldownRatio <= 0.01;
  const circ = 2 * Math.PI * 32;
  const dashOffset = circ * (1 - Math.max(0, Math.min(1, cooldownRatio)));

  return (
    <button
      type="button"
      className={`tactile-trigger ${ready ? `ready-${variant}` : ''} ${activeGlow ? 'trigger-shield-glow' : ''}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (onRelease) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic pointer events
          }
        }
        onPress();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        onRelease?.();
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        onRelease?.();
      }}
      onPointerLeave={() => {
        if (!onRelease) return;
      }}
    >
      <svg
        viewBox="0 0 72 72"
        style={{ position: 'absolute', inset: -2, width: 72, height: 72, pointerEvents: 'none', transform: 'rotate(-90deg)' }}
      >
        {!ready && (
          <circle
            cx="36"
            cy="36"
            r="32"
            fill="none"
            stroke="rgba(255,255,255,0.52)"
            strokeWidth="4.5"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
          />
        )}
      </svg>
      <GuiIcon name={icon} size={30} />
      <span style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.05em', lineHeight: 1 }}>{label}</span>
    </button>
  );
};
