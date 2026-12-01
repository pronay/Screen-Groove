import { useEffect, useRef } from 'react';
import type { AudioEngine } from '../audio/audioEngine';
import type { AudioMetrics, ColorPalette, LightConfig, RgbColor } from '../types/music';
import { lerpPalette, rgbToCss } from '../utils/colorExtractor';

interface LightCanvasProps {
  audioEngine: AudioEngine;
  palette: ColorPalette;
  config: LightConfig;
  onMetricsSample?: (metrics: AudioMetrics) => void;
  onCanvasTap?: () => void;
}

interface Shockwave {
  radius: number;
  alpha: number;
  color: RgbColor;
  lineWidth: number;
}

interface ShimmerMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  colorIndex: 0 | 1 | 2;
}

export function LightCanvas({
  audioEngine,
  palette,
  config,
  onMetricsSample,
  onCanvasTap,
}: LightCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetPaletteRef = useRef<ColorPalette>(palette);
  const currentPaletteRef = useRef<ColorPalette>(palette);
  const configRef = useRef<LightConfig>(config);
  const onMetricsRef = useRef(onMetricsSample);

  targetPaletteRef.current = palette;
  configRef.current = config;
  onMetricsRef.current = onMetricsSample;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let phase = 0;
    let beatCount = 0;
    let lastFrameMs = performance.now();
    let lastUiReportMs = 0;

    const shockwaves: Shockwave[] = [];
    const motes: ShimmerMote[] = Array.from({ length: 34 }, (_, idx) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.018,
      vy: -0.008 - Math.random() * 0.02,
      size: 1.5 + Math.random() * 3.5,
      colorIndex: (idx % 3) as 0 | 1 | 2,
    }));

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawRadialOrb = (
      x: number,
      y: number,
      radius: number,
      color: RgbColor,
      alpha: number,
    ) => {
      if (radius <= 1 || alpha <= 0.005) return;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, rgbToCss(color, alpha));
      grad.addColorStop(0.45, rgbToCss(color, alpha * 0.52));
      grad.addColorStop(1, rgbToCss(color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    const renderFrame = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const cfg = configRef.current;
      const metrics = audioEngine.sampleMetrics(nowMs, {
        sensitivity: cfg.sensitivity,
        autoGain: cfg.autoGain,
        gentleMode: cfg.gentleMode,
        noiseGate: cfg.noiseGate,
      });

      if (nowMs - lastUiReportMs > 65) {
        lastUiReportMs = nowMs;
        onMetricsRef.current?.(metrics);
      }

      // Smoothly crossfade room color palette when songs change.
      currentPaletteRef.current = lerpPalette(
        currentPaletteRef.current,
        targetPaletteRef.current,
        1 - Math.exp(-dt * 2.8),
      );
      const pal = currentPaletteRef.current;

      const beatPower = cfg.gentleMode ? metrics.beat * 0.52 : metrics.beat;
      const intensity = cfg.intensity;
      phase += dt * (0.18 + metrics.energy * 2.2 + beatPower * 0.9);

      if (metrics.isBeatFrame) {
        beatCount += 1;
        const waveColor =
          beatCount % 3 === 0 ? pal.highlight : beatCount % 2 === 0 ? pal.secondary : pal.primary;
        shockwaves.push({
          radius: Math.min(width, height) * 0.12,
          alpha: (cfg.gentleMode ? 0.38 : 0.72) * intensity,
          color: waveColor,
          lineWidth: cfg.gentleMode ? 3 : 6,
        });
        if (shockwaves.length > 10) {
          shockwaves.shift();
        }
      }

      // Base room wash
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgbToCss(pal.background, 1);
      ctx.fillRect(0, 0, width, height);

      const minDim = Math.min(width, height);
      const maxDim = Math.max(width, height);

      ctx.globalCompositeOperation = 'screen';

      if (cfg.mode === 'aurora') {
        const orb1X = width * (0.5 + 0.26 * Math.cos(phase * 0.42));
        const orb1Y = height * (0.48 + 0.24 * Math.sin(phase * 0.34));
        const orb2X = width * (0.5 - 0.3 * Math.sin(phase * 0.31));
        const orb2Y = height * (0.52 + 0.25 * Math.cos(phase * 0.46));
        const orb3X = width * (0.5 + 0.22 * Math.sin(phase * 0.62 + 1.4));
        const orb3Y = height * (0.5 - 0.22 * Math.cos(phase * 0.51 + 0.7));

        drawRadialOrb(
          orb1X,
          orb1Y,
          maxDim * (0.55 + metrics.subBass * 0.28 + beatPower * 0.14),
          pal.primary,
          (0.45 + metrics.bass * 0.38 + beatPower * 0.2) * intensity,
        );
        drawRadialOrb(
          orb2X,
          orb2Y,
          maxDim * (0.48 + metrics.mid * 0.26),
          pal.secondary,
          (0.4 + metrics.mid * 0.42) * intensity,
        );
        drawRadialOrb(
          orb3X,
          orb3Y,
          maxDim * (0.4 + metrics.high * 0.24 + beatPower * 0.12),
          pal.tertiary,
          (0.32 + metrics.high * 0.42 + beatPower * 0.16) * intensity,
        );
        drawRadialOrb(
          width * 0.5,
          height * 0.5,
          minDim * (0.28 + beatPower * 0.36),
          pal.highlight,
          beatPower * (cfg.gentleMode ? 0.24 : 0.46) * intensity,
        );
      } else if (cfg.mode === 'zones') {
        const colors = [pal.primary, pal.secondary, pal.tertiary, pal.highlight];
        const shift = beatCount % colors.length;
        const zoneBands = [metrics.subBass, metrics.bass, metrics.mid, metrics.high];
        const coords = [
          [width * 0.2, height * 0.22],
          [width * 0.8, height * 0.22],
          [width * 0.2, height * 0.78],
          [width * 0.8, height * 0.78],
        ];

        for (let i = 0; i < 4; i += 1) {
          const [zx, zy] = coords[i];
          const c = colors[(i + shift) % colors.length];
          const val = zoneBands[i];
          const rad = maxDim * (0.44 + val * 0.28 + beatPower * 0.12);
          const alpha = (0.28 + val * 0.56 + beatPower * 0.18) * intensity;
          drawRadialOrb(zx, zy, rad, c, alpha);
        }

        // Center bridge glow linking the 4 room corners
        drawRadialOrb(
          width * 0.5,
          height * 0.5,
          minDim * (0.42 + metrics.energy * 0.25),
          colors[shift],
          (0.18 + metrics.energy * 0.34) * intensity,
        );
      } else if (cfg.mode === 'halo') {
        // Ambient wash behind halo
        drawRadialOrb(
          width * 0.5,
          height * 0.5,
          maxDim * (0.62 + metrics.bass * 0.25),
          pal.primary,
          (0.28 + metrics.bass * 0.38) * intensity,
        );
        drawRadialOrb(
          width * (0.5 + 0.22 * Math.cos(phase * 0.5)),
          height * (0.5 + 0.18 * Math.sin(phase * 0.5)),
          maxDim * 0.45,
          pal.secondary,
          (0.25 + metrics.mid * 0.35) * intensity,
        );

        // Expanding beat shockwaves
        for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
          const wave = shockwaves[i];
          wave.radius += dt * maxDim * (0.52 + metrics.energy * 0.35);
          wave.alpha *= Math.exp(-dt * 2.1);
          if (wave.alpha < 0.01 || wave.radius > maxDim * 0.95) {
            shockwaves.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = rgbToCss(wave.color, wave.alpha);
          ctx.lineWidth = wave.lineWidth;
          ctx.beginPath();
          ctx.arc(width * 0.5, height * 0.5, wave.radius, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 64-band circular glowing spectrum halo
        const baseRadius = minDim * (0.19 + metrics.subBass * 0.06 + beatPower * 0.04);
        const barMax = minDim * 0.22;
        const bands = metrics.spectrum.length;

        ctx.lineCap = 'round';
        for (let i = 0; i < bands; i += 1) {
          const t = i / bands;
          const angle = t * Math.PI * 2 - Math.PI / 2 + phase * 0.12;
          const amp = metrics.spectrum[i];
          const innerR = baseRadius;
          const outerR = baseRadius + (0.08 + amp * 0.92) * barMax;

          const x1 = width * 0.5 + Math.cos(angle) * innerR;
          const y1 = height * 0.5 + Math.sin(angle) * innerR;
          const x2 = width * 0.5 + Math.cos(angle) * outerR;
          const y2 = height * 0.5 + Math.sin(angle) * outerR;

          const bandColor = i < 20 ? pal.primary : i < 44 ? pal.secondary : pal.tertiary;
          ctx.strokeStyle = rgbToCss(bandColor, (0.35 + amp * 0.65) * intensity);
          ctx.lineWidth = Math.max(2.5, (minDim / bands) * 1.45);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      } else if (cfg.mode === 'pulse') {
        const activeSide = beatCount % 2 === 0;
        const leftColor = activeSide ? pal.primary : pal.secondary;
        const rightColor = activeSide ? pal.secondary : pal.tertiary;

        const leftEnergy = (0.2 + metrics.bass * 0.6 + (activeSide ? beatPower * 0.55 : 0)) * intensity;
        const rightEnergy = (0.2 + metrics.mid * 0.6 + (!activeSide ? beatPower * 0.55 : 0)) * intensity;

        drawRadialOrb(width * 0.24, height * 0.5, maxDim * (0.52 + beatPower * 0.18), leftColor, leftEnergy);
        drawRadialOrb(width * 0.76, height * 0.5, maxDim * (0.52 + beatPower * 0.18), rightColor, rightEnergy);

        // Sweeping stage spotlight beams
        const beamCount = 3;
        for (let b = 0; b < beamCount; b += 1) {
          const bx = width * (0.2 + b * 0.3 + 0.08 * Math.sin(phase * 0.8 + b * 1.7));
          const beamW = width * (0.14 + metrics.high * 0.14);
          const grad = ctx.createLinearGradient(bx, 0, bx, height);
          const beamColor = b === 0 ? pal.primary : b === 1 ? pal.highlight : pal.secondary;
          const beamAlpha = (0.14 + beatPower * (cfg.gentleMode ? 0.22 : 0.45) + metrics.high * 0.2) * intensity;
          grad.addColorStop(0, rgbToCss(beamColor, beamAlpha));
          grad.addColorStop(0.65, rgbToCss(beamColor, beamAlpha * 0.35));
          grad.addColorStop(1, rgbToCss(beamColor, 0));
          ctx.fillStyle = grad;
          ctx.fillRect(bx - beamW * 0.5, 0, beamW, height);
        }

        // Beat flash overlay (capped in gentleMode for eye comfort)
        if (beatPower > 0.15) {
          const flashCap = cfg.gentleMode ? 0.14 : 0.34;
          drawRadialOrb(
            width * 0.5,
            height * 0.5,
            maxDim * 0.85,
            pal.highlight,
            Math.min(flashCap, beatPower * flashCap) * intensity,
          );
        }
      } else if (cfg.mode === 'lava') {
        // Multi-ribbon flowing aurora curtains
        const layers = [
          { color: pal.primary, yBase: 0.34, amp: 0.14 + metrics.bass * 0.18, speed: 0.45, alpha: 0.52 },
          { color: pal.secondary, yBase: 0.54, amp: 0.16 + metrics.mid * 0.18, speed: -0.38, alpha: 0.48 },
          { color: pal.tertiary, yBase: 0.72, amp: 0.12 + metrics.high * 0.16, speed: 0.55, alpha: 0.42 },
        ];

        for (let l = 0; l < layers.length; l += 1) {
          const layer = layers[l];
          const ribbonH = height * (0.38 + beatPower * 0.14);
          ctx.beginPath();
          const steps = 20;
          for (let s = 0; s <= steps; s += 1) {
            const rx = (s / steps) * width;
            const wave =
              Math.sin(s * 0.42 + phase * layer.speed + l * 1.9) * height * layer.amp +
              Math.cos(s * 0.25 - phase * 0.3) * height * 0.05;
            const ry = height * layer.yBase + wave;
            if (s === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          }
          ctx.lineTo(width, height);
          ctx.lineTo(0, height);
          ctx.closePath();

          const grad = ctx.createLinearGradient(0, height * (layer.yBase - 0.22), 0, height * (layer.yBase + 0.45));
          const a = Math.min(0.85, (layer.alpha + metrics.energy * 0.35 + beatPower * 0.18) * intensity);
          grad.addColorStop(0, rgbToCss(layer.color, a));
          grad.addColorStop(0.55, rgbToCss(layer.color, a * 0.42));
          grad.addColorStop(1, rgbToCss(layer.color, 0));
          ctx.fillStyle = grad;
          ctx.fill();

          drawRadialOrb(
            width * (0.5 + 0.28 * Math.sin(phase * 0.4 + l)),
            height * layer.yBase,
            ribbonH,
            layer.color,
            a * 0.4,
          );
        }
      }

      // Subtle floating light motes driven by high frequencies
      const moteColors = [pal.primary, pal.secondary, pal.highlight];
      for (let i = 0; i < motes.length; i += 1) {
        const m = motes[i];
        const speedBoost = 1 + metrics.energy * 3.5 + beatPower * 2;
        m.x += m.vx * dt * speedBoost;
        m.y += m.vy * dt * speedBoost;
        if (m.y < -0.05) {
          m.y = 1.05;
          m.x = Math.random();
        }
        if (m.x < -0.05) m.x = 1.05;
        if (m.x > 1.05) m.x = -0.05;

        const r = m.size * (1 + metrics.high * 1.4 + beatPower * 0.8);
        const alpha = (0.14 + metrics.high * 0.55 + beatPower * 0.25) * intensity;
        drawRadialOrb(m.x * width, m.y * height, r * 3.5, moteColors[m.colorIndex], alpha);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [audioEngine]);

  return (
    <canvas
      ref={canvasRef}
      onClick={onCanvasTap}
      className="fixed inset-0 h-full w-full cursor-pointer touch-manipulation"
      aria-label="Music reactive ambient light canvas"
    />
  );
}
