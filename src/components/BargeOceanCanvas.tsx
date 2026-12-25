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
 * Live 60 FPS Animated Surface Research Barge & Underwater Bathyscaphe Hero Viewport.
 * Renders animated sunlit turquoise ocean swells (Light Mode) or deep night-bridge waters (Dark Mode),
 * rocking research barge gantry crane, steel winch cable, sweeping twin volumetric headlamp cones,
 * rising bubbles, and the player's actual equipped 3D Blender Bathyscaphe hull gently bobbing!
 */
export const BargeOceanCanvas: React.FC<BargeOceanCanvasProps> = ({ hullId, theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hullImgRef = useRef<HTMLImageElement | null>(null);
  const sonarPulseRef = useRef<number>(0);

  useEffect(() => {
    const img = new Image();
    img.src = `./assets/baked/hulls/${hullId}_albedo.png`;
    hullImgRef.current = img;
  }, [hullId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let cssW = 390;
    let cssH = 270;
    const bubbles: OceanBubble[] = Array.from({ length: 26 }, () => ({
      x: Math.random(),
      y: 0.25 + Math.random() * 0.75,
      r: 2 + Math.random() * 4.5,
      vy: 0.04 + Math.random() * 0.07,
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
      const waterY = h * 0.29;

      // 1) Sky Gradient
      const sky = ctx.createLinearGradient(0, 0, 0, waterY + 12);
      if (isDark) {
        sky.addColorStop(0, '#040C16');
        sky.addColorStop(1, '#0D2438');
      } else {
        sky.addColorStop(0, '#BEEEF8');
        sky.addColorStop(0.65, '#E4F8FC');
        sky.addColorStop(1, '#8BE0EA');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, waterY + 14);

      // 2) Underwater Ocean Depth Column
      const sea = ctx.createLinearGradient(0, waterY, 0, h);
      if (isDark) {
        sea.addColorStop(0, '#0B3044');
        sea.addColorStop(0.5, '#061B2B');
        sea.addColorStop(1, '#030C15');
      } else {
        sea.addColorStop(0, '#22C2D2');
        sea.addColorStop(0.45, '#0C88A0');
        sea.addColorStop(1, '#063C52');
      }
      ctx.fillStyle = sea;
      ctx.fillRect(0, waterY, w, h - waterY);

      // 3) Volumetric Underwater Sunbeams / Moonlight Shafts
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 4; i++) {
        const rx = w * (0.14 + i * 0.24) + Math.sin(t * 0.55 + i * 1.6) * 18;
        const rg = ctx.createLinearGradient(rx, waterY, rx + 26, h);
        const alpha = isDark ? 0.08 : 0.20;
        rg.addColorStop(0, `rgba(175, 250, 255, ${alpha})`);
        rg.addColorStop(1, 'rgba(175, 250, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(rx - 18, waterY);
        ctx.lineTo(rx + 22, waterY);
        ctx.lineTo(rx + 68, h);
        ctx.lineTo(rx - 36, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 4) Silhouette Stepped Canyon Ledges on Far Left & Right Edges
      ctx.fillStyle = isDark ? 'rgba(4, 15, 24, 0.72)' : 'rgba(6, 58, 76, 0.32)';
      ctx.beginPath();
      ctx.moveTo(0, waterY + 24);
      ctx.lineTo(w * 0.14, waterY + 42);
      ctx.lineTo(w * 0.11, h * 0.65);
      ctx.lineTo(w * 0.21, h * 0.85);
      ctx.lineTo(w * 0.17, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w, waterY + 18);
      ctx.lineTo(w * 0.85, waterY + 48);
      ctx.lineTo(w * 0.89, h * 0.68);
      ctx.lineTo(w * 0.79, h * 0.88);
      ctx.lineTo(w * 0.84, h);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 5) Gently Rocking Surface Research Barge & Yellow Steel Gantry Crane
      const bargeBob = Math.sin(t * 1.45) * 2.5;
      const bargeRoll = Math.sin(t * 1.1) * 0.022;
      const bargeX = w * 0.5;
      const bargeY = waterY - 2 + bargeBob;

      ctx.save();
      ctx.translate(bargeX, bargeY);
      ctx.rotate(bargeRoll);
      // Gantry A-frame steel truss
      ctx.strokeStyle = isDark ? '#D79F34' : '#E8A806';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-42, -16);
      ctx.lineTo(-14, -48);
      ctx.lineTo(14, -48);
      ctx.lineTo(42, -16);
      ctx.stroke();
      // Crossbar & Winch Drum
      ctx.fillStyle = '#C99024';
      ctx.fillRect(-18, -50, 36, 7);
      // Barge Superstructure (Marine-White Fiberglass + Safety Yellow Stripe + Brass Trim)
      ctx.fillStyle = isDark ? '#1A3448' : '#F6FBFC';
      ctx.fillRect(-92, -22, 184, 22);
      ctx.fillStyle = '#F5BB0A';
      ctx.fillRect(-96, -6, 192, 8);
      ctx.strokeStyle = '#9C6C14';
      ctx.lineWidth = 2;
      ctx.strokeRect(-92, -22, 184, 22);
      // Bridge Cabin Windows (glowing amber at night, crisp teal in daylight)
      ctx.fillStyle = isDark ? '#FFB84C' : '#189EB4';
      for (const wx of [-68, -48, 38, 58]) {
        ctx.fillRect(wx, -17, 14, 7);
      }
      ctx.restore();

      // 6) Submersible Bobbing Below Barge on Braided Steel Winch Cable
      const subX = w * 0.5 + Math.sin(t * 0.9) * 8;
      const subY = h * 0.60 + Math.sin(t * 1.7) * 6;
      const subTilt = Math.sin(t * 0.95) * 0.07;

      // Steel Winch Cable
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(170, 210, 225, 0.55)' : 'rgba(28, 52, 66, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bargeX, bargeY - 42);
      ctx.lineTo(subX, subY - 38);
      ctx.stroke();
      ctx.restore();

      // Sweeping Twin Volumetric Halogen Headlamp Cones from the Submersible!
      const sweep = Math.sin(t * 1.2) * 0.16;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const offX of [-18, 18]) {
        const lx = subX + offX;
        const ly = subY + 18;
        const coneR = h * 0.55;
        const g = ctx.createRadialGradient(lx, ly, 3, lx, ly, coneR);
        const ca = isDark ? 0.42 : 0.25;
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
        sonarPulseRef.current = Math.max(0, sonarPulseRef.current - dt * 1.1);
        const p = 1 - sonarPulseRef.current;
        ctx.save();
        ctx.strokeStyle = `rgba(52, 248, 240, ${sonarPulseRef.current * 0.85})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(subX, subY, 34 + p * 145, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw Actual Equipped 3D Blender Bathyscaphe Hull
      const hullImg = hullImgRef.current;
      if (hullImg && hullImg.complete && hullImg.naturalWidth > 0) {
        const sz = Math.min(126, h * 0.48);
        ctx.save();
        ctx.translate(subX, subY);
        ctx.rotate(subTilt);
        ctx.shadowColor = 'rgba(0, 18, 30, 0.55)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 8;
        ctx.drawImage(hullImg, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      }

      // 7) Animated Surface Wave Line + Sparkling Crest
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, waterY);
      for (let x = 0; x <= w; x += 12) {
        const wy = waterY + Math.sin(x * 0.032 + t * 2.4) * 3.2 + Math.cos(x * 0.065 - t * 1.7) * 1.6;
        ctx.lineTo(x, wy);
      }
      ctx.strokeStyle = isDark ? 'rgba(90, 218, 232, 0.55)' : 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();

      // 8) Rising Specular Air Bubbles
      for (const b of bubbles) {
        b.y -= b.vy * dt;
        if (b.y < 0.30) {
          b.y = 1.02;
          b.x = 0.08 + Math.random() * 0.84;
        }
        const bx = b.x * w + Math.sin(t * 2.2 + b.wobble) * 5;
        const by = b.y * h;
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(215, 250, 255, 0.18)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 252, 255, 0.65)';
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
