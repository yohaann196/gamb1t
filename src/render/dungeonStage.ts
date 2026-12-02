import * as THREE from 'three';
import type { Stage } from './stage';
import { buildSky, SKY_PRESETS } from './sky';
import { NO_INK_LAYER, toon, toonUnique } from './toon';
import { Character } from './character';
import { HERO_LOOK } from './looks';
import { buildChest, beacon, buildDungeonGate } from './adventureModels';
import { pieceGeometry } from './pieces';
import { mergeColored } from './models';
import { Rng } from '../core/rng';
import { sfx } from '../audio/audio';
import { disposeScene } from './dispose';

/**
 * A Trial: a floating sky-island dungeon. Cross the Knight's Leap (tiles you can
 * only traverse by leaping in knight moves, around crumbled holes), solve the
 * master study on the pedestal, then claim the chest.
 */

export interface DungeonCallbacks {
  onPrompt(label: string | null): void;
  onPedestal(): void;
  onChest(): void;
  onExit(): void;
  onFall(): void;
  onToast(t: string): void;
}

const N = 6;
const T = 2.6; // tile size
const GAP = 0.5;
const GRID_Z0 = -12;

interface Tile {
  i: number;
  j: number;
  hole: boolean;
  /** the layout's own hole (restored after a fall) */
  baseHole: boolean;
  mesh: THREE.Mesh;
  y: number;
  /** thin ice: landings so far */
  visits: number;
  /** falling petals: when the tile gives way */
  crumbleAt: number;
}

import type { TrialTwist } from '../adventure/trials';
export { TRIAL_TWISTS, type TrialTwist } from '../adventure/trials';

export class DungeonStage implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 800);
  private hero = new Character(HERO_LOOK);
  private sky = buildSky(SKY_PRESETS.dawn, 500);
  private tiles: Tile[] = [];
  private keys = new Set<string>();
  pos = new THREE.Vector3(1.5, 0, 2);
  private vel = new THREE.Vector3();
  private facing = Math.PI;
  private yaw = 0;
  private pitch = 0.4;
  private camPos = new THREE.Vector3(0, 4, 10);
  private grounded = true;
  private leap: { from: THREE.Vector3; to: THREE.Vector3; t: number; tile: Tile } | null = null;
  private onTile: Tile | null = null;
  private falling = 0;
  private bridge: THREE.Mesh;
  private chest: THREE.Group;
  private portalOut: THREE.Group;
  private pedestal: THREE.Group;
  private glow = new THREE.Group();
  stage: 'leap' | 'pedestal' | 'chest' | 'done' = 'leap';
  private prompt: string | null = null;
  frozen = false;
  private time = 0;
  private dragging = false;

  twist: TrialTwist;
  private sandStart = 0;
  private sinking: THREE.Mesh[] = [];
  private iceCrack = toon('#9ad1ff');

  constructor(private cb: DungeonCallbacks, color: string, seed: number, skyName = 'dawn', twist: TrialTwist = 'classic') {
    this.twist = twist;
    this.sky.setPreset(SKY_PRESETS[skyName] ?? SKY_PRESETS.dawn);
    this.scene.add(this.sky);
    this.scene.background = new THREE.Color((SKY_PRESETS[skyName] ?? SKY_PRESETS.dawn).horizon);
    this.scene.fog = new THREE.Fog((SKY_PRESETS[skyName] ?? SKY_PRESETS.dawn).horizon, 60, 260);
    this.scene.add(new THREE.HemisphereLight('#e0f0ff', '#6b5a80', 1.2));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
    sun.position.set(20, 40, 15);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 120 });
    sun.shadow.camera.updateProjectionMatrix();
    this.scene.add(sun);

    const stone = toon('#c9c2d6');
    const dark = toon('#6d6680');
    // entrance island
    const island = (x: number, z: number, r: number) => {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 1.2, 10), stone);
      top.position.set(x, -0.6, z);
      top.receiveShadow = true;
      const under = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, r * 2.2, 10), dark);
      under.rotation.x = Math.PI;
      under.position.set(x, -1.2 - r * 1.1, z);
      this.scene.add(top, under);
    };
    island(0, 4, 6);
    const back = buildDungeonGate(color);
    back.position.set(-4.2, 0, 5.5);
    back.rotation.y = Math.PI / 2.6;
    back.scale.setScalar(0.75);
    this.scene.add(back);
    this.portalOut = back;

    // knight's leap tiles
    const rng = new Rng(seed);
    const holes = this.makeLayout(rng);
    const light = toon('#efe2c2');
    const darkT = toon('#7d6a8c');
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const hole = holes.has(`${i},${j}`);
        const m = new THREE.Mesh(new THREE.BoxGeometry(T - GAP, 0.7, T - GAP), (i + j) % 2 ? darkT : light);
        const { x, z } = this.tileXZ(i, j);
        m.position.set(x, hole ? -40 : -0.35, z);
        m.castShadow = true;
        m.receiveShadow = true;
        m.visible = !hole;
        this.scene.add(m);
        this.tiles.push({ i, j, hole, baseHole: hole, mesh: m, y: 0, visits: 0, crumbleAt: 0 });
      }
    if (twist === 'dark') {
      this.scene.fog = new THREE.Fog('#0b0816', 6, 22);
      this.scene.background = new THREE.Color('#0b0816');
      this.sky.visible = false;
      const lantern = new THREE.PointLight('#ffd166', 40, 14);
      lantern.name = 'lantern';
      this.scene.add(lantern);
    }
    if (twist === 'ice') for (const t of this.tiles) if (!t.hole) t.mesh.material = toon((t.i + t.j) % 2 ? '#bcd8f0' : '#eef7ff');
    // goal marker on the far tile
    const goal = this.tileXZ(N - 1, N - 1);
    const king = new THREE.Mesh(pieceGeometry('n'), toonUnique(color, color, 0.4));
    king.scale.setScalar(0.6);
    king.position.set(goal.x, 0, goal.z);
    this.scene.add(king);
    this.scene.add(this.glow);

    // bridge to the pedestal (appears after the leap)
    this.bridge = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 10), stone);
    const gz = this.tileXZ(N - 1, N - 1);
    this.bridge.position.set(gz.x, -0.25, gz.z - T / 2 - 5);
    this.bridge.visible = false;
    this.bridge.receiveShadow = true;
    this.scene.add(this.bridge);
    island(gz.x, gz.z - T / 2 - 15, 6);
    this.pedestal = new THREE.Group();
    const ped = new THREE.Mesh(mergeColored([[new THREE.CylinderGeometry(0.9, 1.1, 1.2, 8).translate(0, 0.6, 0), '#b8b0c8'], [new THREE.BoxGeometry(1.6, 0.12, 1.6).translate(0, 1.25, 0), '#3b3242']]), toon('#ffffff', { vertexColors: true, key: 'vc' }));
    ped.castShadow = true;
    this.pedestal.add(ped, beacon(color, 8, 0.6));
    this.pedestal.position.set(gz.x, 0, gz.z - T / 2 - 15);
    this.scene.add(this.pedestal);
    this.chest = buildChest();
    this.chest.position.set(gz.x + 3, 0, gz.z - T / 2 - 16);
    this.chest.visible = false;
    this.scene.add(this.chest);

    // drifting clouds below
    for (let k = 0; k < 30; k++) {
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(rng.range(3, 8), 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5 }));
      c.position.set(rng.range(-80, 80), rng.range(-40, -15), rng.range(-90, 40));
      c.scale.y = 0.4;
      c.layers.set(NO_INK_LAYER);
      c.name = 'cloud';
      this.scene.add(c);
    }

    this.hero.attach(this.scene);
    this.updateGlow();
  }

  private tileXZ(i: number, j: number) {
    return { x: (i - (N - 1) / 2) * T, z: GRID_Z0 - j * T };
  }

  /** Random holes that still leave a knight path from (0,0) to (N-1,N-1). */
  private makeLayout(rng: Rng): Set<string> {
    const K = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
    for (let attempt = 0; attempt < 200; attempt++) {
      const holes = new Set<string>();
      const n = 9 + rng.int(0, 4);
      while (holes.size < n) {
        const i = rng.int(0, N - 1);
        const j = rng.int(0, N - 1);
        if ((i === 0 && j === 0) || (i === N - 1 && j === N - 1)) continue;
        holes.add(`${i},${j}`);
      }
      // BFS
      const dist = new Map<string, number>([['0,0', 0]]);
      const q = [[0, 0]];
      while (q.length) {
        const [i, j] = q.shift()!;
        for (const [a, b] of K) {
          const ni = i + a;
          const nj = j + b;
          const key = `${ni},${nj}`;
          if (ni < 0 || nj < 0 || ni >= N || nj >= N || holes.has(key) || dist.has(key)) continue;
          dist.set(key, dist.get(`${i},${j}`)! + 1);
          q.push([ni, nj]);
        }
      }
      const d = dist.get(`${N - 1},${N - 1}`);
      if (d !== undefined && d >= 4) return holes;
    }
    return new Set();
  }

  private tileAt(x: number, z: number): Tile | null {
    for (const t of this.tiles) {
      if (t.hole) continue;
      const p = this.tileXZ(t.i, t.j);
      if (Math.abs(x - p.x) <= (T - GAP) / 2 + 0.15 && Math.abs(z - p.z) <= (T - GAP) / 2 + 0.15) return t;
    }
    return null;
  }

  /** ground height at a point, or null over the void */
  private ground(x: number, z: number): number | null {
    if (Math.hypot(x, z - 4) < 6) return 0;
    const g = this.tileXZ(N - 1, N - 1);
    const pz = g.z - T / 2 - 15;
    if (Math.hypot(x - g.x, z - pz) < 6) return 0;
    if (this.bridge.visible && Math.abs(x - g.x) < 1.2 && z < g.z && z > pz) return 0;
    if (this.tileAt(x, z)) return 0;
    return null;
  }

  private knightTargets(from: Tile | null): Tile[] {
    const K = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
    if (!from) {
      // from the entrance, the first leap lands on the start tile
      return this.tiles.filter((t) => t.i === 0 && t.j === 0);
    }
    return K.map(([a, b]) => this.tiles.find((t) => t.i === from.i + a && t.j === from.j + b && !t.hole)).filter(Boolean) as Tile[];
  }

  private updateGlow() {
    for (const c of this.glow.children) (c as THREE.Mesh).geometry.dispose();
    this.glow.clear();
    if (this.stage !== 'leap') return;
    for (const t of this.knightTargets(this.onTile)) {
      const p = this.tileXZ(t.i, t.j);
      const m = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.95, 32), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, 0.03, p.z);
      m.layers.set(NO_INK_LAYER);
      this.glow.add(m);
    }
  }

  // ---------------------------------------------------------------- input

  onKey(e: KeyboardEvent, down: boolean) {
    const k = e.key.toLowerCase();
    if (down) this.keys.add(k);
    else this.keys.delete(k);
    if (!down || this.frozen) return;
    if (k === ' ') this.tryLeap();
    if (k === 'e') this.interact();
  }

  onPointerDown(e: PointerEvent) {
    if (this.frozen) return;
    if (!document.pointerLockElement && e.button === 0) (e.target as HTMLCanvasElement).requestPointerLock?.();
    if (e.button === 2) this.dragging = true;
  }
  onPointerUp() {
    this.dragging = false;
  }
  onPointerMove(e: PointerEvent) {
    if (document.pointerLockElement || this.dragging) {
      this.yaw -= e.movementX * 0.0024;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * 0.0024, -0.2, 1.2);
    }
  }
  onDeactivate() {
    this.keys.clear();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private tryLeap() {
    if (this.leap || this.stage !== 'leap' || !this.grounded) return;
    const fromTile = this.tileAt(this.pos.x, this.pos.z);
    const onEntrance = Math.hypot(this.pos.x, this.pos.z - 4) < 6.5;
    if (!fromTile && !onEntrance) return;
    const options = this.knightTargets(fromTile);
    if (!options.length) return;
    // choose the target best aligned with the camera / facing
    const fwd = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    let best = options[0];
    let bs = -Infinity;
    for (const t of options) {
      const p = this.tileXZ(t.i, t.j);
      const d = new THREE.Vector3(p.x - this.pos.x, 0, p.z - this.pos.z);
      const sc = d.normalize().dot(fwd);
      if (sc > bs) {
        bs = sc;
        best = t;
      }
    }
    const p = this.tileXZ(best.i, best.j);
    if (this.twist === 'timed' && !this.sandStart) this.sandStart = this.time;
    // burning bridges: the tile you leave sinks
    if (this.twist === 'vanish' && fromTile && !(fromTile.i === N - 1 && fromTile.j === N - 1)) this.drop(fromTile);
    this.leap = { from: this.pos.clone(), to: new THREE.Vector3(p.x, 0, p.z), t: 0, tile: best };
    this.facing = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    this.hero.play('jump');
    this.hero.afterimage(this.scene, '#ffd166');
    sfx('whoosh');
  }

  private interact() {
    if (this.stage === 'pedestal' && this.near(this.pedestal.position, 3)) this.cb.onPedestal();
    else if (this.stage === 'chest' && this.near(this.chest.position, 3)) this.cb.onChest();
    else if (this.stage === 'done' && this.near(this.pedestal.position, 4)) this.cb.onExit();
    else if (this.near(this.portalOut.position, 3.5)) this.cb.onExit();
  }

  private near(p: THREE.Vector3, r: number) {
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < r;
  }

  private drop(t: Tile) {
    if (t.hole) return;
    t.hole = true;
    t.crumbleAt = 0;
    this.sinking.push(t.mesh);
    sfx('whoosh');
  }

  private startFall() {
    this.falling = 1.0;
    this.hero.play('fall');
    sfx('bad');
  }

  /** After a fall, the board returns to how it began. */
  private resetTiles() {
    this.sandStart = 0;
    this.sinking.length = 0;
    for (const t of this.tiles) {
      t.hole = t.baseHole;
      t.visits = 0;
      t.crumbleAt = 0;
      t.mesh.visible = !t.baseHole;
      t.mesh.position.y = t.baseHole ? -40 : -0.35;
      t.mesh.rotation.z = 0;
      if (this.twist === 'ice' && !t.baseHole) t.mesh.material = toon((t.i + t.j) % 2 ? '#bcd8f0' : '#eef7ff');
    }
  }

  /** Called by the flow after the pedestal puzzle. */
  pedestalSolved() {
    this.stage = 'chest';
    this.chest.visible = true;
    sfx('relic');
  }
  chestOpened() {
    this.stage = 'done';
    const lid = this.chest.getObjectByName('lid');
    if (lid) lid.rotation.x = -1.9;
    const b = this.chest.getObjectByName('beacon');
    if (b) b.visible = false;
  }

  dispose() {
    disposeScene(this.scene);
  }

  // ---------------------------------------------------------------- frame

  update(dt: number, time: number) {
    this.time = time;
    dt = Math.min(dt, 0.05);
    this.sky.tick(time);
    // leap
    if (this.leap) {
      const L = this.leap;
      L.t += dt / 0.6;
      const k = Math.min(1, L.t);
      this.pos.lerpVectors(L.from, L.to, k);
      this.pos.y = Math.sin(k * Math.PI) * 2.6;
      if (k >= 1) {
        this.onTile = L.tile;
        this.leap = null;
        this.pos.y = 0;
        sfx('move');
        const goalTile = L.tile.i === N - 1 && L.tile.j === N - 1;
        if (!goalTile && this.twist === 'crumble') L.tile.crumbleAt = this.time + 2.2;
        if (!goalTile && this.twist === 'ice') {
          L.tile.visits++;
          if (L.tile.visits === 1) L.tile.mesh.material = this.iceCrack;
          else {
            this.drop(L.tile);
            this.startFall();
          }
        }
        if (L.tile.i === N - 1 && L.tile.j === N - 1) {
          this.stage = 'pedestal';
          this.bridge.visible = true;
          this.cb.onToast("The Knight's Leap is complete. A bridge rises!");
          sfx('good');
        }
        this.updateGlow();
      }
    } else if (this.falling > 0) {
      this.falling -= dt;
      this.pos.y -= dt * 18;
      if (this.falling <= 0) {
        this.pos.set(1.5, 0, 2);
        this.onTile = null;
        this.resetTiles();
        this.updateGlow();
        this.cb.onFall();
      }
    } else {
      // walking
      let x = 0;
      let z = 0;
      if (!this.frozen) {
        if (this.keys.has('w')) z -= 1;
        if (this.keys.has('s')) z += 1;
        if (this.keys.has('a')) x -= 1;
        if (this.keys.has('d')) x += 1;
      }
      const dir = new THREE.Vector3();
      if (x || z) {
        const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        dir.addScaledVector(fwd, -z).addScaledVector(right, x).normalize();
        const ty = Math.atan2(dir.x, dir.z);
        let d = ty - this.facing;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.facing += d * Math.min(1, dt * 12);
      }
      const sp = this.keys.has('shift') ? 9 : 5.5;
      this.vel.x += (dir.x * sp - this.vel.x) * Math.min(1, dt * 12);
      this.vel.z += (dir.z * sp - this.vel.z) * Math.min(1, dt * 12);
      const nx = this.pos.x + this.vel.x * dt;
      const nz = this.pos.z + this.vel.z * dt;
      // tiles in the leap grid can't be walked between: stay on your tile
      const cur = this.tileAt(this.pos.x, this.pos.z);
      const nxt = this.tileAt(nx, nz);
      const g = this.ground(nx, nz);
      if (cur && nxt && nxt !== cur) {
        this.vel.set(0, 0, 0);
      } else if (g === null) {
        // stepping into the void
        this.pos.x = nx;
        this.pos.z = nz;
        this.falling = 1.0;
        this.hero.play('fall');
        sfx('bad');
      } else {
        this.pos.x = nx;
        this.pos.z = nz;
      }
    }
    // twists: crumbling tiles, the sandglass, sinking tiles
    if (this.stage === 'leap' && !this.frozen) {
      for (const t of this.tiles)
        if (t.crumbleAt && !t.hole && time > t.crumbleAt) {
          this.drop(t);
          if (this.onTile === t && !this.leap && this.falling <= 0) this.startFall();
        }
      if (this.twist === 'timed' && this.sandStart && time - this.sandStart > 40 && this.falling <= 0 && !this.leap) {
        this.cb.onToast('The sand runs out!');
        this.startFall();
      }
    }
    for (let i = this.sinking.length - 1; i >= 0; i--) {
      const m = this.sinking[i];
      m.position.y -= dt * 9;
      m.rotation.z += dt * 0.8;
      if (m.position.y < -40) {
        m.visible = false;
        this.sinking.splice(i, 1);
      }
    }
    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.leap || this.falling > 0) this.hero.play(this.falling > 0 ? 'fall' : 'jump');
    else this.hero.play(speed > 6 ? 'sprint' : speed > 0.6 ? 'run' : 'idle');
    this.hero.root.position.copy(this.pos);
    this.hero.root.rotation.y = this.facing;
    const lantern = this.twist === 'dark' ? this.scene.getObjectByName('lantern') : null;
    if (lantern) lantern.position.set(this.pos.x, this.pos.y + 3, this.pos.z);
    this.hero.update(dt, speed, this.scene);

    // camera
    const head = this.pos.clone().add(new THREE.Vector3(0, 1.7, 0));
    const off = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(7);
    this.camPos.lerp(head.clone().add(off), Math.min(1, dt * 8));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(head);
    this.sky.position.copy(this.camera.position);

    // glow pulse & clouds
    for (const c of this.glow.children) ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(time * 5) * 0.3;
    this.scene.traverse((o) => {
      if (o.name === 'cloud') o.position.x += dt * 1.2 * ((o.id % 3) + 1) * 0.3;
      if (o.name === 'beacon') o.rotation.y = time * 0.5;
    });
    const portal = this.portalOut.getObjectByName('portal') as THREE.Mesh | undefined;
    if (portal) (portal.material as THREE.ShaderMaterial).uniforms.time.value = time;

    // prompts
    let p: string | null = null;
    if (this.stage === 'leap' && !this.leap && this.grounded) {
      const onEntrance = Math.hypot(this.pos.x, this.pos.z - 4) < 6.5;
      if (this.tileAt(this.pos.x, this.pos.z) || (onEntrance && this.pos.z < 0.5)) p = "Leap like a knight (Space) toward a glowing tile";
    }
    if (this.twist === 'timed' && this.sandStart && this.stage === 'leap') p = `⏳ ${Math.max(0, Math.ceil(40 - (time - this.sandStart)))}s · ${p ?? 'Reach the far tile!'}`;
    if (this.stage === 'pedestal' && this.near(this.pedestal.position, 3)) p = 'Study the master position (E)';
    if (this.stage === 'chest' && this.near(this.chest.position, 3)) p = 'Open the chest (E)';
    if (this.stage === 'done' && this.near(this.pedestal.position, 4)) p = 'Leave the Trial (E)';
    if (this.near(this.portalOut.position, 3.5)) p = 'Leave the Trial (E)';
    if (p !== this.prompt) {
      this.prompt = p;
      this.cb.onPrompt(p);
    }
  }
}
