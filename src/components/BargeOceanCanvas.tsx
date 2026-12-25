import React, { useEffect, useRef } from 'react';
import { foleyAudio } from '../audio/foleyAudio';
import type { HullId, SeaStateMode, ThemeMode } from '../game/types';

interface BargeOceanCanvasProps {
  hullId: HullId;
  theme: ThemeMode;
  seaState?: SeaStateMode;
  liveryCssFilter?: string;
}

interface OceanBubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  wobble: number;
}

/**
 * Live 60 FPS Animated 3D Surface Research Barge & Underwater Bathyscaphe Hero Viewport.
 * Features drifting maritime clouds, shimmering sunlit wave glints, our Blender-baked WebP
 * Research Barge rocking physically in multi-layer ocean swells, swaying steel winch cable,
 * and the player's equipped 3D Bathyscaphe rendered in their live Industrial Hull Livery!
 */
export const BargeOceanCanvas: React.FC<BargeOceanCanvasProps> = ({
  hullId,
  theme,
  seaState = 'auto',
  liveryCssFilter = 'none',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hullImgRef = useRef<HTMLImageElement | null>(null);
  const bargeImgRef = useRef<HTMLImageElement | null>(null);
  const sonarPulseRef = useRef<number>(0);

  useEffect(() => {
    const img = new Image();
    img.src = `./assets/baked/hulls/${hullId}_albedo.png`;
    hullImgRef.current = img;
  }, [hullId]);

  useEffect(() => {
    const barge = new Image();
    barge.src = theme === 'dark' ? './assets/art/barge_vessel_night.webp' : './assets/art/barge_vessel_day.webp';
    bargeImgRef.current = barge;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let cssW = 390;
    let cssH = 270;
    const bubbles: OceanBubble[] = Array.from({ length: 30 }, () => ({
      x: Math.random(),
      y: 0.3 + Math.random() * 0.7,
      r: 1.8 + Math.random() * 4.2,
      vy: 0.04 + Math.random() * 0.075,
      wobble: Math.random() * Math.PI * 2,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cssW = Math.max(1, rect.width);
      cssH = Math.max(1, rect.height);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let last = performance.now();
    let t = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      const isDark = theme === 'dark' || seaState === 'night';
      const resolvedSky: 'morning' | 'noon' | 'golden' | 'night' = isDark
        ? 'night'
        : seaState === 'auto'
        ? 'noon'
        : seaState;
      const w = cssW;
      const h = cssH;
      const waterY = h * 0.34;

      // 1) Dynamic Atmospheric Marine Sky Gradient + Sun / Golden Horizon / Starlight Night
      const sky = ctx.createLinearGradient(0, 0, 0, waterY + 14);
      if (resolvedSky === 'night') {
        sky.addColorStop(0, '#030B14');
        sky.addColorStop(0.65, '#091E30');
        sky.addColorStop(1, '#103147');
      } else if (resolvedSky === 'golden') {
        sky.addColorStop(0, '#5AA8C8');
        sky.addColorStop(0.52, '#F7C97E');
        sky.addColorStop(1, '#F8E3B4');
      } else if (resolvedSky === 'morning') {
        sky.addColorStop(0, '#8AD8F2');
        sky.addColorStop(0.55, '#E4FAFE');
        sky.addColorStop(1, '#B4EFEA');
      } else {
        sky.addColorStop(0, '#A5E6F7');
        sky.addColorStop(0.55, '#DFF6FC');
        sky.addColorStop(1, '#92E2EE');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, waterY + 16);

      // Subtle Starlight Dots in Night Bridge Mode
      if (resolvedSky === 'night') {
        ctx.fillStyle = 'rgba(218, 246, 255, 0.55)';
        for (let st = 0; st < 16; st++) {
          const sxp = ((st * 97 + 23) % Math.max(10, Math.floor(w)));
          const syp = ((st * 37 + 9) % Math.max(10, Math.floor(waterY * 0.72)));
          const tw = 0.6 + 0.4 * Math.sin(t * 2.2 + st);
          ctx.globalAlpha = tw * 0.65;
          ctx.fillRect(sxp, syp, 1.8, 1.8);
        }
        ctx.globalAlpha = 1;
      }

      // Soft Horizon Sunburst / Golden Glow / Lunar Halo
      const glowG = ctx.createRadialGradient(w * 0.5, waterY * 0.65, 6, w * 0.5, waterY * 0.65, w * 0.56);
      if (resolvedSky === 'night') {
        glowG.addColorStop(0, 'rgba(92, 206, 232, 0.20)');
        glowG.addColorStop(1, 'rgba(92, 206, 232, 0)');
      } else if (resolvedSky === 'golden') {
        glowG.addColorStop(0, 'rgba(255, 224, 140, 0.85)');
        glowG.addColorStop(1, 'rgba(255, 180, 86, 0)');
      } else {
        glowG.addColorStop(0, 'rgba(255, 252, 232, 0.72)');
        glowG.addColorStop(1, 'rgba(255, 252, 232, 0)');
      }
      ctx.fillStyle = glowG;
      ctx.fillRect(0, 0, w, waterY + 12);

      // Drifting Soft Marine Clouds (Daylight/Golden) or High Horizon Mist (Night)
      ctx.save();
      ctx.fillStyle =
        resolvedSky === 'night'
          ? 'rgba(96, 174, 206, 0.08)'
          : resolvedSky === 'golden'
          ? 'rgba(255, 236, 198, 0.55)'
          : 'rgba(255, 255, 255, 0.52)';
      for (let c = 0; c < 3; c++) {
        const cxCloud = ((c * 165 + t * (7 + c * 2.5)) % (w + 130)) - 65;
        const cyCloud = waterY * (0.24 + c * 0.22);
        ctx.beginPath();
        ctx.ellipse(cxCloud, cyCloud, 38 + c * 10, 9 + c * 2, 0, 0, Math.PI * 2);
        ctx.ellipse(cxCloud + 22, cyCloud - 3, 24, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 2) Optical Underwater Depth Column
      const sea = ctx.createLinearGradient(0, waterY, 0, h);
      if (resolvedSky === 'night') {
        sea.addColorStop(0, '#0C3449');
        sea.addColorStop(0.45, '#061E2E');
        sea.addColorStop(1, '#030E18');
      } else if (resolvedSky === 'golden') {
        sea.addColorStop(0, '#22B8C4');
        sea.addColorStop(0.42, '#0B7B94');
        sea.addColorStop(1, '#04354B');
      } else {
        sea.addColorStop(0, '#28CBD9');
        sea.addColorStop(0.42, '#0D8FA6');
        sea.addColorStop(1, '#053F56');
      }
      ctx.fillStyle = sea;
      ctx.fillRect(0, waterY, w, h - waterY);

      // 2b) Subtle Shimmering Underwater Caustic Mesh Ribbons
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = resolvedSky === 'night' ? 'rgba(90, 224, 244, 0.08)' : 'rgba(195, 252, 255, 0.16)';
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        const yBase = waterY + 24 + k * 34;
        for (let x = 0; x <= w; x += 18) {
          const cyCaust = yBase + Math.sin(x * 0.035 + t * 2.1 + k * 1.4) * 6;
          if (x === 0) ctx.moveTo(x, cyCaust);
          else ctx.lineTo(x, cyCaust);
        }
        ctx.stroke();
      }
      ctx.restore();

      // 3) Volumetric Underwater Light Shafts
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 5; i++) {
        const rx = w * (0.1 + i * 0.2) + Math.sin(t * 0.55 + i * 1.45) * 16;
        const rg = ctx.createLinearGradient(rx, waterY, rx + 24, h);
        const alpha = isDark ? 0.08 : 0.21;
        rg.addColorStop(0, `rgba(182, 252, 255, ${alpha})`);
        rg.addColorStop(0.7, `rgba(130, 240, 248, ${alpha * 0.38})`);
        rg.addColorStop(1, 'rgba(130, 240, 248, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(rx - 14, waterY);
        ctx.lineTo(rx + 18, waterY);
        ctx.lineTo(rx + 62, h);
        ctx.lineTo(rx - 32, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 4) Dual-Layer Canyon Shelf Silhouettes
      ctx.fillStyle = isDark ? 'rgba(3, 13, 22, 0.78)' : 'rgba(5, 56, 74, 0.28)';
      ctx.beginPath();
      ctx.moveTo(0, waterY + 20);
      ctx.lineTo(w * 0.16, waterY + 38);
      ctx.lineTo(w * 0.12, h * 0.62);
      ctx.lineTo(w * 0.22, h * 0.84);
      ctx.lineTo(w * 0.18, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w, waterY + 18);
      ctx.lineTo(w * 0.84, waterY + 44);
      ctx.lineTo(w * 0.88, h * 0.64);
      ctx.lineTo(w * 0.78, h * 0.86);
      ctx.lineTo(w * 0.83, h);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 5) Back Ocean Swell
      ctx.beginPath();
      ctx.moveTo(0, waterY);
      for (let x = 0; x <= w; x += 12) {
        const wy = waterY - 2 + Math.sin(x * 0.026 - t * 1.9) * 2.4;
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(w, waterY + 14);
      ctx.lineTo(0, waterY + 14);
      ctx.closePath();
      ctx.fillStyle = isDark ? 'rgba(14, 58, 78, 0.65)' : 'rgba(42, 206, 222, 0.62)';
      ctx.fill();

      // 6) Real Blender 3D Surface Research Barge Rocking Smoothly
      const bargeBob = Math.sin(t * 1.45) * 2.6;
      const bargeRoll = Math.sin(t * 1.1) * 0.022;
      const bargeX = w * 0.5;
      const bargeW = Math.min(266, w * 0.68);
      const bargeH = bargeW * (400 / 768);
      const bargeCenterY = waterY - bargeH * 0.22 + bargeBob;

      const subX = w * 0.5 + Math.sin(t * 0.9) * 7;
      const subY = h * 0.64 + Math.sin(t * 1.7) * 5.5;
      const subTilt = Math.sin(t * 0.95) * 0.065;

      // A3: Articulated Industrial Yellow-Steel Winch Gantry Boom & Pulley Swaying Over the Barge!
      const boomTipX = bargeX + Math.sin(t * 0.9) * 3.5;
      const boomTipY = bargeCenterY - bargeH * 0.34 + Math.cos(t * 1.2) * 2.0;

      // Braided Steel Winch Cable with subtle hydrodynamic sway curve directly from Crane Pulley to Submersible
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(182, 222, 236, 0.72)' : 'rgba(22, 48, 62, 0.80)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(boomTipX, boomTipY);
      ctx.quadraticCurveTo((boomTipX + subX) * 0.5 + Math.sin(t * 1.3) * 4, (boomTipY + subY) * 0.5, subX, subY - 36);
      ctx.stroke();
      ctx.restore();

      const bargeImg = bargeImgRef.current;
      if (bargeImg && bargeImg.complete && bargeImg.naturalWidth > 0) {
        ctx.save();
        ctx.translate(bargeX, bargeCenterY);
        ctx.rotate(bargeRoll);
        ctx.shadowColor = isDark ? 'rgba(0, 8, 16, 0.7)' : 'rgba(5, 42, 60, 0.28)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 5;
        ctx.drawImage(bargeImg, -bargeW * 0.5, -bargeH * 0.5, bargeW, bargeH);
        ctx.restore();
      }

      // Animated Articulated Steel A-Frame Winch Pulley Head & Blinking Marine Beacon Light
      ctx.save();
      ctx.strokeStyle = '#E6A818';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bargeX - 24, bargeCenterY - bargeH * 0.08);
      ctx.lineTo(boomTipX, boomTipY);
      ctx.lineTo(bargeX + 24, bargeCenterY - bargeH * 0.08);
      ctx.stroke();
      ctx.fillStyle = '#334552';
      ctx.strokeStyle = '#FFD45C';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(boomTipX, boomTipY, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle animated amber maritime deck strobe
      const strobeAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(t * 3.8));
      ctx.fillStyle = `rgba(255, 198, 64, ${strobeAlpha})`;
      ctx.beginPath();
      ctx.arc(boomTipX, boomTipY - 7, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 7) Translucent Foreground Water Swell + Sun-Glint Sparkles
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, waterY + 2);
      for (let x = 0; x <= w; x += 10) {
        const wy = waterY + 2 + Math.sin(x * 0.032 + t * 2.45) * 3.1 + Math.cos(x * 0.068 - t * 1.75) * 1.5;
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(w, waterY + 18);
      ctx.lineTo(0, waterY + 18);
      ctx.closePath();
      const crestFill = ctx.createLinearGradient(0, waterY, 0, waterY + 18);
      if (isDark) {
        crestFill.addColorStop(0, 'rgba(34, 128, 156, 0.64)');
        crestFill.addColorStop(1, 'rgba(12, 52, 73, 0)');
      } else {
        crestFill.addColorStop(0, 'rgba(124, 242, 248, 0.65)');
        crestFill.addColorStop(1, 'rgba(40, 203, 217, 0)');
      }
      ctx.fillStyle = crestFill;
      ctx.fill();

      ctx.beginPath();
      for (let x = 0; x <= w; x += 10) {
        const wy = waterY + 2 + Math.sin(x * 0.032 + t * 2.45) * 3.1 + Math.cos(x * 0.068 - t * 1.75) * 1.5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.strokeStyle = isDark ? 'rgba(104, 232, 246, 0.62)' : 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Sparkling surface water glints
      ctx.fillStyle = isDark ? 'rgba(145, 240, 255, 0.45)' : 'rgba(255, 255, 255, 0.85)';
      for (let g = 0; g < 6; g++) {
        const gx = w * (0.12 + g * 0.15) + Math.sin(t * 1.8 + g * 2) * 10;
        const gy = waterY + 6 + (g % 2) * 5;
        const tw = 3 + Math.max(0, Math.sin(t * 4.5 + g * 1.9)) * 7;
        ctx.fillRect(gx - tw * 0.5, gy, tw, 1.8);
      }
      ctx.restore();

      // 8) Sweeping Twin Volumetric Halogen Headlamp Cones
      const sweep = Math.sin(t * 1.25) * 0.16;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const offX of [-17, 17]) {
        const lx = subX + offX;
        const ly = subY + 16;
        const coneR = h * 0.52;
        const g = ctx.createRadialGradient(lx, ly, 3, lx, ly, coneR);
        const ca = isDark ? 0.44 : 0.26;
        g.addColorStop(0, `rgba(255, 240, 176, ${ca})`);
        g.addColorStop(0.6, `rgba(210, 248, 232, ${ca * 0.42})`);
        g.addColorStop(1, 'rgba(120, 235, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.arc(lx, ly, coneR, Math.PI * 0.5 + sweep - 0.32, Math.PI * 0.5 + sweep + 0.32);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Interactive Tap Sonar Pulse Ring
      if (sonarPulseRef.current > 0) {
        sonarPulseRef.current = Math.max(0, sonarPulseRef.current - dt * 1.05);
        const p = 1 - sonarPulseRef.current;
        ctx.save();
        ctx.strokeStyle = `rgba(52, 248, 240, ${sonarPulseRef.current * 0.9})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(subX, subY, 34 + p * 155, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw Equipped 3D Blender Bathyscaphe Hull with Live Industrial Livery Finish!
      const hullImg = hullImgRef.current;
      if (hullImg && hullImg.complete && hullImg.naturalWidth > 0) {
        const sz = Math.min(118, h * 0.45);
        ctx.save();
        ctx.translate(subX, subY);
        ctx.rotate(subTilt);
        ctx.filter = liveryCssFilter;
        ctx.shadowColor = 'rgba(0, 18, 30, 0.58)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 8;
        ctx.drawImage(hullImg, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      }

      // 9) Rising Specular Air Bubbles
      for (const b of bubbles) {
        b.y -= b.vy * dt;
        if (b.y < 0.35) {
          b.y = 1.02;
          b.x = 0.08 + Math.random() * 0.84;
        }
        const bx = b.x * w + Math.sin(t * 2.2 + b.wobble) * 5;
        const by = b.y * h;
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(215, 250, 255, 0.2)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 252, 255, 0.68)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [theme, seaState, liveryCssFilter]);

  return (
    <canvas
      ref={canvasRef}
      onClick={() => {
        sonarPulseRef.current = 1.0;
        foleyAudio.playSonarPing();
      }}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        display: 'block',
        cursor: 'pointer',
      }}
    />
  );
};
