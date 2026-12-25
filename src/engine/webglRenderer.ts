/**
 * WebGL2 Real-Time 2.5D PBR Normal-Mapped Sprite Renderer
 * Uses Blender-baked Albedo + Tangent-Space Normal Map + AO/Metallic/Gloss Mask triplets
 * so volumetric twin bathyscaphe headlamps sweep across rock crevices, riveted hulls,
 * mineral geodes, naval mines, and bosses with real-time dynamic bump shading at 60 FPS.
 */

export interface SpriteTriplet {
  albedo: WebGLTexture;
  normal: WebGLTexture;
  mask: WebGLTexture;
  albedoImg: HTMLImageElement;
  loaded: boolean;
}

export interface SpriteDrawItem {
  key: string;
  x: number;
  y: number;
  size: number;
  rotation: number;
  hitFlash?: number;
  sonarGlow?: number;
  emissivePulse?: number;
  alpha?: number;
  tintRgb?: [number, number, number];
}

export interface LightingUniforms {
  cameraX: number;
  cameraY: number;
  viewW: number;
  viewH: number;
  ambientLevel: number;
  fogRgb: [number, number, number];
  lamp1Pos: [number, number];
  lamp2Pos: [number, number];
  lampDir: [number, number];
  lampRange: number;
  lampCosHalf: number;
  thermalGlowPos: [number, number];
  thermalStrength: number;
  timeSec: number;
  causticStrength: number;
  thermalShimmer: number;
}

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec2 a_uv;

uniform vec2 u_viewSize;
uniform vec2 u_camera;
uniform vec2 u_spritePos;
uniform float u_spriteSize;
uniform float u_rotation;

out vec2 v_uv;
out vec2 v_worldPos;

void main() {
  float c = cos(u_rotation);
  float s = sin(u_rotation);
  vec2 local = a_pos * u_spriteSize;
  vec2 rotated = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  vec2 world = u_spritePos + rotated;
  v_worldPos = world;
  v_uv = a_uv;

  vec2 screen = world - u_camera;
  vec2 ndc = (screen / u_viewSize) * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
in vec2 v_worldPos;

uniform sampler2D u_albedo;
uniform sampler2D u_normal;
uniform sampler2D u_mask;

uniform float u_rotation;
uniform float u_ambient;
uniform vec3 u_fogColor;
uniform vec2 u_lamp1;
uniform vec2 u_lamp2;
uniform vec2 u_lampDir;
uniform float u_lampRange;
uniform float u_lampCosHalf;
uniform vec2 u_thermalPos;
uniform float u_thermalStrength;
uniform float u_hitFlash;
uniform float u_sonarGlow;
uniform float u_emissivePulse;
uniform float u_alpha;
uniform vec3 u_tintColor;
uniform float u_time;
uniform float u_causticStrength;
uniform float u_thermalShimmer;

out vec4 outColor;

/** Fast procedural dual-wave underwater sunlight caustic interference field */
float evalCaustic(vec2 wp, float t) {
  vec2 p = wp * 0.022;
  float w1 = sin(p.x * 2.1 + t * 1.85 + cos(p.y * 1.7 - t * 1.25));
  float w2 = sin((p.x * 1.4 - p.y * 2.2) - t * 1.55 + sin(p.x * 1.9 + t * 0.95));
  float ridge = 1.0 - abs(w1 + w2) * 0.5;
  return pow(clamp(ridge, 0.0, 1.0), 4.0);
}

vec3 evalSpotLamp(vec2 lampPos, vec2 fragPos, vec3 N, vec3 baseCol, float metallic, float gloss) {
  vec2 toFrag = fragPos - lampPos;
  float dist = length(toFrag);
  if (dist > u_lampRange) return vec3(0.0);
  vec2 dir2d = toFrag / max(dist, 0.001);
  float spotDot = dot(dir2d, u_lampDir);
  float cone = smoothstep(u_lampCosHalf - 0.14, u_lampCosHalf + 0.18, spotDot);
  // Subtle close-range halo right around the lamp lens
  float halo = smoothstep(115.0, 0.0, dist) * 0.42;
  float atten = pow(max(0.0, 1.0 - dist / u_lampRange), 1.45);
  float intensity = (cone * 1.65 + halo) * atten;

  vec3 L = normalize(vec3(-dir2d.x, dir2d.y, 0.58));
  float ndl = max(0.0, dot(N, L));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float specPow = mix(10.0, 56.0, gloss);
  float spec = pow(max(0.0, dot(N, H)), specPow) * (0.28 + metallic * 0.72);

  vec3 warmHalogen = vec3(1.0, 0.93, 0.74);
  return warmHalogen * intensity * (baseCol * ndl * 1.15 + mix(vec3(1.0), baseCol, metallic) * spec * 0.85);
}

void main() {
  vec2 uv = v_uv;
  if (u_thermalShimmer > 0.01) {
    float wave = sin(v_worldPos.y * 0.075 - u_time * 7.2 + v_worldPos.x * 0.04) * 0.0045 * u_thermalShimmer;
    uv.x = clamp(uv.x + wave, 0.002, 0.998);
  }
  vec4 alb = texture(u_albedo, uv);
  if (alb.a < 0.04) discard;
  alb.rgb *= u_tintColor;

  vec3 nSample = texture(u_normal, uv).rgb * 2.0 - 1.0;
  float c = cos(u_rotation);
  float s = sin(u_rotation);
  // Rotate normal XY with sprite rotation (note screen Y is downward so flip normal Y appropriately)
  vec3 N = normalize(vec3(
    nSample.x * c + nSample.y * s,
    -nSample.x * s + nSample.y * c,
    max(0.15, nSample.z)
  ));

  vec3 mask = texture(u_mask, uv).rgb;
  float ao = mix(0.45, 1.0, mask.r);
  float metallic = mask.g;
  float gloss = mask.b;

  // Overhead sunlit marine directional light (fades smoothly with ocean depth)
  vec3 sunDir = normalize(vec3(0.18, 0.65, 0.74));
  float sunNdl = max(0.0, dot(N, sunDir));
  vec3 sunH = normalize(sunDir + vec3(0.0, 0.0, 1.0));
  float sunSpec = pow(max(0.0, dot(N, sunH)), mix(8.0, 42.0, gloss)) * (0.22 + metallic * 0.65);

  vec3 ambientLight = alb.rgb * ao * (0.24 + u_ambient * 0.62) * mix(vec3(0.48, 0.78, 0.86), vec3(1.0, 0.99, 0.95), u_ambient);
  vec3 sunLight = (alb.rgb * sunNdl * 0.72 + mix(vec3(0.9, 0.98, 1.0), alb.rgb, metallic) * sunSpec * 0.55) * u_ambient * ao;

  // Real-Time Animated Sunlit Water Caustics projected onto upward-facing 3D normal surfaces (0..420m)
  vec3 causticLight = vec3(0.0);
  if (u_causticStrength > 0.01) {
    float cPat = evalCaustic(v_worldPos, u_time);
    float upMask = clamp(0.42 + N.y * 0.45 + N.z * 0.28, 0.15, 1.0);
    causticLight = vec3(0.56, 0.96, 1.0) * cPat * u_causticStrength * upMask * (0.38 + gloss * 0.48) * ao;
  }

  // Twin dynamic sweeping headlamps
  vec3 lamp1 = evalSpotLamp(u_lamp1, v_worldPos, N, alb.rgb, metallic, gloss);
  vec3 lamp2 = evalSpotLamp(u_lamp2, v_worldPos, N, alb.rgb, metallic, gloss);

  // Hydrothermal amber bottom-fill light with live magma flicker in deep chasm
  vec3 thermal = vec3(0.0);
  if (u_thermalStrength > 0.01) {
    vec2 td = v_worldPos - u_thermalPos;
    float tdist = length(td);
    float tatten = max(0.0, 1.0 - tdist / 270.0);
    vec3 tL = normalize(vec3(-td.x, td.y, 45.0));
    float tndl = max(0.0, dot(N, tL));
    float flicker = 0.84 + 0.16 * sin(u_time * 9.5 + v_worldPos.x * 0.05);
    thermal = vec3(1.0, 0.46, 0.12) * tatten * tatten * u_thermalStrength * flicker * (alb.rgb * tndl + vec3(0.20));
  }

  // Wet-Metallic Underwater Rim Fresnel sheen for crisp 3D depth separation
  float fresnel = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.5);
  vec3 rimTint = mix(vec3(0.22, 0.78, 0.92), vec3(1.0, 0.88, 0.58), u_thermalStrength * 0.55);
  vec3 wetRim = rimTint * fresnel * (0.16 + gloss * 0.24 + metallic * 0.18) * (0.45 + u_ambient * 0.55);

  vec3 lit = ambientLight + sunLight + causticLight + (lamp1 + lamp2) * ao + thermal + wetRim;

  // Subsurface Crystal / Reactor Core Emissive Pulse
  if (u_emissivePulse > 0.01) {
    float ep = 0.58 + 0.42 * sin(u_time * 5.2 + v_worldPos.y * 0.03);
    lit += alb.rgb * u_emissivePulse * ep * 0.52;
  }

  // Acoustic Sonar reveal rim pulse
  if (u_sonarGlow > 0.01) {
    float rim = pow(1.0 - clamp(N.z, 0.0, 1.0), 1.6);
    lit += vec3(0.15, 0.96, 0.94) * u_sonarGlow * (0.25 + rim * 1.15);
  }

  // Slight water depth scatter blend at very low ambient
  lit = mix(lit, u_fogColor * 0.6 + lit * 0.7, (1.0 - u_ambient) * 0.16);

  // Drilling / combat impact flash
  if (u_hitFlash > 0.01) {
    lit = mix(lit, vec3(1.0, 0.96, 0.82), u_hitFlash * 0.72);
  }

  outColor = vec4(lit, alb.a * u_alpha);
}
`;

export const SPRITE_MANIFEST: Record<string, string> = {
  hull_scout: './assets/baked/hulls/hull_scout',
  hull_borer: './assets/baked/hulls/hull_borer',
  hull_titan: './assets/baked/hulls/hull_titan',
  hull_surveyor: './assets/baked/hulls/hull_surveyor',
  hull_harvester: './assets/baked/hulls/hull_harvester',
  attach_drone_helper: './assets/baked/hulls/attach_drone_helper',
  attach_drill_spin: './assets/baked/hulls/attach_drill_spin',
  attach_harpoon_pod: './assets/baked/hulls/attach_harpoon_pod',
  attach_thruster_wings: './assets/baked/hulls/attach_thruster_wings',
  attach_sonar_dome: './assets/baked/hulls/attach_sonar_dome',
  rock_reef: './assets/baked/world/rock_reef',
  rock_basalt: './assets/baked/world/rock_basalt',
  rock_freighter: './assets/baked/world/rock_freighter',
  rock_thermal: './assets/baked/world/rock_thermal',
  rock_hadal: './assets/baked/world/rock_hadal',
  ore_quartz: './assets/baked/world/ore_quartz',
  ore_pyrite: './assets/baked/world/ore_pyrite',
  ore_cobalt: './assets/baked/world/ore_cobalt',
  ore_manganese: './assets/baked/world/ore_manganese',
  ore_cinnabar: './assets/baked/world/ore_cinnabar',
  ore_titanium: './assets/baked/world/ore_titanium',
  ore_osmium: './assets/baked/world/ore_osmium',
  prop_docking_beacon: './assets/baked/world/prop_docking_beacon',
  prop_sunken_hull: './assets/baked/world/prop_sunken_hull',
  prop_salvage_crate: './assets/baked/world/prop_salvage_crate',
  prop_thermal_vent: './assets/baked/world/prop_thermal_vent',
  prop_cracked_wall: './assets/baked/world/prop_cracked_wall',
  prop_relay_pod: './assets/baked/world/prop_relay_pod',
  prop_salvage_capsule: './assets/baked/world/prop_salvage_capsule',
  hazard_naval_mine: './assets/baked/hazards/hazard_naval_mine',
  hazard_defense_turret: './assets/baked/hazards/hazard_defense_turret',
  hazard_drill_drone: './assets/baked/hazards/hazard_drill_drone',
  hazard_rockslide: './assets/baked/hazards/hazard_rockslide',
  boss_reef_excavator: './assets/baked/hazards/boss_reef_excavator',
  boss_basalt_crusher: './assets/baked/hazards/boss_basalt_crusher',
  boss_freighter_citadel: './assets/baked/hazards/boss_freighter_citadel',
  boss_thermal_forge: './assets/baked/hazards/boss_thermal_forge',
  boss_hadal_colossus: './assets/baked/hazards/boss_hadal_colossus',
  boss_hardpoint: './assets/baked/bosses/boss_hardpoint',
};

export class WebGL2NormalRenderer {
  private gl: WebGL2RenderingContext | null = null;
  private fallback2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private sprites = new Map<string, SpriteTriplet>();
  private fallbackImages = new Map<string, HTMLImageElement>();
  private width = 1;
  private height = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });
    if (gl) {
      this.gl = gl;
      this.initGL(gl);
    } else {
      this.fallback2d = canvas.getContext('2d');
    }
    this.preloadSprites();
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`Shader error: ${err}`);
    }
    return sh;
  }

  private initGL(gl: WebGL2RenderingContext): void {
    try {
      const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      const prog = gl.createProgram()!;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || 'Program link failed');
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      this.program = prog;

      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      // Unit quad centered at origin (-0.5..0.5)
      const quad = new Float32Array([
        -0.5, -0.5, 0, 0,
         0.5, -0.5, 1, 0,
        -0.5,  0.5, 0, 1,
        -0.5,  0.5, 0, 1,
         0.5, -0.5, 1, 0,
         0.5,  0.5, 1, 1,
      ]);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
      gl.bindVertexArray(null);
      this.vao = vao;

      const uNames = [
        'u_viewSize', 'u_camera', 'u_spritePos', 'u_spriteSize', 'u_rotation',
        'u_albedo', 'u_normal', 'u_mask',
        'u_ambient', 'u_fogColor', 'u_lamp1', 'u_lamp2', 'u_lampDir',
        'u_lampRange', 'u_lampCosHalf', 'u_thermalPos', 'u_thermalStrength',
        'u_hitFlash', 'u_sonarGlow', 'u_emissivePulse', 'u_alpha', 'u_tintColor',
        'u_time', 'u_causticStrength', 'u_thermalShimmer',
      ];
      for (const n of uNames) {
        this.uniforms[n] = gl.getUniformLocation(prog, n);
      }

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    } catch {
      this.gl = null;
      this.fallback2d = this.canvas.getContext('2d');
    }
  }

  private createPlaceholderTex(gl: WebGL2RenderingContext, r: number, g: number, b: number, a: number): WebGLTexture {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, a]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private uploadImage(gl: WebGL2RenderingContext, tex: WebGLTexture, img: HTMLImageElement): void {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  private preloadSprites(): void {
    for (const [key, baseUrl] of Object.entries(SPRITE_MANIFEST)) {
      const albImg = new Image();
      albImg.decoding = 'async';
      albImg.src = `${baseUrl}_albedo.png`;
      this.fallbackImages.set(key, albImg);

      if (this.gl) {
        const gl = this.gl;
        const triplet: SpriteTriplet = {
          albedo: this.createPlaceholderTex(gl, 0, 0, 0, 0),
          normal: this.createPlaceholderTex(gl, 128, 128, 255, 255),
          mask: this.createPlaceholderTex(gl, 255, 64, 128, 255),
          albedoImg: albImg,
          loaded: false,
        };
        this.sprites.set(key, triplet);

        albImg.onload = () => {
          if (this.gl) {
            this.uploadImage(this.gl, triplet.albedo, albImg);
            triplet.loaded = true;
          }
        };
        const nImg = new Image();
        nImg.decoding = 'async';
        nImg.src = `${baseUrl}_normal.png`;
        nImg.onload = () => {
          if (this.gl) this.uploadImage(this.gl, triplet.normal, nImg);
        };
        const mImg = new Image();
        mImg.decoding = 'async';
        mImg.src = `${baseUrl}_mask.png`;
        mImg.onload = () => {
          if (this.gl) this.uploadImage(this.gl, triplet.mask, mImg);
        };
      }
    }
  }

  public resize(cssW: number, cssH: number, dpr: number): void {
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.width = cssW;
    this.height = cssH;
    if (this.gl) {
      this.gl.viewport(0, 0, w, h);
    } else if (this.fallback2d) {
      this.fallback2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public renderSprites(items: SpriteDrawItem[], light: LightingUniforms): void {
    if (this.gl && this.program && this.vao) {
      const gl = this.gl;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);

      gl.uniform2f(this.uniforms.u_viewSize, light.viewW, light.viewH);
      gl.uniform2f(this.uniforms.u_camera, light.cameraX, light.cameraY);
      gl.uniform1f(this.uniforms.u_ambient, light.ambientLevel);
      gl.uniform3f(this.uniforms.u_fogColor, light.fogRgb[0], light.fogRgb[1], light.fogRgb[2]);
      gl.uniform2f(this.uniforms.u_lamp1, light.lamp1Pos[0], light.lamp1Pos[1]);
      gl.uniform2f(this.uniforms.u_lamp2, light.lamp2Pos[0], light.lamp2Pos[1]);
      gl.uniform2f(this.uniforms.u_lampDir, light.lampDir[0], light.lampDir[1]);
      gl.uniform1f(this.uniforms.u_lampRange, light.lampRange);
      gl.uniform1f(this.uniforms.u_lampCosHalf, light.lampCosHalf);
      gl.uniform2f(this.uniforms.u_thermalPos, light.thermalGlowPos[0], light.thermalGlowPos[1]);
      gl.uniform1f(this.uniforms.u_thermalStrength, light.thermalStrength);
      gl.uniform1f(this.uniforms.u_time, light.timeSec);
      gl.uniform1f(this.uniforms.u_causticStrength, light.causticStrength);
      gl.uniform1f(this.uniforms.u_thermalShimmer, light.thermalShimmer);

      gl.uniform1i(this.uniforms.u_albedo, 0);
      gl.uniform1i(this.uniforms.u_normal, 1);
      gl.uniform1i(this.uniforms.u_mask, 2);

      let lastKey = '';
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const spr = this.sprites.get(it.key);
        if (!spr || !spr.loaded) continue;

        if (it.key !== lastKey) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, spr.albedo);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, spr.normal);
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, spr.mask);
          lastKey = it.key;
        }

        gl.uniform2f(this.uniforms.u_spritePos, it.x, it.y);
        gl.uniform1f(this.uniforms.u_spriteSize, it.size);
        gl.uniform1f(this.uniforms.u_rotation, it.rotation);
        gl.uniform1f(this.uniforms.u_hitFlash, it.hitFlash ?? 0);
        gl.uniform1f(this.uniforms.u_sonarGlow, it.sonarGlow ?? 0);
        gl.uniform1f(this.uniforms.u_emissivePulse, it.emissivePulse ?? 0);
        gl.uniform1f(this.uniforms.u_alpha, it.alpha ?? 1);
        const tint = it.tintRgb ?? [1, 1, 1];
        gl.uniform3f(this.uniforms.u_tintColor, tint[0], tint[1], tint[2]);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      gl.bindVertexArray(null);
      return;
    }

    // Software 2D Fallback
    if (this.fallback2d) {
      const ctx = this.fallback2d;
      ctx.clearRect(0, 0, this.width, this.height);
      const sx = this.width / light.viewW;
      const sy = this.height / light.viewH;
      for (const it of items) {
        const img = this.fallbackImages.get(it.key);
        if (!img || !img.complete || img.naturalWidth === 0) continue;
        const px = (it.x - light.cameraX) * sx;
        const py = (it.y - light.cameraY) * sy;
        const sz = it.size * sx;
        ctx.save();
        ctx.globalAlpha = it.alpha ?? 1;
        ctx.translate(px, py);
        ctx.rotate(it.rotation);
        ctx.drawImage(img, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      }
    }
  }

  public dispose(): void {
    if (this.gl) {
      for (const spr of this.sprites.values()) {
        this.gl.deleteTexture(spr.albedo);
        this.gl.deleteTexture(spr.normal);
        this.gl.deleteTexture(spr.mask);
      }
      if (this.program) this.gl.deleteProgram(this.program);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
    }
    this.sprites.clear();
  }
}
