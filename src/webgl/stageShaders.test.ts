import { describe, expect, it } from 'vitest';
import { EFFECTS_LIBRARY } from '../utils/vibeProfiles';
import { buildFragmentShader } from './stageShaders';

describe('stageShaders', () => {
  it('builds valid WebGL2 GLSL shader sources for all 14 visual effects', () => {
    expect(EFFECTS_LIBRARY).toHaveLength(14);
    for (const fx of EFFECTS_LIBRARY) {
      const src = buildFragmentShader(fx.id);
      expect(src).toContain('#version 300 es');
      expect(src).toContain('vec3 renderEffect(vec2 p, vec2 uv)');
      expect(src).toContain('uniform float uSharpness;');
      expect(src).toContain('uniform sampler2D uSpectrumTex;');
    }
  });
});
