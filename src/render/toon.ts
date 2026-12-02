import * as THREE from 'three';

let gradient: THREE.DataTexture | null = null;

/** 4-step cel shading ramp. */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map<string, THREE.MeshToonMaterial>();

export function toon(color: THREE.ColorRepresentation, opts: { emissive?: THREE.ColorRepresentation; emissiveIntensity?: number; vertexColors?: boolean; key?: string; transparent?: boolean; opacity?: number; side?: THREE.Side } = {}): THREE.MeshToonMaterial {
  const key = opts.key ?? `${new THREE.Color(color).getHexString()}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.vertexColors ? 1 : 0}|${opts.opacity ?? 1}|${opts.side ?? 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
    vertexColors: !!opts.vertexColors,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
  if (opts.emissive !== undefined) {
    m.emissive = new THREE.Color(opts.emissive);
    m.emissiveIntensity = opts.emissiveIntensity ?? 1;
  }
  m.userData.cached = true;
  cache.set(key, m);
  return m;
}

/** Unique toon material (not cached) for things whose colour changes. */
export function toonUnique(color: THREE.ColorRepresentation, emissive?: THREE.ColorRepresentation, emissiveIntensity = 0) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
  if (emissive !== undefined) {
    m.emissive = new THREE.Color(emissive);
    m.emissiveIntensity = emissiveIntensity;
  }
  return m;
}

/** Layer used for objects excluded from the ink (edge) pass: sky, particles, UI markers. */
export const NO_INK_LAYER = 1;

export function noInk(obj: THREE.Object3D) {
  obj.traverse((o) => {
    o.layers.set(NO_INK_LAYER);
  });
  return obj;
}

export function shadowed(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return obj;
}

let softGradient: THREE.DataTexture | null = null;
/** A softer, longer ramp for big natural surfaces: still stylised, never faceted. */
export function softGradientMap(): THREE.DataTexture {
  if (softGradient) return softGradient;
  const n = 32;
  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    // a gentle S-curve from a warm-lit shadow (0.5) to full light, with a soft painted knee
    const v = 0.5 + 0.5 * (x < 0.45 ? x * 0.55 : 0.2475 + (x - 0.45) * 1.37);
    const b = Math.round(Math.min(1, v) * 255);
    data.set([b, b, b, 255], i * 4);
  }
  softGradient = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  softGradient.minFilter = THREE.LinearFilter;
  softGradient.magFilter = THREE.LinearFilter;
  softGradient.generateMipmaps = false;
  softGradient.needsUpdate = true;
  return softGradient;
}

/**
 * Painterly terrain: vertex colours plus world-space detail (brush-like value
 * noise at three scales), rock strata on steep slopes and a cool tint in the
 * hollows, all on a soft light ramp so mountains read as shapes, not facets.
 */
export function terrainMaterial(): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ color: '#ffffff', vertexColors: true, gradientMap: softGradientMap() });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTW;\nvarying vec3 vTN;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 tw = vec4(transformed, 1.0);
        vec3 tn = objectNormal;
        #ifdef USE_INSTANCING
          tw = instanceMatrix * tw;
          tn = mat3(instanceMatrix) * tn;
        #endif
        vTW = (modelMatrix * tw).xyz;
        vTN = normalize(mat3(modelMatrix) * tn);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTW;
        varying vec3 vTN;
        float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float tNoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(tHash(i), tHash(i + vec2(1, 0)), f.x), mix(tHash(i + vec2(0, 1)), tHash(i + vec2(1, 1)), f.x), f.y); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float n1 = tNoise(vTW.xz * 0.045);
          float n2 = tNoise(vTW.xz * 0.21 + 17.0);
          float n3 = tNoise(vTW.xz * 1.3 + 41.0);
          // brush-like value variation
          diffuseColor.rgb *= 0.9 + 0.13 * n1 + 0.07 * n2 + 0.05 * n3;
          // a touch of warm/cool hue shift across big patches, like a painted field
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.02, 0.9), smoothstep(0.55, 0.8, n1) * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 0.97, 1.08), smoothstep(0.45, 0.2, n1) * 0.5);
          // rock strata on steep ground
          float slope = 1.0 - clamp(vTN.y, 0.0, 1.0);
          float rock = smoothstep(0.3, 0.55, slope);
          float strata = 0.82 + 0.28 * smoothstep(0.35, 0.65, fract(vTW.y * 0.28 + n2 * 0.9));
          vec3 rockCol = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(0.98, 0.95, 1.02), 0.45) * strata;
          diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, rock * 0.8);
        }`,
      );
  };
  m.customProgramCacheKey = () => 'terrain-painterly';
  return m;
}
