import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { NO_INK_LAYER, toonGradient } from './toon';

/** A softer cel ramp for skin and cloth, so characters never read as muddy. */
let charRamp: THREE.DataTexture | null = null;
function characterRamp() {
  if (charRamp) return charRamp;
  const d = new Uint8Array([158, 158, 158, 255, 200, 200, 200, 255, 236, 236, 236, 255, 255, 255, 255, 255]);
  charRamp = new THREE.DataTexture(d, 4, 1, THREE.RGBAFormat);
  charRamp.minFilter = charRamp.magFilter = THREE.NearestFilter;
  charRamp.generateMipmaps = false;
  charRamp.needsUpdate = true;
  return charRamp;
}

const SWORD_COLORS: Record<string, string> = { Metal: '#dfe7f1', Metal_Dark: '#8a93a3', Brown2: '#6b4226' };

/**
 * Real rigged, animated characters (CC0 Quaternius models, see public/models/CREDITS.txt).
 * All three base models share one skeleton, so a character can mix the head,
 * body, legs and feet of different bases, recolour every material, and carry
 * the armoured model's sword. Every character in the world is built from this.
 */

export type BaseId = 'adventurer' | 'medieval' | 'king';
export type PartId = 'head' | 'body' | 'legs' | 'feet';

const FILES: Record<BaseId, string> = { adventurer: 'adventurer.glb', medieval: 'hooded_adventurer.glb', king: 'monarch.glb' };
const PREFIX: Record<BaseId, string> = { adventurer: 'Adventurer_', medieval: 'Medieval_', king: 'King_' };
const PART_NAME: Record<PartId, string> = { head: 'Head', body: 'Body', legs: 'Legs', feet: 'Feet' };

const gltfs = new Map<BaseId, GLTF>();
let loading: Promise<boolean> | null = null;

/** Start (or join) loading the character models. Resolves true when ready. */
export function preloadCharacters(): Promise<boolean> {
  if (!loading) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const base = (import.meta.env?.BASE_URL ?? '/') + 'models/';
    loading = Promise.all(
      (Object.keys(FILES) as BaseId[]).map(async (id) => {
        gltfs.set(id, await loader.loadAsync(base + FILES[id]));
      }),
    )
      .then(() => true)
      .catch((e) => {
        console.error('character models failed to load', e);
        return false;
      });
  }
  return loading;
}

export const charactersReady = () => gltfs.size === 3;

export interface Look {
  head: BaseId;
  body: BaseId;
  legs: BaseId;
  feet: BaseId;
  /** material name -> colour (names from the base models: Skin, Hair, Green, Blue, Metal...) */
  colors?: Record<string, string>;
  sword?: boolean;
  backpack?: boolean;
  scale?: number;
  /** a flowing scarf in this colour */
  scarf?: string;
  /** emissive glow on Gold/Metal parts (bosses) */
  glow?: string;
  /** shave the adventurer head's beard (Levy is clean-shaven) */
  noBeard?: boolean;
}

/** The adventurer's hair mesh includes a beard; this copy keeps only the hair. */
let shavenHair: THREE.BufferGeometry | null = null;
function shaven(src: THREE.BufferGeometry) {
  if (shavenHair) return shavenHair;
  const g = src.clone();
  const pos = g.attributes.position;
  const idx = g.index;
  if (!idx) return src;
  const keep: number[] = [];
  // mesh space: +z is up, -y is the face side; the beard sits below the nose on the face side
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const beard = cz < 0.02 && cy < 0.05;
    if (!beard) keep.push(a, b, c);
  }
  g.setIndex(keep);
  shavenHair = g;
  return g;
}

export type Anim = 'idle' | 'calm' | 'walk' | 'run' | 'sprint' | 'roll' | 'jump' | 'fall' | 'strike' | 'rest' | 'hit' | 'wave' | 'death' | 'punch' | 'interact';

const CLIP: Record<Anim, string> = {
  idle: 'Idle_Sword',
  calm: 'Idle_Neutral',
  walk: 'Walk',
  run: 'Run',
  sprint: 'Run',
  roll: 'Roll',
  jump: 'Run',
  fall: 'Run',
  strike: 'Sword_Slash',
  rest: 'Idle_Neutral',
  hit: 'HitRecieve',
  wave: 'Wave',
  death: 'Death',
  punch: 'Punch_Right',
  interact: 'Interact',
};
const ONCE = new Set<Anim>(['roll', 'strike', 'hit', 'wave', 'death', 'punch', 'interact']);

function findBone(root: THREE.Object3D, name: string) {
  let b: THREE.Bone | undefined;
  root.traverse((o) => {
    if (!b && (o as THREE.Bone).isBone && o.name === name) b = o as THREE.Bone;
  });
  return b;
}

export class Character {
  root = new THREE.Group();
  /** leans forward when sprinting, tucks in the air */
  private tilt = new THREE.Group();
  model: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  anim: Anim = 'idle';
  animT = 0;
  private onceDur = 0;
  private neck: THREE.Bone | null = null;
  private mats: THREE.MeshToonMaterial[] = [];
  private scarf: THREE.Mesh | null = null;
  private scarfPts: { p: THREE.Vector3; o: THREE.Vector3 }[] = [];
  private scarfScene: THREE.Scene | null = null;
  private trail: THREE.Mesh;
  private ghosts: { g: THREE.Object3D; life: number }[] = [];
  private t = 0;
  private hasSword = false;
  ready = false;

  constructor(public look: Look) {
    this.root.add(this.tilt);
    const trailGeo = new THREE.RingGeometry(0.55, 1.55, 28, 1, -0.2, Math.PI * 1.15);
    this.trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: '#d6ecff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.trail.rotation.x = -Math.PI / 2;
    this.trail.position.y = 1.1;
    this.trail.layers.set(NO_INK_LAYER);
    this.root.add(this.trail);
    if (look.scarf) this.makeScarf(look.scarf);
    if (charactersReady()) this.build();
    else preloadCharacters().then((ok) => ok && this.build());
  }

  // ------------------------------------------------------------------ build

  private material(src: THREE.Material): THREE.MeshToonMaterial {
    const s = src as THREE.MeshStandardMaterial;
    const name = s.name;
    const hit = this.mats.find((m) => m.name === name);
    if (hit) return hit;
    const col = this.look.colors?.[name];
    const m = new THREE.MeshToonMaterial({ color: col ? new THREE.Color(col) : s.color.clone(), gradientMap: characterRamp() });
    m.name = name;
    // a touch of self-light keeps faces readable when the sun is behind them
    if (name === 'Skin') {
      m.emissive = m.color.clone();
      m.emissiveIntensity = 0.12;
    }
    if (this.look.glow && (name === 'Gold' || name === 'Metal')) {
      m.emissive = new THREE.Color(this.look.glow);
      m.emissiveIntensity = name === 'Gold' ? 0.5 : 0.15;
    }
    this.mats.push(m);
    return m;
  }

  private build() {
    const L = this.look;
    const host = cloneSkinned(gltfs.get(L.body)!.scene);
    // which parts the host keeps
    const keep = (name: string) => {
      if (name.startsWith('Backpack')) return !!L.backpack;
      if (name.startsWith('Sword')) return false;
      for (const part of Object.keys(PART_NAME) as PartId[]) if (name.startsWith(PREFIX[L.body] + PART_NAME[part])) return L[part] === L.body;
      return true;
    };
    const drop: THREE.Object3D[] = [];
    host.traverse((o) => {
      if (((o as THREE.Mesh).isMesh || o.type === 'Group' || o.type === 'Object3D') && o.name && !(o as THREE.Bone).isBone) {
        if ((o as THREE.Mesh).isMesh && !keep(o.name)) drop.push(o);
        if (!(o as THREE.Mesh).isMesh && o.name.startsWith('Sword')) drop.push(o);
      }
    });
    for (const o of drop) o.parent?.remove(o);
    // bones by name
    const bones = new Map<string, THREE.Bone>();
    host.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
    });
    let meshParent: THREE.Object3D | null = null;
    host.traverse((o) => {
      if (!meshParent && (o as THREE.SkinnedMesh).isSkinnedMesh) meshParent = o.parent;
    });
    // graft parts from other bases onto the host skeleton
    for (const part of Object.keys(PART_NAME) as PartId[]) {
      const from = L[part];
      if (from === L.body) continue;
      const src = gltfs.get(from)!.scene;
      src.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (!sm.isSkinnedMesh || !o.name.startsWith(PREFIX[from] + PART_NAME[part])) return;
        const m = new THREE.SkinnedMesh(sm.geometry, sm.material);
        m.name = o.name;
        const skelBones = sm.skeleton.bones.map((b) => bones.get(b.name) ?? b);
        m.bind(new THREE.Skeleton(skelBones, sm.skeleton.boneInverses), sm.bindMatrix);
        (meshParent ?? host).add(m);
      });
    }
    // the sword, held in the right hand
    if (L.sword) {
      let sword: THREE.Object3D | undefined;
      gltfs.get('medieval')!.scene.traverse((o) => {
        if (!sword && o.name === 'Sword') sword = o;
      });
      const hand = bones.get('Middle1R');
      if (sword && hand) {
        const s = sword.clone(true);
        s.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.userData.sword = true;
          const src = m.material as THREE.MeshStandardMaterial;
          const mat = new THREE.MeshToonMaterial({ color: SWORD_COLORS[src.name] ?? src.color, gradientMap: characterRamp() });
          if (src.name === 'Metal') {
            mat.emissive = new THREE.Color('#9fc4ff');
            mat.emissiveIntensity = 0.18;
          }
          m.material = mat;
        });
        hand.add(s);
        this.hasSword = true;
      }
    }
    if (L.noBeard)
      host.traverse((o) => {
        if (o.name === 'Adventurer_Head_4' && (o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry = shaven((o as THREE.Mesh).geometry);
      });
    // toon materials, shadows
    host.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (!m.userData.sword) m.material = Array.isArray(m.material) ? m.material.map((x) => this.material(x)) : this.material(m.material);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    });
    host.scale.setScalar(L.scale ?? 1);
    this.model = host;
    this.tilt.add(host);
    this.neck = bones.get('Neck') ?? null;
    // animations
    this.mixer = new THREE.AnimationMixer(host);
    for (const clip of gltfs.get(L.body)!.animations) {
      const name = clip.name.split('|').pop()!;
      this.actions.set(name, this.mixer.clipAction(clip));
    }
    this.ready = true;
    const a = this.anim;
    this.anim = 'calm';
    this.current = null;
    this.play(a, 0);
  }

  // ------------------------------------------------------------------ animation

  private clipFor(a: Anim) {
    let name = CLIP[a];
    if (a === 'idle' && !this.hasSword) name = 'Idle';
    if (a === 'strike' && !this.hasSword) name = 'Punch_Right';
    return this.actions.get(name) ?? this.actions.get('Idle') ?? null;
  }

  /** How long a one-shot animation runs at the speed play() gives it, in seconds (0 before the model loads). */
  onceDuration(a: Anim) {
    const clip = this.mixer ? this.clipFor(a) : null;
    if (!clip) return 0;
    const d = clip.getClip().duration;
    return a === 'roll' ? 0.5 : a === 'strike' ? d / 1.7 : a === 'hit' ? d / 1.3 : d;
  }

  /** Play an animation. A one-shot asked for again while it runs is ignored unless `restart` is set. */
  play(a: Anim, fade = 0.18, restart = false) {
    if (this.anim === a && this.current && !(restart && ONCE.has(a))) return;
    this.anim = a;
    this.animT = 0;
    if (!this.mixer) return;
    const next = this.clipFor(a);
    if (!next) return;
    const prev = this.current;
    if (next !== prev || restart) {
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
    }
    next.paused = false;
    next.timeScale = 1;
    if (ONCE.has(a)) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
      this.onceDur = next.getClip().duration;
      if (a === 'roll') next.timeScale = this.onceDur / 0.5;
      if (a === 'strike') next.timeScale = 1.7;
      if (a === 'hit') next.timeScale = 1.3;
      this.onceDur /= next.timeScale;
    } else next.setLoop(THREE.LoopRepeat, Infinity);
    if (a === 'jump' || a === 'fall') {
      // a frozen stride reads as a leap
      next.time = next.getClip().duration * (a === 'jump' ? 0.22 : 0.6);
      next.timeScale = 0;
    }
    if (prev && prev !== next) {
      next.play();
      prev.crossFadeTo(next, fade, false);
    } else next.play();
    this.current = next;
  }

  // ------------------------------------------------------------------ effects

  private makeScarf(color: string) {
    const N = 12;
    for (let i = 0; i < N; i++) this.scarfPts.push({ p: new THREE.Vector3(), o: new THREE.Vector3() });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    const mat = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), side: THREE.DoubleSide });
    this.scarf = new THREE.Mesh(geo, mat);
    this.scarf.castShadow = true;
    this.scarf.frustumCulled = false;
  }

  private scarfAnchor() {
    const v = new THREE.Vector3();
    if (this.neck) {
      this.neck.getWorldPosition(v);
      const back = new THREE.Vector3(0, -0.04, -0.13).applyQuaternion(this.root.quaternion);
      v.add(back);
    } else v.copy(this.root.position).add(new THREE.Vector3(0, 1.5, 0));
    return v;
  }

  /** Add to a scene (the scarf lives in world space). */
  attach(scene: THREE.Scene) {
    scene.add(this.root);
    if (this.scarf) {
      scene.add(this.scarf);
      this.scarfScene = scene;
    }
    this.resetScarf();
  }

  detach() {
    this.root.parent?.remove(this.root);
    if (this.scarf) this.scarfScene?.remove(this.scarf);
  }

  resetScarf() {
    this.root.updateMatrixWorld(true);
    const a = this.scarfAnchor();
    this.scarfPts.forEach((s, i) => {
      s.p.copy(a).add(new THREE.Vector3(0, -i * 0.1, 0));
      s.o.copy(s.p);
    });
  }

  /** Translucent afterimage of the current pose (dodges, leaps). */
  afterimage(scene: THREE.Scene, color = '#9ad1ff') {
    if (!this.model) return;
    const g = cloneSkinned(this.model);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
        m.castShadow = false;
        m.layers.set(NO_INK_LAYER);
      }
    });
    this.model.updateMatrixWorld(true);
    const holder = new THREE.Group();
    holder.position.copy(this.root.position);
    holder.quaternion.copy(this.root.quaternion);
    holder.add(g);
    g.position.copy(this.model.position);
    g.quaternion.copy(this.model.quaternion);
    g.scale.copy(this.model.scale);
    scene.add(holder);
    this.ghosts.push({ g: holder, life: 0.35 });
  }

  // ------------------------------------------------------------------ frame

  update(dt: number, speed: number, scene: THREE.Scene) {
    this.t += dt;
    this.animT += dt;
    const a = this.anim;
    if (this.current) {
      if (a === 'run' || a === 'sprint') this.current.timeScale = THREE.MathUtils.clamp(speed / 6.2, 0.75, 1.55);
      if (a === 'walk') this.current.timeScale = THREE.MathUtils.clamp(speed / 2.2, 0.6, 1.4);
    }
    this.mixer?.update(dt);
    // one-shots return to idle
    if (ONCE.has(a) && a !== 'death' && this.animT >= this.onceDur) this.play('idle', 0.22);
    // body lean
    const lean = a === 'sprint' ? 0.2 : a === 'run' ? 0.07 : a === 'jump' ? -0.08 : a === 'fall' ? 0.1 : 0;
    this.tilt.rotation.x += (lean - this.tilt.rotation.x) * Math.min(1, dt * 8);
    // slash arc
    const tm = this.trail.material as THREE.MeshBasicMaterial;
    if (a === 'strike' && this.onceDur > 0) {
      const k = this.animT / this.onceDur;
      tm.opacity = k > 0.25 && k < 0.75 ? 0.85 * (1 - Math.abs(k - 0.5) * 4) : 0;
      this.trail.rotation.z = 1.1 - k * 2.8;
    } else tm.opacity = 0;
    this.updateScarf(dt);
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const gh = this.ghosts[i];
      gh.life -= dt;
      gh.g.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (m && 'opacity' in m) m.opacity = Math.max(0, gh.life / 0.35) * 0.45;
      });
      if (gh.life <= 0) {
        scene.remove(gh.g);
        this.ghosts.splice(i, 1);
      }
    }
  }

  private updateScarf(dt: number) {
    if (!this.scarf || !this.scarfPts.length) return;
    this.root.updateMatrixWorld(true);
    const pts = this.scarfPts;
    const anchor = this.scarfAnchor();
    // teleports: snap instead of stretching across the map
    if (pts[0].p.distanceTo(anchor) > 4) {
      this.resetScarf();
      return;
    }
    pts[0].p.copy(anchor);
    const wind = new THREE.Vector3(Math.sin(this.t * 1.3) * 0.6, 0, Math.cos(this.t * 0.9) * 0.4);
    for (let i = 1; i < pts.length; i++) {
      const pt = pts[i];
      const v = pt.p.clone().sub(pt.o).multiplyScalar(0.9);
      pt.o.copy(pt.p);
      pt.p.add(v).add(new THREE.Vector3(wind.x * dt * dt * 8, -9.8 * dt * dt * 0.7, wind.z * dt * dt * 8));
    }
    const seg = 0.09;
    for (let it = 0; it < 4; it++)
      for (let i = 1; i < pts.length; i++) {
        const a0 = pts[i - 1].p;
        const b0 = pts[i].p;
        const d = b0.clone().sub(a0);
        const len = d.length() || 1e-4;
        b0.copy(a0).add(d.multiplyScalar(seg / len));
      }
    // keep the scarf from passing through the back
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
    for (let i = 1; i < pts.length; i++) {
      const rel = pts[i].p.clone().sub(anchor);
      const f = rel.dot(fwd);
      if (f > -0.02) pts[i].p.addScaledVector(fwd, -0.02 - f);
    }
    const pos = this.scarf.geometry.attributes.position as THREE.BufferAttribute;
    const side = new THREE.Vector3(0.07, 0, 0).applyQuaternion(this.root.quaternion);
    for (let i = 0; i < pts.length; i++) {
      const w = 0.8 + (i / pts.length) * 0.7;
      pos.setXYZ(i * 2, pts[i].p.x - side.x * w, pts[i].p.y, pts[i].p.z - side.z * w);
      pos.setXYZ(i * 2 + 1, pts[i].p.x + side.x * w, pts[i].p.y - 0.015, pts[i].p.z + side.z * w);
    }
    pos.needsUpdate = true;
    this.scarf.geometry.computeVertexNormals();
  }

  dispose() {
    this.detach();
    this.mixer?.stopAllAction();
  }
}
