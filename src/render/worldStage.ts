import * as THREE from 'three';
import type { GameState } from '../core/types';
import type { Stage } from './stage';
import { buildTerrain, buildWater, type TerrainMesh } from './terrain';
import { buildSky, SKY_PRESETS } from './sky';
import { cornerOffset, hexDistance, neighborDir, tileCenter, worldToTile } from '../world/hex';
import { buildArmyModel, buildCastle, buildHero, buildPoi, cactusGeometry, peakGeometry, reedGeometry, rockGeometry, treeGeometry, type CastleModel, type UnitModel } from './models';
import { NO_INK_LAYER, toon } from './toon';
import { Rng } from '../core/rng';
import { isWater } from '../world/mapgen';
import { faction } from '../core/game';
import { LEGEND_BY_ID } from '../data/legends';
import { disposeScene } from './dispose';

export interface WorldCallbacks {
  onTileClick(tile: number, button: number): void;
  onTileHover(tile: number | null): void;
  onHeroNear?(poiId: string | null): void;
  onHeroMoved?(tile: number): void;
}

const tmpV = new THREE.Vector3();

export class WorldStage implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
  private state: GameState;
  private terrain!: TerrainMesh;
  private water!: ReturnType<typeof buildWater>;
  private sky!: ReturnType<typeof buildSky>;
  private sun = new THREE.DirectionalLight('#fff4e0', 2.0);
  private castles = new Map<number, CastleModel & { owner: string | null }>();
  private armies = new Map<string, UnitModel & { tile: number; from: THREE.Vector3; to: THREE.Vector3; t: number; color: string }>();
  private pois = new Map<string, THREE.Group>();
  private borders: THREE.Mesh | null = null;
  private fill: THREE.Mesh | null = null;
  private hover: THREE.LineLoop;
  private selection: THREE.Mesh;
  private reachMesh: THREE.InstancedMesh;
  private attackMesh: THREE.InstancedMesh;
  private pathLine: THREE.Line;
  private props: { mesh: THREE.InstancedMesh; mats: THREE.Matrix4[]; tiles: number[] }[] = [];
  private fogKey = '';
  private hero: THREE.Group;
  private labels: HTMLDivElement;
  private labelEls = new Map<number, HTMLDivElement>();
  private raycaster = new THREE.Raycaster();
  cb: WorldCallbacks;

  // camera rig
  target = new THREE.Vector3();
  private targetGoal = new THREE.Vector3();
  distance = 22;
  private distanceGoal = 22;
  yaw = 0;
  private pitch = 0.95;
  private keys = new Set<string>();
  private drag: { x: number; y: number; moved: boolean; button: number } | null = null;

  walkMode = false;
  private heroPos = new THREE.Vector3();
  private heroYaw = 0;
  private lastHeroTile = -1;
  private nearPoi: string | null = null;
  private stepsLeft = 0;

  constructor(state: GameState, cb: WorldCallbacks, labelRoot: HTMLElement) {
    this.state = state;
    this.cb = cb;
    this.scene.background = new THREE.Color('#9fd3ff');
    this.scene.fog = new THREE.Fog('#bfe0f5', 70, 170);

    this.sky = buildSky(SKY_PRESETS.day);
    this.scene.add(this.sky);
    const hemi = new THREE.HemisphereLight('#cfe8ff', '#6b5a45', 1.0);
    this.scene.add(hemi);
    this.sun.position.set(20, 40, 10);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -30;
    sc.right = 30;
    sc.top = 30;
    sc.bottom = -30;
    sc.near = 1;
    sc.far = 120;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.buildStatic();

    // overlays
    const hexPts: THREE.Vector3[] = [];
    for (let k = 0; k < 6; k++) {
      const c = cornerOffset(k, 0.96);
      hexPts.push(new THREE.Vector3(c.x, 0, c.z));
    }
    this.hover = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(hexPts), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }));
    this.hover.layers.set(NO_INK_LAYER);
    this.hover.visible = false;
    this.scene.add(this.hover);

    const selGeo = new THREE.RingGeometry(0.62, 0.8, 6, 1);
    selGeo.rotateX(-Math.PI / 2);
    selGeo.rotateY(Math.PI / 6);
    this.selection = new THREE.Mesh(selGeo, new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.95, depthWrite: false }));
    this.selection.layers.set(NO_INK_LAYER);
    this.selection.visible = false;
    this.scene.add(this.selection);

    const disc = new THREE.CircleGeometry(0.82, 6);
    disc.rotateX(-Math.PI / 2);
    disc.rotateY(Math.PI / 6);
    const max = state.map.tiles.length;
    this.reachMesh = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.4, depthWrite: false }), max);
    this.reachMesh.count = 0;
    this.reachMesh.layers.set(NO_INK_LAYER);
    this.reachMesh.frustumCulled = false;
    this.scene.add(this.reachMesh);
    this.attackMesh = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: '#ff4d6d', transparent: true, opacity: 0.45, depthWrite: false }), 64);
    this.attackMesh.count = 0;
    this.attackMesh.layers.set(NO_INK_LAYER);
    this.attackMesh.frustumCulled = false;
    this.scene.add(this.attackMesh);

    this.pathLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#ffffff', dashSize: 0.2, gapSize: 0.12 }));
    this.pathLine.layers.set(NO_INK_LAYER);
    this.scene.add(this.pathLine);

    const pf = faction(state, state.playerId)!;
    const lp = LEGEND_BY_ID[pf.legendId].portrait;
    this.hero = buildHero(pf.color, { skin: lp.skin, hair: lp.hair, outfit: lp.outfit, trim: lp.trim, crown: lp.accessory === 'crown' || lp.accessory === 'tiara' || lp.accessory === 'circlet' });
    this.hero.scale.setScalar(1.7);
    this.hero.visible = false;
    this.scene.add(this.hero);

    this.labels = document.createElement('div');
    this.labels.className = 'world-labels';
    labelRoot.appendChild(this.labels);

    this.sync(state);
    // start camera at player capital
    const cap = state.regions[pf.capital];
    this.focusTile(cap.center, true);
  }

  // ---------------------------------------------------------------- building

  private buildStatic() {
    const s = this.state;
    this.terrain = buildTerrain(s.map, s.seed);
    this.scene.add(this.terrain.mesh);
    this.water = buildWater(s.map);
    this.scene.add(this.water.mesh);

    // vegetation & rocks via instancing
    const rng = new Rng(s.seed ^ 0x1234);
    type Inst = { geo: THREE.BufferGeometry; mats: THREE.Matrix4[]; tiles: number[] };
    const sets: Record<string, Inst> = {
      broad: { geo: treeGeometry('broad'), mats: [], tiles: [] },
      pine: { geo: treeGeometry('pine'), mats: [], tiles: [] },
      snowpine: { geo: treeGeometry('snowpine'), mats: [], tiles: [] },
      palm: { geo: treeGeometry('palm'), mats: [], tiles: [] },
      dead: { geo: treeGeometry('dead'), mats: [], tiles: [] },
      rock: { geo: rockGeometry(), mats: [], tiles: [] },
      peak: { geo: peakGeometry(false), mats: [], tiles: [] },
      snowpeak: { geo: peakGeometry(true), mats: [], tiles: [] },
      reed: { geo: reedGeometry(), mats: [], tiles: [] },
      cactus: { geo: cactusGeometry(), mats: [], tiles: [] },
    };
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const centers = new Set(s.regions.map((r) => r.center));
    s.map.tiles.forEach((t, i) => {
      if (isWater(t.biome) || centers.has(i) || t.poi) return;
      const { x, z } = tileCenter(t.col, t.row);
      const y = this.terrain.heights[i];
      const scatter = (kind: string, n: number, spread = 0.62, sMin = 0.8, sMax = 1.3) => {
        for (let k = 0; k < n; k++) {
          const a = rng.range(0, Math.PI * 2);
          const r = Math.sqrt(rng.next()) * spread;
          const sc = rng.range(sMin, sMax);
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.range(0, Math.PI * 2));
          m.compose(new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r), q, new THREE.Vector3(sc, sc, sc));
          sets[kind].mats.push(m.clone());
          sets[kind].tiles.push(i);
        }
      };
      switch (t.biome) {
        case 'forest':
          scatter(t.h > 0.55 ? 'pine' : 'broad', rng.int(4, 7));
          break;
        case 'grass':
          if (rng.chance(0.35)) scatter('broad', rng.int(1, 2));
          break;
        case 'plains':
          if (rng.chance(0.15)) scatter('broad', 1);
          if (rng.chance(0.1)) scatter('rock', 1);
          break;
        case 'hills':
          scatter('rock', rng.int(1, 3), 0.6, 0.8, 1.6);
          if (rng.chance(0.5)) scatter('pine', rng.int(1, 3));
          break;
        case 'mountain':
          scatter('peak', 1, 0.15, 0.85, 1.15);
          if (rng.chance(0.6)) scatter('rock', 2);
          break;
        case 'snow':
          scatter('snowpeak', 1, 0.15, 0.8, 1.2);
          break;
        case 'tundra':
          if (rng.chance(0.6)) scatter('snowpine', rng.int(1, 3));
          break;
        case 'marsh':
          scatter('reed', rng.int(3, 6));
          if (rng.chance(0.3)) scatter('dead', 1);
          break;
        case 'desert':
          if (rng.chance(0.35)) scatter('cactus', rng.int(1, 2));
          if (rng.chance(0.2)) scatter('rock', 1);
          break;
        case 'beach':
          if (rng.chance(0.25)) scatter('palm', 1);
          break;
      }
    });
    const mat = toon('#ffffff', { vertexColors: true, key: 'vc' });
    for (const set of Object.values(sets)) {
      if (!set.mats.length) continue;
      const im = new THREE.InstancedMesh(set.geo, mat, set.mats.length);
      set.mats.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.castShadow = true;
      im.receiveShadow = true;
      this.scene.add(im);
      this.props.push({ mesh: im, mats: set.mats, tiles: set.tiles });
    }

    // castles
    for (const r of s.regions) {
      const owner = r.owner;
      const color = owner ? faction(s, owner)!.color : '#9ca3af';
      const c = buildCastle(r.isCapital, color);
      const t = s.map.tiles[r.center];
      const { x, z } = tileCenter(t.col, t.row);
      c.group.position.set(x, this.terrain.heights[r.center], z);
      c.group.rotation.y = (r.id * 1.3) % (Math.PI * 2);
      this.scene.add(c.group);
      this.castles.set(r.id, { ...c, owner });
    }
    // POIs
    for (const p of s.pois) {
      const g = buildPoi(p.kind);
      const t = s.map.tiles[p.tile];
      const { x, z } = tileCenter(t.col, t.row);
      g.position.set(x, this.terrain.heights[p.tile], z);
      this.scene.add(g);
      this.pois.set(p.id, g);
    }
  }

  private buildBorders() {
    const s = this.state;
    if (this.borders) {
      this.scene.remove(this.borders);
      this.borders.geometry.dispose();
    }
    if (this.fill) {
      this.scene.remove(this.fill);
      this.fill.geometry.dispose();
    }
    const pos: number[] = [];
    const col: number[] = [];
    const fpos: number[] = [];
    const fcol: number[] = [];
    const c = new THREE.Color();
    const regionColor = (rid: number) => {
      const r = s.regions[rid];
      return r.owner ? faction(s, r.owner)!.color : null;
    };
    s.map.tiles.forEach((t, i) => {
      if (t.region < 0 || !s.explored[i]) return;
      const owner = s.regions[t.region].owner;
      const colr = regionColor(t.region);
      const { x, z } = tileCenter(t.col, t.row);
      const y = this.terrain.heights[i] + 0.012;
      if (colr) {
        c.set(colr);
        for (let k = 0; k < 6; k++) {
          const a = cornerOffset(k, 0.98);
          const b = cornerOffset((k + 1) % 6, 0.98);
          fpos.push(x, y, z, x + b.x, y - 0.03, z + b.z, x + a.x, y - 0.03, z + a.z);
          for (let v = 0; v < 3; v++) fcol.push(c.r, c.g, c.b);
        }
      }
      for (let k = 0; k < 6; k++) {
        const dir = [0, 5, 4, 3, 2, 1][k];
        const n = neighborDir(t.col, t.row, dir, s.map.w, s.map.h);
        const nr = n >= 0 ? s.map.tiles[n].region : -1;
        if (nr === t.region) continue;
        const nOwner = nr >= 0 ? s.regions[nr].owner : undefined;
        const sameOwner = nOwner === owner && nr >= 0;
        const width = colr && !sameOwner ? 0.16 : 0.05;
        if (colr && !sameOwner) c.set(colr);
        else c.set(sameOwner && colr ? colr : '#f8f4e8').multiplyScalar(sameOwner && colr ? 0.75 : 1);
        const a = cornerOffset(k, 0.99);
        const b = cornerOffset((k + 1) % 6, 0.99);
        const ai = cornerOffset(k, 0.99 - width);
        const bi = cornerOffset((k + 1) % 6, 0.99 - width);
        const yy = y + 0.004;
        pos.push(x + a.x, yy, z + a.z, x + bi.x, yy, z + bi.z, x + b.x, yy, z + b.z);
        pos.push(x + a.x, yy, z + a.z, x + ai.x, yy, z + ai.z, x + bi.x, yy, z + bi.z);
        for (let v = 0; v < 6; v++) col.push(c.r, c.g, c.b);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.borders = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false }));
    this.borders.layers.set(NO_INK_LAYER);
    this.borders.renderOrder = 3;
    this.scene.add(this.borders);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
    fg.setAttribute('color', new THREE.Float32BufferAttribute(fcol, 3));
    this.fill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.16, depthWrite: false }));
    this.fill.layers.set(NO_INK_LAYER);
    this.fill.renderOrder = 2;
    this.scene.add(this.fill);
  }

  // ---------------------------------------------------------------- sync

  /** Bring the 3D world in line with the game state. */
  sync(state: GameState) {
    this.state = state;
    const key = state.explored.join('');
    if (key !== this.fogKey) {
      this.fogKey = key;
      this.terrain.setFog(state.explored);
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (const p of this.props) {
        p.tiles.forEach((t, i) => p.mesh.setMatrixAt(i, state.explored[t] ? p.mats[i] : zero));
        p.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    // castles
    for (const r of state.regions) {
      const c = this.castles.get(r.id)!;
      if (c.owner !== r.owner) {
        c.owner = r.owner;
        c.setOwnerColor(r.owner ? faction(state, r.owner)!.color : '#9ca3af');
      }
      c.group.visible = state.explored[r.center] === 1;
    }
    // pois
    for (const p of state.pois) {
      const g = this.pois.get(p.id)!;
      g.visible = state.explored[p.tile] === 1;
      const beacon = g.getObjectByName('beacon');
      if (beacon) beacon.visible = !p.solved;
    }
    // armies
    const seen = new Set<string>();
    for (const a of state.armies) {
      seen.add(a.id);
      const f = faction(state, a.faction)!;
      let m = this.armies.get(a.id);
      const t = state.map.tiles[a.tile];
      const c = tileCenter(t.col, t.row);
      const dest = new THREE.Vector3(c.x, this.terrain.heights[a.tile], c.z);
      if (t.region >= 0 && state.regions[t.region].center === a.tile) dest.add(new THREE.Vector3(0.42, 0, 0.5));
      if (!m) {
        const model = buildArmyModel(f.color);
        model.group.position.copy(dest);
        this.scene.add(model.group);
        m = { ...model, tile: a.tile, from: dest.clone(), to: dest.clone(), t: 1, color: f.color };
        this.armies.set(a.id, m);
      } else if (m.tile !== a.tile) {
        m.from.copy(m.group.position);
        m.to.copy(dest);
        m.t = 0;
        m.tile = a.tile;
      }
      m.group.visible = state.explored[a.tile] === 1;
    }
    for (const [id, m] of this.armies) {
      if (!seen.has(id)) {
        this.scene.remove(m.group);
        this.armies.delete(id);
      }
    }
    this.buildBorders();
    this.updateLabels(true);
  }

  // ---------------------------------------------------------------- overlays

  setSelection(tile: number | null) {
    if (tile === null) {
      this.selection.visible = false;
      return;
    }
    const t = this.state.map.tiles[tile];
    const c = tileCenter(t.col, t.row);
    this.selection.position.set(c.x, this.terrain.heights[tile] + 0.03, c.z);
    this.selection.visible = true;
  }

  setReachable(tiles: number[], attackable: number[]) {
    const m = new THREE.Matrix4();
    this.reachMesh.count = tiles.length;
    tiles.forEach((ti, i) => {
      const t = this.state.map.tiles[ti];
      const c = tileCenter(t.col, t.row);
      m.makeTranslation(c.x, this.terrain.heights[ti] + 0.025, c.z);
      this.reachMesh.setMatrixAt(i, m);
    });
    this.reachMesh.instanceMatrix.needsUpdate = true;
    this.attackMesh.count = Math.min(64, attackable.length);
    attackable.slice(0, 64).forEach((ti, i) => {
      const t = this.state.map.tiles[ti];
      const c = tileCenter(t.col, t.row);
      m.makeTranslation(c.x, this.terrain.heights[ti] + 0.03, c.z);
      this.attackMesh.setMatrixAt(i, m);
    });
    this.attackMesh.instanceMatrix.needsUpdate = true;
  }

  setPath(tiles: number[]) {
    const pts = tiles.map((ti) => {
      const t = this.state.map.tiles[ti];
      const c = tileCenter(t.col, t.row);
      return new THREE.Vector3(c.x, this.terrain.heights[ti] + 0.15, c.z);
    });
    this.pathLine.geometry.dispose();
    this.pathLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.pathLine.computeLineDistances();
    this.pathLine.visible = pts.length > 1;
  }

  focusTile(tile: number, instant = false) {
    const t = this.state.map.tiles[tile];
    const c = tileCenter(t.col, t.row);
    this.targetGoal.set(c.x, Math.max(0, this.terrain.heights[tile]), c.z);
    if (instant) this.target.copy(this.targetGoal);
  }

  tilePosition(tile: number) {
    const t = this.state.map.tiles[tile];
    const c = tileCenter(t.col, t.row);
    return new THREE.Vector3(c.x, this.terrain.heights[tile], c.z);
  }

  private updateLabels(rebuild = false) {
    const s = this.state;
    if (rebuild) {
      for (const r of s.regions) {
        let el = this.labelEls.get(r.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'region-label';
          this.labels.appendChild(el);
          this.labelEls.set(r.id, el);
        }
        const f = r.owner ? faction(s, r.owner) : null;
        const known = s.explored[r.center] === 1;
        el.style.display = known ? '' : 'none';
        el.innerHTML = `<span class="dot" style="background:${f ? f.color : '#9ca3af'}"></span>${r.isCapital ? '♛ ' : ''}${r.name}`;
        el.title = f ? LEGEND_BY_ID[f.legendId].name : `Free hold — ${r.wardenName}`;
      }
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const r of s.regions) {
      const el = this.labelEls.get(r.id)!;
      if (el.style.display === 'none') continue;
      const p = this.tilePosition(r.center);
      p.y += r.isCapital ? 1.7 : 1.3;
      p.project(this.camera);
      if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1 || this.distance > 60) {
        el.style.opacity = '0';
        continue;
      }
      el.style.opacity = this.distance > 40 ? '0.6' : '1';
      el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, -100%)`;
    }
  }

  // ---------------------------------------------------------------- input

  private pick(ndc: THREE.Vector2): number | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.terrain.mesh, false);
    let p: THREE.Vector3 | null = hits[0]?.point ?? null;
    if (!p) {
      // fall back to plane y=0
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      p = this.raycaster.ray.intersectPlane(plane, new THREE.Vector3());
    }
    if (!p) return null;
    const { col, row } = worldToTile(p.x, p.z);
    if (col < 0 || row < 0 || col >= this.state.map.w || row >= this.state.map.h) return null;
    return row * this.state.map.w + col;
  }

  onPointerDown(e: PointerEvent) {
    this.drag = { x: e.clientX, y: e.clientY, moved: false, button: e.button };
  }

  onPointerMove(e: PointerEvent, ndc: THREE.Vector2) {
    if (this.drag) {
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true;
      if (this.drag.moved) {
        if (this.drag.button === 2 || e.shiftKey) {
          this.yaw -= dx * 0.005;
          this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, 0.45, 1.35);
        } else if (!this.walkMode) {
          const s = this.distance * 0.0016;
          const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
          const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
          this.targetGoal.addScaledVector(right, -dx * s).addScaledVector(fwd, -dy * s);
          this.target.copy(this.targetGoal);
        }
        this.drag.x = e.clientX;
        this.drag.y = e.clientY;
      }
    }
    const tile = this.pick(ndc);
    if (tile !== null) {
      const t = this.state.map.tiles[tile];
      const c = tileCenter(t.col, t.row);
      this.hover.position.set(c.x, Math.max(0, this.terrain.heights[tile]) + 0.04, c.z);
      this.hover.visible = !this.walkMode;
    } else this.hover.visible = false;
    this.cb.onTileHover(tile);
  }

  onPointerUp(e: PointerEvent, ndc: THREE.Vector2) {
    const wasDrag = this.drag?.moved;
    this.drag = null;
    if (wasDrag || this.walkMode) return;
    const tile = this.pick(ndc);
    if (tile !== null) this.cb.onTileClick(tile, e.button);
  }

  onWheel(e: WheelEvent) {
    this.distanceGoal = THREE.MathUtils.clamp(this.distanceGoal * (1 + Math.sign(e.deltaY) * 0.12), this.walkMode ? 3 : 7, 75);
  }

  onKey(e: KeyboardEvent, down: boolean) {
    const k = e.key.toLowerCase();
    if (down) this.keys.add(k);
    else this.keys.delete(k);
  }

  // ---------------------------------------------------------------- walk mode

  setWalkMode(on: boolean, stamina: number) {
    this.walkMode = on;
    this.stepsLeft = stamina;
    this.hero.visible = on;
    if (on) {
      const tp = this.tilePosition(this.state.hero.tile);
      this.heroPos.copy(tp);
      this.hero.position.copy(tp);
      this.lastHeroTile = this.state.hero.tile;
      this.distanceGoal = 6.5;
      this.pitch = 0.62;
    } else {
      this.distanceGoal = 22;
      this.pitch = 0.95;
    }
  }

  private updateHero(dt: number) {
    const s = this.state;
    let mx = 0;
    let mz = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) mz -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) mz += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;
    const moving = (mx || mz) && this.stepsLeft > 0;
    if (moving) {
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const dir = new THREE.Vector3().addScaledVector(fwd, -mz).addScaledVector(right, mx).normalize();
      const speed = 2.6;
      const next = this.heroPos.clone().addScaledVector(dir, speed * dt);
      const { col, row } = worldToTile(next.x, next.z);
      if (col >= 0 && row >= 0 && col < s.map.w && row < s.map.h) {
        const ti = row * s.map.w + col;
        const tt = s.map.tiles[ti];
        if (!isWater(tt.biome) && tt.biome !== 'snow') {
          this.heroPos.x = next.x;
          this.heroPos.z = next.z;
          this.heroYaw = Math.atan2(dir.x, dir.z);
          if (ti !== this.lastHeroTile) {
            this.lastHeroTile = ti;
            this.stepsLeft--;
            this.cb.onHeroMoved?.(ti);
          }
        }
      }
    }
    // ground height (smooth)
    const { col, row } = worldToTile(this.heroPos.x, this.heroPos.z);
    const ti = row * s.map.w + col;
    const gy = Math.max(0, this.terrain.heights[ti] ?? 0);
    this.heroPos.y += (gy - this.heroPos.y) * Math.min(1, dt * 12);
    this.hero.position.copy(this.heroPos);
    if (moving) this.hero.position.y += Math.abs(Math.sin(performance.now() / 110)) * 0.05;
    this.hero.rotation.y += ((this.heroYaw - this.hero.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 10);
    this.targetGoal.copy(this.heroPos);
    this.target.lerp(this.targetGoal, Math.min(1, dt * 8));
    // POI proximity
    let near: string | null = null;
    const ht = s.map.tiles[ti];
    if (ht) {
      for (const p of s.pois) {
        if (p.solved) continue;
        const pt = s.map.tiles[p.tile];
        if (hexDistance(pt.col, pt.row, ht.col, ht.row) <= 1) {
          near = p.id;
          break;
        }
      }
    }
    if (near !== this.nearPoi) {
      this.nearPoi = near;
      this.cb.onHeroNear?.(near);
    }
  }

  get heroSteps() {
    return this.stepsLeft;
  }

  // ---------------------------------------------------------------- frame

  update(dt: number, time: number) {
    this.water.update(time);
    this.sky.tick(time);
    if (this.walkMode) this.updateHero(dt);
    else {
      const pan = this.distance * 0.9 * dt;
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
      if (this.keys.has('w') || this.keys.has('arrowup')) this.targetGoal.addScaledVector(fwd, -pan);
      if (this.keys.has('s') || this.keys.has('arrowdown')) this.targetGoal.addScaledVector(fwd, pan);
      if (this.keys.has('a') || this.keys.has('arrowleft')) this.targetGoal.addScaledVector(right, -pan);
      if (this.keys.has('d') || this.keys.has('arrowright')) this.targetGoal.addScaledVector(right, pan);
      if (this.keys.has('q')) this.yaw += dt * 1.2;
      if (this.keys.has('e')) this.yaw -= dt * 1.2;
      const end = tileCenter(this.state.map.w, this.state.map.h);
      this.targetGoal.x = THREE.MathUtils.clamp(this.targetGoal.x, 0, end.x);
      this.targetGoal.z = THREE.MathUtils.clamp(this.targetGoal.z, 0, end.z);
      this.target.lerp(this.targetGoal, Math.min(1, dt * 6));
    }
    this.distance += (this.distanceGoal - this.distance) * Math.min(1, dt * 6);
    const off = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(this.distance);
    this.camera.position.copy(this.target).add(off);
    this.camera.lookAt(this.target);
    this.sky.position.copy(this.camera.position);
    // sun follows camera target for crisp shadows
    this.sun.position.copy(this.target).add(tmpV.set(18, 32, 12));
    this.sun.target.position.copy(this.target);
    const sz = THREE.MathUtils.clamp(this.distance * 0.9, 12, 45);
    const sc = this.sun.shadow.camera;
    if (sc.right !== sz) {
      sc.left = -sz;
      sc.right = sz;
      sc.top = sz;
      sc.bottom = -sz;
      sc.updateProjectionMatrix();
    }
    // armies animation
    for (const m of this.armies.values()) {
      if (m.t < 1) {
        m.t = Math.min(1, m.t + dt * 2.2);
        const e = m.t < 0.5 ? 2 * m.t * m.t : 1 - Math.pow(-2 * m.t + 2, 2) / 2;
        m.group.position.lerpVectors(m.from, m.to, e);
        m.group.position.y += Math.sin(m.t * Math.PI) * 0.5;
      }
      const flag = m.group.getObjectByName('flag');
      if (flag) flag.rotation.y = Math.sin(time * 3 + m.from.x) * 0.3;
    }
    for (const c of this.castles.values()) {
      const flag = c.group.getObjectByName('flag');
      if (flag) flag.rotation.y = Math.sin(time * 2.5 + c.group.position.x) * 0.35;
    }
    for (const g of this.pois.values()) {
      const b = g.getObjectByName('beacon');
      if (b) {
        b.rotation.y = time;
        ((b as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(time * 2 + g.position.x) * 0.08;
      }
    }
    this.selection.rotation.y = time * 0.6;
    (this.selection.material as THREE.MeshBasicMaterial).opacity = 0.7 + Math.sin(time * 4) * 0.25;
    this.updateLabels();
  }

  onActivate() {
    this.labels.style.display = '';
  }

  onDeactivate() {
    this.labels.style.display = 'none';
    this.keys.clear();
  }

  dispose() {
    this.labels.remove();
    disposeScene(this.scene);
  }
}
