export const STAGE_VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const STAGE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform int uMode;
uniform float uSubBass;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uEnergy;
uniform float uBeat;
uniform float uSnare;
uniform float uBuildup;
uniform float uDrop;
uniform float uBeatCount;
uniform float uSnareCount;
uniform float uIntensity;
uniform float uGentle;
uniform int uZoneRole;
uniform float uPeerSlot;
uniform float uPeerTotal;

uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uTertiary;
uniform vec3 uBackground;
uniform vec3 uHighlight;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    value += amp * noise(p);
    p *= 2.04;
    amp *= 0.5;
  }
  return value;
}

float laserBeam(vec2 p, vec2 origin, float angle, float width, float spread) {
  vec2 rel = p - origin;
  float c = cos(angle);
  float s = sin(angle);
  vec2 rot = vec2(c * rel.x - s * rel.y, s * rel.x + c * rel.y);
  // Only project forward from truss origin
  float forward = smoothstep(-0.02, 0.15, -rot.y);
  float cone = abs(rot.x) / (width + max(0.0, -rot.y) * spread);
  float core = exp(-cone * cone * 10.0);
  float halo = exp(-cone * 2.2) * 0.45;
  return (core + halo) * forward;
}

vec3 renderLasers(vec2 p) {
  float haze = fbm(p * 1.9 + vec2(uTime * 0.12, -uTime * 0.08));
  vec3 col = uBackground + uPrimary * haze * (0.14 + uBass * 0.25);

  float tensionNarrow = 1.0 - uBuildup * 0.58;
  float dropBoost = 1.0 + uDrop * (1.0 - uGentle * 0.55) * 1.4;
  float beatPulse = 0.45 + uBeat * 0.75 + uHigh * 0.35;

  // Overhead laser fan rays
  for (int i = 0; i < 7; i++) {
    float fi = float(i) - 3.0;
    float baseAngle = fi * 0.23 * tensionNarrow + sin(uTime * (0.9 + uBuildup * 1.6) + fi * 0.6) * (0.12 + uMid * 0.16);
    float beam = laserBeam(p, vec2(fi * 0.12 * tensionNarrow, 0.96), baseAngle, 0.011, 0.032 + uDrop * 0.05);
    vec3 beamCol = mod(float(i) + uBeatCount, 2.0) < 0.5 ? uPrimary : uSecondary;
    if (i == 3) beamCol = mix(uTertiary, uHighlight, uDrop * 0.7);
    col += beamCol * beam * beatPulse * dropBoost * (0.45 + haze * 0.7);
  }

  // Sweeping horizontal laser horizon sheet
  float horizonY = -0.18 + sin(uTime * 1.4) * (0.18 + uMid * 0.22);
  float sheetDist = abs(p.y - horizonY + sin(p.x * (4.0 + uHigh * 6.0) + uTime * 3.0) * 0.025);
  float sheet = exp(-sheetDist * (42.0 - uSnare * 18.0));
  col += mix(uSecondary, uHighlight, uSnare) * sheet * (0.28 + uSnare * 0.8 + uDrop * 0.6);

  return col;
}

vec3 renderMatrix(vec2 p, vec2 uv) {
  vec2 grid = vec2(16.0, 10.0);
  vec2 cell = floor(uv * grid);
  vec2 f = fract(uv * grid) - 0.5;
  float cellDist = length(max(abs(f) - 0.22, 0.0));
  float ledMask = 1.0 - smoothstep(0.08, 0.22, cellDist);

  float nx = cell.x / grid.x;
  float ny = cell.y / grid.y;

  // Spectrum & chase wave across LED columns
  float wave = 0.5 + 0.5 * sin(nx * 6.283 + uTime * 2.4 + ny * 2.0);
  float colHeight = clamp(0.18 + uSubBass * 0.45 * (1.0 - abs(nx - 0.5) * 1.4) + uMid * 0.45 * wave + uHigh * 0.35 * hash21(vec2(cell.x, floor(uTime * 12.0))), 0.0, 1.0);
  float barActive = smoothstep(ny - 0.12, ny + 0.04, colHeight);

  // Left-to-right snare strobe chase
  float chaseCol = mod(uSnareCount + uBeatCount, grid.x);
  float chaseHit = exp(-abs(cell.x - chaseCol) * 0.75) * (uSnare * 0.9 + uBeat * 0.5);

  // Blinder cells on drop
  float blinder = uDrop * (1.0 - uGentle * 0.65) * 0.85;

  vec3 ledColor = mix(uPrimary, uSecondary, nx);
  ledColor = mix(ledColor, uTertiary, sin(ny * 3.14 + uTime) * 0.5 + 0.5);
  ledColor = mix(ledColor, uHighlight, clamp(chaseHit + blinder, 0.0, 1.0));

  float activeLevel = clamp(barActive * (0.35 + uEnergy * 0.85) + chaseHit + blinder, 0.05, 1.4);
  // Soft ambient glow between diodes + sharp diode cores
  vec3 ambientSpill = ledColor * activeLevel * 0.22;
  vec3 diodeCore = ledColor * ledMask * activeLevel * 1.25;
  return uBackground * 0.7 + ambientSpill + diodeCore + uPrimary * 0.08 * (1.0 - length(p) * 0.4);
}

vec3 renderTunnel(vec2 p) {
  float rotAngle = uTime * 0.35 + sin(uTime * 0.7) * uMid * 0.45;
  float c = cos(rotAngle);
  float s = sin(rotAngle);
  vec2 rp = mat2(c, -s, s, c) * p;

  // Hexagonal / octagonal distortion
  float r = length(rp) + 0.001;
  float a = atan(rp.y, rp.x);
  float poly = cos(floor(0.5 + a / 1.0472) * 1.0472 - a) * r;
  float depth = 0.65 / (poly + 0.06);

  float travel = depth + uTime * (1.4 + uEnergy * 2.8 + uBuildup * 3.2 + uDrop * 4.0);
  float rings = abs(fract(travel * 0.55) - 0.5);
  float spokes = abs(fract(a / 6.28318 * 12.0 + sin(depth * 0.4 + uTime) * 0.25) - 0.5);

  float ringGlow = exp(-rings * (14.0 - uBeat * 6.0));
  float spokeGlow = exp(-spokes * 16.0);

  vec3 wallCol = mix(uPrimary, uSecondary, 0.5 + 0.5 * sin(travel * 0.4));
  wallCol = mix(wallCol, uTertiary, 0.5 + 0.5 * cos(a * 3.0 + uTime));

  float fogFade = smoothstep(0.02, 0.42, r);
  float coreFlash = exp(-r * (4.5 - uBeat * 2.0 - uDrop * 2.2));

  vec3 col = uBackground;
  col += wallCol * (ringGlow * (0.55 + uBass * 0.9) + spokeGlow * (0.3 + uHigh * 0.7)) * fogFade;
  col += mix(uPrimary, uHighlight, 0.65 + uDrop * 0.35) * coreFlash * (0.35 + uBeat * 0.7 + uDrop * 0.9);
  return col;
}

vec3 renderMonolith(vec2 p) {
  float mist = fbm(vec2(p.x * 2.2, p.y * 1.6 - uTime * 0.25));
  vec3 col = uBackground * 0.5 + uPrimary * mist * (0.08 + uSubBass * 0.22);

  // Monumental brutalist pillars framing the stage
  for (int i = -2; i <= 2; i++) {
    float fi = float(i);
    float px = fi * 0.34 + sin(uTime * 0.3 + fi) * 0.02 * uMid;
    float pillarW = 0.085 - abs(fi) * 0.01;
    float d = abs(p.x - px);
    float body = 1.0 - smoothstep(pillarW * 0.6, pillarW, d);
    float edge = exp(-abs(d - pillarW) * 65.0);

    float activeHit = mod(abs(fi) + uBeatCount, 2.0) < 0.5 ? uBeat : uSnare;
    float flash = mix(activeHit, 1.0, uDrop);
    // Stark industrial white-silver on buildup, vivid color flood on drop
    vec3 pillarCol = mix(uPrimary, uSecondary, abs(fi) * 0.45);
    pillarCol = mix(pillarCol, vec3(0.95), uBuildup * (1.0 - uGentle * 0.6) * 0.75);
    pillarCol = mix(pillarCol, uHighlight, uDrop * 0.65);

    col *= (1.0 - body * 0.75);
    col += pillarCol * edge * (0.35 + flash * 0.95);
    col += pillarCol * body * (0.06 + flash * 0.42) * smoothstep(-0.9, 0.6, p.y);
  }

  // Horizon stage floor reflection
  float floorMask = smoothstep(-0.35, -0.95, p.y);
  col += mix(uPrimary, uHighlight, uDrop) * floorMask * mist * (0.2 + uBass * 0.5 + uDrop * 0.7);
  return col;
}

vec3 renderArena(vec2 p) {
  float haze = fbm(p * 2.1 + vec2(0.0, uTime * 0.14));
  vec3 col = uBackground + uPrimary * haze * (0.12 + uSubBass * 0.22);

  // 4 phased moving-head spot cones
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float ox = -0.68 + fi * 0.45;
    float swing = sin(uTime * (1.0 + fi * 0.18 + uBuildup * 1.4) + fi * 1.3) * (0.48 + uMid * 0.25);
    float spot = laserBeam(p, vec2(ox, 1.02), swing, 0.045, 0.18 + uBass * 0.14);

    vec3 spotCol = i == 0 ? uPrimary : i == 1 ? uSecondary : i == 2 ? uTertiary : uPrimary;
    float pulse = mod(fi + uBeatCount, 2.0) < 0.5 ? (0.45 + uBeat * 0.85) : (0.45 + uSnare * 0.85);
    col += spotCol * spot * pulse * (0.55 + haze * 0.75);

    // Top blinder lamp fixture glow
    float blinderDist = length(p - vec2(ox, 0.86));
    float blinderGlow = exp(-blinderDist * (9.0 - uDrop * 4.5));
    col += mix(spotCol, uHighlight, 0.7) * blinderGlow * (0.2 + uBeat * 0.55 + uDrop * (1.0 - uGentle * 0.6));
  }
  return col;
}

vec3 renderAurora(vec2 p) {
  vec2 q = vec2(fbm(p * 1.4 + uTime * 0.18), fbm(p * 1.4 + vec2(4.2, 1.7) - uTime * 0.14));
  vec2 r = vec2(fbm(p * 1.8 + 2.2 * q + vec2(uTime * 0.1)), fbm(p * 1.8 + 2.0 * q - vec2(uTime * 0.09)));
  float f = fbm(p * 1.5 + r * (1.2 + uBass * 0.8));

  vec3 col = mix(uBackground, uPrimary, smoothstep(0.15, 0.7, f));
  col = mix(col, uSecondary, smoothstep(0.35, 0.88, q.x) * (0.55 + uMid * 0.45));
  col = mix(col, uTertiary, smoothstep(0.42, 0.95, r.y) * (0.45 + uHigh * 0.55));
  float centerBloom = exp(-length(p) * (1.9 - uBeat * 0.55));
  col += uHighlight * centerBloom * (uBeat * 0.28 + uDrop * 0.35) * (1.0 - uGentle * 0.45);
  return col;
}

vec3 sampleMode(vec2 p, vec2 uv) {
  if (uMode == 0) return renderLasers(p);
  if (uMode == 1) return renderMatrix(p, uv);
  if (uMode == 2) return renderTunnel(p);
  if (uMode == 3) return renderMonolith(p);
  if (uMode == 4) return renderArena(p);
  return renderAurora(p);
}

void main() {
  vec2 uv = vUv;
  // Spatial left/right viewport mapping for synced multi-device party rigs
  if (uZoneRole == 1) {
    uv.x = uv.x * 0.52;
  } else if (uZoneRole == 2) {
    uv.x = 0.48 + uv.x * 0.52;
  }

  vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
  vec2 p = (uv * 2.0 - 1.0) * aspect;

  // Bass kick subtle camera punch
  float zoom = 1.0 - uBeat * (0.035 - uGentle * 0.02) - uDrop * 0.05;
  p *= zoom;

  // Chromatic RGB split on drops and heavy snare hits
  float splitAmount = (uDrop * 0.018 + uSnare * 0.004) * (1.0 - uGentle * 0.8);
  vec3 color;
  if (splitAmount > 0.001) {
    vec2 dir = normalize(p + vec2(0.0001)) * splitAmount;
    color.r = sampleMode(p + dir, uv + dir * 0.35).r;
    color.g = sampleMode(p, uv).g;
    color.b = sampleMode(p - dir, uv - dir * 0.35).b;
  } else {
    color = sampleMode(p, uv);
  }

  // Multi-device Chase Fixture modulation
  if (uZoneRole == 3 && uPeerTotal > 1.0) {
    float activeSlot = mod(uBeatCount + floor(uSnareCount * 0.5), uPeerTotal);
    float isMySlot = 1.0 - step(0.5, abs(activeSlot - uPeerSlot));
    color *= mix(0.28, 1.35, isMySlot);
  }

  // Gentle mode ceiling + global intensity brightness
  float gentleCap = mix(1.25, 0.92, uGentle);
  color = min(color, vec3(gentleCap)) * uIntensity;

  // Soft stage vignette
  float vignette = 1.0 - smoothstep(0.75, 1.65, length((vUv * 2.0 - 1.0) * vec2(0.85, 0.95)));
  color *= mix(0.68, 1.0, vignette);

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;
