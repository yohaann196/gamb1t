import * as THREE from 'three';
import type { Stage } from './stage';
import { buildHorizonRing, buildSky, SKY_PRESETS } from './sky';
import { NO_INK_LAYER, terrainMaterial, toon } from './toon';
import { Character } from './character';
import { HERO_LOOK, legendLook, lookFromPortrait } from './looks';
import { GLADIATORS, GUARD_BY_ID } from '../adventure/story';
import { PEDDLER_BY_ID } from '../adventure/peddlers';
import { TRAINING, trainingTarget } from '../adventure/training';
import { buildPeddler } from './adventureModels';
import { OUTFITS } from '../data/cosmetics';
import { treeGeometry, rockGeometry, mountainGeometry, reedGeometry, cactusGeometry } from './models';
import {
  beacon, buildArena, buildBarrier, buildColosseum, buildPassantWisp, buildUFO, buildChest, buildCitadel, buildDungeonGate, buildLoreStone, buildShrine, buildTent, buildWarrior,
  darkTreeGeometry, flowerGeometry, grassTuftGeometry, lavaRockGeometry, mushroomGeometry, sakuraTreeGeometry, setShrineActive, windMaterial,
} from './adventureModels';
import { biomeOf, getWorld, GRID, HALF, heightAt, MESH_STEP, REGION_BY_ID, REGIONS, regionAt, slopeAt, START_POS, WATER_LEVEL, WORLD_SIZE, type RegionDef, type WorldEntity } from '../adventure/world';
import type { AdventureState } from '../adventure/state';
import { LEGEND_BY_ID } from '../data/legends';
import { Rng } from '../core/rng';
import { setAmbience, sfx } from '../audio/audio';

export interface OpenWorldCallbacks {
  onPrompt(e: WorldEntity | null, label: string | null): void;
  onInteract(e: WorldEntity): void;
  onEnemyContact(e: WorldEntity, ambush: boolean): void;
  onRegion(r: RegionDef): void;
  onBlocked(msg: string): void;
  /** a Lost Pawn picked up, or a pot broken (gold) */
  onPickup?(kind: 'pawn' | 'pot', id: string): void;
  /** a perfect dodge (for the HUD flourish) */
  onPerfectDodge?(): void;
  /** a one-time contextual hint (the flow decides if it was already shown) */
  onHint?(id: string): void;
}


export { LOST_PAWN_COUNT, lostPawnSpots } from '../adventure/world';
import { lostPawnSpots } from '../adventure/world';

const BIOME_COL: Record<string, string> = {
  meadow: '#78bf55', sakura: '#90cf72', forest: '#2f5e34', snow: '#e8f0fa', volcano: '#3d3034', marsh: '#5f7d4c', desert: '#eec172', citadel: '#8f88a8',
};

const tmp = new THREE.Vector3();
const DUSK_SUN = new THREE.Color('#ff9a62');
const MOON = new THREE.Color('#9fb4ff');
const NIGHT_FOG = new THREE.Color('#1b2340');
const CULLED_KINDS = new Set(['chest', 'lore', 'merchant', 'guard', 'wanderer', 'peddler', 'dungeon']);
const NIGHT_GRADE = new THREE.Color(0.8, 0.88, 1.1);
const GRADE_TMP = new THREE.Color();
const REALM_GRADE: Record<string, [number, number, number, number]> = {
  meadow: [1.03, 1.0, 0.95, 1.2],
  sakura: [1.05, 0.98, 1.02, 1.22],
  forest: [0.92, 1.0, 1.05, 1.1],
  snow: [0.95, 1.0, 1.07, 1.05],
  volcano: [1.1, 0.96, 0.86, 1.18],
  marsh: [0.95, 1.03, 0.93, 1.05],
  desert: [1.08, 1.0, 0.86, 1.15],
  citadel: [0.98, 0.95, 1.08, 1.15],
};

let softTex: THREE.Texture | null = null;
/** A soft round sprite texture (glows, dust). */
function softDot() {
  if (softTex) return softTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  return softTex;
}

/** Spatial hash of circular colliders. */
class Colliders {
  cells = new Map<number, { x: number; z: number; r: number }[]>();
  constructor(private size = 8) {}
  private key(cx: number, cz: number) {
    return cx * 10007 + cz;
  }
  add(c: { x: number; z: number; r: number }) {
    const k = this.key(Math.floor(c.x / this.size), Math.floor(c.z / this.size));
    let l = this.cells.get(k);
    if (!l) this.cells.set(k, (l = []));
    l.push(c);
  }
  near(x: number, z: number) {
    const cx = Math.floor(x / this.size);
    const cz = Math.floor(z / this.size);
    const out: { x: number; z: number; r: number }[] = [];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const l = this.cells.get(this.key(cx + i, cz + j));
        if (l) out.push(...l);
      }
    return out;
  }
}

interface EnemyInst {
  e: WorldEntity;
  g: THREE.Group;
  x: number;
  z: number;
  aggro: boolean;
  alertT: number;
  hop: number;
  alive: boolean;
  /** seconds left in the telegraphed wind-up before a lunge */
  windup: number;
  /** stunned by a perfect dodge */
  stun: number;
}

export class OpenWorldStage implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1600);
  private state: AdventureState;
  cb: OpenWorldCallbacks;
  private sky = buildSky(SKY_PRESETS.day, 900);
  private horizon = buildHorizonRing(820);
  private sun = new THREE.DirectionalLight('#fff1d6', 1.9);
  private hemi = new THREE.HemisphereLight('#d8ecff', '#4a3f35', 0.9);
  private hero: Character;
  private outfit = 'outfit-default';
  private gladiatorShown = -1;
  private colliders = new Colliders();
  private enemies: EnemyInst[] = [];
  private landmarks = new Map<string, THREE.Group>();
  private windMats: THREE.MeshToonMaterial[] = [];
  private animated: { mat: THREE.ShaderMaterial }[] = [];
  private barrier: THREE.Mesh;
  private particles!: THREE.Points;
  private particleVel = new Float32Array(0);
  private fogColor = new THREE.Color('#cfe7ff');
  private fogTarget = new THREE.Color('#cfe7ff');
  private region: RegionDef | null = null;

  // hero physics
  pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private facing = 0;
  private grounded = true;
  stamina = 100;
  private staminaDelay = 0;
  private rollT = 0;
  private rollDir = new THREE.Vector3();
  private strikeT = 0;
  private keys = new Set<string>();
  speed = 0;
  sprinting = false;
  /** blocks movement (menus, cutscenes) */
  frozen = false;
  private invuln = 0;
  private stepT = 0;
  private shards: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  /** title-screen flyover: no hero, slow orbiting camera */
  attract = false;
  private pawns: { id: string; g: THREE.Group; x: number; z: number; taken: boolean }[] = [];
  private pots: { id: string; g: THREE.Group; x: number; z: number; broken: boolean }[] = [];
  private slashes: { m: THREE.Mesh; life: number }[] = [];
  private pillars: { m: THREE.Mesh; life: number; max: number }[] = [];
  /** small props are hidden beyond the fog: far fewer draw calls */
  private culled: { holder: THREE.Group; g: THREE.Object3D; x: number; z: number; moving: boolean }[] = [];
  private cullT = 0;
  private dust: { m: THREE.Mesh; v: THREE.Vector3; life: number; max: number }[] = [];
  private hitStop = 0;
  /** Z-targeting: the enemy the camera is locked onto */
  lockOn: EnemyInst | null = null;
  private slowmo = 0;
  private birds!: THREE.InstancedMesh;
  private birdData: { a: number; r: number; h: number; sp: number; ph: number }[] = [];
  private fireflies!: THREE.Points;
  private nightK = 0;
  /** per-realm colour grade for the post pass (applied by the HUD loop) */
  gradeTint = new THREE.Color(1, 1, 1);
  gradeSat = 1.18;
  private ambT = 0;
  private hinted = new Set<string>();
  private padMove = new THREE.Vector2();
  private padSprint = false;
  /** on-screen joystick (touch devices) */
  touchMove = new THREE.Vector2();
  private padPrev: boolean[] = [];
  /** gamepad buttons the HUD handles (gourd, menu, map) */
  padAction: ((a: 'gourd' | 'menu' | 'map') => void) | null = null;
  private hint(id: string) {
    if (this.hinted.has(id) || this.attract) return;
    this.hinted.add(id);
    this.cb.onHint?.(id);
  }
  /** time of day, 0..1 (0.5 = noon); a full day takes 16 minutes */
  dayT = 0.36;
  private baseSun = new THREE.Color('#fff1d6');
  private baseSunI = 1.9;
  private baseHemiI = 0.9;
  /** accessibility: no shake, no hit-stop */
  reduceMotion = false;
  /** graphics quality: low trims the grass field, wildlife and draw distance */
  quality: 'low' | 'medium' | 'high' = 'high';
  /** photo mode: world paused, free orbit camera */
  photo = false;
  lookSensitivity = 1;
  invertY = false;
  private strikeFlip = false;
  gliding = false;
  private glider!: THREE.Group;
  private scarf!: THREE.Mesh;

  // camera
  yaw = Math.PI;
  pitch = 0.2;
  private dist = 4.7;
  private distGoal = 4.7;
  /** seconds since the player last turned the camera (it drifts back behind Levy while running) */
  private lookIdle = 0;
  private camPos = new THREE.Vector3();
  private shake = 0;
  private dragging = false;
  private prompt: WorldEntity | null = null;
  private time = 0;

  constructor(state: AdventureState, cb: OpenWorldCallbacks, opts?: { attract?: boolean }) {
    this.state = state;
    this.cb = cb;
    const w = getWorld();
    this.scene.background = new THREE.Color('#9fd3ff');
    this.scene.fog = new THREE.Fog('#cfe7ff', 80, 420);
    this.scene.add(this.sky, this.horizon, this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -45;
    sc.right = 45;
    sc.top = 45;
    sc.bottom = -45;
    sc.near = 1;
    sc.far = 220;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);

    this.buildTerrain();
    this.buildWater();
    this.buildVegetation();
    for (const c of w.colliders) this.colliders.add(c);
    this.buildLandmarks();
    this.barrier = buildBarrier();
    this.barrier.position.set(0, heightAt(0, 0) - 30, 0);
    this.scene.add(this.barrier);
    this.animated.push({ mat: this.barrier.material as THREE.ShaderMaterial });
    this.buildParticles();
    this.buildCollectibles(state);
    this.buildWildlife();

    this.hero = new Character(this.heroLook(state));
    this.glider = buildGlider();
    this.glider.visible = false;
    this.hero.root.add(this.glider);
    this.scarf = buildScarf();
    this.hero.root.add(this.scarf);
    this.outfit = state.cosmetics?.outfit ?? 'outfit-default';
    this.hero.attach(this.scene);
    this.attract = !!opts?.attract;
    if (this.attract) {
      this.sky.setPreset(SKY_PRESETS.dusk);
      this.fogTarget.set('#ffc9a8');
      this.fogColor.set('#ffc9a8');
      (this.scene.fog as THREE.Fog).color.set('#ffc9a8');
      (this.scene.fog as THREE.Fog).far = 900;
      this.sun.color.set('#ffc08a');
    }
    this.pos.set(state.hero.x, heightAt(state.hero.x, state.hero.z), state.hero.z);
    this.facing = state.hero.yaw;
    this.yaw = state.hero.yaw + Math.PI;
    this.hero.root.position.copy(this.pos);
    this.refresh(state);
    this.camPos.copy(this.desiredCam());
  }

  // ------------------------------------------------------------------ build

  private buildTerrain() {
    const w = getWorld();
    const step = MESH_STEP;
    const n = Math.floor((GRID - 1) / step) + 1;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, n - 1, n - 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const rock = new THREE.Color('#8e8a92');
    const lava = new THREE.Color('#ff6a1f');
    const vc = this.veinNoise();
    const sand = new THREE.Color('#e9d6a0');
    const roadC = new THREE.Color('#c9ae7c');
    const snowC = new THREE.Color('#f4f7fb');
    const ash = new THREE.Color('#2e2628');
    const tmpC = new THREE.Color();
    const rng = new Rng(7);
    for (let vi = 0; vi < pos.count; vi++) {
      const gx = (vi % n) * step;
      const gz = Math.floor(vi / n) * step;
      const idx = gz * GRID + gx;
      const h = w.heights[idx];
      pos.setY(vi, h);
      // blend biome colours over a 5x5 neighbourhood for soft borders
      c.setRGB(0, 0, 0);
      let cnt = 0;
      for (let dj = -4; dj <= 4; dj += 4)
        for (let di = -4; di <= 4; di += 4) {
          const ii = Math.max(0, Math.min(GRID - 1, gx + di));
          const jj = Math.max(0, Math.min(GRID - 1, gz + dj));
          tmpC.set(BIOME_COL[biomeOf(w.biome[jj * GRID + ii])]);
          c.add(tmpC);
          cnt++;
        }
      c.multiplyScalar(1 / cnt);
      const x = -HALF + gx * w.cell;
      const z = -HALF + gz * w.cell;
      const b = biomeOf(w.biome[idx]);
      const sl = slopeAt(x, z);
      if (b === 'snow' || (b === 'volcano' && h > 60)) c.lerp(b === 'snow' ? snowC : ash, b === 'snow' ? 0.2 : 0.6);
      if (sl > 0.55) c.lerp(b === 'snow' ? new THREE.Color('#a9b4c4') : b === 'volcano' ? ash : rock, Math.min(1, (sl - 0.55) * 2.2));
      // snow caps on every high peak (not the volcano)
      if (h > 34 && b !== 'volcano' && b !== 'desert') c.lerp(snowC, Math.min(0.85, (h - 34) / 14));
      // glowing lava veins on the volcano
      if (b === 'volcano' && h > 6) {
        const v = vc(x, z);
        if (v > 0.93) c.lerp(lava, Math.min(1, (v - 0.93) * 30));
      }
      if (h < 1.6 && h > -2) c.lerp(b === 'marsh' ? new THREE.Color('#5b6f4a') : sand, Math.min(0.75, (1.6 - h) * 0.6));
      if (w.road[idx]) c.lerp(roadC, 0.85);
      // painterly variation: broad patches of sun-bleached and deep grass, darker hollows, brighter crests
      const green = b === 'meadow' || b === 'sakura' || b === 'forest' || b === 'marsh';
      if (green && !w.road[idx] && h > 1.6) {
        const patch = vc(x * 0.55 + 300, z * 0.55);
        if (patch > 0.6) c.lerp(new THREE.Color(b === 'forest' ? '#3f6b2e' : '#b5cf63'), Math.min(0.55, (patch - 0.6) * 1.6));
        else if (patch < 0.25) c.lerp(new THREE.Color(b === 'forest' ? '#1f4628' : '#3f8a46'), Math.min(0.5, (0.25 - patch) * 2));
      }
      const hx = (heightAt(x + 6, z) + heightAt(x - 6, z) + heightAt(x, z + 6) + heightAt(x, z - 6)) / 4;
      const curv = Math.max(-1, Math.min(1, (h - hx) / 3));
      const v = (0.95 + rng.next() * 0.07) * (1 + curv * 0.08);
      colors[vi * 3] = c.r * v;
      colors[vi * 3 + 1] = c.g * v;
      colors[vi * 3 + 2] = c.b * v;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, terrainMaterial());
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  private veinNoise() {
    const rng = new Rng(31);
    const perm = Array.from({ length: 256 }, (_, i) => i);
    rng.shuffle(perm);
    const grad = (ix: number, iz: number) => perm[(perm[ix & 255] + iz) & 255] / 255;
    const smoothN = (x: number, z: number) => {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      const fx = x - ix;
      const fz = z - iz;
      const u = fx * fx * (3 - 2 * fx);
      const v = fz * fz * (3 - 2 * fz);
      const a = grad(ix, iz);
      const b = grad(ix + 1, iz);
      const c = grad(ix, iz + 1);
      const d = grad(ix + 1, iz + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    return (x: number, z: number) => 1 - Math.abs(smoothN(x / 18, z / 18) * 2 - 1) * 1 - Math.abs(smoothN(x / 7 + 40, z / 7) * 2 - 1) * 0.15;
  }

  private buildWater() {
    const w = getWorld();
    // height texture for shoreline foam
    const N = 256;
    const data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = -HALF + (i / (N - 1)) * WORLD_SIZE;
        const z = -HALF + (j / (N - 1)) * WORLD_SIZE;
        const h = heightAt(x, z);
        const v = Math.max(0, Math.min(255, Math.round((h + 16) * 8)));
        data[(j * N + i) * 4] = v;
        data[(j * N + i) * 4 + 3] = 255;
      }
    void w;
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { time: { value: 0 }, hmap: { value: tex }, uHalf: { value: HALF }, size: { value: WORLD_SIZE }, deep: { value: new THREE.Color('#1866a8') }, shallow: { value: new THREE.Color('#38c6d8') } },
      ]),
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        varying vec3 vW;
        void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        uniform float time; uniform sampler2D hmap; uniform float uHalf; uniform float size; uniform vec3 deep; uniform vec3 shallow;
        varying vec3 vW;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 uv = (vW.xz + uHalf) / size;
          float th = texture2D(hmap, uv).r * 255.0 / 8.0 - 16.0;
          float depth = clamp(-th / 8.0, 0.0, 1.0);
          float n = noise(vW.xz*0.12 + vec2(time*0.15, time*0.09))*0.6 + noise(vW.xz*0.3 - time*0.1)*0.4;
          vec3 c = mix(shallow, deep, smoothstep(0.05, 0.8, depth));
          c += step(0.78, n) * 0.08;
          float foam = smoothstep(0.12, 0.0, depth) * (0.6 + 0.4*sin(time*2.0 + th*6.0));
          float bands = step(0.5, fract(depth*6.0 - time*0.25)) * smoothstep(0.35, 0.05, depth) * 0.25;
          // sky sheen at grazing angles and glinting sparkles
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
          c = mix(c, vec3(0.78, 0.9, 1.0), fres * 0.45);
          float glint = step(0.93, noise(vW.xz * 1.7 + vec2(time * 0.8, -time * 0.6))) * step(0.6, noise(vW.xz * 0.4 - time * 0.2));
          c += glint * (0.35 + 0.4 * fres);
          c = mix(c, vec3(1.0), clamp(foam + bands, 0.0, 1.0));
          gl_FragColor = vec4(c, mix(0.92, 0.75, 1.0-depth));
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE * 2.2, WORLD_SIZE * 2.2, 1, 1), mat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = WATER_LEVEL;
    water.renderOrder = 2;
    this.scene.add(water);
    this.animated.push({ mat });
  }

  private buildVegetation() {
    const w = getWorld();
    const rng = new Rng(99);
    type Set = { geo: THREE.BufferGeometry; mats: THREE.Matrix4[]; wind?: number; noInk?: boolean; collide?: number };
    const sets: Record<string, Set> = {
      broad: { geo: treeGeometry('broad'), mats: [], wind: 0.06, collide: 0.5 },
      pine: { geo: treeGeometry('pine'), mats: [], wind: 0.05, collide: 0.45 },
      snowpine: { geo: treeGeometry('snowpine'), mats: [], wind: 0.04, collide: 0.45 },
      palm: { geo: treeGeometry('palm'), mats: [], wind: 0.08, collide: 0.3 },
      dead: { geo: treeGeometry('dead'), mats: [], collide: 0.3 },
      sakura: { geo: sakuraTreeGeometry(), mats: [], wind: 0.05, collide: 0.5 },
      dark: { geo: darkTreeGeometry(), mats: [], wind: 0.03, collide: 0.6 },
      rock: { geo: rockGeometry(), mats: [], collide: 0.9 },
      peak: { geo: mountainGeometry(3), mats: [], collide: 3 },
      reed: { geo: reedGeometry(), mats: [], wind: 0.25, noInk: true },
      cactus: { geo: cactusGeometry(), mats: [], collide: 0.4 },
      mushroom: { geo: mushroomGeometry(), mats: [], noInk: true },
      grass: { geo: grassTuftGeometry(), mats: [], wind: 0.35, noInk: true },
      lava: { geo: lavaRockGeometry(), mats: [], collide: 1.2 },
    };
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const avoid = w.entities.map((e) => ({ x: e.x, z: e.z, r: e.kind === 'boss' ? 30 : e.kind === 'dungeon' ? 9 : e.kind === 'shrine' ? 7 : 4 }));
    const blocked = (x: number, z: number) => {
      if (Math.hypot(x, z) < 100) return true;
      if (Math.hypot(x - START_POS[0], z - START_POS[1]) < 26) return true;
      for (const a of avoid) if (Math.abs(a.x - x) < a.r && Math.abs(a.z - z) < a.r && Math.hypot(a.x - x, a.z - z) < a.r) return true;
      return false;
    };
    const put = (kind: string, x: number, z: number, s: number) => {
      const y = heightAt(x, z);
      q.setFromAxisAngle(up, rng.range(0, Math.PI * 2));
      m.compose(new THREE.Vector3(x, y - 0.05, z), q, new THREE.Vector3(s, s, s));
      sets[kind].mats.push(m.clone());
      const col = sets[kind].collide;
      if (col) this.colliders.add({ x, z, r: col * Math.max(1, s * 0.25) });
    };
    for (let t = 0; t < 110000; t++) {
      const x = rng.range(-HALF + 20, HALF - 20);
      const z = rng.range(-HALF + 20, HALF - 20);
      const h = heightAt(x, z);
      if (h < 0.6) continue;
      const gi = Math.round((x + HALF) / w.cell);
      const gj = Math.round((z + HALF) / w.cell);
      if (w.road[gj * GRID + gi]) continue;
      if (blocked(x, z)) continue;
      const b = biomeOf(w.biome[gj * GRID + gi]);
      const sl = slopeAt(x, z);
      const r = rng.next();
      switch (b) {
        case 'meadow':
          if (r < 0.04) put(rng.chance(0.7) ? 'broad' : 'pine', x, z, rng.range(3.5, 6));
          else if (r < 0.06) put('rock', x, z, rng.range(2, 5));
          else if (r < 0.8) put('grass', x, z, rng.range(0.55, 1.0));
          break;
        case 'sakura':
          if (r < 0.05) put('sakura', x, z, rng.range(1.1, 1.8));
          else if (r < 0.07 && h < 4) put('palm', x, z, rng.range(4, 6));
          else if (r < 0.7) put('grass', x, z, rng.range(0.5, 0.95));
          break;
        case 'forest':
          if (r < 0.14) put('dark', x, z, rng.range(1.1, 2.0));
          else if (r < 0.18) put('mushroom', x, z, rng.range(1.5, 3));
          else if (r < 0.2) put('dead', x, z, rng.range(4, 7));
          else if (r < 0.45) put('grass', x, z, rng.range(0.5, 0.9));
          break;
        case 'snow':
          if (sl > 1.2 && r < 0.03) put('peak', x, z, rng.range(3, 6));
          else if (r < 0.06) put('snowpine', x, z, rng.range(4, 7));
          else if (r < 0.08) put('rock', x, z, rng.range(2, 6));
          break;
        case 'volcano':
          if (r < 0.06) put('lava', x, z, rng.range(1, 2.8));
          else if (r < 0.08) put('dead', x, z, rng.range(4, 6));
          break;
        case 'marsh':
          if (r < 0.05) put('dead', x, z, rng.range(4, 7));
          else if (r < 0.3) put('reed', x, z, rng.range(4, 7));
          break;
        case 'desert':
          if (r < 0.018) put('cactus', x, z, rng.range(4, 8));
          else if (r < 0.03) put('rock', x, z, rng.range(2, 6));
          else if (r < 0.034 && h < 6) put('palm', x, z, rng.range(4, 6));
          break;
      }
    }
    for (const [name, set] of Object.entries(sets)) {
      if (!set.mats.length) continue;
      const mat = set.wind ? windMaterial(set.wind) : name === 'peak' ? terrainMaterial() : toon('#ffffff', { vertexColors: true, key: 'vc' });
      if (set.wind) this.windMats.push(mat);
      const im = new THREE.InstancedMesh(set.geo, mat, set.mats.length);
      set.mats.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.castShadow = name !== 'grass' && name !== 'reed' && name !== 'mushroom';
      im.receiveShadow = true;
      if (set.noInk) im.layers.set(NO_INK_LAYER);
      if (name === 'mushroom') {
        (im.material as THREE.MeshToonMaterial) = toon('#ffffff', { vertexColors: true, key: 'mushroom', emissive: '#4fd1ff', emissiveIntensity: 0.6 });
      }
      this.scene.add(im);
    }
    // lava in the crater
    const v = REGION_BY_ID.volcano.center;
    const lavaMat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform float time; varying vec2 vUv;
        void main(){ vec2 p=vUv*8.0; float n=sin(p.x*1.7+time)*sin(p.y*1.3-time*0.8)+sin((p.x+p.y)*2.1+time*1.4)*0.5;
          vec3 c=mix(vec3(1.0,0.25,0.05), vec3(1.0,0.85,0.2), smoothstep(0.2,0.9,n)); gl_FragColor=vec4(c*1.6,1.0); }`,
    });
    const lava = new THREE.Mesh(new THREE.CircleGeometry(24, 40), lavaMat);
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(v[0], heightAt(v[0], v[1]) + 1.2, v[1]);
    lava.layers.set(NO_INK_LAYER);
    this.scene.add(lava);
    this.animated.push({ mat: lavaMat });
    this.colliders.add({ x: v[0], z: v[1], r: 24 });
    const glow = new THREE.PointLight('#ff6b2b', 400, 90);
    glow.position.set(v[0], lava.position.y + 8, v[1]);
    this.scene.add(glow);
  }

  private buildLandmarks() {
    const w = getWorld();
    for (const e of w.entities) {
      let g: THREE.Group | null = null;
      const reg = REGION_BY_ID[e.region];
      switch (e.kind) {
        case 'shrine': {
          g = buildShrine(false);
          const wisp = buildPassantWisp();
          wisp.position.set(1.8, 1.6, 1.8);
          wisp.visible = false;
          g.add(wisp);
          break;
        }
        case 'ufo': {
          g = new THREE.Group();
          const u = buildUFO(1.3, true);
          u.position.y = 12;
          g.add(u);
          g.userData.fixed = true;
          break;
        }
        case 'boss': {
          const L = LEGEND_BY_ID[e.data];
          const piece = e.data === 'mugnus' ? 'k' : e.data === 'tahl' ? 'n' : e.data === 'karpoff' ? 'b' : e.data === 'kasparoth' ? 'q' : e.data === 'fyscher' ? 'r' : e.data === 'nakamora' ? 'n' : 'b';
          g = buildArena(L.color, piece);
          const boss = new Character(legendLook(L.id, L.portrait));
          boss.root.position.set(0, 1.85, 3.2 * 2.6);
          boss.root.rotation.y = Math.PI;
          boss.root.scale.setScalar(1.5);
          boss.play('calm');
          g.add(boss.root);
          g.userData.npc = boss;
          g.userData.fixed = true;
          const gate = buildFogGate(this.animated);
          gate.name = 'fog-gate';
          g.add(gate);
          break;
        }
        case 'guard': {
          const gd = GUARD_BY_ID[e.data];
          if (!gd) continue;
          g = new THREE.Group();
          const npc = new Character(lookFromPortrait(gd.spec, { style: gd.armoured ? 'armour' : 'rogue', sword: true }));
          npc.play('idle');
          g.add(npc.root);
          g.userData.npc = npc;
          g.add(beacon(LEGEND_BY_ID[gd.boss].color, 6, 0.3));
          break;
        }
        case 'colosseum': {
          const c = buildColosseum();
          g = c.group;
          // pillars collide; the gate stays open
          const rot = Math.atan2(-e.x, -e.z) + Math.PI;
          for (const [px, pz] of c.pillars) {
            const wx = e.x + px * Math.cos(rot) + pz * Math.sin(rot);
            const wz = e.z - px * Math.sin(rot) + pz * Math.cos(rot);
            this.colliders.add({ x: wx, z: wz, r: 1.3 });
          }
          break;
        }
        case 'dungeon':
          g = buildDungeonGate(reg.color === '#eef4fb' ? '#9ad1ff' : reg.color);
          break;
        case 'merchant':
          g = buildTent();
          break;
        case 'peddler': {
          const pd = PEDDLER_BY_ID[e.data];
          g = buildPeddler(pd.id, pd.color);
          g.scale.setScalar(1.3);
          g.userData.home = { x: e.x, z: e.z, t: (e.x * 7.3 + e.z) % 6.28, dir: 1 };
          g.add(beacon(pd.color, 8, 0.4));
          break;
        }
        case 'lore':
          g = buildLoreStone(e.data.startsWith('famous-'));
          break;
        case 'chest':
          g = buildChest();
          break;
        case 'wanderer': {
          const L = LEGEND_BY_ID[e.data];
          g = new THREE.Group();
          const npc = new Character(legendLook(L.id, L.portrait));
          npc.play('calm');
          g.add(npc.root);
          g.userData.npc = npc;
          g.add(beacon(L.color, 10, 0.5));
          break;
        }
        case 'gate': {
          const cit = buildCitadel();
          cit.position.set(0, heightAt(0, 0) - 0.5, 0);
          this.scene.add(cit);
          continue;
        }
        default:
          continue;
      }
      if (!g) continue;
      g.position.set(e.x, heightAt(e.x, e.z), e.z);
      // face the nearest road / centre
      g.rotation.y = Math.atan2(-e.x, -e.z) + (e.kind === 'dungeon' ? 0 : Math.PI);
      if (e.kind === 'guard') {
        // guards face away from their throne, toward whoever approaches
        const boss = w.entities.find((b) => b.kind === 'boss' && b.data === e.data.split(':')[0])!;
        g.rotation.y = Math.atan2(e.x - boss.x, e.z - boss.z);
        g.userData.fixed = true;
      }
      if (e.kind === 'colosseum') g.userData.fixed = true;
      this.addPad(e, g);
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && !o.layers.isEnabled(NO_INK_LAYER)) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      if (CULLED_KINDS.has(e.kind)) this.addCulled(g, e.x, e.z);
      else this.scene.add(g);
      this.landmarks.set(e.id, g);
      if (e.kind === 'dungeon') {
        const portal = g.getObjectByName('portal') as THREE.Mesh;
        this.animated.push({ mat: portal.material as THREE.ShaderMaterial });
      }
    }
  }

  private buildParticles() {
    const n = 1400;
    const pos = new Float32Array(n * 3);
    this.particleVel = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 120;
      pos[i * 3 + 1] = Math.random() * 40;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 120;
      this.particleVel[i] = 0.5 + Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d')!;
    const grd = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    this.particles = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.25, map: tex, transparent: true, opacity: 0.9, depthWrite: false }));
    this.particles.layers.set(NO_INK_LAYER);
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);
  }

  // ------------------------------------------------------------------ state sync

  /** Apply adventure state: defeated enemies, active shrines, cleared items, barrier. */
  refresh(state: AdventureState) {
    this.state = state;
    const outfit = state.cosmetics?.outfit ?? 'outfit-default';
    if (this.hero && outfit !== this.outfit) {
      this.outfit = outfit;
      const fresh = new Character(this.heroLook(state));
      fresh.root.position.copy(this.hero.root.position);
      fresh.root.rotation.copy(this.hero.root.rotation);
      this.hero.dispose();
      this.hero = fresh;
      this.hero.attach(this.scene);
    }
    const w = getWorld();
    // enemies
    for (const en of this.enemies) {
      const holder = en.g.parent;
      if (holder && holder !== this.scene) this.scene.remove(holder);
      else this.scene.remove(en.g);
    }
    const gone = new Set(this.enemies.map((en) => en.g));
    this.culled = this.culled.filter((c) => !gone.has(c.g as THREE.Group));
    this.enemies = [];
    for (const e of w.entities) {
      if (e.kind !== 'enemy' && e.kind !== 'elite') continue;
      if (state.defeated.includes(e.id) || state.cleared.includes(e.id)) continue;
      const reg = REGION_BY_ID[e.region];
      const boss = reg.boss ? LEGEND_BY_ID[reg.boss] : null;
      const g = buildWarrior(e.data as any, boss?.color ?? '#ff3355', e.kind === 'elite');
      g.position.set(e.x, heightAt(e.x, e.z), e.z);
      this.addCulled(g, e.x, e.z, true);
      g.userData.baseScale = g.scale.x;
      this.enemies.push({ e, g, x: e.x, z: e.z, aggro: false, alertT: 0, hop: Math.random() * 6, alive: true, windup: 0, stun: 0 });
    }
    for (const e of w.entities) {
      const g = this.landmarks.get(e.id);
      if (!g) continue;
      if (e.kind === 'shrine') {
        setShrineActive(g, state.shrines.includes(e.id));
        const wisp = g.getObjectByName('wisp');
        if (wisp) wisp.visible = state.shrines.includes(e.id);
      }
      if (e.kind === 'ufo') g.visible = this.ufoAvailable(e, state);
      if (e.kind === 'chest' || e.kind === 'lore') {
        const done = state.cleared.includes(e.id);
        const b = g.getObjectByName('beacon');
        if (b) b.userData.on = !done;
        const lid = g.getObjectByName('lid');
        if (lid && done) lid.rotation.x = -1.9;
      }
      if (e.kind === 'guard') {
        const beaten = state.guards?.includes(e.data);
        const npc = g.userData.npc as Character | undefined;
        if (beaten && g.visible && !g.userData.dying) {
          g.userData.dying = true;
          npc?.play('death');
          setTimeout(() => (g.visible = false), 2400);
        } else if (!beaten) {
          g.visible = true;
          g.userData.dying = false;
        }
      }
      if (e.kind === 'colosseum' && this.gladiatorShown !== (state.arenaRank ?? 0)) {
        this.gladiatorShown = state.arenaRank ?? 0;
        const old = g.userData.npc as Character | undefined;
        old?.detach();
        g.userData.npc = undefined;
        const gl = GLADIATORS[this.gladiatorShown];
        if (gl) {
          const npc = new Character(lookFromPortrait(gl.spec, { style: this.gladiatorShown >= 6 ? 'armour' : 'rogue', sword: true }));
          npc.root.rotation.y = 0;
          npc.play('idle');
          g.add(npc.root);
          g.userData.npc = npc;
        }
      }
      if (e.kind === 'boss') {
        const beaten = !!state.bosses[e.data];
        const bossNpc = g.userData.npc as Character | undefined;
        if (bossNpc) {
          bossNpc.root.visible = state.bosses[e.data] !== 'absorbed';
          bossNpc.play(beaten ? 'calm' : 'idle');
        }
        const st = g.getObjectByName('statue');
        if (st) {
          st.rotation.z = beaten ? Math.PI / 2 : 0;
          st.position.y = beaten ? 2.5 : 0.5;
        }
        const b = g.getObjectByName('beacon');
        if (b) b.userData.on = !beaten;
      }
      if (e.kind === 'dungeon' || e.kind === 'wanderer') {
        const b = g.getObjectByName('beacon');
        if (b) b.userData.on = !state.cleared.includes(e.id);
      }
    }
    this.barrier.visible = state.shards.length < 6;
    (this.barrier.material as THREE.ShaderMaterial).uniforms.power.value = 1;
  }

  /** Lost Pawns (glowing, hidden) and breakable clay pots around shrines and roads. */
  private buildCollectibles(state: AdventureState) {
    const pawnMat = toon('#fff8e6', { emissive: '#ffd27a', emissiveIntensity: 0.55, key: 'lost-pawn' });
    const pawnGeo = new THREE.LatheGeometry(
      [[0, 0], [0.32, 0], [0.32, 0.08], [0.22, 0.14], [0.12, 0.42], [0.2, 0.5], [0.12, 0.56], [0.16, 0.68], [0.1, 0.8], [0, 0.82]].map(([x, y]) => new THREE.Vector2(x, y)),
      14,
    );
    const glowMat = new THREE.SpriteMaterial({ map: softDot(), color: '#ffd27a', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const sp of lostPawnSpots()) {
      const g = new THREE.Group();
      const m = new THREE.Mesh(pawnGeo, pawnMat);
      m.scale.setScalar(1.3);
      m.castShadow = true;
      m.name = 'pawn';
      const glow = new THREE.Sprite(glowMat);
      glow.scale.setScalar(2.2);
      glow.position.y = 0.6;
      glow.layers.set(NO_INK_LAYER);
      g.add(m, glow);
      g.position.set(sp.x, heightAt(sp.x, sp.z) + 0.3, sp.z);
      const taken = (state.lostPawns ?? []).includes(sp.id);
      g.visible = !taken;
      this.addCulled(g, sp.x, sp.z);
      this.pawns.push({ id: sp.id, g, x: sp.x, z: sp.z, taken });
    }
    // clay pots: a few beside every shrine and along the roads
    const potGeo = new THREE.LatheGeometry(
      [[0, 0], [0.34, 0.02], [0.46, 0.2], [0.5, 0.42], [0.4, 0.66], [0.22, 0.78], [0.24, 0.88], [0.18, 0.9]].map(([x, y]) => new THREE.Vector2(x, y)),
      12,
    );
    const potMats = [toon('#c4703e'), toon('#a85a32'), toon('#d48a52')];
    const rng = new Rng(777);
    let k = 0;
    for (const e of getWorld().entities) {
      if (e.kind !== 'shrine' && e.kind !== 'merchant' && e.kind !== 'guard') continue;
      const n = e.kind === 'shrine' ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const a = rng.next() * Math.PI * 2;
        const d = e.kind === 'shrine' ? 6.5 + rng.next() * 2 : 4 + rng.next() * 2;
        const x = e.x + Math.cos(a) * d;
        const z = e.z + Math.sin(a) * d;
        if (heightAt(x, z) < WATER_LEVEL + 0.3) continue;
        const g = new THREE.Group();
        const m = new THREE.Mesh(potGeo, potMats[k % 3]);
        m.castShadow = true;
        m.scale.setScalar(0.9 + rng.next() * 0.5);
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.03, 4, 16), toon('#3b2418'));
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.42 * m.scale.x;
        g.add(m, band);
        g.position.set(x, this.groundAt(x, z), z);
        g.rotation.y = rng.next() * 6;
        this.addCulled(g, x, z);
        this.pots.push({ id: `pot-${k++}`, g, x, z, broken: false });
      }
    }
  }

  /** Birds wheeling overhead by day, fireflies drifting at night and in the dark woods. */
  private buildWildlife() {
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, -0.9, 0.12, -0.1, 0, 0, -0.15, 0, 0, 0.25, 0.9, 0.12, -0.1, 0, 0, -0.15], 3));
    wing.computeVertexNormals();
    this.birds = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: '#2a2530', side: THREE.DoubleSide }), 14);
    this.birds.frustumCulled = false;
    this.birds.layers.set(NO_INK_LAYER);
    const rng = new Rng(55);
    for (let i = 0; i < 14; i++) this.birdData.push({ a: rng.next() * 6.28, r: 18 + rng.next() * 22, h: 22 + rng.next() * 14, sp: 0.18 + rng.next() * 0.12, ph: rng.next() * 6.28 });
    this.scene.add(this.birds);
    const n = 70;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(rng.next() - 0.5) * 50, rng.next() * 4, (rng.next() - 0.5) * 50], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.fireflies = new THREE.Points(g, new THREE.PointsMaterial({ map: softDot(), color: '#d8ff7a', size: 0.55, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.fireflies.frustumCulled = false;
    this.fireflies.layers.set(NO_INK_LAYER);
    this.scene.add(this.fireflies);
  }

  private updateWildlife(dt: number, time: number, regId: string) {
    if (this.quality === 'low') {
      this.birds.visible = false;
      this.fireflies.visible = false;
      return;
    }
    const day = 1 - this.nightK;
    const birdsOn = day > 0.5 && regId !== 'volcano' && regId !== 'citadel' && regId !== 'forest';
    this.birds.visible = birdsOn;
    if (birdsOn) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const sc = new THREE.Vector3();
      const p = new THREE.Vector3();
      // a flock that loosely follows Levy at a distance
      const cx = this.pos.x + 30;
      const cz = this.pos.z - 20;
      this.birdData.forEach((b, i) => {
        b.a += dt * b.sp;
        p.set(cx + Math.cos(b.a) * b.r, heightAt(cx, cz) + b.h + Math.sin(time * 0.5 + b.ph) * 2, cz + Math.sin(b.a) * b.r);
        e.set(0, -b.a, 0);
        q.setFromEuler(e);
        const flap = 0.35 + 0.65 * Math.abs(Math.sin(time * 7 + b.ph));
        sc.set(1, flap, 1);
        m.compose(p, q, sc);
        this.birds.setMatrixAt(i, m);
      });
      this.birds.instanceMatrix.needsUpdate = true;
    }
    const ffK = Math.max(this.nightK, regId === 'forest' || regId === 'marsh' ? 0.7 : 0);
    const mat = this.fireflies.material as THREE.PointsMaterial;
    mat.opacity += (ffK * 0.95 - mat.opacity) * Math.min(1, dt * 2);
    this.fireflies.visible = mat.opacity > 0.02;
    if (this.fireflies.visible) {
      this.fireflies.position.set(this.pos.x, heightAt(this.pos.x, this.pos.z) + 0.6, this.pos.z);
      const pp = this.fireflies.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pp.count; i++) {
        pp.setY(i, 0.3 + ((Math.sin(time * 0.7 + i * 1.7) + 1) * 1.6));
        pp.setX(i, pp.getX(i) + Math.sin(time * 0.9 + i) * dt * 0.6);
        pp.setZ(i, pp.getZ(i) + Math.cos(time * 0.8 + i * 1.3) * dt * 0.6);
      }
      pp.needsUpdate = true;
      mat.size = 0.45 + Math.sin(time * 3) * 0.08;
    }
  }

  /** The scarf streams back with speed, flutters in the wind and droops at rest. */
  private updateScarf(time: number) {
    const geo = this.scarf.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const base = geo.userData.base as Float32Array;
    const sp = Math.min(1, this.speed / 12) + (this.gliding ? 0.6 : 0);
    const lift = Math.min(1, sp * 1.1);
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const t = base[i * 3 + 2]; // 0 at the neck, 1 at the tail
      // back (-z) and up with speed, down at rest; a travelling wave along it
      // at rest it hangs off the shoulders and away from the back, swaying a little
      const back = -0.1 - t * (0.42 + 0.8 * lift);
      const down = -t * (0.7 - 0.62 * lift);
      const wave = Math.sin(time * (2.2 + sp * 13) - t * 6) * (0.05 + 0.12 * sp) * t;
      pos.setXYZ(i, bx + wave * 0.6, down + Math.cos(time * 9 - t * 5) * 0.05 * t * sp, back + wave * 0.2);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  private roadIdx() {
    const w = getWorld();
    const gx = Math.round((this.pos.x + HALF) / w.cell);
    const gz = Math.round((this.pos.z + HALF) / w.cell);
    return THREE.MathUtils.clamp(gz, 0, GRID - 1) * GRID + THREE.MathUtils.clamp(gx, 0, GRID - 1);
  }

  private addCulled(g: THREE.Object3D, x: number, z: number, moving = false) {
    const holder = new THREE.Group();
    holder.add(g);
    this.scene.add(holder);
    this.culled.push({ holder, g, x, z, moving });
  }

  private updateCulling() {
    const f = this.scene.fog as THREE.Fog;
    const far = ((f?.far ?? 400) + 40) * (this.quality === 'low' ? 0.6 : this.quality === 'medium' ? 0.8 : 1);
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    for (const c of this.culled) {
      const x = c.moving ? c.g.position.x : c.x;
      const z = c.moving ? c.g.position.z : c.z;
      c.holder.visible = Math.abs(x - cx) < far && Math.abs(z - cz) < far && Math.hypot(x - cx, z - cz) < far;
    }
  }

  /** A column of light (shrine lit, fast travel arrival). */
  lightPillar(x: number, z: number, color = '#8ff3ff', big = true) {
    const h = big ? 140 : 40;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(big ? 2.2 : 1.4, big ? 3.2 : 2, h, 24, 1, true).translate(0, h / 2, 0), mat);
    m.position.set(x, this.groundAt(x, z), z);
    m.layers.set(NO_INK_LAYER);
    this.scene.add(m);
    this.pillars.push({ m, life: big ? 2.6 : 1.4, max: big ? 2.6 : 1.4 });
    this.puff(x, this.groundAt(x, z), z, big ? 18 : 10, 3, color);
  }

  /** A crescent of light in front of Levy for every strike. */
  private spawnSlash() {
    const geo = new THREE.RingGeometry(1.0, 1.65, 28, 1, Math.PI * 0.08, Math.PI * 0.84);
    const mat = new THREE.MeshBasicMaterial({ color: '#fff3cf', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(geo, mat);
    m.layers.set(NO_INK_LAYER);
    m.position.copy(this.pos).add(new THREE.Vector3(0, 0.55, 0));
    m.rotation.order = 'YXZ';
    m.rotation.set(Math.PI / 2 - 0.45, this.facing, (this.strikeFlip = !this.strikeFlip) ? 0.35 : -0.35);
    this.scene.add(m);
    this.slashes.push({ m, life: 0.22 });
  }

  private puff(x: number, y: number, z: number, n = 6, spread = 1.5, color = '#e8dcc4') {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color, transparent: true, opacity: 0.6, depthWrite: false }));
      m.layers.set(NO_INK_LAYER);
      m.scale.setScalar(0.7 + Math.random() * 0.5);
      m.position.set(x + (Math.random() - 0.5) * 0.5, y + 0.25, z + (Math.random() - 0.5) * 0.5);
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2;
      this.dust.push({ m: m as unknown as THREE.Mesh, v: new THREE.Vector3(Math.cos(a) * spread, 0.6 + Math.random() * 0.8, Math.sin(a) * spread), life: 0.7, max: 0.7 });
    }
  }

  /** Shatter effect where a warrior fell. */
  shatter(x: number, z: number, color = '#3b3346') {
    const y = heightAt(x, z) + 1.2;
    const mat = toon(color);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.15 + Math.random() * 0.25), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      this.scene.add(m);
      this.shards.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 8, 4 + Math.random() * 6, (Math.random() - 0.5) * 8), life: 1.4 });
    }
  }

  /** Leave title-screen flyover mode and hand control to the hero. */
  beginPlay(state: AdventureState, cb: OpenWorldCallbacks) {
    this.attract = false;
    this.cb = cb;
    this.hero.root.visible = true;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -45;
    sc.right = sc.top = 45;
    sc.updateProjectionMatrix();
    (this.scene.fog as THREE.Fog).far = 420;
    this.camera.fov = 60;
    this.refresh(state);
    this.teleport(state.hero.x, state.hero.z, state.hero.yaw);
  }

  /** Is this UFO sighting the one Witty Alien is waiting at? */
  ufoAvailable(e: WorldEntity, state: AdventureState) {
    // after the twist only the orbital beam remains, until Witty is dealt with
    if (state.twist) return e.data === '3' && !state.wittyFate;
    const thrones = Object.keys(state.bosses).length;
    return thrones >= 1 && (state.alien ?? 0) < 4 && e.data === String(state.alien ?? 0);
  }

  private companion: THREE.Group | null = null;

  /** Witty Alien's little saucer, following GothamChess around. */
  // ------------------------------------------------------------ lush ground near the hero
  private patch: { grass: THREE.InstancedMesh; flowers: THREE.InstancedMesh[]; cx: number; cz: number; r: number } | null = null;

  /** A dense field of grass and wildflowers that follows the hero (cheap, and the near ground never looks bare). */
  private updateGrassPatch() {
    const CELL = 1.5;
    const R = this.quality === 'low' ? 14 : this.quality === 'medium' ? 22 : 30;
    const cx = Math.round(this.pos.x / 8) * 8;
    const cz = Math.round(this.pos.z / 8) * 8;
    if (this.patch && this.patch.cx === cx && this.patch.cz === cz && this.patch.r === R) return;
    const max = Math.ceil(((2 * 30) / CELL) ** 2);
    if (!this.patch) {
      const mat = windMaterial(0.35);
      this.windMats.push(mat);
      const grass = new THREE.InstancedMesh(grassTuftGeometry(), mat, max);
      const fmat = windMaterial(0.25);
      this.windMats.push(fmat);
      const flowers = [0, 2, 1].map((v) => new THREE.InstancedMesh(flowerGeometry(v), fmat, Math.ceil(max / 6)));
      for (const im of [grass, ...flowers]) {
        im.layers.set(NO_INK_LAYER);
        im.receiveShadow = true;
        im.frustumCulled = false;
        this.scene.add(im);
      }
      this.patch = { grass, flowers, cx, cz, r: R };
    }
    this.patch.cx = cx;
    this.patch.cz = cz;
    this.patch.r = R;
    const w = getWorld();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const hash = (i: number, j: number, k: number) => {
      const x = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
      return x - Math.floor(x);
    };
    let ng = 0;
    const nf = [0, 0, 0];
    const i0 = Math.floor((cx - R) / CELL);
    const j0 = Math.floor((cz - R) / CELL);
    for (let i = i0; i < i0 + (2 * R) / CELL; i++)
      for (let j = j0; j < j0 + (2 * R) / CELL; j++) {
        const x = (i + hash(i, j, 1)) * CELL;
        const z = (j + hash(i, j, 2)) * CELL;
        if (Math.hypot(x - cx, z - cz) > R) continue;
        const h = heightAt(x, z);
        if (h < 1.2) continue;
        const gi = Math.round((x + HALF) / w.cell);
        const gj = Math.round((z + HALF) / w.cell);
        const b = biomeOf(w.biome[gj * GRID + gi]);
        if (b !== 'meadow' && b !== 'sakura' && b !== 'forest') continue;
        if (w.road[gj * GRID + gi] || slopeAt(x, z) > 0.9) continue;
        if (this.colliders.near(x, z).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.3)) continue;
        const s = 0.55 + hash(i, j, 3) * 0.55;
        q.setFromAxisAngle(up, hash(i, j, 4) * 6.28);
        m.compose(new THREE.Vector3(x, h - 0.04, z), q, new THREE.Vector3(s, s * (0.8 + hash(i, j, 5) * 0.5), s));
        const fl = Math.floor(hash(i, j, 7) * 3);
        if (b !== 'forest' && hash(i, j, 6) < 0.16 && nf[fl] < Math.ceil(max / 6)) this.patch.flowers[fl].setMatrixAt(nf[fl]++, m);
        else if (ng < max) this.patch.grass.setMatrixAt(ng++, m);
      }
    this.patch.grass.count = ng;
    this.patch.grass.instanceMatrix.needsUpdate = true;
    this.patch.flowers.forEach((f, k) => {
      f.count = nf[k];
      f.instanceMatrix.needsUpdate = true;
    });
  }

  private trainingMarker: THREE.Group | null = null;
  private puzzleStone: THREE.Group | null = null;

  /** Passant's guiding light (and the Puzzle Stone) during the training ground. */
  private updateTraining(time: number) {
    const t = trainingTarget(this.state);
    if (!t) {
      if (this.trainingMarker) this.trainingMarker.visible = false;
      if (this.puzzleStone) this.puzzleStone.visible = false;
      return;
    }
    if (!this.trainingMarker) {
      this.trainingMarker = new THREE.Group();
      const wisp = buildPassantWisp();
      wisp.scale.setScalar(1.6);
      this.trainingMarker.add(wisp, beacon('#2bd9ff', 12, 0.45));
      this.scene.add(this.trainingMarker);
      this.puzzleStone = buildLoreStone();
      this.scene.add(this.puzzleStone);
    }
    const isPuzzle = TRAINING[this.state.training ?? -1]?.id === 'puzzle';
    this.trainingMarker.visible = true;
    this.trainingMarker.position.set(t.x, heightAt(t.x, t.z) + (isPuzzle ? 2.6 : 1.2) + Math.sin(time * 2) * 0.2, t.z);
    this.trainingMarker.rotation.y = time * 0.8;
    const b = this.trainingMarker.getObjectByName('beacon');
    if (b) b.visible = Math.hypot(t.x - this.pos.x, t.z - this.pos.z) > 8;
    this.puzzleStone!.visible = isPuzzle;
    if (isPuzzle) this.puzzleStone!.position.set(t.x, heightAt(t.x, t.z), t.z);
  }

  private updateCompanion(dt: number, time: number) {
    const on = (this.state.alien ?? 0) >= 4 && (!this.state.twist || this.state.wittyFate === 'redeemed');
    if (on && !this.companion) {
      this.companion = buildUFO(0.28, false);
      this.companion.position.copy(this.pos).add(new THREE.Vector3(1.5, 3.2, 1.5));
      this.scene.add(this.companion);
    }
    if (!on && this.companion) {
      this.scene.remove(this.companion);
      this.companion = null;
    }
    if (!this.companion) return;
    const side = new THREE.Vector3(Math.cos(this.facing), 0, -Math.sin(this.facing)).multiplyScalar(1.4);
    const back = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)).multiplyScalar(-0.9);
    const want = this.pos.clone().add(side).add(back).add(new THREE.Vector3(0, 2.9 + Math.sin(time * 2.2) * 0.25, 0));
    this.companion.position.lerp(want, Math.min(1, dt * 3));
    this.companion.rotation.y += dt * 1.8;
    this.companion.rotation.z = Math.sin(time * 1.7) * 0.12;
  }

  private heroLook(state: AdventureState) {
    const o = OUTFITS[state.cosmetics?.outfit ?? 'outfit-default'] ?? {};
    return { ...HERO_LOOK, colors: { ...HERO_LOOK.colors, ...o } };
  }

  teleport(x: number, z: number, yaw?: number) {
    // find the nearest dry, open ground
    const ok = (px: number, pz: number) => heightAt(px, pz) > 0.6 && slopeAt(px, pz) < 0.9 && !this.colliders.near(px, pz).some((c) => Math.hypot(px - c.x, pz - c.z) < c.r + 0.6);
    if (!ok(x, z)) {
      search: for (let r = 2; r < 80; r += 2)
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          const px = x + Math.cos(a) * r;
          const pz = z + Math.sin(a) * r;
          if (ok(px, pz)) {
            x = px;
            z = pz;
            break search;
          }
        }
    }
    this.pos.set(x, this.groundAt(x, z), z);
    this.vel.set(0, 0, 0);
    this.lastSafe.copy(this.pos);
    if (yaw !== undefined) {
      this.facing = yaw;
      this.yaw = yaw + Math.PI;
    }
    this.camPos.copy(this.desiredCam());
    this.region = null;
  }

  // ------------------------------------------------------------------ input

  onKey(e: KeyboardEvent, down: boolean) {
    const k = e.key.toLowerCase();
    if (down) this.keys.add(k);
    else this.keys.delete(k);
    if (!down || this.frozen) return;
    if (k === ' ') {
      if (this.grounded) this.jump();
      else if (this.vel.y < 1 && this.stamina > 5) this.gliding = !this.gliding;
    }
    if (k === 'q' || k === 'control') this.dodge();
    if (k === 'e' && this.prompt) this.cb.onInteract(this.prompt);
    if (k === 'f') this.toggleLockOn();
    if (k === 'c') {
      // snap the camera back behind Levy
      this.yaw = this.facing + Math.PI;
      this.pitch = 0.2;
      this.lookIdle = 0;
    }
  }

  onPointerDown(e: PointerEvent) {
    if (this.photo) {
      this.dragging = true;
      return;
    }
    if (this.frozen) return;
    if (document.pointerLockElement) {
      if (e.button === 0) this.strike();
      if (e.button === 2) this.dodge();
      return;
    }
    if (e.button === 2 || e.button === 1) this.dragging = true;
    else if (e.button === 0) {
      const canvas = e.target as HTMLCanvasElement;
      canvas.requestPointerLock?.();
    }
  }

  onPointerUp() {
    this.dragging = false;
  }

  onPointerMove(e: PointerEvent) {
    if (this.frozen && !this.photo) return;
    const locked = !!document.pointerLockElement;
    if (locked || this.dragging) {
      const k = (locked ? 0.0024 : 0.005) * this.lookSensitivity;
      this.yaw -= e.movementX * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * k * (this.invertY ? -1 : 1), -0.3, 0.95);
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) this.lookIdle = 0;
    }
  }

  onWheel(e: WheelEvent) {
    this.distGoal = THREE.MathUtils.clamp(this.distGoal * (1 + Math.sign(e.deltaY) * 0.1), this.photo ? 1.4 : 2.8, this.photo ? 30 : 14);
  }

  onActivate() {
    this.keys.clear();
  }

  onDeactivate() {
    this.keys.clear();
    setAmbience(null, 0);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Lock onto the nearest awake enemy in front (Zelda's Z-targeting); press again to release. */
  private toggleLockOn() {
    if (this.lockOn) {
      this.lockOn = null;
      return;
    }
    let best: EnemyInst | null = null;
    let bd = 26;
    for (const en of this.enemies) {
      if (!en.alive || !en.g.visible) continue;
      const d = Math.hypot(en.x - this.pos.x, en.z - this.pos.z);
      if (d < bd) {
        bd = d;
        best = en;
      }
    }
    this.lockOn = best;
    if (best) sfx('flash');
  }

  /** The nearest Lost Pawn still hidden within sensing range (the compass shimmers). */
  sensePawn(range = 55) {
    let best: { x: number; z: number; d: number } | null = null;
    for (const pw of this.pawns) {
      if (pw.taken) continue;
      const d = Math.hypot(pw.x - this.pos.x, pw.z - this.pos.z);
      if (d < range && (!best || d < best.d)) best = { x: pw.x, z: pw.z, d };
    }
    return best;
  }

  /** Screen position of the locked-on enemy, for the HUD reticle. */
  lockOnScreen() {
    const en = this.lockOn;
    if (!en || !en.alive) return null;
    return this.project(en.x, en.g.position.y + 1.4, en.z);
  }

  private jump() {
    if (!this.grounded || this.rollT > 0) return;
    this.vel.y = 9;
    this.grounded = false;
    this.hero.play('jump');
    sfx('whoosh');
  }

  private dodge() {
    if (this.rollT > 0 || this.stamina < 18) return;
    this.stamina -= 18;
    this.staminaDelay = 0.7;
    this.rollT = 0.45;
    this.strikeT = 0;
    this.invuln = 0.5;
    const dir = this.inputDir();
    this.rollDir.copy(dir.lengthSq() > 0 ? dir : new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)));
    this.facing = Math.atan2(this.rollDir.x, this.rollDir.z);
    this.hero.play('roll');
    this.hero.afterimage(this.scene);
    sfx('whoosh');
    // a dodge during an enemy's wind-up is a perfect dodge: time slows and it is left reeling
    for (const en of this.enemies) {
      if (en.alive && en.windup > 0 && Math.hypot(en.x - this.pos.x, en.z - this.pos.z) < 6) {
        en.windup = 0;
        en.stun = 2.2;
        this.slowmo = 0.9;
        this.cb.onPerfectDodge?.();
        sfx('flash');
      }
    }
  }

  private strike() {
    if (this.strikeT > 0 || this.rollT > 0) return;
    // Lock out the next strike until this swing has played through, so every
    // click gets a full swing instead of a sound and a crescent with no blade.
    this.strikeT = Math.max(0.45, this.hero.onceDuration('strike'));
    if (this.lockOn?.alive) this.facing = Math.atan2(this.lockOn.x - this.pos.x, this.lockOn.z - this.pos.z);
    this.hero.play('strike', 0.08, true);
    sfx('whoosh');
    this.spawnSlash();
    // clay pots break and spill gold
    {
      const fx = Math.sin(this.facing);
      const fz = Math.cos(this.facing);
      for (const pot of this.pots) {
        if (pot.broken) continue;
        const dx = pot.x - this.pos.x;
        const dz = pot.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.6 && (dx * fx + dz * fz) / (d || 1) > 0.2) {
          pot.broken = true;
          pot.g.visible = false;
          this.shatter(pot.x, pot.z, '#c4703e');
          this.hitStop = 0.07;
          this.shake = 0.25;
          sfx('capture');
          this.cb.onPickup?.('pot', pot.id);
        }
      }
    }
    // ambush any warrior in front
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const dx = en.x - this.pos.x;
      const dz = en.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 4.2 && (dx * fx + dz * fz) / (d || 1) > 0.3) {
        en.alive = false;
        this.shake = 0.5;
        this.hitStop = 0.12;
        setTimeout(() => this.cb.onEnemyContact(en.e, true), 220);
        return;
      }
    }
  }

  /** Controller support (standard mapping): sticks, face buttons, bumpers. */
  private pollGamepad(dt: number) {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find((g) => g && g.connected);
    if (!gp) {
      this.padMove.set(0, 0);
      this.padSprint = false;
      return;
    }
    const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
    this.padMove.set(dz(gp.axes[0] ?? 0), dz(gp.axes[1] ?? 0));
    const rx = dz(gp.axes[2] ?? 0);
    const ry = dz(gp.axes[3] ?? 0);
    const pressed = gp.buttons.map((b) => b.pressed);
    const edge = (i: number) => pressed[i] && !this.padPrev[i];
    this.padSprint = (gp.buttons[7]?.value ?? 0) > 0.4 || !!pressed[10];
    if (!this.frozen) {
      this.yaw -= rx * dt * 2.6 * this.lookSensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch + ry * dt * 1.8 * this.lookSensitivity * (this.invertY ? -1 : 1), -0.3, 0.95);
      if (rx || ry) this.lookIdle = 0;
      if (edge(0)) this.onKey(new KeyboardEvent('keydown', { key: ' ' }), true);
      if (edge(1)) this.dodge();
      if (edge(2)) this.strike();
      if (edge(3) && this.prompt) this.cb.onInteract(this.prompt);
      if (edge(4)) this.toggleLockOn();
      if (edge(11)) {
        this.yaw = this.facing + Math.PI;
        this.pitch = 0.2;
      }
      if (edge(12)) this.padAction?.('gourd');
      if (edge(8)) this.padAction?.('map');
    }
    if (edge(9)) this.padAction?.('menu');
    this.padPrev = pressed;
  }

  /** On-screen buttons (touch devices). */
  touchAction(a: 'jump' | 'dodge' | 'strike' | 'interact' | 'lock') {
    if (this.frozen) return;
    if (a === 'jump') this.onKey(new KeyboardEvent('keydown', { key: ' ' }), true);
    else if (a === 'dodge') this.dodge();
    else if (a === 'strike') this.strike();
    else if (a === 'lock') this.toggleLockOn();
    else if (this.prompt) this.cb.onInteract(this.prompt);
  }

  /** Touch-drag look. */
  touchLook(dx: number, dy: number) {
    if (this.frozen && !this.photo) return;
    this.yaw -= dx * 0.006 * this.lookSensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004 * this.lookSensitivity, -0.3, 0.95);
    this.lookIdle = 0;
  }

  private inputDir() {
    let x = this.padMove.x + this.touchMove.x;
    let z = this.padMove.y + this.touchMove.y;
    if (this.keys.has('w') || this.keys.has('arrowup')) z -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) z += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    const v = new THREE.Vector3(x, 0, z);
    if (v.lengthSq() === 0) return v;
    if (v.lengthSq() > 1) v.normalize();
    // camera-relative: camera looks along -(sin yaw, cos yaw)
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    return new THREE.Vector3().addScaledVector(fwd, -v.z).addScaledVector(right, v.x).normalize();
  }

  // ------------------------------------------------------------------ frame

  private desiredCam() {
    const head = this.pos.clone().add(new THREE.Vector3(0, 1.75, 0));
    const off = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(this.dist);
    // over the right shoulder, like God of War: Levy sits left of centre
    const shoulder = THREE.MathUtils.clamp(0.95 - (this.dist - 4.7) * 0.08, 0.4, 0.95);
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(shoulder);
    const p = head.clone().add(off).add(right);
    // pull the camera in front of trees and rocks between it and the hero
    const dir = p.clone().sub(head);
    const len = dir.length();
    dir.normalize();
    let hit = len;
    for (let t = 1; t < len; t += 1) {
      const qx = head.x + dir.x * t;
      const qz = head.z + dir.z * t;
      for (const c of this.colliders.near(qx, qz)) if (c.r < 3.5 && Math.hypot(qx - c.x, qz - c.z) < c.r + 0.3) hit = Math.min(hit, t - 0.6);
      if (hit < len) break;
    }
    if (hit < len) p.copy(head).addScaledVector(dir, Math.max(1.6, hit));
    // never let terrain come between the camera and the hero
    for (let t = 0.5; t <= 1; t += 0.1) {
      const qx = head.x + (p.x - head.x) * t;
      const qz = head.z + (p.z - head.z) * t;
      const qy = head.y + (p.y - head.y) * t;
      const g = heightAt(qx, qz) + 0.6;
      if (qy < g) p.y += (g - qy) / t;
    }
    const gh = heightAt(p.x, p.z) + 0.8;
    if (p.y < gh) p.y = gh;
    return p;
  }

  /** Raised floors the hero can stand on (shrine platforms, arena boards, the Colosseum, trial gates). */
  private pads: { x: number; z: number; top: number; r?: number; hw?: number; hd?: number; rot?: number }[] = [];

  private addPad(e: WorldEntity, g: THREE.Group) {
    const base = g.position.y;
    const rot = g.rotation.y;
    const s = g.scale.x;
    switch (e.kind) {
      case 'shrine':
        this.pads.push({ x: e.x, z: e.z, r: 3.5 * s, top: base + 0.6 * s }, { x: e.x, z: e.z, r: 2.55 * s, top: base + 1.1 * s });
        break;
      case 'boss':
        this.pads.push({ x: e.x, z: e.z, hw: 13.8 * s, hd: 13.8 * s, rot, top: base + 0.5 * s });
        break;
      case 'colosseum':
        this.pads.push({ x: e.x, z: e.z, r: 21.8 * s, top: base + 0.35 * s }, { x: e.x, z: e.z, r: 16.4 * s, top: base + 0.5 * s });
        break;
      case 'dungeon':
        this.pads.push({ x: e.x, z: e.z, hw: 4.5 * s, hd: 2.5 * s, rot, top: base + 0.6 * s });
        break;
    }
  }

  /**
   * The floor under the hero: the terrain under their whole footprint (so a foot
   * never sinks into a slope) and any raised floor they are standing on.
   */
  groundAt(x: number, z: number) {
    const f = 0.22;
    let h = Math.max(heightAt(x, z), heightAt(x + f, z), heightAt(x - f, z), heightAt(x, z + f), heightAt(x, z - f));
    for (const p of this.pads) {
      const dx = x - p.x;
      const dz = z - p.z;
      if (Math.abs(dx) > 30 || Math.abs(dz) > 30) continue;
      let inside: boolean;
      if (p.r != null) inside = Math.hypot(dx, dz) <= p.r;
      else {
        const c = Math.cos(p.rot ?? 0);
        const sn = Math.sin(p.rot ?? 0);
        const lx = dx * c - dz * sn;
        const lz = dx * sn + dz * c;
        inside = Math.abs(lx) <= p.hw! && Math.abs(lz) <= p.hd!;
      }
      if (inside && p.top > h) h = p.top;
    }
    return h;
  }

  /** Can the hero stand at (x, z)? (not deep water, not inside an obstacle, not off the world) */
  private standable(x: number, z: number, pad = 0.35) {
    if (heightAt(x, z) < WATER_LEVEL - 1.3) return false;
    if (Math.hypot(x, z) > HALF - 20) return false;
    for (const c of this.colliders.near(x, z)) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return false;
    return true;
  }

  /** Is the step from the current position to (x, z) climbable? */
  private passable(x: number, z: number) {
    const from = this.groundAt(this.pos.x, this.pos.z);
    const to = this.groundAt(x, z);
    const d = Math.hypot(x - this.pos.x, z - this.pos.z) || 1e-4;
    // going down is always fine; going up is fine unless it is a sheer cliff
    if (to > from + 0.35 && (to - from) / d > 2.2 && to > this.pos.y + 0.6) return false;
    // never walk *deeper* into deep water, but always allow walking out of it
    if (to < WATER_LEVEL - 1.3 && to < from) return false;
    return true;
  }

  /**
   * Move with sliding: try the full step, then each axis, then glancing angles,
   * and push out of trees and rocks without ever wedging the hero between two.
   */
  private moveHorizontal(dx: number, dz: number) {
    if (!dx && !dz) return;
    const tryAt = (x: number, z: number) => {
      if (!this.passable(x, z)) return false;
      // push out of obstacles
      for (let it = 0; it < 3; it++) {
        let moved = false;
        for (const c of this.colliders.near(x, z)) {
          const ox = x - c.x;
          const oz = z - c.z;
          const d = Math.hypot(ox, oz);
          const min = c.r + 0.4;
          if (d < min) {
            const nx = d > 1e-4 ? ox / d : 1;
            const nz = d > 1e-4 ? oz / d : 0;
            x = c.x + nx * min;
            z = c.z + nz * min;
            moved = true;
          }
        }
        if (!moved) break;
      }
      // the world's edge and the citadel barrier
      const r = Math.hypot(x, z);
      if (r > HALF - 20) {
        x *= (HALF - 20) / r;
        z *= (HALF - 20) / r;
      }
      if (this.state.shards.length < 6 && r < 93) {
        const a = Math.atan2(z, x);
        x = Math.cos(a) * 93.5;
        z = Math.sin(a) * 93.5;
        if (this.shake < 0.1) {
          this.shake = 0.3;
          (this.barrier.material as THREE.ShaderMaterial).uniforms.power.value = 3;
          this.cb.onBlocked(`The Citadel's barrier repels you. Crown shards: ${this.state.shards.length}/6`);
        }
      }
      if (!this.passable(x, z) || !this.standable(x, z, 0.2)) return false;
      this.pos.x = x;
      this.pos.z = z;
      return true;
    };
    const px = this.pos.x;
    const pz = this.pos.z;
    if (tryAt(px + dx, pz + dz)) return;
    const len = Math.hypot(dx, dz);
    // slide along the obstacle / contour at glancing angles
    for (const ang of [0.5, -0.5, 1.0, -1.0, 1.4, -1.4]) {
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      const k = Math.cos(ang) * 0.9;
      if (tryAt(px + (dx * c - dz * sn) * k, pz + (dx * sn + dz * c) * k)) return;
    }
    if (tryAt(px + dx, pz)) return;
    if (tryAt(px, pz + dz)) return;
    // completely blocked: kill the velocity into the wall
    this.vel.x *= 0.2;
    this.vel.z *= 0.2;
    void len;
  }

  private lastSafe = new THREE.Vector3();
  private safeT = 0;
  private stuckT = 0;
  private stuckFrom = new THREE.Vector3();

  /** Remember good footing, and rescue the hero from anything that traps them. */
  private recoverIfStuck(dt: number, trying: boolean) {
    const h = heightAt(this.pos.x, this.pos.z);
    // remember solid, dry, open footing
    this.safeT -= dt;
    if (this.grounded && h > WATER_LEVEL + 0.2 && this.safeT <= 0 && this.standable(this.pos.x, this.pos.z, 0.5)) {
      this.lastSafe.copy(this.pos);
      this.safeT = 0.5;
    }
    // fell into deep water / under the world: back to the last good spot
    if (h < WATER_LEVEL - 1.6 || this.pos.y < h - 2 || !Number.isFinite(this.pos.x)) {
      this.respawnSafe();
      return;
    }
    // pressing a direction but going nowhere for a while: nudge free
    if (trying && this.rollT <= 0) {
      this.stuckT += dt;
      if (this.stuckT > 0.9) {
        if (this.pos.distanceTo(this.stuckFrom) < 0.6) this.unstick();
        this.stuckT = 0;
        this.stuckFrom.copy(this.pos);
      }
    } else {
      this.stuckT = 0;
      this.stuckFrom.copy(this.pos);
    }
  }

  private unstick() {
    // the nearest open, walkable spot around the hero, preferring the way they want to go
    const want = this.inputDir();
    let best: [number, number] | null = null;
    let bestScore = Infinity;
    for (let r = 1; r <= 6; r += 1)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const x = this.pos.x + Math.cos(a) * r;
        const z = this.pos.z + Math.sin(a) * r;
        if (!this.standable(x, z, 0.5) || heightAt(x, z) < WATER_LEVEL - 0.5) continue;
        const along = want.lengthSq() ? Math.cos(a) * want.x + Math.sin(a) * want.z : 0;
        const score = r - along * 1.5 + Math.abs(heightAt(x, z) - this.pos.y) * 0.3;
        if (score < bestScore) {
          bestScore = score;
          best = [x, z];
        }
      }
    if (best) {
      this.pos.set(best[0], heightAt(best[0], best[1]), best[1]);
      this.vel.set(0, 0, 0);
    } else this.respawnSafe();
  }

  private respawnSafe() {
    const p = this.lastSafe.lengthSq() > 0 ? this.lastSafe : null;
    if (p) this.pos.copy(p);
    else this.teleport(this.pos.x, this.pos.z);
    this.pos.y = this.groundAt(this.pos.x, this.pos.z);
    this.vel.set(0, 0, 0);
    this.grounded = true;
    this.shake = 0.2;
    sfx('whoosh');
  }

  update(dt: number, time: number) {
    this.time = time;
    dt = Math.min(dt, 0.05);
    const s = this.state;
    if (this.attract) return this.updateAttract(dt, time);
    this.pollGamepad(dt);
    // hit-stop: a few frames of near-freeze when a blow lands
    if (this.reduceMotion) {
      this.hitStop = 0;
      this.shake = 0;
    }
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      dt *= 0.08;
    }
    if (this.slowmo > 0) {
      this.slowmo -= dt;
      if (!this.reduceMotion) dt *= 0.35;
    }
    // --- movement
    const dir = this.frozen ? new THREE.Vector3() : this.inputDir();
    const wantSprint = (this.keys.has('shift') || this.keys.has('shiftleft') || this.padSprint || this.touchMove.length() > 0.95) && dir.lengthSq() > 0 && this.stamina > 2;
    this.sprinting = wantSprint && this.grounded;
    let target = 0;
    if (this.rollT > 0) {
      this.rollT -= dt;
      target = 15;
      dir.copy(this.rollDir);
    } else if (dir.lengthSq() > 0) target = this.sprinting ? 13 : 7.2;
    // a grounded swing plants the feet: drift, don't skate
    const swinging = this.strikeT > 0 && this.hero.anim === 'strike';
    if (swinging && this.grounded) target *= 0.25;
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 24);
      this.staminaDelay = 0.6;
    } else {
      this.staminaDelay -= dt;
      if (this.staminaDelay <= 0) this.stamina = Math.min(100, this.stamina + dt * 30);
    }
    const accel = this.grounded ? 14 : 4;
    const desired = dir.clone().multiplyScalar(target);
    this.vel.x += (desired.x - this.vel.x) * Math.min(1, dt * accel);
    this.vel.z += (desired.z - this.vel.z) * Math.min(1, dt * accel);
    if (dir.lengthSq() > 0 && this.rollT <= 0 && !swinging) {
      const ty = Math.atan2(dir.x, dir.z);
      let d = ty - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 12);
    }
    // gravity, or a gentle glide under the paraglider
    if (this.gliding && (this.grounded || this.stamina <= 0)) this.gliding = false;
    if (this.gliding) {
      this.vel.y = Math.max(this.vel.y - 26 * dt, -2.4);
      const fwd = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
      const steer = dir.lengthSq() > 0 ? dir : fwd;
      this.vel.x += (steer.x * 10 - this.vel.x) * Math.min(1, dt * 2);
      this.vel.z += (steer.z * 10 - this.vel.z) * Math.min(1, dt * 2);
      this.stamina = Math.max(0, this.stamina - dt * 7);
      this.staminaDelay = 0.6;
    } else this.vel.y -= 26 * dt;
    this.glider.visible = this.gliding;
    if (!this.grounded && !this.gliding && this.vel.y < -9 && !this.frozen) this.hint('glide');
    // uphill slows you down, water makes you wade
    const hHere = heightAt(this.pos.x, this.pos.z);
    const inWater = hHere < WATER_LEVEL - 0.2;
    if (this.grounded && (this.vel.x || this.vel.z)) {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      const ahead = heightAt(this.pos.x + (this.vel.x / sp) * 1.2, this.pos.z + (this.vel.z / sp) * 1.2);
      const grade = (ahead - hHere) / 1.2;
      const k = (grade > 0.45 ? THREE.MathUtils.clamp(1 - (grade - 0.45) * 0.55, 0.45, 1) : 1) * (inWater ? 0.6 : 1);
      if (k < 1) {
        this.vel.x *= 1 - (1 - k) * Math.min(1, dt * 10);
        this.vel.z *= 1 - (1 - k) * Math.min(1, dt * 10);
      }
    }
    this.moveHorizontal(this.vel.x * dt, this.vel.z * dt);
    this.pos.y += this.vel.y * dt;
    const ground = this.groundAt(this.pos.x, this.pos.z);
    if (this.pos.y <= ground) {
      if (!this.grounded && this.vel.y < -12) {
        this.shake = 0.25;
        sfx('move');
        this.puff(this.pos.x, ground, this.pos.z, 9, 2.2);
      }
      this.pos.y = ground;
      this.vel.y = 0;
      this.grounded = true;
    } else if (this.grounded && this.pos.y - ground < 0.9 && this.vel.y <= 0) {
      // stick to the ground when running downhill instead of bouncing off every bump
      this.pos.y = ground;
      this.vel.y = 0;
    } else if (this.pos.y > ground + 0.05) this.grounded = false;
    // very steep ground: slide down it instead of standing on a wall
    if (this.grounded && this.rollT <= 0) {
      const e = 0.8;
      const gx = (heightAt(this.pos.x + e, this.pos.z) - heightAt(this.pos.x - e, this.pos.z)) / (2 * e);
      const gz = (heightAt(this.pos.x, this.pos.z + e) - heightAt(this.pos.x, this.pos.z - e)) / (2 * e);
      const steep = Math.hypot(gx, gz);
      if (steep > 1.7) this.moveHorizontal(-gx * dt * 4, -gz * dt * 4);
    }
    this.recoverIfStuck(dt, dir.lengthSq() > 0);
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && this.speed > 1 && this.rollT <= 0) {
      this.stepT -= dt * (this.sprinting ? 1.6 : 1.15);
      if (this.stepT <= 0) {
        this.stepT = 0.32;
        const onPad = this.groundAt(this.pos.x, this.pos.z) > heightAt(this.pos.x, this.pos.z) + 0.2;
        sfx('step', onPad || getWorld().road[this.roadIdx()] ? 'stone' : (this.region?.id ?? 'meadow'));
        if (this.sprinting) this.puff(this.pos.x, this.pos.y, this.pos.z, 2, 0.6);
      }
    }
    if (this.strikeT > 0) this.strikeT -= dt;
    if (this.invuln > 0) this.invuln -= dt;

    // --- hero animation
    if (this.rollT > 0) this.hero.play('roll');
    else if (this.hero.anim === 'strike') {
      /* finish strike */
    } else if (!this.grounded) this.hero.play(this.vel.y > 0 && !this.gliding ? 'jump' : 'fall');
    else if (this.speed > 9) this.hero.play('sprint');
    else if (this.speed > 3.2) this.hero.play('run');
    else if (this.speed > 0.6) this.hero.play('walk');
    else if (this.hero.anim !== 'rest') this.hero.play('idle');
    this.hero.root.position.copy(this.pos);
    this.hero.root.rotation.y = this.facing;
    this.hero.update(dt, this.speed, this.scene);
    this.updateScarf(time);
    s.hero.x = this.pos.x;
    s.hero.z = this.pos.z;
    s.hero.yaw = this.facing;

    // --- camera (Wukong-style lagged follow with FOV kick)
    this.dist += (this.distGoal * (this.sprinting ? 1.12 : 1) - this.dist) * Math.min(1, dt * 4);
    const want = this.desiredCam();
    this.camPos.lerp(want, Math.min(1, dt * 9));
    this.camera.position.copy(this.camPos);
    const fovGoal = this.sprinting ? 70 : this.rollT > 0 ? 66 : 60;
    this.camera.fov += (fovGoal - this.camera.fov) * Math.min(1, dt * 5);
    this.camera.updateProjectionMatrix();
    const look = this.pos.clone().add(new THREE.Vector3(0, 1.5, 0)).add(new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(0.95));
    if (this.lockOn && (!this.lockOn.alive || Math.hypot(this.lockOn.x - this.pos.x, this.lockOn.z - this.pos.z) > 40)) this.lockOn = null;
    if (this.lockOn) {
      // keep both Levy and the target in frame
      const ty = Math.atan2(this.pos.x - this.lockOn.x, this.pos.z - this.lockOn.z);
      let d = ty - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 4);
      this.lookIdle = 0;
    }
    // the camera eases back behind Levy while he runs and you are not steering it
    this.lookIdle += dt;
    if (this.lookIdle > 1.6 && this.speed > 3 && !this.frozen && !this.cine) {
      let d = this.facing + Math.PI - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 0.9);
      this.pitch += (0.2 - this.pitch) * Math.min(1, dt * 0.6);
    }
    if (this.shake > 0.01) {
      this.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake, 0));
      this.shake *= Math.pow(0.01, dt);
    }
    this.camera.lookAt(look);
    this.updateCompanion(dt, time);
    this.updateTraining(time);
    this.updateGrassPatch();
    if (this.cine) this.updateCinematic(dt);
    this.sky.position.copy(this.camera.position);
    this.sky.tick(time);
    {
      const a = (this.dayT - 0.25) * Math.PI * 2;
      this.sun.position.copy(this.pos).add(tmp.set(Math.cos(a) * 60, 25 + Math.max(0.15, Math.sin(a)) * 60, 25));
    }
    this.sun.target.position.copy(this.pos);

    // --- region
    const reg = regionAt(this.pos.x, this.pos.z);
    if (reg !== this.region) {
      this.region = reg;
      this.sky.setPreset(SKY_PRESETS[reg.sky] ?? SKY_PRESETS.day);
      this.fogTarget.set(reg.fog);
      const night = reg.sky === 'night' || reg.sky === 'storm';
      this.hemi.intensity = night ? 0.7 : 0.9;
      this.sun.intensity = reg.sky === 'night' ? 0.9 : reg.sky === 'storm' ? 1.3 : 1.9;
      const sunCol: Record<string, string> = { meadow: '#fff1d6', sakura: '#ffe4ec', forest: '#b9c8ff', snow: '#e6f0ff', volcano: '#ff9a5a', marsh: '#d8e6c8', desert: '#ffd49a', citadel: '#c9c2ff' };
      this.sun.color.set(sunCol[reg.id]);
      this.baseSun.copy(this.sun.color);
      this.baseSunI = this.sun.intensity;
      this.baseHemiI = this.hemi.intensity;
      const pm = this.particles.material as THREE.PointsMaterial;
      const pc: Record<string, [string, number]> = { sakura: ['#ffb7d0', 0.28], snow: ['#ffffff', 0.26], volcano: ['#ff8a3d', 0.2], forest: ['#9dff8a', 0.2], marsh: ['#d8f0a8', 0.18], desert: ['#f4d58d', 0.12], meadow: ['#fff7c2', 0.12], citadel: ['#c9b8ff', 0.18] };
      pm.color.set(pc[reg.id][0]);
      pm.size = pc[reg.id][1];
      const hemiGround: Record<string, string> = { meadow: '#5a6a3a', sakura: '#7a5a6a', forest: '#2a2440', snow: '#a8b6cc', volcano: '#3a1208', marsh: '#3a4a30', desert: '#a0783a', citadel: '#3a3460' };
      this.hemi.groundColor.set(hemiGround[reg.id]);
      if (!this.attract) this.cb.onRegion(reg);
    }
    // --- time of day: the sun crosses the sky, dusk and a starry night roll in
    this.dayT = (this.dayT + dt / (16 * 60)) % 1;
    const cycles = reg.sky === 'day' || reg.sky === 'dawn' || reg.sky === 'snow' || reg.sky === 'dusk';
    const t = this.dayT;
    // night weight: 0 by day, 1 deep at night, soft edges around dusk (0.72-0.82) and dawn (0.18-0.28)
    const nightK = cycles ? (t > 0.82 || t < 0.18 ? 1 : t > 0.72 ? (t - 0.72) / 0.1 : t < 0.28 ? (0.28 - t) / 0.1 : 0) : 0;
    const duskK = cycles ? Math.max(0, 1 - Math.abs(t - 0.74) / 0.07) + Math.max(0, 1 - Math.abs(t - 0.24) / 0.06) * 0.7 : 0;
    const base = SKY_PRESETS[reg.sky] ?? SKY_PRESETS.day;
    const sunAng = (t - 0.25) * Math.PI * 2; // rises at 0.25, sets at 0.75
    const sunDir = tmp.set(Math.cos(sunAng) * 0.8, Math.max(0.08, Math.sin(sunAng)), -0.45);
    if (cycles) {
      if (nightK > 0.5) this.sky.setBlend(SKY_PRESETS.dusk, SKY_PRESETS.night, Math.min(1, (nightK - 0.5) * 2), sunDir);
      else if (duskK > 0 || nightK > 0) this.sky.setBlend(base, SKY_PRESETS.dusk, Math.min(1, Math.max(duskK, nightK * 2)), sunDir);
      else this.sky.setBlend(base, base, 0, sunDir);
    }
    this.nightK = nightK;
    {
      const g = REALM_GRADE[reg.id] ?? [1, 1, 1, 1.18];
      GRADE_TMP.setRGB(g[0], g[1], g[2]).lerp(NIGHT_GRADE, nightK * 0.8);
      this.gradeTint.lerp(GRADE_TMP, Math.min(1, dt * 1.5));
      this.gradeSat += (g[3] * (1 - nightK * 0.25) - this.gradeSat) * Math.min(1, dt * 1.5);
    }
    this.updateWildlife(dt, time, reg.id);
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 0.5;
      setAmbience(this.frozen ? null : reg.id, nightK, this.sprinting);
    }
    const daylight = 1 - nightK * 0.62;
    this.sun.intensity = this.baseSunI * daylight;
    this.hemi.intensity = this.baseHemiI * (1 - nightK * 0.35);
    this.sun.color.copy(this.baseSun).lerp(DUSK_SUN, Math.min(1, duskK) * 0.7).lerp(MOON, nightK);
    this.fogColor.lerp(this.fogTarget, Math.min(1, dt * 1.5));
    if (nightK > 0) this.fogColor.lerp(NIGHT_FOG, nightK * 0.75 * Math.min(1, dt * 1.5));
    (this.scene.fog as THREE.Fog).color.copy(this.fogColor);
    (this.scene.background as THREE.Color).copy(this.fogColor);
    this.horizon.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.horizon.setFog(this.fogColor);
    const fogRange: Record<string, [number, number]> = { meadow: [90, 460], sakura: [80, 420], forest: [25, 200], snow: [60, 340], volcano: [50, 300], marsh: [20, 190], desert: [90, 480], citadel: [60, 360] };
    const [fn, ff] = fogRange[reg.id];
    const f = this.scene.fog as THREE.Fog;
    f.near += (fn - f.near) * Math.min(1, dt);
    f.far += (ff - f.far) * Math.min(1, dt);

    // --- particles follow the camera
    const pp = this.particles.geometry.attributes.position as THREE.BufferAttribute;
    const fall = reg.id === 'volcano' ? -1.5 : reg.id === 'forest' || reg.id === 'marsh' ? 0.1 : 1.2;
    for (let i = 0; i < pp.count; i++) {
      let x = pp.getX(i);
      let y = pp.getY(i) - fall * this.particleVel[i] * dt;
      let z = pp.getZ(i);
      x += Math.sin(time * 0.7 + i) * dt * 0.8 + (reg.id === 'sakura' || reg.id === 'desert' ? dt * 2 : 0);
      const cx = this.pos.x;
      const cz = this.pos.z;
      if (x - cx > 60) x -= 120;
      if (x - cx < -60) x += 120;
      if (z - cz > 60) z -= 120;
      if (z - cz < -60) z += 120;
      const base = heightAt(x, z);
      if (y < base) y = base + 30;
      if (y > base + 40) y = base + 0.5;
      pp.setXYZ(i, x, y, z);
    }
    pp.needsUpdate = true;

    // --- animated materials
    for (const a of this.animated) if (a.mat.uniforms.time) a.mat.uniforms.time.value = time;
    for (const m of this.windMats) if (m.userData.shader) {
      m.userData.shader.uniforms.uTime.value = time;
      m.userData.shader.uniforms.uHero?.value.copy(this.pos);
    }
    const bp = (this.barrier.material as THREE.ShaderMaterial).uniforms.power;
    bp.value += (1 - bp.value) * Math.min(1, dt * 2);

    // --- Lost Pawns: spin, bob, and pick up on touch
    if (this.time % 1 < dt) {
      if (this.sensePawn(40)) this.hint('pawn');
      if (this.pots.some((pt) => !pt.broken && Math.abs(pt.x - this.pos.x) + Math.abs(pt.z - this.pos.z) < 9)) this.hint('pot');
    }
    for (const pw of this.pawns) {
      if (pw.taken) continue;
      if (Math.abs(pw.x - this.pos.x) + Math.abs(pw.z - this.pos.z) > 160) continue;
      const m = pw.g.children[0];
      m.rotation.y = time * 1.6;
      m.position.y = 0.25 + Math.sin(time * 2.2 + pw.x) * 0.18;
      if (Math.hypot(pw.x - this.pos.x, pw.z - this.pos.z) < 1.6 && Math.abs(pw.g.position.y - this.pos.y) < 3) {
        pw.taken = true;
        pw.g.visible = false;
        this.puff(pw.x, pw.g.position.y, pw.z, 10, 1.4, '#ffe3a3');
        sfx('relic');
        this.cb.onPickup?.('pawn', pw.id);
      }
    }
    this.cullT -= dt;
    if (this.cullT <= 0) {
      this.cullT = 0.25;
      this.updateCulling();
    }
    // --- light pillars
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const pl = this.pillars[i];
      pl.life -= dt;
      const k = pl.life / pl.max;
      (pl.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - k) * 6) * k * 0.75;
      pl.m.scale.set(1 + (1 - k) * 0.6, 1, 1 + (1 - k) * 0.6);
      if (pl.life <= 0) {
        this.scene.remove(pl.m);
        pl.m.geometry.dispose();
        this.pillars.splice(i, 1);
      }
    }
    // --- strike crescents and dust
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.life -= dt;
      (sl.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, sl.life / 0.22) * 0.85;
      sl.m.scale.setScalar(1 + (0.22 - sl.life) * 1.5);
      sl.m.position.set(this.pos.x, this.pos.y + 0.55, this.pos.z); // stays with Levy as he moves
      if (sl.life <= 0) {
        this.scene.remove(sl.m);
        sl.m.geometry.dispose();
        this.slashes.splice(i, 1);
      }
    }
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life -= dt;
      d.m.position.addScaledVector(d.v, dt);
      d.v.multiplyScalar(Math.pow(0.2, dt));
      d.m.scale.setScalar(0.8 + (d.max - d.life) * 2.4);
      (d.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, d.life / d.max) * 0.5;
      if (d.life <= 0) {
        this.scene.remove(d.m);
        (d.m.material as THREE.Material).dispose();
        this.dust.splice(i, 1);
      }
    }

    // --- shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.life -= dt;
      sh.v.y -= 20 * dt;
      sh.m.position.addScaledVector(sh.v, dt);
      sh.m.rotation.x += dt * 8;
      const g = heightAt(sh.m.position.x, sh.m.position.z);
      if (sh.m.position.y < g) {
        sh.m.position.y = g;
        sh.v.multiplyScalar(0.4);
      }
      if (sh.life <= 0) {
        this.scene.remove(sh.m);
        sh.m.geometry.dispose();
        this.shards.splice(i, 1);
      }
    }

    // --- enemies
    for (const en of this.enemies) {
      if (!en.alive) {
        en.g.scale.multiplyScalar(Math.pow(0.02, dt));
        continue;
      }
      const dx = this.pos.x - en.x;
      const dz = this.pos.z - en.z;
      const d = Math.hypot(dx, dz);
      const alert = en.g.getObjectByName('alert')!;
      if (!en.aggro && d < 15 && !this.frozen) {
        en.aggro = true;
        this.hint('lockon');
        en.alertT = 1.1;
        sfx('check');
      }
      if (en.aggro && d > 45) en.aggro = false;
      en.alertT -= dt;
      alert.visible = en.alertT > 0;
      en.hop += dt * (en.aggro ? 9 : 3);
      if (en.aggro && en.alertT < 0.5 && !this.frozen && en.stun <= 0 && en.windup <= 0) {
        const sp = en.e.kind === 'elite' ? 4.8 : 5.8;
        let ex = en.x + (dx / d) * sp * dt;
        let ez = en.z + (dz / d) * sp * dt;
        if (heightAt(ex, ez) < WATER_LEVEL - 0.3) {
          ex = en.x;
          ez = en.z;
        }
        en.x = ex;
        en.z = ez;
      } else if (!en.aggro) {
        // drift home with a gentle idle sway
        en.x += (en.e.x + Math.sin(time * 0.3 + en.hop) * 2 - en.x) * dt * 0.5;
        en.z += (en.e.z + Math.cos(time * 0.25 + en.hop) * 2 - en.z) * dt * 0.5;
      }
      const hop = en.aggro ? Math.abs(Math.sin(en.hop)) * 0.8 : Math.abs(Math.sin(en.hop)) * 0.15;
      en.g.position.set(en.x, heightAt(en.x, en.z) + hop, en.z);
      en.g.rotation.y = Math.atan2(dx, dz);
      const wpn = en.g.getObjectByName('weapon');
      if (wpn) wpn.rotation.y = time * (en.aggro ? 3 : 0.8);
      const reach = 1.5 + (en.g.userData.height ?? 2) * 0.25;
      // telegraph: a red flash and a crouch before the lunge; dodge it for a perfect dodge
      const tint = en.g.getObjectByName('alert');
      if (en.stun > 0) {
        en.stun -= dt;
        en.g.rotation.z = Math.sin(time * 14) * 0.15;
      } else en.g.rotation.z = 0;
      if (en.aggro && en.stun <= 0 && en.windup <= 0 && d < reach * 2.4 && d > reach * 0.6 && !this.frozen) en.windup = 0.55;
      if (en.windup > 0) {
        en.windup -= dt;
        en.g.scale.setScalar((en.g.userData.baseScale ?? 1) * (1 + Math.sin(time * 40) * 0.04));
        if (tint) {
          tint.visible = true;
          (tint as THREE.Object3D).scale.setScalar(1.3);
        }
        if (en.windup <= 0 && d < reach * 2.4 && this.invuln <= 0 && !this.frozen) {
          en.alive = false;
          this.shake = 0.4;
          this.cb.onEnemyContact(en.e, false);
        }
      } else if (en.aggro && en.stun <= 0 && d < reach * 0.6 && this.invuln <= 0 && !this.frozen) {
        en.alive = false;
        this.shake = 0.4;
        this.cb.onEnemyContact(en.e, false);
      }
    }

    // --- landmarks animation & prompts
    let best: WorldEntity | null = null;
    let bd = Infinity;
    for (const e of getWorld().entities) {
      const g = this.landmarks.get(e.id);
      if (g) {
        const b = g.getObjectByName('beacon');
        if (b) {
          b.rotation.y = time * 0.5;
          // a guiding light from afar; it never washes over you up close
          const near = Math.hypot(g.position.x - this.pos.x, g.position.z - this.pos.z) < (e.kind === 'boss' || e.kind === 'colosseum' ? 30 : 8);
          b.visible = (b.userData.on ?? true) && !near && !this.cine;
        }
        if (e.kind === 'ufo' && g.visible) {
          const u = g.children[0];
          u.position.y = 12 + Math.sin(time * 1.3) * 0.6;
          u.rotation.y = time * 0.6;
        }
        if (e.kind === 'peddler') this.updatePeddler(e, g, dt, time);
        if (e.kind === 'lore' && !s.cleared.includes(e.id)) {
          const k = g.getObjectByName('statue');
          if (k) {
            k.rotation.y = time * 0.9;
            k.position.y = 3.3 + Math.sin(time * 1.7) * 0.18;
          }
        }
        if (e.kind === 'shrine') {
          const wisp = g.getObjectByName('wisp');
          if (wisp?.visible) {
            wisp.position.y = 1.6 + Math.sin(time * 2 + e.x) * 0.25;
            wisp.rotation.y = time * 0.8;
          }
        }
        const npc = g.userData.npc as Character | undefined;
        if (npc && g.visible && Math.abs(g.position.x - this.pos.x) + Math.abs(g.position.z - this.pos.z) < 220) {
          npc.update(dt, 0, this.scene);
          if (!g.userData.fixed) g.rotation.y = Math.atan2(this.pos.x - g.position.x, this.pos.z - g.position.z);
        }
        if (e.kind === 'boss') {
          const st = g.getObjectByName('statue');
          if (st && !s.bosses[e.data]) st.rotation.y = time * 0.3;
          // Souls-style fog gate: red while the guards stand, white once the way is open
          const gate = g.getObjectByName('fog-gate') as THREE.Mesh | undefined;
          if (gate) {
            const beaten = !!s.bosses[e.data];
            const open = (s.guards ?? []).filter((x) => x.startsWith(e.data + ':')).length >= 2 || e.data === 'mugnus';
            gate.visible = !beaten && Math.hypot(e.x - this.pos.x, e.z - this.pos.z) < 140;
            const u = (gate.material as THREE.ShaderMaterial).uniforms;
            u.tint.value.set(open ? '#fff6e0' : '#ff3355');
            u.near.value = THREE.MathUtils.clamp(1 - (Math.hypot(e.x - this.pos.x, e.z - this.pos.z) - 14) / 30, 0, 1);
          }
        }
      }
      const range = e.kind === 'boss' ? 16 : e.kind === 'colosseum' ? 16 : e.kind === 'dungeon' ? 6 : e.kind === 'guard' ? 4.8 : e.kind === 'ufo' ? 9 : 4.2;
      const d = Math.hypot(e.x - this.pos.x, e.z - this.pos.z);
      if (d < range && d < bd && this.isInteractive(e)) {
        bd = d;
        best = e;
      }
    }
    if (best !== this.prompt) {
      this.prompt = best;
      this.cb.onPrompt(best, best ? this.promptLabel(best) : null);
    }
  }

  /** Lore merchants stroll a loop around their home, and stop to face you when you come close. */
  private updatePeddler(e: WorldEntity, g: THREE.Group, dt: number, time: number) {
    const h = g.userData.home as { x: number; z: number; t: number; dir: number };
    const near = Math.hypot(g.position.x - this.pos.x, g.position.z - this.pos.z) < 7;
    const R = 9;
    let moving = false;
    if (!near && !this.frozen) {
      const nt = h.t + dt * 0.09 * h.dir;
      const nx = h.x + Math.cos(nt) * R;
      const nz = h.z + Math.sin(nt) * R;
      const blocked = this.colliders.near(nx, nz).some((c) => Math.hypot(nx - c.x, nz - c.z) < c.r + 0.9);
      if (heightAt(nx, nz) > WATER_LEVEL + 0.4 && slopeAt(nx, nz) < 0.85 && !blocked) {
        h.t = nt;
        moving = true;
      } else h.dir *= -1;
    }
    const x = h.x + Math.cos(h.t) * R;
    const z = h.z + Math.sin(h.t) * R;
    e.x = x;
    e.z = z;
    const floats = g.userData.floats;
    const hops = g.userData.hops;
    const bob = floats ? 0.5 + Math.sin(time * 1.6) * 0.25 : hops && moving ? Math.abs(Math.sin(time * 5)) * 0.6 : moving ? Math.abs(Math.sin(time * 6)) * 0.08 : 0;
    g.position.set(x, heightAt(x, z) + bob, z);
    // face the way we walk; face the hero when they come close
    const dx = near ? this.pos.x - x : -Math.sin(h.t) * h.dir;
    const dz = near ? this.pos.z - z : Math.cos(h.t) * h.dir;
    // models are built facing +X: turn +X toward (dx, dz)
    g.rotation.y = Math.atan2(-dz, dx);
    for (const [i, leg] of ((g.userData.legs as THREE.Object3D[]) ?? []).entries()) leg.rotation.z = moving ? Math.sin(time * 6 + i * Math.PI) * 0.5 : 0;
    g.traverse((o) => {
      if (o.name === 'wheel' && moving) o.rotation.x += dt * 4;
    });
    const sign = g.getObjectByName('sign');
    if (sign) {
      sign.rotation.y = time * 1.5;
      sign.position.y = 4 + Math.sin(time * 2) * 0.15;
    }
  }

  private updateAttract(dt: number, time: number) {
    // a slow, wide establishing shot across the realm, the Citadel small on the horizon
    const a = time * 0.018 + 2.1;
    const R = 340;
    const target = new THREE.Vector3(Math.cos(a + 0.5) * 60, 22, Math.sin(a + 0.5) * 60);
    this.camera.position.set(Math.cos(a) * R, 62 + Math.sin(time * 0.05) * 6, Math.sin(a) * R);
    this.barrier.visible = false;
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(target);
    this.hero.root.visible = false;
    this.sky.position.copy(this.camera.position);
    this.sky.tick(time);
    this.horizon.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.horizon.setFog(this.fogColor);
    this.sun.position.copy(target).add(tmp.set(40, 90, 25));
    this.sun.target.position.copy(target);
    const sc = this.sun.shadow.camera;
    if (sc.right !== 140) {
      sc.left = sc.bottom = -140;
      sc.right = sc.top = 140;
      sc.updateProjectionMatrix();
    }
    for (const x of this.animated) if (x.mat.uniforms.time) x.mat.uniforms.time.value = time;
    for (const m of this.windMats) if (m.userData.shader) m.userData.shader.uniforms.uTime.value = time;
    for (const en of this.enemies) en.g.visible = false;
    void dt;
  }

  private isInteractive(e: WorldEntity) {
    const s = this.state;
    switch (e.kind) {
      case 'shrine':
      case 'merchant':
        return true;
      case 'chest':
      case 'lore':
      case 'dungeon':
      case 'wanderer':
        return !s.cleared.includes(e.id);
      case 'boss':
        return !s.bosses[e.data];
      case 'guard':
        return !s.guards?.includes(e.data);
      case 'colosseum':
      case 'peddler':
        return true;
      case 'ufo': {
        const g = this.landmarks.get(e.id);
        return !!g?.visible;
      }
      default:
        return false;
    }
  }

  private promptLabel(e: WorldEntity) {
    switch (e.kind) {
      case 'shrine':
        return this.state.shrines.includes(e.id) ? 'Rest at the Shrine' : 'Light the Shrine';
      case 'merchant':
        return 'Trade with the Merchant';
      case 'peddler':
        return `Trade with ${PEDDLER_BY_ID[e.data].name}`;
      case 'chest':
        return 'Open the chest';
      case 'lore':
        return 'Read the inscription';
      case 'dungeon':
        return 'Enter the Trial';
      case 'wanderer':
        return `Challenge ${LEGEND_BY_ID[e.data].name}`;
      case 'boss': {
        const n = (this.state.guards ?? []).filter((x) => x.startsWith(e.data + ':')).length;
        return n < 2 ? `The throne is sealed: defeat its guards (${n}/2)` : `Challenge ${LEGEND_BY_ID[e.data].name} for the throne`;
      }
      case 'guard': {
        const gd = GUARD_BY_ID[e.data];
        return gd ? `Challenge ${gd.name}, ${gd.title}` : '';
      }
      case 'ufo':
        if (this.state.twist) return 'Step into the beam: chase Witty Alien into orbit';
        return e.data === '3' ? 'Step into the tractor beam: board the mothership' : 'Investigate the strange lights';
      case 'colosseum': {
        const r = this.state.arenaRank ?? 0;
        return r >= GLADIATORS.length ? 'Enter the Colosseum (Champion)' : `Enter the Colosseum: face ${GLADIATORS[r].name} (${r + 1}/${GLADIATORS.length})`;
      }
      default:
        return '';
    }
  }

  private cine: { target: THREE.Vector3; a0: number; t: number; dur: number; move: 'orbit' | 'push' | 'rise'; h: number; rs?: number } | null = null;

  /** In-engine cutscene camera: orbit / push in on a landmark's character (bosses on their thrones). */
  playCinematic(e: WorldEntity, move: 'orbit' | 'push' | 'rise', dur: number) {
    const g = this.landmarks.get(e.id);
    if (!g) return;
    const npc = g.userData.npc as Character | undefined;
    const target = new THREE.Vector3();
    let h = 1.6;
    if (npc) {
      npc.root.getWorldPosition(target);
      h = 1.5 * npc.root.scale.y;
    } else target.copy(g.position).add(new THREE.Vector3(0, 2, 0));
    // start in front of the character (characters face their local +z, rotated by their group)
    const yaw = g.rotation.y + (npc ? npc.root.rotation.y : 0) + (e.kind === 'peddler' ? Math.PI / 2 : 0);
    const big = e.kind === 'peddler';
    if (big) h = 0.6;
    this.cine = { target, a0: yaw, t: 0, dur, move, h, rs: big ? 1.5 : 1 };
    const bc = g.getObjectByName('beacon');
    if (bc) bc.visible = false;
    this.updateCinematic(0);
  }

  private updateCinematic(dt: number) {
    const c = this.cine!;
    c.t += dt;
    const k = Math.min(1, c.t / c.dur);
    const e = k * k * (3 - 2 * k);
    const a = c.a0 + (c.move === 'orbit' ? -0.5 + e * 1.0 : 0.15 * Math.sin(e * 2));
    const r = c.move === 'push' ? 11 - e * 5 : c.move === 'rise' ? 7 : 8.5;
    const y = c.move === 'rise' ? 0.4 + e * 3.5 : 1.2 + e * 0.6;
    const rr = r * (c.rs ?? 1);
    const cam = new THREE.Vector3(c.target.x + Math.sin(a) * rr, c.target.y + y, c.target.z + Math.cos(a) * rr);
    cam.y = Math.max(cam.y, heightAt(cam.x, cam.z) + 0.8);
    // keep the subject in sight: lift the camera over any hill between it and the target
    const ly = c.target.y + c.h;
    for (let i = 1; i < 8; i++) {
      const f = i / 8;
      const x = cam.x + (c.target.x - cam.x) * f;
      const z = cam.z + (c.target.z - cam.z) * f;
      const lineY = cam.y + (ly - cam.y) * f;
      const ground = heightAt(x, z) + 0.6;
      if (ground > lineY) cam.y += (ground - lineY) / Math.max(0.15, 1 - f);
    }
    this.camera.position.copy(cam);
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(c.target.x, c.target.y + c.h, c.target.z);
    if (c.t >= c.dur + 0.4) {
      this.cine = null;
      this.camera.fov = 60;
    }
  }

  setRest(on: boolean) {
    this.hero.play(on ? 'rest' : 'idle');
  }

  /** world → screen for HUD markers */
  project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, behind: v.z > 1 };
  }

  dispose() {
    /* the open world lives for the whole session */
  }
}

/** A ring of drifting fog around a throne (Souls' fog gates), drawn with a scrolling noise shader. */
function buildFogGate(animated: { mat: THREE.ShaderMaterial }[]) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, tint: { value: new THREE.Color('#fff6e0') }, near: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform vec3 tint; uniform float near; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 p = vec2(vUv.x * 40.0, vUv.y * 4.0);
        float f = n(p + vec2(time * 0.6, -time * 0.9)) * 0.6 + n(p * 2.3 - vec2(time * 0.4, time * 1.4)) * 0.4;
        float fade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
        float a = (0.26 + 0.6 * f) * fade * (0.45 + 0.55 * near);
        gl_FragColor = vec4(tint * (0.85 + 0.3 * f), a);
      }`,
  });
  animated.push({ mat });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 16.5, 7, 64, 1, true).translate(0, 3.2, 0), mat);
  m.layers.set(NO_INK_LAYER);
  m.renderOrder = 3;
  return m;
}

/** Levy's long red scarf (animated in updateScarf). */
function buildScarf() {
  const seg = 12;
  const w = 0.12;
  const positions: number[] = [];
  const base: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    for (const x of [-w / 2, w / 2]) {
      positions.push(x * (1 - t * 0.3), 0, 0);
      base.push(x * (1 - t * 0.3), 0, t);
    }
    if (i < seg) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(idx);
  geo.userData.base = new Float32Array(base);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color: '#c42e4c', side: THREE.DoubleSide, gradientMap: undefined }));
  m.position.set(0.08, 1.45, -0.16);
  m.scale.set(1, 1, 0.85);
  m.castShadow = true;
  m.frustumCulled = false;
  return m;
}

/** Levy's paraglider: a canvas wing in Gotham colours on a light frame. */
function buildGlider() {
  const g = new THREE.Group();
  const cloth = new THREE.MeshToonMaterial({ color: '#c42e4c', side: THREE.DoubleSide });
  const trim = new THREE.MeshToonMaterial({ color: '#ffd166', side: THREE.DoubleSide });
  const shape = new THREE.Shape();
  shape.moveTo(-1.6, 0);
  shape.quadraticCurveTo(0, 0.55, 1.6, 0);
  shape.lineTo(1.2, -0.7);
  shape.quadraticCurveTo(0, -0.35, -1.2, -0.7);
  shape.closePath();
  const wing = new THREE.Mesh(new THREE.ShapeGeometry(shape, 12), cloth);
  wing.rotation.x = -Math.PI / 2 + 0.2;
  wing.position.y = 2.75;
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.1), trim);
  stripe.rotation.x = -Math.PI / 2 + 0.2;
  stripe.position.set(0, 2.78, 0.3);
  const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.4, 5);
  const poleMat = new THREE.MeshToonMaterial({ color: '#5a3a24' });
  const pl = new THREE.Mesh(poleGeo, poleMat);
  pl.position.set(-0.45, 2.1, 0.05);
  pl.rotation.z = 0.35;
  const pr = pl.clone();
  pr.position.x = 0.45;
  pr.rotation.z = -0.35;
  g.add(wing, stripe, pl, pr);
  return g;
}

export { REGIONS };
