import React, { useEffect, useRef } from 'react';
import { foleyAudio } from '../audio/foleyAudio';
import type { HullId, ThemeMode } from '../game/types';

interface BargeOceanCanvasProps {
  hullId: HullId;
  theme: ThemeMode;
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
 * Uses our custom Blender-rendered 3D Research Vessel (daylight marine-white fiberglass &
 * night-bridge amber glow) rocking physically inside multi-layered sunlit turquoise swells,
 * with a steel winch cable descending from the yellow A-frame crane to the equipped 3D Bathyscaphe.
 */
export const BargeOceanCanvas: React.FC<BargeOceanCanvasProps> = ({ hullId, theme }) => {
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
    barge.src = theme === 'dark' ? './assets/art/barge_vessel_night.png' : './assets/art/barge_vessel_day.png';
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

      const isDark = theme === 'dark';
      const w = cssW;
      const h = cssH;
      const waterY = h * 0.34;

      // 1) Atmospheric Marine Sky Gradient + Sun/Horizon Glow
      const sky = ctx.createLinearGradient(0, 0, 0, waterY + 14);
      if (isDark) {
        sky.addColorStop(0, '#030B14');
        sky.addColorStop(0.65, '#091E30');
        sky.addColorStop(1, '#103147');
      } else {
        sky.addColorStop(0, '#A5E6F7');
        sky.addColorStop(0.55, '#DFF6FC');
        sky.addColorStop(1, '#92E2EE');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, waterY + 16);

      // Soft Horizon Sunburst / Lunar Halo
      const glowG = ctx.createRadialGradient(w * 0.5, waterY * 0.65, 6, w * 0.5, waterY * 0.65, w * 0.56);
      if (isDark) {
        glowG.addColorStop(0, 'rgba(92, 206, 232, 0.20)');
        glowG.addColorStop(1, 'rgba(92, 206, 232, 0)');
      } else {
        glowG.addColorStop(0, 'rgba(255, 252, 232, 0.72)');
        glowG.addColorStop(1, 'rgba(255, 252, 232, 0)');
      }
      ctx.fillStyle = glowG;
      ctx.fillRect(0, 0, w, waterY + 12);

      // 2) Optical Underwater Depth Column
      const sea = ctx.createLinearGradient(0, waterY, 0, h);
      if (isDark) {
        sea.addColorStop(0, '#0C3449');
        sea.addColorStop(0.45, '#061E2E');
        sea.addColorStop(1, '#030E18');
      } else {
        sea.addColorStop(0, '#28CBD9');
        sea.addColorStop(0.42, '#0D8FA6');
        sea.addColorStop(1, '#053F56');
      }
      ctx.fillStyle = sea;
      ctx.fillRect(0, waterY, w, h - waterY);

      // 3) Volumetric Underwater Light Shafts & Caustic Ribbon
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

      // 4) Dual-Layer Canyon Shelf Silhouettes Framing the Dive Trench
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

      // 5) Back Ocean Swell Behind the Barge Hull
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

      // 6) Real Blender-Rendered 3D Surface Research Barge Rocking Smoothly on Waves
      const bargeBob = Math.sin(t * 1.45) * 2.6;
      const bargeRoll = Math.sin(t * 1.1) * 0.022;
      const bargeX = w * 0.5;
      const bargeW = Math.min(266, w * 0.68);
      const bargeH = bargeW * (400 / 768);
      const bargeCenterY = waterY - bargeH * 0.22 + bargeBob;

      // Submersible coordinates below the winch A-frame
      const subX = w * 0.5 + Math.sin(t * 0.9) * 7;
      const subY = h * 0.64 + Math.sin(t * 1.7) * 5.5;
      const subTilt = Math.sin(t * 0.95) * 0.065;

      // Braided Steel Winch Cable descending from the barge A-frame pulley
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(182, 222, 236, 0.62)' : 'rgba(22, 48, 62, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(bargeX, bargeCenterY - bargeH * 0.2);
      ctx.lineTo(subX, subY - 36);
      ctx.stroke();
      ctx.restore();

      // Draw the 3D Blender Barge Vessel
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

      // 7) Translucent Foreground Water Swell Crest Overlapping Lower Barge Hull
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

      // Crisp specular surface foam ribbon
      ctx.beginPath();
      for (let x = 0; x <= w; x += 10) {
        const wy = waterY + 2 + Math.sin(x * 0.032 + t * 2.45) * 3.1 + Math.cos(x * 0.068 - t * 1.75) * 1.5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.strokeStyle = isDark ? 'rgba(104, 232, 246, 0.62)' : 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();

      // 8) Sweeping Twin Volumetric Halogen Headlamp Cones from the Equipped Submersible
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

      // Draw Actual Equipped 3D Blender Bathyscaphe Hull
      const hullImg = hullImgRef.current;
      if (hullImg && hullImg.complete && hullImg.naturalWidth > 0) {
        const sz = Math.min(118, h * 0.45);
        ctx.save();
        ctx.translate(subX, subY);
        ctx.rotate(subTilt);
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
  }, [theme]);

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
