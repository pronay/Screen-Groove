import { useEffect, useRef } from 'react';
import type { AudioMetrics, ColorPalette, LightConfig, LightMode, PartyRole } from '../types/music';
import { lerpPalette, rgbToCss } from '../utils/colorExtractor';
import { buildFragmentShader, STAGE_VERTEX_SHADER } from '../webgl/stageShaders';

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

interface CachedProgram {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

const ROLE_INDEX: Record<PartyRole, number> = {
  sync: 0,
  left: 1,
  right: 2,
  chase: 3,
};

const UNIFORM_NAMES = [
  'uResolution',
  'uTime',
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
  'uSharpness',
  'uZoneRole',
  'uPeerSlot',
  'uPeerTotal',
  'uSpectrumTex',
  'uPrimary',
  'uSecondary',
  'uTertiary',
  'uBackground',
  'uHighlight',
];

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

function buildModeProgram(gl: WebGL2RenderingContext, mode: LightMode): CachedProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, STAGE_VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, buildFragmentShader(mode));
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

  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  for (const name of UNIFORM_NAMES) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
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
      antialias: true,
      powerPreference: 'high-performance',
    });

    const ctx2d = !gl ? canvas.getContext('2d') : null;
    const programCache = new Map<LightMode, CachedProgram>();

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let renderScale = Math.min(window.devicePixelRatio || 1, 2.5);
    let slowFrameCount = 0;

    let phase = 0;
    let beatCount = 0;
    let snareCount = 0;
    let lastFrameMs = performance.now();
    let lastUiReportMs = 0;

    let vao: WebGLVertexArrayObject | null = null;
    let vbo: WebGLBuffer | null = null;
    let specTex: WebGLTexture | null = null;
    const specBytes = new Uint8Array(64);

    if (gl) {
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );

      // Build initial mode shader and bind vertex attribute location 0
      const initial = buildModeProgram(gl, configRef.current.mode);
      if (initial) {
        programCache.set(configRef.current.mode, initial);
        const posLoc = gl.getAttribLocation(initial.program, 'aPosition');
        if (posLoc >= 0) {
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
        }
      }

      specTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, specTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 1, 0, gl.RED, gl.UNSIGNED_BYTE, specBytes);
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

    const getProgramForMode = (mode: LightMode): CachedProgram | null => {
      if (!gl) return null;
      const existing = programCache.get(mode);
      if (existing) return existing;
      const built = buildModeProgram(gl, mode);
      if (built) {
        const posLoc = gl.getAttribLocation(built.program, 'aPosition');
        if (posLoc >= 0) {
          gl.bindVertexArray(vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
        }
        programCache.set(mode, built);
      }
      return built;
    };

    const renderFrame = (nowMs: number) => {
      const rawDt = (nowMs - lastFrameMs) / 1000;
      const dt = Math.min(0.05, Math.max(0.004, rawDt));
      lastFrameMs = nowMs;

      // Only ease resolution down if framerate drops significantly below 35 FPS, keeping >= 1.0x crispness.
      if (rawDt > 0.032) {
        slowFrameCount += 1;
        if (slowFrameCount > 30 && renderScale > 1.0) {
          renderScale = Math.max(1.0, renderScale - 0.25);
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
      const audioMotion =
        metrics.energy * 2.4 +
        beatPower * 0.95 +
        metrics.snare * 0.45 +
        metrics.buildup * 1.6 +
        dropPower * 1.2;
      phase += dt * audioMotion;

      if (metrics.isBeatFrame) beatCount += 1;
      if (metrics.isSnareFrame) snareCount += 1;

      const activeProgram = getProgramForMode(cfg.mode);

      if (gl && activeProgram && specTex) {
        for (let i = 0; i < 64; i += 1) {
          const val = i < metrics.spectrum.length ? metrics.spectrum[i] : 0;
          specBytes[i] = Math.max(0, Math.min(255, Math.round(val * 255)));
        }

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, specTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RED, gl.UNSIGNED_BYTE, specBytes);

        const { program, uniforms } = activeProgram;
        gl.useProgram(program);
        gl.bindVertexArray(vao);

        gl.uniform1i(uniforms.uSpectrumTex, 0);
        gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uTime, phase);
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
        gl.uniform1f(uniforms.uSharpness, cfg.sharpness);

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
        if (specTex) gl.deleteTexture(specTex);
        if (vbo) gl.deleteBuffer(vbo);
        if (vao) gl.deleteVertexArray(vao);
        for (const cached of programCache.values()) {
          gl.deleteProgram(cached.program);
        }
        programCache.clear();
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
