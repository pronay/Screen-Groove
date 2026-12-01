import { useEffect, useRef } from 'react';
import type { AudioMetrics, ColorPalette, LightConfig, PartyRole } from '../types/music';
import { lerpPalette, rgbToCss } from '../utils/colorExtractor';
import { STAGE_FRAGMENT_SHADER, STAGE_VERTEX_SHADER } from '../webgl/stageShaders';

interface StageCanvasProps {
  sampleMetrics: (nowMs: number) => AudioMetrics;
  palette: ColorPalette;
  config: LightConfig;
  zoneRole: PartyRole;
  peerSlot: number;
  peerTotal: number;
  onMetricsSample?: (metrics: AudioMetrics) => void;
  onCanvasTap?: () => void;
}

const MODE_INDEX: Record<LightConfig['mode'], number> = {
  lasers: 0,
  matrix: 1,
  tunnel: 2,
  monolith: 3,
  arena: 4,
  aurora: 5,
};

const ROLE_INDEX: Record<PartyRole, number> = {
  sync: 0,
  left: 1,
  right: 2,
  chase: 3,
};

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, STAGE_VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, STAGE_FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export function StageCanvas({
  sampleMetrics,
  palette,
  config,
  zoneRole,
  peerSlot,
  peerTotal,
  onMetricsSample,
  onCanvasTap,
}: StageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sampleMetricsRef = useRef(sampleMetrics);
  const targetPaletteRef = useRef(palette);
  const currentPaletteRef = useRef(palette);
  const configRef = useRef(config);
  const roleRef = useRef({ zoneRole, peerSlot, peerTotal });
  const onMetricsRef = useRef(onMetricsSample);

  sampleMetricsRef.current = sampleMetrics;
  targetPaletteRef.current = palette;
  configRef.current = config;
  roleRef.current = { zoneRole, peerSlot, peerTotal };
  onMetricsRef.current = onMetricsSample;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });

    const program = gl ? createProgram(gl) : null;
    const ctx2d = !gl || !program ? canvas.getContext('2d') : null;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let renderScale = Math.min(window.devicePixelRatio || 1, 1.5);
    let slowFrameCount = 0;

    let phase = 0;
    let beatCount = 0;
    let snareCount = 0;
    let lastFrameMs = performance.now();
    let lastUiReportMs = 0;

    let vao: WebGLVertexArrayObject | null = null;
    let vbo: WebGLBuffer | null = null;
    const uniforms: Record<string, WebGLUniformLocation | null> = {};

    if (gl && program) {
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );
      const posLoc = gl.getAttribLocation(program, 'aPosition');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      const names = [
        'uResolution',
        'uTime',
        'uMode',
        'uSubBass',
        'uBass',
        'uMid',
        'uHigh',
        'uEnergy',
        'uBeat',
        'uSnare',
        'uBuildup',
        'uDrop',
        'uBeatCount',
        'uSnareCount',
        'uIntensity',
        'uGentle',
        'uZoneRole',
        'uPeerSlot',
        'uPeerTotal',
        'uPrimary',
        'uSecondary',
        'uTertiary',
        'uBackground',
        'uHighlight',
      ];
      for (const name of names) {
        uniforms[name] = gl.getUniformLocation(program, name);
      }
    }

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * renderScale));
      canvas.height = Math.max(1, Math.floor(height * renderScale));
      if (gl) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      } else if (ctx2d) {
        ctx2d.setTransform(renderScale, 0, 0, renderScale, 0, 0);
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const renderFrame = (nowMs: number) => {
      const rawDt = (nowMs - lastFrameMs) / 1000;
      const dt = Math.min(0.05, Math.max(0.004, rawDt));
      lastFrameMs = nowMs;

      // Dynamic resolution scaling keeps mobile GPUs locked near 60 FPS
      if (rawDt > 0.028) {
        slowFrameCount += 1;
        if (slowFrameCount > 24 && renderScale > 0.75) {
          renderScale = Math.max(0.7, renderScale - 0.25);
          slowFrameCount = 0;
          resize();
        }
      } else {
        slowFrameCount = Math.max(0, slowFrameCount - 1);
      }

      const cfg = configRef.current;
      const metrics = sampleMetricsRef.current(nowMs);

      if (nowMs - lastUiReportMs > 65) {
        lastUiReportMs = nowMs;
        onMetricsRef.current?.(metrics);
      }

      currentPaletteRef.current = lerpPalette(
        currentPaletteRef.current,
        targetPaletteRef.current,
        1 - Math.exp(-dt * 2.8),
      );
      const pal = currentPaletteRef.current;

      const beatPower = cfg.gentleMode ? metrics.beat * 0.55 : metrics.beat;
      const dropPower = cfg.gentleMode ? metrics.drop * 0.45 : metrics.drop;
      phase += dt * (0.2 + metrics.energy * 2.2 + beatPower * 0.8 + metrics.buildup * 1.4 + dropPower * 1.1);

      if (metrics.isBeatFrame) beatCount += 1;
      if (metrics.isSnareFrame) snareCount += 1;

      if (gl && program) {
        gl.useProgram(program);
        gl.bindVertexArray(vao);

        gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uTime, phase);
        gl.uniform1i(uniforms.uMode, MODE_INDEX[cfg.mode] ?? 0);
        gl.uniform1f(uniforms.uSubBass, metrics.subBass);
        gl.uniform1f(uniforms.uBass, metrics.bass);
        gl.uniform1f(uniforms.uMid, metrics.mid);
        gl.uniform1f(uniforms.uHigh, metrics.high);
        gl.uniform1f(uniforms.uEnergy, metrics.energy);
        gl.uniform1f(uniforms.uBeat, beatPower);
        gl.uniform1f(uniforms.uSnare, cfg.gentleMode ? metrics.snare * 0.5 : metrics.snare);
        gl.uniform1f(uniforms.uBuildup, metrics.buildup);
        gl.uniform1f(uniforms.uDrop, dropPower);
        gl.uniform1f(uniforms.uBeatCount, beatCount);
        gl.uniform1f(uniforms.uSnareCount, snareCount);
        gl.uniform1f(uniforms.uIntensity, cfg.intensity);
        gl.uniform1f(uniforms.uGentle, cfg.gentleMode ? 1.0 : 0.0);

        const role = roleRef.current;
        gl.uniform1i(uniforms.uZoneRole, ROLE_INDEX[role.zoneRole] ?? 0);
        gl.uniform1f(uniforms.uPeerSlot, role.peerSlot);
        gl.uniform1f(uniforms.uPeerTotal, Math.max(1, role.peerTotal));

        gl.uniform3f(uniforms.uPrimary, pal.primary.r / 255, pal.primary.g / 255, pal.primary.b / 255);
        gl.uniform3f(uniforms.uSecondary, pal.secondary.r / 255, pal.secondary.g / 255, pal.secondary.b / 255);
        gl.uniform3f(uniforms.uTertiary, pal.tertiary.r / 255, pal.tertiary.g / 255, pal.tertiary.b / 255);
        gl.uniform3f(uniforms.uBackground, pal.background.r / 255, pal.background.g / 255, pal.background.b / 255);
        gl.uniform3f(uniforms.uHighlight, pal.highlight.r / 255, pal.highlight.g / 255, pal.highlight.b / 255);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (ctx2d) {
        // Minimal 2D fallback if WebGL2 is unavailable
        ctx2d.globalCompositeOperation = 'source-over';
        ctx2d.fillStyle = rgbToCss(pal.background, 1);
        ctx2d.fillRect(0, 0, width, height);
        ctx2d.globalCompositeOperation = 'screen';

        const r = Math.max(width, height) * (0.55 + metrics.bass * 0.3 + dropPower * 0.2);
        const grad = ctx2d.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, r);
        grad.addColorStop(0, rgbToCss(pal.primary, (0.45 + beatPower * 0.45) * cfg.intensity));
        grad.addColorStop(1, rgbToCss(pal.secondary, 0));
        ctx2d.fillStyle = grad;
        ctx2d.fillRect(0, 0, width, height);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (gl) {
        if (vbo) gl.deleteBuffer(vbo);
        if (vao) gl.deleteVertexArray(vao);
        if (program) gl.deleteProgram(program);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      onClick={onCanvasTap}
      className="fixed inset-0 h-full w-full cursor-pointer touch-manipulation"
      aria-label="Music reactive stage lighting canvas"
    />
  );
}
