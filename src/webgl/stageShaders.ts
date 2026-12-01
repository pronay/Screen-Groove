import type { LightMode } from '../types/music';

export const STAGE_VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const SHARED_PREAMBLE = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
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
uniform float uSharpness;
uniform int uZoneRole;
uniform float uPeerSlot;
uniform float uPeerTotal;
uniform sampler2D uSpectrumTex;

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

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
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

float sampleSpec(float x) {
  return texture(uSpectrumTex, vec2(clamp(x, 0.01, 0.99), 0.5)).r;
}

float pxAA(float d) {
  return max(fwidth(d), 1.2 / max(1.0, uResolution.y));
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.00001), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

float sdPolygon(vec2 p, float r, int sides) {
  float an = 6.2831853 / float(sides);
  float a = atan(p.y, p.x);
  float sector = mod(a + an * 0.5, an) - an * 0.5;
  return length(p) * cos(sector) - r;
}

float gridAA(float coord, float linePixels) {
  float fw = max(fwidth(coord), 0.0001);
  float distPx = abs(fract(coord - 0.5) - 0.5) / fw;
  return 1.0 - smoothstep(linePixels - 0.75, linePixels + 0.75, distPx);
}

vec3 crispVector(float dist, float halfWidth, vec3 coreCol, vec3 glowCol, float glowAmp) {
  float edge = dist - halfWidth;
  float fw = pxAA(edge);
  float core = 1.0 - smoothstep(-fw, fw, edge);
  float glowFalloff = mix(14.0, 58.0, uSharpness);
  float glow = exp(-max(edge, 0.0) * glowFalloff) * glowAmp * mix(1.0, 0.45, uSharpness);
  return coreCol * core + glowCol * glow * (1.0 - core * 0.65);
}

vec3 crispFill(float dist, vec3 fillCol, vec3 edgeCol, float edgeWidth) {
  float fw = pxAA(dist);
  float fill = 1.0 - smoothstep(-fw, fw, dist);
  float border = 1.0 - smoothstep(-fw, fw, abs(dist) - edgeWidth);
  return fillCol * fill + edgeCol * border;
}
`;

const SHARED_MAIN = `
void main() {
  vec2 uv = vUv;
  if (uZoneRole == 1) {
    uv.x = uv.x * 0.52;
  } else if (uZoneRole == 2) {
    uv.x = 0.48 + uv.x * 0.52;
  }

  vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
  vec2 p = (uv * 2.0 - 1.0) * aspect;

  float zoom = 1.0 - uBeat * (0.032 - uGentle * 0.018) - uDrop * 0.045;
  p *= zoom;

  float splitAmount = (uDrop * 0.016 + uSnare * 0.0035) * (1.0 - uGentle * 0.8);
  vec3 color;
  if (splitAmount > 0.001) {
    vec2 dir = normalize(p + vec2(0.0001)) * splitAmount;
    color.r = renderEffect(p + dir, uv + dir * 0.35).r;
    color.g = renderEffect(p, uv).g;
    color.b = renderEffect(p - dir, uv - dir * 0.35).b;
  } else {
    color = renderEffect(p, uv);
  }

  if (uZoneRole == 3 && uPeerTotal > 1.0) {
    float activeSlot = mod(uBeatCount + floor(uSnareCount * 0.5), uPeerTotal);
    float isMySlot = 1.0 - step(0.5, abs(activeSlot - uPeerSlot));
    color *= mix(0.24, 1.35, isMySlot);
  }

  float gentleCap = mix(1.3, 0.92, uGentle);
  color = min(color, vec3(gentleCap)) * uIntensity;

  float vignette = 1.0 - smoothstep(0.95, 1.85, length((vUv * 2.0 - 1.0) * vec2(0.85, 0.95)));
  color *= mix(0.84, 1.0, vignette);

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

const MODE_SHADERS: Record<LightMode, string> = {
  lasers: `
vec3 renderEffect(vec2 p, vec2 uv) {
  float haze = fbm(p * 1.8 + vec2(uTime * 0.1, -uTime * 0.06)) * mix(1.0, 0.35, uSharpness);
  vec3 col = uBackground * 0.45 + uPrimary * haze * (0.08 + uBass * 0.16);

  float narrow = 1.0 - uBuildup * 0.56;
  float dropGain = 1.0 + uDrop * (1.0 - uGentle * 0.5) * 1.1;

  for (int i = 0; i < 9; i++) {
    float fi = float(i) - 4.0;
    vec2 origin = vec2(fi * 0.11 * narrow, 0.98);
    float angle = fi * 0.21 * narrow + sin(uTime * (0.85 + uBuildup * 1.5) + fi * 0.55) * (0.12 + uMid * 0.18);
    vec2 target = origin + vec2(sin(angle), -cos(angle)) * 3.2;
    float d = sdSegment(p, origin, target);
    vec3 rayCol = mod(float(i) + uBeatCount, 2.0) < 0.5 ? uPrimary : uSecondary;
    if (i == 4) rayCol = mix(uTertiary, uHighlight, uDrop * 0.8);
    float amp = (0.65 + uBeat * 0.65 + uHigh * 0.35) * dropGain;
    col += crispVector(d, 0.0028, mix(rayCol, uHighlight, 0.45), rayCol, 0.55) * amp;
  }

  // Dual razor horizontal scanner beams
  for (int j = 0; j < 2; j++) {
    float fj = float(j);
    float hy = -0.35 + fj * 0.7 + sin(uTime * (1.3 + fj * 0.5)) * (0.2 + uMid * 0.18);
    float wave = sin(p.x * (5.0 + uHigh * 6.0) + uTime * 4.0 + fj * 2.0) * (0.015 + uSnare * 0.025);
    float hd = abs(p.y - hy + wave);
    vec3 hCol = fj < 0.5 ? uSecondary : uTertiary;
    col += crispVector(hd, 0.0024, uHighlight, hCol, 0.5) * (0.4 + uSnare * 0.8 + uDrop * 0.6);
  }
  return col;
}
`,

  matrix: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec2 grid = vec2(16.0, 10.0);
  vec2 cell = floor(uv * grid);
  vec2 f = fract(uv * grid) - 0.5;
  float boxDist = sdBox(f, vec2(0.32)) - 0.06;
  float fw = pxAA(boxDist);
  float diode = 1.0 - smoothstep(-fw, fw, boxDist);
  float rim = 1.0 - smoothstep(-fw, fw, abs(boxDist) - 0.035);

  float nx = (cell.x + 0.5) / grid.x;
  float ny = (cell.y + 0.5) / grid.y;
  float specVal = sampleSpec(nx);

  float colHeight = clamp(0.12 + specVal * 0.95 + uBass * 0.25 * (1.0 - abs(nx - 0.5)), 0.0, 1.0);
  float activeBar = step(ny, colHeight);

  float chaseX = mod(uSnareCount + uBeatCount, grid.x);
  float chase = (1.0 - smoothstep(0.0, 1.5, abs(cell.x - chaseX))) * (uSnare * 0.95 + uBeat * 0.45);
  float blinder = uDrop * (1.0 - uGentle * 0.65) * 0.9;

  vec3 ledCol = mix(uPrimary, uSecondary, nx);
  ledCol = mix(ledCol, uTertiary, ny * 0.6);
  ledCol = mix(ledCol, uHighlight, clamp(chase + blinder, 0.0, 1.0));

  float lum = clamp(activeBar * (0.45 + uEnergy * 0.8) + chase + blinder, 0.04, 1.35);
  return uBackground * 0.25 + ledCol * (diode * lum + rim * 0.35 * lum);
}
`,

  arena: `
vec3 renderEffect(vec2 p, vec2 uv) {
  float haze = fbm(p * 1.9 + vec2(0.0, uTime * 0.12)) * mix(1.0, 0.35, uSharpness);
  vec3 col = uBackground * 0.4 + uPrimary * haze * 0.12;

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 origin = vec2(-0.72 + fi * 0.48, 1.02);
    float swing = sin(uTime * (0.95 + fi * 0.2 + uBuildup * 1.3) + fi * 1.35) * (0.45 + uMid * 0.25);
    vec2 dir = vec2(sin(swing), -cos(swing));
    vec2 rel = p - origin;
    float along = dot(rel, dir);
    float perp = abs(rel.x * dir.y - rel.y * dir.x);
    float coneRadius = 0.03 + max(0.0, along) * (0.14 + uBass * 0.09);
    float coneDist = max(perp - coneRadius, -along);

    vec3 spotCol = i == 0 ? uPrimary : i == 1 ? uSecondary : i == 2 ? uTertiary : uPrimary;
    float pulse = mod(fi + uBeatCount, 2.0) < 0.5 ? (0.45 + uBeat * 0.85) : (0.45 + uSnare * 0.85);
    float fill = (1.0 - smoothstep(-pxAA(coneDist), pxAA(coneDist), coneDist)) * 0.45;
    vec3 beamEdge = crispVector(abs(perp - coneRadius), 0.0025, uHighlight, spotCol, 0.5) * step(0.0, along);
    col += (spotCol * fill + beamEdge) * pulse;

    float lampDist = length(p - vec2(origin.x, 0.88)) - (0.045 + uBeat * 0.015);
    col += crispVector(abs(lampDist), 0.003, uHighlight, spotCol, 0.85) * (0.4 + uDrop * 0.9);
  }
  return col;
}
`,

  strobe: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec3 col = uBackground * 0.2;
  float gentleFade = 1.0 - uGentle * 0.55;

  // 6 horizontal truss strobe bars + vertical side bars
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float y = -0.68 + fi * 0.272;
    float activeSlot = mod(uBeatCount + uSnareCount, 6.0);
    float isHit = 1.0 - step(0.5, abs(activeSlot - fi));
    float mirrorHit = 1.0 - step(0.5, abs(mod(5.0 - activeSlot, 6.0) - fi));

    float barW = 0.42 + uBass * 0.35 + uDrop * 0.4;
    float d = sdBox(p - vec2(0.0, y), vec2(barW, 0.012));
    vec3 barCol = mod(fi, 2.0) < 0.5 ? uPrimary : uSecondary;
    if (uDrop > 0.35) barCol = mix(barCol, uHighlight, 0.75);

    float energyGate = clamp(0.14 + isHit * (uBeat * 0.95 + 0.2) + mirrorHit * uSnare * 0.8 + uDrop * 0.9, 0.08, 1.35) * gentleFade;
    col += crispVector(d, 0.003, uHighlight, barCol, 0.65) * energyGate;
  }

  // Left & Right vertical strobe towers
  for (int s = -1; s <= 1; s += 2) {
    float fs = float(s);
    float vx = fs * 0.95;
    float dVert = sdBox(p - vec2(vx, 0.0), vec2(0.014, 0.72));
    float sideHit = (s < 0 ? mod(uBeatCount, 2.0) : 1.0 - mod(uBeatCount, 2.0)) * uBeat + uSnare * 0.6 + uDrop * 0.8;
    col += crispVector(dVert, 0.003, uHighlight, s < 0 ? uPrimary : uTertiary, 0.65) * (0.18 + sideHit * gentleFade);
  }
  return col;
}
`,

  monolith: `
vec3 renderEffect(vec2 p, vec2 uv) {
  float mist = fbm(vec2(p.x * 2.0, p.y * 1.5 - uTime * 0.22)) * mix(1.0, 0.35, uSharpness);
  vec3 col = uBackground * 0.25 + uPrimary * mist * (0.06 + uSubBass * 0.16);

  for (int i = -2; i <= 2; i++) {
    float fi = float(i);
    float px = fi * 0.35 + sin(uTime * 0.35 + fi) * 0.015 * uMid;
    float pw = 0.085 - abs(fi) * 0.01;
    float ph = 0.76 - abs(fi) * 0.07;
    float d = sdBox(p - vec2(px, 0.04), vec2(pw, ph));

    float fw = pxAA(d);
    float body = 1.0 - smoothstep(-fw, fw, d);
    col *= (1.0 - body * 0.85);

    float hit = mod(abs(fi) + uBeatCount, 2.0) < 0.5 ? uBeat : uSnare;
    float flash = mix(0.25 + hit * 0.95, 1.25, uDrop);
    vec3 edgeCol = mix(uPrimary, uSecondary, abs(fi) * 0.45);
    edgeCol = mix(edgeCol, vec3(0.96), uBuildup * (1.0 - uGentle * 0.6) * 0.8);
    edgeCol = mix(edgeCol, uHighlight, uDrop * 0.6);

    col += crispVector(abs(d), 0.0035, mix(edgeCol, uHighlight, 0.65), edgeCol, 0.55) * flash;
  }

  // Razor horizon line across stage floor
  float floorLine = abs(p.y + 0.76);
  col += crispVector(floorLine, 0.0022, uHighlight, uSecondary, 0.5) * (0.35 + uBass * 0.7 + uDrop * 0.8);
  return col;
}
`,

  spectrum: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec3 col = uBackground * 0.22;

  // Faint vector background guide grid
  float bgGrid = max(gridAA(p.x * 6.0, 0.6), gridAA(p.y * 6.0, 0.6));
  col += uPrimary * bgGrid * 0.06;

  float barCount = 48.0;
  float span = 1.9;
  float bx = (p.x / span + 0.5) * barCount;
  float idx = floor(bx);
  float localX = (fract(bx) - 0.5) * (span / barCount);

  if (idx >= 0.0 && idx < barCount) {
    float nx = (idx + 0.5) / barCount;
    float amp = sampleSpec(nx);
    float barH = 0.03 + amp * 0.62 + uBeat * 0.06;

    // Mirrored top/bottom crisp EQ bar
    float dBar = sdBox(vec2(localX, p.y), vec2(span / barCount * 0.34, barH));
    vec3 barCol = mix(uPrimary, uSecondary, nx);
    barCol = mix(barCol, uHighlight, smoothstep(0.55, 0.95, amp));
    col += crispVector(dBar, 0.001, mix(barCol, uHighlight, 0.35), barCol, 0.42);

    // Crisp peak cap line floating above each bar
    float capY = barH + 0.045 + uHigh * 0.03;
    float dCap = sdBox(vec2(localX, abs(p.y) - capY), vec2(span / barCount * 0.36, 0.004));
    col += crispVector(dCap, 0.0015, uHighlight, uTertiary, 0.35);
  }

  // Center razor baseline
  float centerD = abs(p.y);
  col += crispVector(centerD, 0.0018, uHighlight, uPrimary, 0.45) * (0.5 + uBeat * 0.6);
  return col;
}
`,

  radial: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec3 col = uBackground * 0.22;
  float r = length(p);
  float a = atan(p.y, p.x);

  // Rotating crisp inner & outer polygons
  float rot1 = uTime * 0.35;
  float c1 = cos(rot1), s1 = sin(rot1);
  vec2 rp1 = mat2(c1, -s1, s1, c1) * p;
  float poly1 = abs(sdPolygon(rp1, 0.24 + uSubBass * 0.07 + uBeat * 0.04, 6));
  col += crispVector(poly1, 0.003, uHighlight, uPrimary, 0.5) * (0.65 + uBeat * 0.65);

  float rot2 = -uTime * 0.25 + uMid * 0.4;
  float c2 = cos(rot2), s2 = sin(rot2);
  vec2 rp2 = mat2(c2, -s2, s2, c2) * p;
  float poly2 = abs(sdPolygon(rp2, 0.72 + uDrop * 0.08, 8));
  col += crispVector(poly2, 0.0025, uSecondary, uTertiary, 0.45) * (0.5 + uSnare * 0.75);

  // 48-ray crisp circular vector spectrum
  float rayCount = 48.0;
  float normA = fract(a / 6.2831853 + 0.5 + uTime * 0.02);
  float sectorIdx = floor(normA * rayCount);
  float sectorCenterA = ((sectorIdx + 0.5) / rayCount - 0.5 - uTime * 0.02) * 6.2831853;
  float amp = sampleSpec(abs(fract(normA * 2.0) - 0.5) * 2.0);
  float innerR = 0.29 + uSubBass * 0.05;
  float outerR = innerR + 0.05 + amp * 0.36;

  vec2 rayDir = vec2(cos(sectorCenterA), sin(sectorCenterA));
  float rayDist = sdSegment(p, rayDir * innerR, rayDir * outerR);
  vec3 rayCol = mix(uPrimary, uSecondary, sectorIdx / rayCount);
  col += crispVector(rayDist, 0.0045, mix(rayCol, uHighlight, amp * 0.5), rayCol, 0.45);

  // Crisp expanding shockwave ring on beat/drop
  float waveR = fract(uTime * 0.55) * 1.15;
  float waveDist = abs(r - waveR);
  col += crispVector(waveDist, 0.002, uHighlight, uTertiary, 0.4) * (1.0 - waveR / 1.15) * (uBeat * 0.7 + uDrop * 0.9);
  return col;
}
`,

  wave: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec3 col = uBackground * 0.2;
  float gridLines = max(gridAA(p.x * 5.0, 0.65), gridAA(p.y * 5.0, 0.65));
  col += uSecondary * gridLines * 0.07;

  float nx = clamp(uv.x, 0.02, 0.98);
  float specLow = sampleSpec(nx * 0.45);
  float specHigh = sampleSpec(0.35 + nx * 0.6);

  for (int w = 0; w < 3; w++) {
    float fw = float(w);
    float freq = 3.5 + fw * 3.2;
    float amp = (uBass * 0.34 + specLow * 0.28 + uEnergy * 0.14) * (1.0 - fw * 0.22);
    float y = sin(p.x * freq + uTime * (2.6 + fw * 1.1) + fw * 1.6) * amp
            + cos(p.x * (freq * 2.1) - uTime * 3.4) * (uHigh * 0.12 + specHigh * 0.14);
    float d = abs(p.y - y);
    vec3 wCol = w == 0 ? uPrimary : w == 1 ? uSecondary : uTertiary;
    col += crispVector(d, 0.0032 - fw * 0.0006, mix(wCol, uHighlight, 0.45), wCol, 0.55);
  }

  // Center horizontal crosshair
  col += crispVector(abs(p.y), 0.0014, uHighlight, uPrimary, 0.2) * 0.35;
  return col;
}
`,

  grid: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec3 col = uBackground * 0.22;
  float horizon = 0.08 + sin(uTime * 0.5) * 0.03 * uMid;

  // Striped Outrun vector sun above horizon
  if (p.y > horizon - 0.05) {
    vec2 sunP = p - vec2(0.0, horizon + 0.26);
    float sunR = 0.34 + uSubBass * 0.04 + uBeat * 0.025;
    float sunD = length(sunP) - sunR;
    float stripeMask = step(0.28, fract((p.y - horizon) * 16.0 - uTime * 0.6));
    float upperHalf = smoothstep(-0.08, 0.16, sunP.y);
    float stripes = mix(stripeMask, 1.0, upperHalf);
    vec3 sunCol = mix(uPrimary, uSecondary, clamp((sunP.y + sunR) / (2.0 * sunR), 0.0, 1.0));
    col += crispFill(sunD, sunCol * stripes * 0.75, uHighlight, 0.0035) * (0.85 + uBeat * 0.4);
  }

  // Perspective 3D wireframe floor & ceiling grid with fwidth anti-aliasing
  float yDist = abs(p.y - horizon);
  if (yDist > 0.004) {
    float z = 0.55 / yDist;
    float gx = p.x * z * 1.4;
    float gz = z + uTime * (1.8 + uEnergy * 3.2 + uBuildup * 2.5);
    float lines = max(gridAA(gx, 1.15), gridAA(gz, 1.15));
    float fade = smoothstep(0.01, 0.35, yDist);
    vec3 gCol = p.y < horizon ? mix(uPrimary, uSecondary, clamp(yDist, 0.0, 1.0)) : uTertiary;
    col += mix(gCol, uHighlight, uDrop * 0.5) * lines * fade * (0.7 + uBeat * 0.6 + uDrop * 0.5);
  }

  // Razor horizon line
  col += crispVector(yDist, 0.0025, uHighlight, uPrimary, 0.65) * (0.75 + uBeat * 0.6);
  return col;
}
`,

  tunnel: `
vec3 renderEffect(vec2 p, vec2 uv) {
  float rotAngle = uTime * 0.35 + sin(uTime * 0.65) * uMid * 0.45;
  float c = cos(rotAngle), s = sin(rotAngle);
  vec2 rp = mat2(c, -s, s, c) * p;

  float r = length(rp) + 0.001;
  float a = atan(rp.y, rp.x);
  float poly = cos(floor(0.5 + a / 1.0472) * 1.0472 - a) * r;
  float depth = 0.62 / (poly + 0.045);

  float travel = depth * 0.7 + uTime * (1.5 + uEnergy * 2.8 + uBuildup * 3.2 + uDrop * 3.5);
  float ringLines = gridAA(travel, 1.25);
  float spokeLines = gridAA((a / 6.2831853) * 12.0 + sin(depth * 0.35 + uTime) * 0.25, 1.15);

  vec3 wallCol = mix(uPrimary, uSecondary, 0.5 + 0.5 * sin(travel * 0.65));
  wallCol = mix(wallCol, uTertiary, 0.5 + 0.5 * cos(a * 3.0 + uTime));

  float fogFade = smoothstep(0.03, 0.32, r);
  vec3 col = uBackground * 0.2;
  col += mix(wallCol, uHighlight, uBeat * 0.35 + uDrop * 0.5) * ringLines * fogFade * (0.75 + uBass * 0.85);
  col += wallCol * spokeLines * fogFade * (0.45 + uHigh * 0.75);

  // Center crisp hexagonal portal frame
  float portal = abs(poly - (0.09 + uBeat * 0.03));
  col += crispVector(portal, 0.0025, uHighlight, uPrimary, 0.6) * (0.65 + uDrop * 0.9);
  return col;
}
`,

  kaleido: `
vec3 renderEffect(vec2 p, vec2 uv) {
  float rot = uTime * 0.25 + uMid * 0.3;
  float c = cos(rot), s = sin(rot);
  vec2 rp = mat2(c, -s, s, c) * p;

  float r = length(rp);
  float a = atan(rp.y, rp.x);
  float folds = 10.0;
  float sector = 6.2831853 / folds;
  float fa = abs(mod(a, sector) - sector * 0.5);
  vec2 kp = vec2(cos(fa), sin(fa)) * r;

  vec3 col = uBackground * 0.2;

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float rad = 0.16 + fi * 0.18 + uBeat * 0.035 + sampleSpec(fi * 0.22 + 0.1) * 0.1;
    vec2 center = vec2(rad, 0.0);
    float tri = abs(sdPolygon(kp - center, 0.08 + fi * 0.025 + uSnare * 0.03, 3));
    float ring = abs(length(kp) - rad);
    vec3 lCol = i == 0 ? uPrimary : i == 1 ? uSecondary : i == 2 ? uTertiary : uHighlight;

    col += crispVector(tri, 0.0025, mix(lCol, uHighlight, 0.4), lCol, 0.45);
    col += crispVector(ring, 0.0018, lCol, lCol, 0.35) * 0.65;
  }

  // Razor radial symmetry lines
  float spokeD = abs(kp.y);
  col += crispVector(spokeD, 0.0015, uHighlight, uPrimary, 0.3) * 0.45;
  return col;
}
`,

  prism: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec2 sp = p * (2.8 + uBass * 0.5);
  vec2 ip = floor(sp);
  vec2 fp = fract(sp);

  float d1 = 8.0;
  float d2 = 8.0;
  vec2 bestId = vec2(0.0);

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 neighbor = vec2(float(x), float(y));
      vec2 cellId = ip + neighbor;
      vec2 rnd = hash22(cellId);
      vec2 pt = neighbor + 0.5 + 0.42 * sin(uTime * (0.9 + uEnergy * 0.9) + 6.2831 * rnd) - fp;
      float d = length(pt);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        bestId = cellId;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }

  float edgeDist = d2 - d1;
  float cellRnd = hash21(bestId);
  vec3 facetCol = mix(uPrimary, uSecondary, cellRnd);
  facetCol = mix(facetCol, uTertiary, sin(cellRnd * 6.28 + uTime) * 0.5 + 0.5);

  float pulse = 0.25 + 0.75 * sin(cellRnd * 12.0 + uBeatCount * 1.4);
  vec3 col = uBackground * 0.25 + facetCol * (0.12 + pulse * uEnergy * 0.32);
  col += crispVector(edgeDist, 0.018, mix(facetCol, uHighlight, 0.65), facetCol, 0.55) * (0.65 + uSnare * 0.7 + uDrop * 0.8);
  return col;
}
`,

  warp: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec3 col = uBackground * 0.18;
  float r = length(p);
  float a = atan(p.y, p.x);

  float speed = 0.8 + uEnergy * 2.2 + uBuildup * 3.0 + uDrop * 3.2;
  float numRays = 36.0;
  float sector = floor((a / 6.2831853 + 0.5) * numRays);
  float rayAngle = ((sector + 0.5) / numRays - 0.5) * 6.2831853;
  vec2 dir = vec2(cos(rayAngle), sin(rayAngle));

  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float rnd = hash21(vec2(sector, fl * 13.7));
    float prog = fract(rnd + uTime * speed * (0.35 + fl * 0.22));
    float head = 0.08 + prog * 1.55;
    float tail = max(0.04, head - (0.08 + uEnergy * 0.26 + uDrop * 0.25));
    float d = sdSegment(p, dir * tail, dir * head);

    vec3 starCol = fl < 0.5 ? uPrimary : fl < 1.5 ? uSecondary : uHighlight;
    float fade = smoothstep(0.05, 0.25, prog) * (1.0 - smoothstep(0.82, 1.0, prog));
    col += crispVector(d, 0.0022, uHighlight, starCol, 0.55) * fade * (0.65 + uBeat * 0.6);
  }

  // Central warp core ring
  float coreRing = abs(r - (0.06 + uSubBass * 0.04));
  col += crispVector(coreRing, 0.002, uHighlight, uPrimary, 0.5) * (0.4 + uDrop * 0.9);
  return col;
}
`,

  aurora: `
vec3 renderEffect(vec2 p, vec2 uv) {
  vec2 q = vec2(fbm(p * 1.4 + uTime * 0.18), fbm(p * 1.4 + vec2(4.2, 1.7) - uTime * 0.14));
  vec2 r = vec2(fbm(p * 1.8 + 2.2 * q + vec2(uTime * 0.1)), fbm(p * 1.8 + 2.0 * q - vec2(uTime * 0.09)));
  float f = fbm(p * 1.5 + r * (1.2 + uBass * 0.8));

  vec3 col = mix(uBackground * 0.5, uPrimary, smoothstep(0.15, 0.72, f));
  col = mix(col, uSecondary, smoothstep(0.32, 0.88, q.x) * (0.55 + uMid * 0.45));
  col = mix(col, uTertiary, smoothstep(0.42, 0.95, r.y) * (0.45 + uHigh * 0.55));
  float centerBloom = exp(-length(p) * (1.9 - uBeat * 0.55));
  col += uHighlight * centerBloom * (uBeat * 0.28 + uDrop * 0.35) * (1.0 - uGentle * 0.45);
  return col;
}
`,
};

export function buildFragmentShader(mode: LightMode): string {
  const modeBody = MODE_SHADERS[mode] ?? MODE_SHADERS.lasers;
  return `${SHARED_PREAMBLE}\n${modeBody}\n${SHARED_MAIN}`;
}
