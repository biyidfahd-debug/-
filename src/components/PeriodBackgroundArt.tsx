import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MonthBudget } from '../types/budget';
import { Language } from '../i18n/translations';
import { FinancialThemeState } from '../utils/financialTheme';
import {
  computePeriodIdentity,
  getMonthlyArtworkTheme,
  NatureVideoSceneKey,
} from '../utils/periodIdentity';
import { useLiveWeather, WeatherCondition } from '../services/weatherService';

interface PeriodBackgroundArtProps {
  budget: MonthBudget;
  previousBudget: MonthBudget | null;
  financialTheme: FinancialThemeState;
  darkMode: boolean;
  isPureBackgroundMode?: boolean;
  motionEnabled?: boolean;
  referenceDate?: Date;
  lang: Language;
}

/**
 * Full-Screen 60fps HTML5 Canvas Video-Motion Engine over the realistic nature & wildlife scene.
 * Brings each wildlife emblem alive across the entire screen (soaring sunlight motes, splashing river mist,
 * alpine lake ripples, rolling cedar fog, desert wind sand, or storm rain + lightning shimmer).
 */
const FullScreenVideoMotionCanvas: React.FC<{
  sceneKey: NatureVideoSceneKey;
  weatherIcon?: WeatherCondition['iconName'];
  isPureBackgroundMode: boolean;
  motionEnabled: boolean;
}> = ({ sceneKey, weatherIcon, isPureBackgroundMode, motionEnabled }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pureModeRef = useRef(isPureBackgroundMode);

  useEffect(() => {
    pureModeRef.current = isPureBackgroundMode;
  }, [isPureBackgroundMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!motionEnabled) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let animId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(320, window.innerWidth);
      height = Math.max(320, window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      phase: number;
    }

    const count =
      sceneKey === 'critical'
        ? 95
        : sceneKey === 'caution'
        ? 68
        : sceneKey === 'payday'
        ? 56
        : sceneKey === 'prosperous'
        ? 48
        : 36;

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: ((idx * 137) % 1000) / 1000 * width,
      y: ((idx * 73) % 1000) / 1000 * height,
      vx:
        sceneKey === 'caution'
          ? 1.9 + (idx % 5) * 0.55
          : sceneKey === 'critical'
          ? -2.2 - (idx % 4) * 0.55
          : sceneKey === 'moderate'
          ? 0.48 + (idx % 3) * 0.22
          : sceneKey === 'payday'
          ? 0.55 + (idx % 4) * 0.25
          : (idx % 2 === 0 ? 1 : -1) * (0.18 + (idx % 4) * 0.08),
      vy:
        sceneKey === 'critical'
          ? 7.2 + (idx % 5) * 1.6
          : sceneKey === 'prosperous' || sceneKey === 'payday'
          ? -0.45 - (idx % 4) * 0.18
          : sceneKey === 'caution'
          ? -0.25 + (idx % 3) * 0.14
          : (idx % 2 === 0 ? -0.1 : 0.1),
      size:
        sceneKey === 'moderate'
          ? 44 + (idx % 5) * 26
          : sceneKey === 'balanced'
          ? 24 + (idx % 4) * 14
          : sceneKey === 'prosperous' || sceneKey === 'payday'
          ? 2.2 + (idx % 4) * 1.8
          : 1.8 + (idx % 3) * 1.3,
      alpha: 0.28 + (idx % 5) * 0.1,
      phase: idx * 0.65,
    }));

    let t = 0;
    const renderFrame = () => {
      if (document.visibilityState === 'hidden') {
        animId = window.requestAnimationFrame(renderFrame);
        return;
      }

      t += 0.016;
      ctx.clearRect(0, 0, width, height);

      if (sceneKey === 'prosperous' || sceneKey === 'payday') {
        // Warm sweeping sunrise / valley sunbeams + rising golden bokeh & dew sparkles
        const beamX = width * (0.38 + Math.sin(t * 0.32) * 0.16);
        const beamGrad = ctx.createLinearGradient(beamX - 180, 0, beamX + 280, height);
        beamGrad.addColorStop(0, sceneKey === 'payday' ? 'rgba(253, 224, 71, 0.22)' : 'rgba(254, 240, 138, 0.20)');
        beamGrad.addColorStop(0.55, 'rgba(16, 185, 129, 0.08)');
        beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(beamX - 120, 0);
        ctx.lineTo(beamX + 140, 0);
        ctx.lineTo(beamX + 420, height);
        ctx.lineTo(beamX - 40, height);
        ctx.closePath();
        ctx.fill();

        particles.forEach((p) => {
          p.x += p.vx + Math.sin(t + p.phase) * 0.22;
          p.y += p.vy;
          if (p.y < -14) {
            p.y = height + 12;
            p.x = Math.random() * width;
          }
          if (p.x < -12) p.x = width + 10;
          if (p.x > width + 12) p.x = -10;

          const pureBoost = pureModeRef.current ? 1.25 : 1;
          const shimmer = 0.55 + 0.45 * Math.sin(t * 2.4 + p.phase);
          ctx.fillStyle = `rgba(254, 243, 199, ${Math.min(0.85, p.alpha * shimmer * pureBoost).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (sceneKey === 'balanced') {
        // Tranquil mirror-lake light ripples + soft twilight firefly glints
        for (let i = 0; i < 6; i++) {
          const waveY = height * (0.58 + i * 0.065) + Math.sin(t * 0.8 + i) * 5;
          const waveGrad = ctx.createLinearGradient(0, waveY, width, waveY);
          waveGrad.addColorStop(0, 'rgba(45, 212, 191, 0)');
          waveGrad.addColorStop(0.38 + Math.sin(t * 0.35 + i) * 0.15, 'rgba(153, 246, 228, 0.22)');
          waveGrad.addColorStop(0.72, 'rgba(253, 224, 71, 0.14)');
          waveGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
          ctx.strokeStyle = waveGrad;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          for (let x = 0; x <= width; x += 42) {
            const y = waveY + Math.sin(x * 0.012 + t * 1.2 + i * 1.1) * 4;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        particles.slice(0, 22).forEach((p) => {
          p.x += Math.sin(t * 0.8 + p.phase) * 0.25;
          p.y += Math.cos(t * 0.7 + p.phase) * 0.2;
          const glow = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.4 + p.phase));
          ctx.fillStyle = `rgba(204, 251, 241, ${(0.28 * glow).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (sceneKey === 'moderate') {
        // Drifting alpine cedar forest fog & valley mist bands
        particles.forEach((p) => {
          p.x += p.vx;
          if (p.x - p.size * 2 > width) p.x = -p.size * 2;
          const mistGrad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 1.8);
          mistGrad.addColorStop(0, `rgba(226, 232, 240, ${(p.alpha * 0.42).toFixed(3)})`);
          mistGrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
          ctx.fillStyle = mistGrad;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 2.4, p.size * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (sceneKey === 'caution') {
        // Wind-blown desert dune sand haze + glowing amber dust motes
        particles.forEach((p) => {
          p.x += p.vx;
          p.y += p.vy + Math.sin(t * 2.1 + p.phase) * 0.28;
          if (p.x > width + 20) p.x = -20;
          if (p.y < -15) p.y = height + 15;
          if (p.y > height + 15) p.y = -15;

          ctx.fillStyle = `rgba(251, 191, 36, ${(p.alpha * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 2.6, p.size * 0.65, -0.14, 0, Math.PI * 2);
          ctx.fill();
        });
      } else {
        // Critical: Driving storm rain streaks + subtle crimson-amber cloud pulse
        const stormPulse = 0.04 + 0.05 * Math.max(0, Math.sin(t * 2.2) * Math.sin(t * 5.7));
        if (stormPulse > 0.045) {
          ctx.fillStyle = `rgba(251, 113, 133, ${stormPulse.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
        ctx.lineWidth = 1.2;
        particles.forEach((p) => {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > height + 20) {
            p.y = -20;
            p.x = Math.random() * (width + 120);
          }
          if (p.x < -20) p.x = width + 20;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 5, p.y + 18);
          ctx.stroke();
        });
      }

      // Subtle live weather overlay layer synced with user's actual weather condition
      if (weatherIcon === 'rain' || weatherIcon === 'storm') {
        ctx.strokeStyle = weatherIcon === 'storm' ? 'rgba(226, 232, 240, 0.36)' : 'rgba(186, 230, 253, 0.28)';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 36; i++) {
          const rx = ((i * 97 + t * 180) % (width + 80)) - 40;
          const ry = ((i * 61 + t * 520) % (height + 40)) - 20;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + 15);
          ctx.stroke();
        }
      } else if (weatherIcon === 'snow') {
        for (let i = 0; i < 30; i++) {
          const sx = ((i * 89 + Math.sin(t + i) * 28) % width + width) % width;
          const sy = ((i * 53 + t * 48) % (height + 20)) - 10;
          ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
          ctx.beginPath();
          ctx.arc(sx, sy, 2 + (i % 3) * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      animId = window.requestAnimationFrame(renderFrame);
    };

    animId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [sceneKey, weatherIcon, motionEnabled]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
};

/**
 * Full-Screen Animated Realistic Nature & Wildlife Background Layer (`video annimée`)
 * filling the ENTIRE viewport behind ALL views. Supports Pure Background Mode (`isPureBackgroundMode`)
 * where all text and cards hide so only the animated wildlife scene fills the screen.
 */
export const PeriodBackgroundArt: React.FC<PeriodBackgroundArtProps> = ({
  budget,
  previousBudget,
  financialTheme,
  darkMode,
  isPureBackgroundMode = false,
  motionEnabled = true,
  referenceDate,
  lang,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const { weather } = useLiveWeather();

  const identity = useMemo(
    () => computePeriodIdentity(budget, previousBudget, financialTheme, lang, referenceDate),
    [budget, previousBudget, financialTheme, lang, referenceDate]
  );

  const monthTheme = useMemo(
    () => getMonthlyArtworkTheme(budget.month),
    [budget.month]
  );

  useEffect(() => {
    setImgFailed(false);
  }, [identity.scene.src]);

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 no-print select-none bg-slate-950"
      aria-hidden="true"
      data-period-month={budget.month}
      data-scene-key={identity.scene.sceneKey}
    >
      {/* Full-Screen Realistic Nature & Wildlife Image with Continuous Ken Burns Video Motion */}
      {!imgFailed ? (
        <img
          src={identity.scene.src}
          alt={identity.scene.alt}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setImgFailed(true)}
          style={{
            filter: isPureBackgroundMode
              ? 'brightness(1) contrast(1.04) saturate(1.06)'
              : darkMode
              ? 'brightness(0.76) contrast(1.04) saturate(0.95)'
              : 'brightness(0.96) contrast(0.98) saturate(0.98)',
          }}
          className={`absolute inset-0 w-full h-full object-cover object-center transition-all duration-700 ${
            motionEnabled ? identity.scene.videoMotionClass : ''
          }`}
        />
      ) : (
        <div
          style={{
            backgroundImage: `linear-gradient(135deg, ${financialTheme.gradientFrom}, ${financialTheme.gradientVia}, ${financialTheme.gradientTo})`,
          }}
          className="absolute inset-0"
        />
      )}

      {/* Real-Time Full-Screen Animated Video Particles / Fog / Ripples / Rain + Live Weather */}
      <FullScreenVideoMotionCanvas
        sceneKey={identity.scene.sceneKey}
        weatherIcon={weather?.iconName}
        isPureBackgroundMode={isPureBackgroundMode}
        motionEnabled={motionEnabled}
      />

      {/* Per-Month Seasonal Atmosphere Tint & Legibility Veil (Lifted completely in Pure Background Mode) */}
      <div
        style={{
          backgroundColor: darkMode ? monthTheme.tintDark : monthTheme.tintLight,
          opacity: isPureBackgroundMode ? 0 : 1,
        }}
        className="absolute inset-0 transition-opacity duration-500"
      />
      <div
        style={{
          background: darkMode
            ? 'linear-gradient(180deg, rgba(6,13,20,0.44) 0%, rgba(6,13,20,0.58) 55%, rgba(6,13,20,0.68) 100%)'
            : 'linear-gradient(180deg, rgba(244,248,247,0.34) 0%, rgba(244,248,247,0.46) 55%, rgba(244,248,247,0.56) 100%)',
          opacity: isPureBackgroundMode ? 0 : 1,
        }}
        className="absolute inset-0 transition-opacity duration-500"
      />
    </div>
  );
};
