import * as THREE from 'three';
import { NO_INK_LAYER, toonUnique } from './toon';
import { pieceGeometry } from './pieces';
import type { PortraitSpec } from '../data/legends';

/**
 * Procedural anime hero: a jointed body built from primitives, animated in code
 * (idle, run, sprint, dodge roll, jump, strike), with a verlet-simulated scarf,
 * a hand-drawn face texture and dodge afterimages.
 */

export type HeroAnim = 'idle' | 'run' | 'sprint' | 'roll' | 'jump' | 'fall' | 'strike' | 'rest';

function faceTexture(spec: PortraitSpec) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = spec.skin;
  x.fillRect(0, 0, 256, 256);
  // eyes (front of the head is the centre of the texture)
  const eye = (cx: number, flip: number) => {
    x.save();
    x.translate(cx, 128);
    x.scale(flip, 1);
    x.fillStyle = '#fff';
    x.beginPath();
    x.ellipse(0, 0, 13, 10, 0, 0, Math.PI * 2);
    x.fill();
    const g = x.createLinearGradient(0, -10, 0, 10);
    g.addColorStop(0, '#120a08');
    g.addColorStop(1, spec.eyes);
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(2, 1, 6.5, 8.5, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#fff';
    x.beginPath();
    x.arc(0, -3, 2.4, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = '#1b1224';
    x.lineWidth = 4;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(-14, 2);
    x.quadraticCurveTo(-2, -14, 15, -6);
    x.stroke();
    // brow
    x.strokeStyle = spec.hair;
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(-12, -20);
    x.lineTo(13, -16);
    x.stroke();
    x.restore();
  };
  eye(128 - 22, 1);
  eye(128 + 22, -1);
  x.strokeStyle = '#7a4a3a';
  x.lineWidth = 2.5;
  x.beginPath();
  x.moveTo(121, 164);
  x.quadraticCurveTo(128, 168, 137, 162);
  x.stroke();
  if (spec.facialHair === 'stubble') {
    x.fillStyle = 'rgba(40,30,25,0.25)';
    for (let i = 0; i < 160; i++) {
      const a = Math.PI * 0.15 + Math.random() * Math.PI * 0.7;
      const r = 40 + Math.random() * 14;
      x.fillRect(128 + Math.cos(a) * r * 0.9, 120 + Math.sin(a) * r, 1.6, 1.6);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class HeroModel {
  root = new THREE.Group();
  private body = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private foreL = new THREE.Group();
  private foreR = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private shinL = new THREE.Group();
  private shinR = new THREE.Group();
  private sword = new THREE.Group();
  private scarf: THREE.Mesh;
  private scarfPts: { p: THREE.Vector3; o: THREE.Vector3 }[] = [];
  private trail: THREE.Mesh;
  private ghosts: { g: THREE.Group; life: number }[] = [];
  private phase = 0;
  private t = 0;
  anim: HeroAnim = 'idle';
  animT = 0;
  private mats: THREE.Material[] = [];

  constructor(spec: PortraitSpec, accent = '#ff4d6d') {
    const skin = toonUnique(spec.skin);
    const coat = toonUnique(spec.outfit);
    const coatLight = toonUnique(new THREE.Color(spec.outfit).lerp(new THREE.Color('#ffffff'), 0.18));
    const trim = toonUnique(accent, accent, 0.15);
    const hair = toonUnique(spec.hair);
    const pants = toonUnique('#2b2b3a');
    const boots = toonUnique('#3a2a22');
    this.mats.push(skin, coat, coatLight, trim, hair, pants, boots);
    const cap = (r: number, l: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m);
      mesh.castShadow = true;
      return mesh;
    };

    this.root.add(this.body);
    this.body.add(this.hips);
    this.hips.position.y = 0.95;
    // legs
    const leg = (g: THREE.Group, shin: THREE.Group, side: number) => {
      g.position.set(0.13 * side, 0, 0);
      this.hips.add(g);
      const thigh = cap(0.085, 0.36, pants);
      thigh.position.y = -0.22;
      g.add(thigh);
      shin.position.y = -0.46;
      g.add(shin);
      const s = cap(0.075, 0.34, pants);
      s.position.y = -0.2;
      shin.add(s);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.3), boots);
      boot.position.set(0, -0.43, 0.06);
      boot.castShadow = true;
      shin.add(boot);
    };
    leg(this.legL, this.shinL, -1);
    leg(this.legR, this.shinR, 1);
    // torso
    this.hips.add(this.torso);
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.2, 10), coat);
    pelvis.castShadow = true;
    this.hips.add(pelvis);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.19, 0.55, 10), coat);
    chest.position.y = 0.33;
    chest.castShadow = true;
    this.torso.add(chest);
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.02), trim);
    lapel.position.set(0, 0.33, 0.2);
    this.torso.add(lapel);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.06, 10), trim);
    belt.position.y = 0.07;
    this.torso.add(belt);
    // coat tails
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 10, 1, true), coat);
    tail.position.y = -0.18;
    (tail.material as THREE.Material).side = THREE.DoubleSide;
    tail.castShadow = true;
    tail.name = 'tail';
    this.torso.add(tail);
    // emblem: a little rook on the chest
    const emblem = new THREE.Mesh(pieceGeometry('r'), trim);
    emblem.scale.setScalar(0.12);
    emblem.position.set(0.11, 0.42, 0.2);
    emblem.rotation.x = Math.PI / 2;
    this.torso.add(emblem);
    // head
    this.head.position.y = 0.72;
    this.torso.add(this.head);
    const neck = cap(0.06, 0.08, skin);
    neck.position.y = -0.1;
    this.head.add(neck);
    const faceMat = new THREE.MeshToonMaterial({ map: faceTexture(spec), gradientMap: (skin as THREE.MeshToonMaterial).gradientMap });
    this.mats.push(faceMat);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 18), faceMat);
    skull.scale.set(0.95, 1.08, 1);
    skull.position.y = 0.08;
    skull.rotation.y = -Math.PI / 2;
    skull.castShadow = true;
    this.head.add(skull);
    // spiky anime hair
    const hairG = new THREE.Group();
    hairG.position.y = 0.12;
    this.head.add(hairG);
    const capM = new THREE.Mesh(new THREE.SphereGeometry(0.162, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    capM.rotation.x = -0.25;
    capM.castShadow = true;
    hairG.add(capM);
    const spikes: [number, number, number, number, number][] = [
      [0, 0.1, -0.1, -0.9, 0],
      [0.09, 0.08, -0.08, -0.7, -0.6],
      [-0.09, 0.08, -0.08, -0.7, 0.6],
      [0.05, 0.12, 0.05, 0.4, -0.3],
      [-0.06, 0.11, 0.07, 0.5, 0.4],
      [0.12, 0.02, 0.05, 0.3, -1.2],
      [-0.12, 0.02, 0.05, 0.3, 1.2],
      [0, 0.02, 0.13, 1.3, 0],
      [0.07, 0.0, 0.13, 1.2, -0.4],
    ];
    for (const [x, y, z, rx, rz] of spikes) {
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 5), hair);
      s.position.set(x, y, z);
      s.rotation.set(rx, 0, rz);
      s.castShadow = true;
      hairG.add(s);
    }
    // arms
    const arm = (g: THREE.Group, fore: THREE.Group, side: number) => {
      g.position.set(0.3 * side, 0.55, 0);
      this.torso.add(g);
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), coatLight);
      sh.castShadow = true;
      g.add(sh);
      const up = cap(0.065, 0.24, coat);
      up.position.y = -0.18;
      g.add(up);
      fore.position.y = -0.36;
      g.add(fore);
      const lo = cap(0.058, 0.22, coat);
      lo.position.y = -0.15;
      fore.add(lo);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), skin);
      hand.position.y = -0.32;
      fore.add(hand);
    };
    arm(this.armL, this.foreL, -1);
    arm(this.armR, this.foreR, 1);
    // sword in the right hand: a long blade with a rook pommel
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.012), toonUnique('#e8eef8', '#9ad1ff', 0.25));
    blade.position.y = -0.66;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.06), trim);
    guard.position.y = -0.14;
    const pommel = new THREE.Mesh(pieceGeometry('r'), trim);
    pommel.scale.setScalar(0.09);
    pommel.rotation.x = Math.PI;
    pommel.position.y = 0.04;
    this.sword.add(blade, guard, pommel);
    this.sword.position.y = -0.33;
    this.sword.rotation.x = Math.PI;
    this.foreR.add(this.sword);
    for (const m of [blade, guard]) m.castShadow = true;

    // scarf (verlet chain → ribbon)
    const N = 12;
    for (let i = 0; i < N; i++) this.scarfPts.push({ p: new THREE.Vector3(), o: new THREE.Vector3() });
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    sg.setIndex(idx);
    this.scarf = new THREE.Mesh(sg, toonUnique(accent));
    (this.scarf.material as THREE.Material).side = THREE.DoubleSide;
    this.scarf.frustumCulled = false;
    this.scarf.castShadow = true;
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.045, 6, 16), this.scarf.material);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.y = 0.66;
    this.torso.add(scarfRing);

    // slash trail
    const trailGeo = new THREE.RingGeometry(0.6, 1.5, 24, 1, -0.2, Math.PI * 1.15);
    this.trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: '#cfe9ff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.trail.rotation.x = -Math.PI / 2;
    this.trail.position.y = 1.15;
    this.trail.layers.set(NO_INK_LAYER);
    this.root.add(this.trail);
  }

  /** Add the scarf to the scene (it lives in world space). */
  attach(scene: THREE.Scene) {
    scene.add(this.root);
    scene.add(this.scarf);
    const anchor = this.scarfAnchor();
    for (const s of this.scarfPts) {
      s.p.copy(anchor);
      s.o.copy(anchor);
    }
  }

  private scarfAnchor() {
    const v = new THREE.Vector3(0, 0.62, -0.12);
    this.torso.localToWorld(v);
    return v;
  }

  play(a: HeroAnim) {
    if (this.anim === a) return;
    this.anim = a;
    this.animT = 0;
  }

  /** Spawn translucent afterimages (dodge). */
  afterimage(scene: THREE.Scene, color = '#9ad1ff') {
    const g = this.root.clone(true);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
        m.castShadow = false;
        m.layers.set(NO_INK_LAYER);
      }
    });
    scene.add(g);
    this.ghosts.push({ g, life: 0.35 });
  }

  update(dt: number, speed: number, scene: THREE.Scene) {
    this.t += dt;
    this.animT += dt;
    const lerp = (o: THREE.Object3D, rx: number, k = 12) => {
      o.rotation.x += (rx - o.rotation.x) * Math.min(1, dt * k);
    };
    const a = this.anim;
    this.phase += dt * (a === 'sprint' ? 13 : a === 'run' ? 10 : 0);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    let swing = 0;
    let lean = 0;
    let bob = 0;
    this.body.rotation.x = 0;
    if (a === 'run' || a === 'sprint') {
      swing = a === 'sprint' ? 1.15 : 0.8;
      lean = a === 'sprint' ? 0.32 : 0.14;
      bob = Math.abs(s) * 0.07;
      lerp(this.legL, s * swing);
      lerp(this.legR, -s * swing);
      lerp(this.shinL, Math.max(0, -c) * 1.4 * swing);
      lerp(this.shinR, Math.max(0, c) * 1.4 * swing);
      lerp(this.armL, -s * swing * 0.9);
      lerp(this.armR, a === 'sprint' ? 1.2 : s * swing * 0.6);
      lerp(this.foreL, -0.6);
      lerp(this.foreR, a === 'sprint' ? -0.3 : -0.5);
      this.armR.rotation.z = a === 'sprint' ? -0.5 : -0.1;
    } else if (a === 'roll') {
      const k = Math.min(1, this.animT / 0.45);
      this.body.rotation.x = k * Math.PI * 2;
      bob = Math.sin(k * Math.PI) * -0.45;
      lerp(this.legL, -1.6, 30);
      lerp(this.legR, -1.6, 30);
      lerp(this.shinL, 2.2, 30);
      lerp(this.shinR, 2.2, 30);
      lerp(this.armL, -1.2, 30);
      lerp(this.armR, -1.2, 30);
    } else if (a === 'jump' || a === 'fall') {
      lerp(this.legL, a === 'jump' ? -0.9 : 0.2);
      lerp(this.legR, a === 'jump' ? 0.3 : -0.4);
      lerp(this.shinL, a === 'jump' ? 1.4 : 0.4);
      lerp(this.shinR, 0.5);
      lerp(this.armL, -2.4);
      lerp(this.armR, -0.6);
      this.armL.rotation.z = -0.4;
    } else if (a === 'strike') {
      const k = Math.min(1, this.animT / 0.32);
      const wind = k < 0.3 ? k / 0.3 : 1 - (k - 0.3) / 0.7;
      this.armR.rotation.x = -2.6 * wind + 0.4 * (1 - wind);
      this.armR.rotation.z = -1.2 + k * 1.8;
      this.torso.rotation.y = 0.7 - k * 1.4;
      lerp(this.legL, -0.5);
      lerp(this.legR, 0.4);
      (this.trail.material as THREE.MeshBasicMaterial).opacity = k > 0.25 && k < 0.8 ? 0.8 * (1 - Math.abs(k - 0.5) * 2.5) : 0;
      this.trail.rotation.z = -k * 2.6 + 1;
      if (k >= 1) this.play('idle');
    } else if (a === 'rest') {
      lerp(this.legL, -1.5);
      lerp(this.legR, -1.5);
      lerp(this.shinL, 1.6);
      lerp(this.shinR, 1.6);
      lerp(this.armL, -0.4);
      lerp(this.armR, -0.4);
      bob = -0.42;
    } else {
      const br = Math.sin(this.t * 2) * 0.03;
      lerp(this.legL, 0.05);
      lerp(this.legR, -0.05);
      lerp(this.shinL, 0.05);
      lerp(this.shinR, 0.05);
      lerp(this.armL, 0.1 + br);
      lerp(this.armR, 0.2 - br);
      lerp(this.foreL, -0.2);
      lerp(this.foreR, -0.35);
      this.armL.rotation.z = -0.1;
      this.armR.rotation.z = 0.05;
      bob = br;
    }
    if (a !== 'strike') {
      this.torso.rotation.y *= 1 - Math.min(1, dt * 10);
      (this.trail.material as THREE.MeshBasicMaterial).opacity = 0;
    }
    this.torso.rotation.x += (lean - this.torso.rotation.x) * Math.min(1, dt * 8);
    this.hips.position.y = 0.95 + bob;
    this.head.rotation.x = -lean * 0.6;

    // scarf verlet
    this.root.updateMatrixWorld(true);
    const anchor = this.scarfAnchor();
    const pts = this.scarfPts;
    pts[0].p.copy(anchor);
    const wind = new THREE.Vector3(Math.sin(this.t * 1.3) * 0.6, 0, Math.cos(this.t * 0.9) * 0.4);
    for (let i = 1; i < pts.length; i++) {
      const pt = pts[i];
      const v = pt.p.clone().sub(pt.o).multiplyScalar(0.92);
      pt.o.copy(pt.p);
      pt.p.add(v).add(new THREE.Vector3(wind.x * dt * dt * 8, -9.8 * dt * dt * 0.6, wind.z * dt * dt * 8));
    }
    const seg = 0.12;
    for (let it = 0; it < 4; it++)
      for (let i = 1; i < pts.length; i++) {
        const a0 = pts[i - 1].p;
        const b0 = pts[i].p;
        const d = b0.clone().sub(a0);
        const len = d.length() || 1e-4;
        b0.copy(a0).add(d.multiplyScalar(seg / len));
      }
    const pos = this.scarf.geometry.attributes.position as THREE.BufferAttribute;
    const side = new THREE.Vector3(0.11, 0, 0).applyQuaternion(this.root.quaternion);
    for (let i = 0; i < pts.length; i++) {
      const w = 0.7 + (i / pts.length) * 0.9;
      pos.setXYZ(i * 2, pts[i].p.x - side.x * w, pts[i].p.y, pts[i].p.z - side.z * w);
      pos.setXYZ(i * 2 + 1, pts[i].p.x + side.x * w, pts[i].p.y - 0.02, pts[i].p.z + side.z * w);
    }
    pos.needsUpdate = true;
    this.scarf.geometry.computeVertexNormals();
    this.scarf.geometry.computeBoundingSphere();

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
    void speed;
  }
}
