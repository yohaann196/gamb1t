import * as THREE from 'three';
import { NO_INK_LAYER } from './toon';

export interface SkyOptions {
  top: string;
  horizon: string;
  bottom: string;
  sun?: string;
}

export const SKY_PRESETS: Record<string, SkyOptions> = {
  day: { top: '#3d7fd6', horizon: '#bfe3ff', bottom: '#f6e7c8', sun: '#fff3c4' },
  dusk: { top: '#2a2a6b', horizon: '#ff9e7a', bottom: '#ffd6a5', sun: '#ffb38a' },
  night: { top: '#070b1f', horizon: '#2b2f6b', bottom: '#4a3f73', sun: '#c7d2fe' },
  storm: { top: '#2b2d42', horizon: '#8d99ae', bottom: '#5c677d', sun: '#e0e1dd' },
  dawn: { top: '#5a76c7', horizon: '#ffc6a8', bottom: '#fff1d6', sun: '#fff1d6' },
  blood: { top: '#2b0a12', horizon: '#c1121f', bottom: '#ff7b00', sun: '#ffd166' },
  snow: { top: '#7f9cc7', horizon: '#e6eef8', bottom: '#ffffff', sun: '#ffffff' },
  ember: { top: '#1d1320', horizon: '#b8553a', bottom: '#ffb070', sun: '#ffcf8a' },
};

/** Gradient sky dome with painterly stylised clouds and stars. Rendered without ink. */
export function buildSky(opts: SkyOptions, radius = 400): THREE.Mesh & { setPreset(o: SkyOptions): void; tick(t: number): void; setBlend(a: SkyOptions, b: SkyOptions, k: number, sunDir?: THREE.Vector3): void } {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(opts.top) },
      horizon: { value: new THREE.Color(opts.horizon) },
      bottom: { value: new THREE.Color(opts.bottom) },
      sun: { value: new THREE.Color(opts.sun ?? '#ffffff') },
      sunDir: { value: new THREE.Vector3(0.5, 0.35, -0.8).normalize() },
      time: { value: 0 },
      night: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sun; uniform vec3 sunDir;
      uniform float time; uniform float night;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.1; a *= 0.5; } return s; }
      void main() {
        float y = vDir.y;
        vec3 c = y > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.7, y), 0.8)) : mix(horizon, bottom, smoothstep(0.0, -0.4, y));
        // sun disc, a warm halo and a wide soft bloom
        float sd = dot(normalize(vDir), sunDir);
        c += sun * (smoothstep(0.995, 0.997, sd) * 0.9 + smoothstep(0.93, 0.99, sd) * 0.2 + pow(max(sd, 0.0), 6.0) * 0.18);
        // two layers of soft, sun-lit painterly clouds
        if (y > 0.0) {
          float fade = smoothstep(0.0, 0.18, y) * (1.0 - night * 0.7);
          vec2 uv = vDir.xz / (y + 0.22) * 1.2;
          float n = fbm(uv + vec2(time * 0.008, 0.0));
          float body = smoothstep(0.5, 0.66, n);
          float lit = smoothstep(0.0, 0.18, n - fbm(uv + sunDir.xz * 0.18 + vec2(time * 0.008, 0.0)));
          vec3 shadowCol = mix(horizon, top, 0.35) * 0.92;
          vec3 litCol = mix(vec3(1.0), sun, 0.35);
          vec3 cloud = mix(shadowCol, litCol, 0.45 + 0.55 * lit);
          cloud += sun * pow(max(sd, 0.0), 10.0) * 0.5 * (1.0 - body * 0.5);
          c = mix(c, cloud, body * fade * 0.92);
          // high wispy layer
          float w = fbm(uv * 0.5 + vec2(time * 0.004, 7.0));
          c = mix(c, mix(c, vec3(1.0), 0.5), smoothstep(0.62, 0.8, w) * fade * 0.5);
        }
        // stars
        if (night > 0.0 && y > 0.0) {
          vec2 sp = vDir.xz / (y + 0.3) * 60.0;
          float st = step(0.995, hash(floor(sp)));
          c += st * night * vec3(0.9, 0.9, 1.0) * (0.6 + 0.4 * sin(time * 2.0 + hash(floor(sp)) * 10.0));
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat) as unknown as THREE.Mesh & { setPreset(o: SkyOptions): void; tick(t: number): void; setBlend(a: SkyOptions, b: SkyOptions, k: number, sunDir?: THREE.Vector3): void };
  mesh.layers.set(NO_INK_LAYER);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.setPreset = (o: SkyOptions) => {
    mat.uniforms.top.value.set(o.top);
    mat.uniforms.horizon.value.set(o.horizon);
    mat.uniforms.bottom.value.set(o.bottom);
    mat.uniforms.sun.value.set(o.sun ?? '#ffffff');
    mat.uniforms.night.value = o === SKY_PRESETS.night ? 1 : 0;
  };
  const ca = new THREE.Color();
  const cb = new THREE.Color();
  /** Blend two presets (time of day); optionally move the sun. */
  mesh.setBlend = (a: SkyOptions, b: SkyOptions, k: number, sunDir?: THREE.Vector3) => {
    for (const key of ['top', 'horizon', 'bottom'] as const) mat.uniforms[key].value.copy(ca.set(a[key])).lerp(cb.set(b[key]), k);
    mat.uniforms.sun.value.copy(ca.set(a.sun ?? '#ffffff')).lerp(cb.set(b.sun ?? '#ffffff'), k);
    mat.uniforms.night.value = (a === SKY_PRESETS.night ? 1 - k : 0) + (b === SKY_PRESETS.night ? k : 0);
    if (sunDir) mat.uniforms.sunDir.value.copy(sunDir).normalize();
  };
  mesh.tick = (t: number) => {
    mat.uniforms.time.value = t;
  };
  mesh.setPreset(opts);
  return mesh;
}

/**
 * A ring of distant mountain silhouettes beyond the playable world, faded by
 * atmosphere into the fog colour, so the horizon has depth and scale.
 */
export function buildHorizonRing(radius = 820): THREE.Mesh & { setFog(c: THREE.Color): void } {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    uniforms: { fogCol: { value: new THREE.Color('#cfe7ff') } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 fogCol;
      varying vec2 vUv;
      float ridge(float a, float f, float s) { return abs(sin(a * f + s)) * 0.5 + 0.5 * sin(a * f * 2.3 + s * 1.7); }
      void main() {
        float a = vUv.x * 6.2831853;
        // two ranges: a far pale one and a nearer, darker one
        float far = 0.42 + 0.16 * ridge(a, 3.0, 1.0) + 0.08 * ridge(a, 11.0, 2.0) + 0.03 * sin(a * 41.0);
        float near = 0.26 + 0.12 * ridge(a, 5.0, 4.0) + 0.06 * ridge(a, 17.0, 0.5) + 0.02 * sin(a * 67.0);
        float y = vUv.y;
        if (y > far) discard;
        vec3 farC = mix(fogCol, fogCol * vec3(0.78, 0.8, 0.92), 0.55);
        vec3 nearC = mix(fogCol, fogCol * vec3(0.62, 0.64, 0.8), 0.75);
        vec3 c = y < near ? nearC : farC;
        // snow on the far summits
        if (y >= near && y > far - 0.05) c = mix(c, vec3(1.0), 0.35);
        float a2 = y < near ? 1.0 : 0.85;
        gl_FragColor = vec4(c, a2);
        #include <colorspace_fragment>
      }
    `,
  });
  const geo = new THREE.CylinderGeometry(radius, radius, radius * 0.32, 96, 1, true).translate(0, radius * 0.16 - 40, 0);
  const mesh = new THREE.Mesh(geo, mat) as unknown as THREE.Mesh & { setFog(c: THREE.Color): void };
  mesh.layers.set(NO_INK_LAYER);
  mesh.frustumCulled = false;
  mesh.renderOrder = -9;
  mesh.setFog = (c: THREE.Color) => mat.uniforms.fogCol.value.copy(c);
  return mesh;
}
