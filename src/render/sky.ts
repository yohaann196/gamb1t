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
};

/** Gradient sky dome with painterly stylised clouds and stars. Rendered without ink. */
export function buildSky(opts: SkyOptions, radius = 400): THREE.Mesh & { setPreset(o: SkyOptions): void; tick(t: number): void } {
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
        // sun disc + glow (cel banded)
        float sd = dot(normalize(vDir), sunDir);
        c += sun * (smoothstep(0.995, 0.997, sd) * 0.8 + smoothstep(0.93, 0.99, sd) * 0.18);
        // stylised clouds with hard edges
        if (y > 0.02) {
          vec2 uv = vDir.xz / (y + 0.25) * 1.4 + vec2(time * 0.01, 0.0);
          float n = fbm(uv);
          float cl = smoothstep(0.55, 0.58, n);
          float shade = smoothstep(0.62, 0.7, fbm(uv + 0.15));
          vec3 cloudCol = mix(vec3(1.0), horizon * 0.9, 0.25 + 0.25 * shade);
          c = mix(c, cloudCol, cl * smoothstep(0.02, 0.15, y) * (1.0 - night * 0.7));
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
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat) as unknown as THREE.Mesh & { setPreset(o: SkyOptions): void; tick(t: number): void };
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
  mesh.tick = (t: number) => {
    mat.uniforms.time.value = t;
  };
  mesh.setPreset(opts);
  return mesh;
}
