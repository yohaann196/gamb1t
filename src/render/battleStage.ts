import * as THREE from 'three';
import type { Stage } from './stage';
import type { BattleTerrain, PieceType } from '../core/types';
import { pieceGeometry, PIECE_HEIGHT } from './pieces';
import { NO_INK_LAYER, toon, toonUnique } from './toon';
import { BOARD_SKINS, PIECE_SKINS } from '../data/cosmetics';
import { buildSky, SKY_PRESETS } from './sky';
import { cactusGeometry, peakGeometry, reedGeometry, rockGeometry, treeGeometry } from './models';
import { buildUFO, darkTreeGeometry, lavaRockGeometry, mushroomGeometry, sakuraTreeGeometry } from './adventureModels';
import { Rng } from '../core/rng';
import { sqName, type Board as CBoard, type CMove } from '../checkers/checkers';
import { disposeScene } from './dispose';

export interface BoardPiece {
  type: PieceType;
  color: 'w' | 'b';
}

export interface BattleStageOptions {
  terrain: BattleTerrain;
  whiteColor: string;
  blackColor: string;
  /** which side is at the bottom of the screen */
  orientation: 'w' | 'b';
  seed: number;
  night?: boolean;
  /** decorative/title mode: no interaction, slow orbit */
  showcase?: boolean;
  /** open-world realm the fight takes place in (dresses the arena) */
  theme?: 'meadow' | 'sakura' | 'forest' | 'snow' | 'volcano' | 'marsh' | 'desert' | 'citadel' | 'sky' | 'planet' | 'space';
  /** cosmetic skins (Collection) */
  boardSkin?: string;
  pieceSkin?: string;
}

const FILES = 'abcdefgh';

export function squareToXZ(sq: string): THREE.Vector3 {
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1] - 1;
  return new THREE.Vector3(f - 3.5, 0, 3.5 - r);
}

export class BattleStage implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900);
  private opts: BattleStageOptions;
  private pieces = new Map<string, THREE.Group>();
  private squares: THREE.Mesh[] = [];
  private boardGroup = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  private highlights = new THREE.Group();
  private arrows = new THREE.Group();
  private fogTiles: THREE.Mesh[] = [];
  private fogMat: THREE.MeshBasicMaterial | null = null;
  private fogGeo: THREE.BoxGeometry | null = null;
  private particles: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; spin: THREE.Vector3 }[] = [];
  private anims: { obj: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; arc: number; done?: () => void }[] = [];
  private matsW: THREE.MeshToonMaterial;
  private matsB: THREE.MeshToonMaterial;
  private ringW: THREE.MeshToonMaterial;
  private ringB: THREE.MeshToonMaterial;
  private sky: ReturnType<typeof buildSky>;
  private sun = new THREE.DirectionalLight('#fff1d6', 2.6);
  private ambientParticles: THREE.Points | null = null;
  onSquareClick: ((sq: string) => void) | null = null;
  onSquareHover: ((sq: string | null) => void) | null = null;

  // camera
  private camGoal = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  private camCur = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  private orbit = { yaw: 0, pitch: 0.88, dist: 14.2 };
  private cinematic: { mode: 'orbit' | 'dolly' | 'low' | 'top' | 'clash'; focus: THREE.Vector3; t: number; dur: number; dir?: THREE.Vector3 } | null = null;
  private shakeAmt = 0;
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private introT = 0;

  constructor(opts: BattleStageOptions) {
    this.opts = opts;
    const ps = PIECE_SKINS[opts.pieceSkin ?? ''];
    this.matsW = toonUnique(ps?.white ?? '#e6d9bf');
    this.matsB = toonUnique(ps?.black ?? '#4a4159');
    if (ps?.glass)
      for (const m of [this.matsW, this.matsB]) {
        m.transparent = true;
        m.opacity = 0.78;
        m.emissive = new THREE.Color('#9fd8ff');
        m.emissiveIntensity = 0.12;
      }
    if (ps?.metal)
      for (const m of [this.matsW, this.matsB]) {
        m.emissive = new THREE.Color(m === this.matsW ? '#7a5a00' : '#3a4250');
        m.emissiveIntensity = 0.3;
      }
    this.ringW = toonUnique(opts.whiteColor, opts.whiteColor, 0.25);
    this.ringB = toonUnique(opts.blackColor, opts.blackColor, 0.25);

    const preset =
      opts.night ? SKY_PRESETS.night : opts.terrain === 'snow' ? SKY_PRESETS.snow : opts.terrain === 'marsh' ? SKY_PRESETS.storm : opts.terrain === 'desert' ? SKY_PRESETS.dusk : opts.terrain === 'mountain' ? SKY_PRESETS.dawn : SKY_PRESETS.day;
    this.sky = buildSky(preset);
    this.scene.add(this.sky);
    this.scene.background = new THREE.Color(preset.horizon);
    this.scene.fog = new THREE.Fog(preset.horizon, opts.terrain === 'marsh' ? 14 : 30, opts.terrain === 'marsh' ? 45 : 90);
    const hemi = new THREE.HemisphereLight(opts.night ? '#9aa8ff' : '#d6ecff', '#5a4a3a', opts.night ? 1.1 : 1.2);
    this.scene.add(hemi);
    this.sun.position.set(6, 14, 5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -9;
    sc.right = 9;
    sc.top = 9;
    sc.bottom = -9;
    sc.far = 40;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    if (opts.night) {
      this.sun.intensity = 1.6;
      this.sun.color.set('#c7d2fe');
    }
    this.scene.add(this.sun);

    this.buildBoard();
    this.buildDiorama();
    this.scene.add(this.boardGroup, this.highlights, this.arrows);
    this.highlights.layers.set(NO_INK_LAYER);

    this.orbit.yaw = opts.orientation === 'w' ? 0 : Math.PI;
    if (opts.showcase) {
      this.orbit.dist = 14;
      this.orbit.pitch = 0.55;
    }
    this.computeCamGoal();
    // dramatic intro sweep
    this.camCur.pos.set(Math.sin(this.orbit.yaw + 1.2) * 22, 9, Math.cos(this.orbit.yaw + 1.2) * 22);
    this.camCur.look.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- construction

  private buildBoard() {
    const skin = this.opts.boardSkin && this.opts.boardSkin !== 'board-classic' ? BOARD_SKINS[this.opts.boardSkin] : undefined;
    const light = new THREE.Color(skin?.light ?? '#efe2c2');
    const dark = new THREE.Color(skin?.dark ?? (this.opts.terrain === 'snow' ? '#7d93b2' : this.opts.terrain === 'desert' ? '#b4723f' : this.opts.terrain === 'marsh' ? '#5d7a5a' : '#8a5a3c'));
    const geo = new THREE.BoxGeometry(0.98, 0.16, 0.98);
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const isLight = (r + f) % 2 === 1;
        const m = new THREE.Mesh(geo, toon(isLight ? light : dark, skin?.emissive ? { emissive: skin.emissive, emissiveIntensity: isLight ? 0.05 : 0.18 } : {}));
        m.position.set(f - 3.5, -0.08, 3.5 - r);
        m.receiveShadow = true;
        m.userData.square = `${FILES[f]}${r + 1}`;
        this.boardGroup.add(m);
        this.squares.push(m);
      }
    }
    // frame
    const frameMat = toon(skin?.frame ?? '#4a2f22', skin?.emissive ? { emissive: skin.emissive, emissiveIntensity: 0.35 } : {});
    const trimMat = toon('#c9a227', { emissive: '#3a2a00', emissiveIntensity: 0.2 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.3, 8.9), frameMat);
    frame.position.y = -0.2;
    frame.receiveShadow = true;
    frame.castShadow = true;
    this.boardGroup.add(frame);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.05, 8.4), trimMat);
    trim.position.y = -0.13;
    this.boardGroup.add(trim);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.8, 0.6, 8), toon('#8c8577'));
    plinth.position.y = -0.62;
    plinth.rotation.y = Math.PI / 8;
    plinth.receiveShadow = true;
    this.boardGroup.add(plinth);
    // coordinates
    const labels = this.makeCoordLabels();
    this.boardGroup.add(labels);
  }

  private makeCoordLabels() {
    const g = new THREE.Group();
    const mk = (text: string) => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#f3e3b5';
      ctx.font = 'bold 40px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 32, 34);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.layers.set(NO_INK_LAYER);
      return m;
    };
    const flip = this.opts.orientation === 'b';
    for (let i = 0; i < 8; i++) {
      const f = mk(FILES[i]);
      f.position.set(i - 3.5, -0.04, flip ? -4.22 : 4.22);
      if (flip) f.rotation.z = Math.PI;
      g.add(f);
      const r = mk(String(i + 1));
      r.position.set(flip ? 4.22 : -4.22, -0.04, 3.5 - i);
      if (flip) r.rotation.z = Math.PI;
      g.add(r);
    }
    return g;
  }

  private buildDiorama() {
    const t = this.opts.terrain;
    const rng = new Rng(this.opts.seed);
    const groundCol: Record<BattleTerrain, string> = { plains: '#8fc85f', forest: '#5f9e4b', mountain: '#9aa070', marsh: '#6e8f63', desert: '#e3bf74', snow: '#eef3fa' };
    const themeGround: Record<string, string> = { sakura: '#9ad67a', forest: '#2f5e34', volcano: '#2e2628', citadel: '#3b3552', marsh: '#5f7d4c', sky: '#e8eef8', planet: '#5b3a8c', space: '#1b1530' };
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), toon(themeGround[this.opts.theme ?? ''] ?? groundCol[t]));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.92;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const mat = toon('#ffffff', { vertexColors: true, key: 'vc' });
    const place = (geo: THREE.BufferGeometry, n: number, rMin: number, rMax: number, sMin: number, sMax: number) => {
      const im = new THREE.InstancedMesh(geo, mat, n);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(rMin, rMax);
        const s = rng.range(sMin, sMax);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.range(0, 6.28));
        m.compose(new THREE.Vector3(Math.cos(a) * r, -0.92, Math.sin(a) * r), q, new THREE.Vector3(s, s, s));
        im.setMatrixAt(i, m);
      }
      im.castShadow = true;
      im.receiveShadow = true;
      this.scene.add(im);
    };
    const theme = this.opts.theme;
    if (theme === 'sakura') {
      place(sakuraTreeGeometry(), 40, 10, 34, 1.4, 2.4);
    } else if (theme === 'forest') {
      place(darkTreeGeometry(), 70, 9, 32, 1.6, 2.8);
      place(mushroomGeometry(), 40, 8.5, 16, 2, 4);
    } else if (theme === 'volcano') {
      place(lavaRockGeometry(), 50, 8.5, 34, 1.5, 4);
      place(peakGeometry(false), 10, 24, 44, 14, 26);
      const glow = new THREE.PointLight('#ff6b2b', 120, 40);
      glow.position.set(0, 6, -14);
      this.scene.add(glow);
    } else if (theme === 'sky') {
      // chess above the clouds, under the mothership
      const cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), toon('#ffffff', { emissive: '#9db4ff', emissiveIntensity: 0.15 }), 90);
      const m = new THREE.Matrix4();
      for (let i = 0; i < 90; i++) {
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(9, 40);
        const sc = rng.range(1.5, 4.5);
        m.compose(new THREE.Vector3(Math.cos(a) * r, -1.2 + rng.range(-0.8, 0.6), Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(sc * 1.6, sc * 0.7, sc));
        cloud.setMatrixAt(i, m);
      }
      cloud.receiveShadow = true;
      this.scene.add(cloud);
      const ufo = buildUFO(2.6, false);
      ufo.position.set(0, 15, -2);
      ufo.name = 'mothership';
      this.scene.add(ufo);
      const glow = new THREE.PointLight('#9dff8a', 160, 40);
      glow.position.set(0, 10, 0);
      this.scene.add(glow);
    } else if (theme === 'space') {
      // orbit: the board floats among the stars, above the Sixty-Four, beside the Shelf of Kings
      this.scene.background = new THREE.Color('#05030d');
      this.scene.fog = new THREE.Fog('#05030d', 40, 140);
      this.sky.visible = false;
      ground.visible = false;
      const starGeo = new THREE.BufferGeometry();
      const sp = new Float32Array(1400 * 3);
      for (let i = 0; i < 1400; i++) {
        const v = new THREE.Vector3(rng.range(-1, 1), rng.range(-0.4, 1), rng.range(-1, 1)).normalize().multiplyScalar(rng.range(70, 120));
        sp.set([v.x, v.y, v.z], i * 3);
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.35, fog: false }));
      stars.layers.set(NO_INK_LAYER);
      this.scene.add(stars);
      // the realm far below: a green world with a blue rim
      const world = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), toon('#4f9d69', { emissive: '#14381f', emissiveIntensity: 0.4 }));
      world.position.set(0, -78, -30);
      this.scene.add(world);
      const rim = new THREE.Mesh(new THREE.SphereGeometry(62, 48, 32), new THREE.MeshBasicMaterial({ color: '#7fd6ff', transparent: true, opacity: 0.18, side: THREE.BackSide, fog: false }));
      rim.position.copy(world.position);
      rim.layers.set(NO_INK_LAYER);
      this.scene.add(rim);
      // the board's floating platform
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 4.5, 1.6, 10), toon('#3b3552'));
      plat.position.y = -1.7;
      plat.receiveShadow = true;
      this.scene.add(plat);
      // asteroids
      for (let i = 0; i < 26; i++) {
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(12, 34);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rng.range(0.4, 1.8), 0), toon('#5a5266'));
        rock.position.set(Math.cos(a) * r, rng.range(-6, 6), Math.sin(a) * r);
        rock.rotation.set(rng.range(0, 6), rng.range(0, 6), 0);
        rock.name = 'asteroid';
        this.scene.add(rock);
      }
      // the Shelf of Kings: a long floating shelf of stolen kings behind Witty's side
      const shelf = new THREE.Group();
      const plank = new THREE.Mesh(new THREE.BoxGeometry(16, 0.4, 1.6), toon('#6b4a2e'));
      shelf.add(plank);
      const kc = ['#ffd166', '#9ad1ff', '#ff70a6', '#06d6a0', '#c77dff', '#ff9f1c', '#e9ecef', '#ef476f', '#118ab2', '#f4a261'];
      for (let i = 0; i < 10; i++) {
        const k = new THREE.Mesh(pieceGeometry('k'), toon(kc[i], { emissive: kc[i], emissiveIntensity: 0.15 }));
        k.scale.setScalar(1.25);
        k.position.set(-7 + i * 1.55, 0.2, 0);
        shelf.add(k);
      }
      const label = new THREE.Mesh(new THREE.BoxGeometry(3, 0.5, 0.05), new THREE.MeshBasicMaterial({ color: '#7ddc6b' }));
      label.position.set(0, -0.45, 0.82);
      label.layers.set(NO_INK_LAYER);
      shelf.add(label);
      shelf.position.set(0, 5, this.opts.orientation === 'w' ? -13 : 13);
      shelf.rotation.y = this.opts.orientation === 'w' ? 0 : Math.PI;
      shelf.name = 'shelf';
      this.scene.add(shelf);
      const ufo = buildUFO(2.2, false);
      ufo.position.set(0, 14, this.opts.orientation === 'w' ? -6 : 6);
      ufo.name = 'mothership';
      this.scene.add(ufo);
      const glow = new THREE.PointLight('#9dff8a', 35, 30);
      glow.position.set(0, 12, this.opts.orientation === 'w' ? -8 : 8);
      this.scene.add(glow);
      this.sun.color.set('#dfe7ff');
    } else if (theme === 'planet') {
      // Planet Draughtonia: violet dunes, crystal spires, a ringed giant and two moons
      this.scene.background = new THREE.Color('#2a1446');
      this.scene.fog = new THREE.Fog('#3a1d5e', 26, 95);
      this.sky.visible = false;
      const crystal = toon('#7df9ff', { emissive: '#3bd1ff', emissiveIntensity: 0.55 });
      const pink = toon('#ff7ad9', { emissive: '#ff3bbd', emissiveIntensity: 0.45 });
      for (let i = 0; i < 46; i++) {
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(10, 36);
        const h = rng.range(1.5, 7);
        const sp = new THREE.Mesh(new THREE.ConeGeometry(rng.range(0.4, 1.2), h, 5), i % 3 ? crystal : pink);
        sp.position.set(Math.cos(a) * r, -0.92 + h / 2, Math.sin(a) * r);
        sp.rotation.z = rng.range(-0.25, 0.25);
        sp.castShadow = true;
        this.scene.add(sp);
      }
      place(rockGeometry(), 30, 9, 34, 2, 6);
      const giant = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(14, 40, 24), new THREE.MeshBasicMaterial({ color: '#ff9e5e' }));
      const ring = new THREE.Mesh(new THREE.RingGeometry(18, 25, 64), new THREE.MeshBasicMaterial({ color: '#ffd6a0', side: THREE.DoubleSide, transparent: true, opacity: 0.75 }));
      ring.rotation.x = Math.PI / 2.4;
      giant.add(body, ring);
      giant.position.set(-38, 26, -70);
      giant.rotation.z = 0.35;
      giant.name = 'planet-giant';
      giant.traverse((o) => o.layers.set(NO_INK_LAYER));
      this.scene.add(giant);
      for (const [x, y, z, r, c] of [[34, 30, -60, 3.6, '#e8f0ff'], [52, 18, -48, 2.2, '#9dff8a']] as const) {
        const moon = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: c }));
        moon.position.set(x, y, z);
        moon.layers.set(NO_INK_LAYER);
        this.scene.add(moon);
      }
      const ufo = buildUFO(1.6, false);
      ufo.position.set(10, 9, -12);
      ufo.name = 'mothership';
      this.scene.add(ufo);
      const glow = new THREE.PointLight('#c77dff', 140, 40);
      glow.position.set(0, 8, 0);
      this.scene.add(glow);
      this.sun.color.set('#ffd1f0');
    } else if (theme === 'citadel') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 10, 8), toon('#4b4660'));
        pil.position.set(Math.cos(a) * 15, 4, Math.sin(a) * 15);
        pil.castShadow = true;
        this.scene.add(pil);
        const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
        crown.position.set(Math.cos(a) * 15, 9.8, Math.sin(a) * 15);
        crown.layers.set(NO_INK_LAYER);
        crown.name = 'fire';
        this.scene.add(crown);
      }
    }
    if (theme && ['sakura', 'forest', 'volcano', 'citadel', 'sky', 'planet', 'space'].includes(theme)) {
      /* themed arenas replace the generic terrain dressing */
    } else switch (t) {
      case 'forest':
        place(treeGeometry('broad'), 70, 9, 30, 5, 9);
        place(treeGeometry('pine'), 50, 10, 34, 5, 10);
        break;
      case 'plains':
        place(treeGeometry('broad'), 18, 12, 36, 4, 7);
        place(rockGeometry(), 20, 9, 30, 2, 5);
        break;
      case 'mountain':
        place(peakGeometry(false), 14, 18, 40, 10, 22);
        place(peakGeometry(true), 8, 25, 45, 14, 26);
        place(rockGeometry(), 40, 8.5, 24, 3, 8);
        break;
      case 'marsh':
        place(reedGeometry(), 120, 8.5, 26, 3, 6);
        place(treeGeometry('dead'), 30, 10, 30, 5, 9);
        break;
      case 'desert':
        place(cactusGeometry(), 40, 9, 32, 3, 6);
        place(rockGeometry(), 30, 9, 30, 3, 9);
        break;
      case 'snow':
        place(treeGeometry('snowpine'), 60, 9, 32, 5, 10);
        place(peakGeometry(true), 10, 24, 44, 14, 24);
        break;
    }
    // banners on the plinth corners
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const col = i < 2 === (this.opts.orientation === 'w') ? this.opts.whiteColor : this.opts.blackColor;
      const R = 7.6;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.0), toon('#4a3a2a'));
      pole.position.set(Math.cos(a) * R, 0.6, Math.sin(a) * R);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.0, 4, 4), toonUnique(col));
      (flag.material as THREE.Material).side = THREE.DoubleSide;
      flag.position.set(Math.cos(a) * R, 1.55, Math.sin(a) * R);
      flag.translateX(0.3);
      flag.name = 'flag';
      flag.userData.phase = i;
      this.scene.add(pole, flag);
      // torch brazier glow
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), new THREE.MeshBasicMaterial({ color: '#ffb347' }));
      fire.position.set(Math.cos(a) * 7.6, 2.25, Math.sin(a) * 7.6);
      fire.layers.set(NO_INK_LAYER);
      fire.name = 'fire';
      this.scene.add(fire);
    }
    // ambient particles: leaves / snow / embers / fireflies / sand
    const n = 260;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = rng.range(-20, 20);
      pos[i * 3 + 1] = rng.range(-0.5, 10);
      pos[i * 3 + 2] = rng.range(-20, 20);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const themePcol: Record<string, string> = { sakura: '#ffb7d0', volcano: '#ff8a3d', citadel: '#ffd166', forest: '#9dff8a', planet: '#7df9ff', space: '#c7d2fe' };
    const pcol = themePcol[this.opts.theme ?? ''] ?? (t === 'snow' ? '#ffffff' : t === 'desert' ? '#f4d58d' : t === 'marsh' ? '#c6ff7a' : t === 'forest' ? '#ffe08a' : t === 'mountain' ? '#ffffff' : '#fff7c2');
    this.ambientParticles = new THREE.Points(pg, new THREE.PointsMaterial({ color: pcol, size: t === 'snow' ? 0.12 : 0.07, transparent: true, opacity: 0.85, depthWrite: false }));
    this.ambientParticles.layers.set(NO_INK_LAYER);
    this.scene.add(this.ambientParticles);
  }

  // ---------------------------------------------------------------- pieces

  private makePiece(p: BoardPiece): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(pieceGeometry(p.type), p.color === 'w' ? this.matsW : this.matsB);
    body.castShadow = true;
    body.receiveShadow = true;
    // knights face the enemy
    if (p.type === 'n') body.rotation.y = (p.color === 'w' ? Math.PI : 0) + (this.opts.orientation === 'w' ? 0 : Math.PI) + (p.color === 'w' ? -0.5 : 0.5);
    g.add(body);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 24), p.color === 'w' ? this.ringW : this.ringB);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.13;
    g.add(ring);
    g.userData.piece = p;
    return g;
  }

  /** Replace all pieces from a FEN board string. */
  setPosition(fen: string) {
    for (const g of this.pieces.values()) this.boardGroup.remove(g);
    this.pieces.clear();
    const rows = fen.split(' ')[0].split('/');
    rows.forEach((row, ri) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) {
          f += +ch;
          continue;
        }
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        const type = ch.toLowerCase() as PieceType;
        const sq = `${FILES[f]}${8 - ri}`;
        const g = this.makePiece({ type, color });
        g.position.copy(squareToXZ(sq));
        this.boardGroup.add(g);
        this.pieces.set(sq, g);
        f++;
      }
    });
  }

  /**
   * Anime capture clash: the camera cuts low beside the duel, the attacker winds up,
   * dashes through with afterimages and the victim shatters on an impact frame.
   */
  clash(m: { from: string; to: string; captured?: string; promotion?: string; flags: string; piece: string; color: 'w' | 'b' }, onImpact: () => void, done?: () => void) {
    const g = this.pieces.get(m.from);
    let capSq = m.to;
    if (m.flags.includes('e')) capSq = `${m.to[0]}${m.from[1]}`;
    const victim = this.pieces.get(capSq);
    if (!g || !victim) return this.animateMove(m, done);
    this.pieces.delete(capSq);
    this.pieces.delete(m.from);
    this.pieces.set(m.to, g);
    const from = g.position.clone();
    const to = squareToXZ(m.to);
    const dir = to.clone().sub(from).normalize();
    const back = from.clone().addScaledVector(dir, -0.35);
    const mid = from.clone().lerp(to, 0.5);
    this.cinematic = { mode: 'clash', focus: mid, dir, t: 0, dur: 1.25 } as any;
    // victim braces
    this.anims.push({ obj: victim, from: victim.position.clone(), to: victim.position.clone(), t: 0, dur: 0.3, arc: 0.12 });
    this.anims.push({
      obj: g,
      from,
      to: back,
      t: 0,
      dur: 0.32,
      arc: 0.45,
      done: () => {
        for (let i = 0; i < 4; i++) setTimeout(() => this.ghost(g), i * 30);
        this.anims.push({
          obj: g,
          from: back,
          to,
          t: 0,
          dur: 0.14,
          arc: 0.08,
          done: () => {
            this.explodePiece(victim);
            this.slash(to, dir);
            this.shake(0.35);
            onImpact();
            setTimeout(() => {
              if (m.promotion) {
                this.boardGroup.remove(g);
                const np = this.makePiece({ type: m.promotion as PieceType, color: m.color });
                np.position.copy(to);
                this.boardGroup.add(np);
                this.pieces.set(m.to, np);
              }
              this.cinematic = null;
              done?.();
            }, 520);
          },
        });
      },
    });
  }

  private ghost(g: THREE.Group) {
    const c = g.clone(true);
    c.traverse((o) => {
      const mm = o as THREE.Mesh;
      if (mm.isMesh) {
        mm.material = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
        mm.layers.set(NO_INK_LAYER);
      }
    });
    this.boardGroup.add(c);
    const start = performance.now();
    const fade = () => {
      const k = (performance.now() - start) / 300;
      c.traverse((o) => {
        const mm = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (mm && 'opacity' in mm) mm.opacity = 0.45 * (1 - k);
      });
      if (k < 1) requestAnimationFrame(fade);
      else {
        this.boardGroup.remove(c);
        c.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose?.());
      }
    };
    requestAnimationFrame(fade);
  }

  /** A crescent slash arc at the impact point. */
  private slash(at: THREE.Vector3, dir: THREE.Vector3) {
    const geo = new THREE.RingGeometry(0.5, 1.3, 32, 1, 0, Math.PI * 1.1);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(at).setY(0.6);
    m.lookAt(at.clone().add(new THREE.Vector3(-dir.z, 0.4, dir.x)).setY(0.9));
    m.layers.set(NO_INK_LAYER);
    this.boardGroup.add(m);
    const start = performance.now();
    const step = () => {
      const k = (performance.now() - start) / 260;
      m.scale.setScalar(1 + k * 0.8);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - k);
      if (k < 1) requestAnimationFrame(step);
      else {
        this.boardGroup.remove(m);
        geo.dispose();
        (m.material as THREE.Material).dispose();
      }
    };
    requestAnimationFrame(step);
  }

  private frozenGroup = new THREE.Group();
  private targetGroup = new THREE.Group();

  /** Ice crystals around frozen pieces. */
  setFrozen(squares: string[]) {
    if (!this.frozenGroup.parent) {
      this.boardGroup.add(this.frozenGroup);
      this.boardGroup.add(this.targetGroup);
    }
    for (const c of this.frozenGroup.children) (c as THREE.Mesh).geometry.dispose();
    this.frozenGroup.clear();
    for (const sq of squares) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: '#9ad1ff', transparent: true, opacity: 0.35, depthWrite: false }));
      m.scale.set(0.9, 1.5, 0.9);
      m.position.copy(squareToXZ(sq)).setY(0.6);
      m.layers.set(NO_INK_LAYER);
      this.frozenGroup.add(m);
    }
  }

  /** Pulsing rings on squares a technique can target. */
  setTargets(squares: string[], color = '#c77dff') {
    if (!this.targetGroup.parent) this.boardGroup.add(this.targetGroup);
    for (const c of this.targetGroup.children) (c as THREE.Mesh).geometry.dispose();
    this.targetGroup.clear();
    for (const sq of squares) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.44, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(squareToXZ(sq)).setY(0.02);
      m.layers.set(NO_INK_LAYER);
      this.targetGroup.add(m);
    }
  }

  setSkyPreset(name: string) {
    const p = SKY_PRESETS[name];
    if (!p) return;
    this.sky.setPreset(p);
    (this.scene.background as THREE.Color).set(p.horizon);
    (this.scene.fog as THREE.Fog).color.set(p.horizon);
  }

  /** Shockwave across the board (phase changes, techniques). */
  shockwave(color: string) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.8, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.1;
    m.layers.set(NO_INK_LAYER);
    this.boardGroup.add(m);
    const start = performance.now();
    const step = () => {
      const k = (performance.now() - start) / 700;
      m.scale.setScalar(1 + k * 14);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      if (k < 1) requestAnimationFrame(step);
      else {
        this.boardGroup.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    };
    requestAnimationFrame(step);
    this.shake(0.3);
  }

  /** Animate a move. Handles captures (incl. en passant), castling and promotion. */
  animateMove(m: { from: string; to: string; captured?: string; promotion?: string; flags: string; piece: string; color: 'w' | 'b' }, done?: () => void) {
    const g = this.pieces.get(m.from);
    if (!g) {
      done?.();
      return;
    }
    // capture
    let capSq = m.to;
    if (m.flags.includes('e')) capSq = `${m.to[0]}${m.from[1]}`;
    const victim = this.pieces.get(capSq);
    if (victim && victim !== g) {
      this.pieces.delete(capSq);
      setTimeout(() => this.explodePiece(victim), m.piece === 'n' ? 260 : 200);
    }
    this.pieces.delete(m.from);
    this.pieces.set(m.to, g);
    const from = g.position.clone();
    const to = squareToXZ(m.to);
    const dist = from.distanceTo(to);
    this.anims.push({
      obj: g,
      from,
      to,
      t: 0,
      dur: 0.22 + dist * 0.05,
      arc: m.piece === 'n' ? 1.0 : 0.15 + dist * 0.04,
      done: () => {
        if (m.promotion) {
          this.boardGroup.remove(g);
          const np = this.makePiece({ type: m.promotion as PieceType, color: m.color });
          np.position.copy(to);
          this.boardGroup.add(np);
          this.pieces.set(m.to, np);
          this.burst(to, '#ffd166', 26);
        }
        this.shake(victim ? 0.08 : 0.02);
        this.burst(to, '#d9c7a0', 8, 0.5);
        done?.();
      },
    });
    // castling rook
    if (m.flags.includes('k') || m.flags.includes('q')) {
      const rank = m.color === 'w' ? '1' : '8';
      const rf = m.flags.includes('k') ? `h${rank}` : `a${rank}`;
      const rt = m.flags.includes('k') ? `f${rank}` : `d${rank}`;
      const rook = this.pieces.get(rf);
      if (rook) {
        this.pieces.delete(rf);
        this.pieces.set(rt, rook);
        this.anims.push({ obj: rook, from: rook.position.clone(), to: squareToXZ(rt), t: 0, dur: 0.35, arc: 0.6 });
      }
    }
  }

  private explodePiece(g: THREE.Group) {
    const p = g.position.clone();
    const piece = (g.userData.piece as BoardPiece | undefined) ?? { type: 'p', color: g.userData.disc?.side === 'p' ? 'w' : 'b' };
    this.boardGroup.remove(g);
    const col = piece.color === 'w' ? '#f4ecdc' : '#3a3346';
    // shards
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.05 + Math.random() * 0.07), toon(col));
      s.position.copy(p).add(new THREE.Vector3(0, 0.3 + Math.random() * 0.4, 0));
      const v = new THREE.Vector3((Math.random() - 0.5) * 5, 2 + Math.random() * 4, (Math.random() - 0.5) * 5);
      this.boardGroup.add(s);
      this.particles.push({ mesh: s, vel: v, life: 1.1, spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8) });
    }
    this.burst(p, piece.color === 'w' ? '#ffffff' : '#b388ff', 20, 1.2);
    this.shake(0.15);
  }

  burst(at: THREE.Vector3, color: string, n: number, speed = 1) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      s.layers.set(NO_INK_LAYER);
      s.position.copy(at).add(new THREE.Vector3(0, 0.2, 0));
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a) * speed * (1 + Math.random() * 2), speed * (1 + Math.random() * 3), Math.sin(a) * speed * (1 + Math.random() * 2));
      this.boardGroup.add(s);
      this.particles.push({ mesh: s, vel: v, life: 0.7 + Math.random() * 0.4, spin: new THREE.Vector3(5, 5, 5) });
    }
  }

  shake(amount: number) {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  // ---------------------------------------------------------------- highlights

  clearHighlights() {
    for (const c of this.highlights.children) {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material)?.dispose?.();
    }
    this.highlights.clear();
  }

  private disc(sq: string, color: string, opacity: number, kind: 'fill' | 'dot' | 'ring' = 'fill') {
    const geo = kind === 'dot' ? new THREE.CircleGeometry(0.15, 20) : kind === 'ring' ? new THREE.RingGeometry(0.36, 0.46, 28) : new THREE.PlaneGeometry(0.96, 0.96);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(squareToXZ(sq)).setY(0.005);
    m.layers.set(NO_INK_LAYER);
    m.renderOrder = 5;
    this.highlights.add(m);
    return m;
  }

  highlight(opts: { selected?: string | null; targets?: string[]; captures?: string[]; lastMove?: [string, string] | null; check?: string | null; threats?: string[]; hover?: string | null }) {
    this.clearHighlights();
    if (opts.lastMove) {
      this.disc(opts.lastMove[0], '#ffd166', 0.32);
      this.disc(opts.lastMove[1], '#ffd166', 0.45);
    }
    if (opts.selected) this.disc(opts.selected, '#52d18a', 0.55);
    for (const t of opts.targets ?? []) this.disc(t, '#1b1224', 0.45, 'dot');
    for (const t of opts.captures ?? []) this.disc(t, '#ff5d73', 0.85, 'ring');
    for (const t of opts.threats ?? []) this.disc(t, '#ff5d73', 0.3);
    if (opts.check) this.disc(opts.check, '#ff2244', 0.7);
    if (opts.hover) this.disc(opts.hover, '#ffffff', 0.15);
  }

  private ghosts: THREE.Group | null = null;

  /** Translucent red "wounded" pieces on the home squares of absent troops. */
  showGhosts(list: { sq: string; type: PieceType; color: 'w' | 'b' }[]) {
    if (this.ghosts) this.scene.remove(this.ghosts);
    this.ghosts = new THREE.Group();
    for (const gh of list) {
      const mat = new THREE.MeshBasicMaterial({ color: gh.color === 'w' ? '#ff8a9a' : '#c084fc', transparent: true, opacity: 0.28, depthWrite: false });
      const m = new THREE.Mesh(pieceGeometry(gh.type), mat);
      m.position.copy(squareToXZ(gh.sq));
      if (gh.type === 'n') m.rotation.y = gh.color === 'w' ? Math.PI - 0.5 : 0.5;
      m.layers.set(NO_INK_LAYER);
      m.userData.sq = gh.sq;
      this.ghosts.add(m);
      // bandage cross
      const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.06), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false }));
      cross.position.copy(squareToXZ(gh.sq)).setY(0.02);
      cross.rotation.x = -Math.PI / 2;
      const cross2 = cross.clone();
      cross2.rotation.z = Math.PI / 2;
      cross.layers.set(NO_INK_LAYER);
      cross2.layers.set(NO_INK_LAYER);
      this.ghosts.add(cross, cross2);
    }
    this.scene.add(this.ghosts);
  }

  /** Fade ghosts over the first moves of a battle. */
  fadeGhosts(ply: number) {
    if (!this.ghosts) return;
    const op = Math.max(0, 0.28 - ply * 0.03);
    this.ghosts.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m && 'opacity' in m) m.opacity = Math.min(m.opacity, op * (m.color.getHex() === 0xffffff ? 2.5 : 1));
    });
    if (op <= 0) {
      this.scene.remove(this.ghosts);
      this.ghosts = null;
    }
  }

  /** Big glowing 3D arrow from → to (hints, threats). */
  arrow(from: string, to: string, color = '#52d18a') {
    const a = squareToXZ(from);
    const b = squareToXZ(to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, Math.max(0.1, len - 0.45)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
    shaft.position.z = (len - 0.45) / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 3), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    head.rotation.x = Math.PI / 2;
    head.position.z = len - 0.225;
    g.add(shaft, head);
    g.position.copy(a).setY(0.25);
    g.rotation.y = Math.atan2(dir.x, dir.z);
    g.traverse((o) => o.layers.set(NO_INK_LAYER));
    this.arrows.add(g);
  }

  clearArrows() {
    this.arrows.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    this.arrows.clear();
  }

  private fogKey = '';

  /** Fog of war: hide pieces and darken squares not in `visible`. */
  setFog(visible: Set<string> | null) {
    const key = visible ? [...visible].sort().join(',') + '|' + [...this.pieces.keys()].sort().join(',') : '';
    if (key === this.fogKey) return;
    this.fogKey = key;
    for (const t of this.fogTiles) this.scene.remove(t);
    this.fogTiles = [];
    for (const [sq, g] of this.pieces) g.visible = !visible || visible.has(sq);
    if (!visible) return;
    const mat = (this.fogMat ??= new THREE.MeshBasicMaterial({ color: '#2b3040', transparent: true, opacity: 0.82, depthWrite: false }));
    const geo = (this.fogGeo ??= new THREE.BoxGeometry(0.98, 0.5, 0.98));
    for (let r = 1; r <= 8; r++)
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${r}`;
        if (visible.has(sq)) continue;
        const m = new THREE.Mesh(geo, mat);
        m.position.copy(squareToXZ(sq)).setY(0.2);
        m.layers.set(NO_INK_LAYER);
        this.scene.add(m);
        this.fogTiles.push(m);
      }
  }

  // ---------------------------------------------------------------- camera

  private computeCamGoal() {
    const { yaw, pitch, dist } = this.orbit;
    this.camGoal.pos.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    this.camGoal.look.set(0, -0.3, this.opts.orientation === 'w' ? 0.4 : -0.4);
  }

  /** Cinematic camera move used by cutscenes. */
  playCinematic(mode: 'orbit' | 'dolly' | 'low' | 'top', focusSq: string | undefined, dur: number) {
    this.cinematic = { mode, focus: focusSq ? squareToXZ(focusSq) : new THREE.Vector3(), t: 0, dur };
  }

  stopCinematic() {
    this.cinematic = null;
  }

  // ---------------------------------------------------------------- input

  private pickSquare(ndc: THREE.Vector2): string | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const pieceMeshes: THREE.Object3D[] = [];
    for (const g of this.pieces.values()) if (g.visible) pieceMeshes.push(g);
    const ph = this.raycaster.intersectObjects(pieceMeshes, true)[0];
    if (ph) {
      let o: THREE.Object3D | null = ph.object;
      while (o && !o.userData.piece) o = o.parent;
      if (o) for (const [sq, g] of this.pieces) if (g === o) return sq;
    }
    const hit = this.raycaster.intersectObjects(this.squares, false)[0];
    return hit ? (hit.object.userData.square as string) : null;
  }

  onPointerDown(e: PointerEvent) {
    this.drag = { x: e.clientX, y: e.clientY, moved: false };
  }

  onPointerMove(e: PointerEvent, ndc: THREE.Vector2) {
    if (this.drag && (e.buttons & 2 || e.buttons & 4 || (e.buttons & 1 && e.shiftKey))) {
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.drag.moved = true;
      this.orbit.yaw -= dx * 0.006;
      this.orbit.pitch = THREE.MathUtils.clamp(this.orbit.pitch + dy * 0.004, 0.35, 1.45);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.computeCamGoal();
    }
    if (this.opts.showcase) return;
    this.onSquareHover?.(this.pickSquare(ndc));
  }

  onPointerUp(e: PointerEvent, ndc: THREE.Vector2) {
    const moved = this.drag?.moved;
    this.drag = null;
    if (moved || e.button !== 0 || this.opts.showcase) return;
    const sq = this.pickSquare(ndc);
    if (sq) this.onSquareClick?.(sq);
  }

  onWheel(e: WheelEvent) {
    this.orbit.dist = THREE.MathUtils.clamp(this.orbit.dist * (1 + Math.sign(e.deltaY) * 0.08), 7, 22);
    this.computeCamGoal();
  }

  resetView() {
    this.orbit = { yaw: this.opts.orientation === 'w' ? 0 : Math.PI, pitch: 0.88, dist: 14.2 };
    this.computeCamGoal();
  }

  // ---------------------------------------------------------------- frame

  update(dt: number, time: number) {
    const ms = this.scene.getObjectByName('mothership');
    if (ms) {
      ms.rotation.y = time * 0.25;
      ms.position.y = (this.opts.theme === 'planet' ? 9 : this.opts.theme === 'space' ? 14 : 15) + Math.sin(time * 0.8) * 0.5;
    }
    this.sky.tick(time);
    this.sky.position.copy(this.camera.position);
    if (this.opts.showcase) {
      this.orbit.yaw += dt * 0.08;
      this.computeCamGoal();
    }
    // camera
    let goalPos = this.camGoal.pos;
    let goalLook = this.camGoal.look;
    let lerp = this.introT < 1 ? 1.6 : 5;
    this.introT += dt * 0.6;
    if (this.cinematic) {
      const c = this.cinematic;
      c.t += dt;
      const k = Math.min(1, c.t / c.dur);
      const f = c.focus;
      if (c.mode === 'clash' && c.dir) {
        const side = new THREE.Vector3(-c.dir.z, 0, c.dir.x);
        // keep the camera on the player's side of the board
        const toCam = this.camGoal.pos.clone().sub(f).setY(0);
        if (side.dot(toCam) < 0) side.negate();
        const push = 2.9 - k * 0.6;
        goalPos = f.clone().addScaledVector(side, push).add(new THREE.Vector3(0, 0.9, 0)).addScaledVector(c.dir, -0.6);
        goalLook = f.clone().setY(0.55);
        lerp = 14;
      } else if (c.mode === 'orbit') {
        const a = k * 1.4 + this.orbit.yaw - 0.7;
        goalPos = new THREE.Vector3(f.x + Math.sin(a) * 3.2, 1.6, f.z + Math.cos(a) * 3.2);
        goalLook = f.clone().setY(0.5);
      } else if (c.mode === 'dolly') {
        const d = 5.5 - k * 3.2;
        const a = this.orbit.yaw + 0.3;
        goalPos = new THREE.Vector3(f.x + Math.sin(a) * d, 0.9 + d * 0.35, f.z + Math.cos(a) * d);
        goalLook = f.clone().setY(0.55);
      } else if (c.mode === 'low') {
        const a = this.orbit.yaw + 0.6 + k * 0.4;
        goalPos = new THREE.Vector3(f.x + Math.sin(a) * 2.2, 0.35, f.z + Math.cos(a) * 2.2);
        goalLook = f.clone().setY(0.8);
      } else {
        goalPos = new THREE.Vector3(f.x, 9 - k * 2, f.z + 0.01);
        goalLook = f.clone();
      }
      if (c.mode !== 'clash') lerp = 7;
    }
    this.camCur.pos.lerp(goalPos, Math.min(1, dt * lerp));
    this.camCur.look.lerp(goalLook, Math.min(1, dt * lerp));
    this.camera.position.copy(this.camCur.pos);
    if (this.shakeAmt > 0.001) {
      this.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt));
      this.shakeAmt *= Math.pow(0.02, dt);
    }
    this.camera.lookAt(this.camCur.look);

    // piece animations
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      a.t += dt / a.dur;
      const k = Math.min(1, a.t);
      const e = 1 - Math.pow(1 - k, 3);
      a.obj.position.lerpVectors(a.from, a.to, e);
      a.obj.position.y = Math.sin(k * Math.PI) * a.arc;
      if (k >= 1) {
        this.anims.splice(i, 1);
        a.done?.();
      }
    }
    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 9 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      if (p.mesh.position.y < 0.02) {
        p.mesh.position.y = 0.02;
        p.vel.multiplyScalar(0.5);
        p.vel.y *= -0.3;
      }
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      if (p.life < 0.3) {
        mat.transparent = true;
        mat.opacity = Math.max(0, p.life / 0.3);
      }
      if (p.life <= 0) {
        this.boardGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        this.particles.splice(i, 1);
      }
    }
    // ambient
    if (this.ambientParticles) {
      const pos = this.ambientParticles.geometry.attributes.position as THREE.BufferAttribute;
      const fall = this.opts.terrain === 'snow' ? 0.8 : this.opts.terrain === 'marsh' ? -0.1 : 0.25;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - fall * dt;
        let x = pos.getX(i) + Math.sin(time + i) * dt * 0.3 + (this.opts.terrain === 'desert' ? dt * 1.5 : 0);
        if (y < -0.9) y = 10;
        if (y > 10) y = -0.9;
        if (x > 20) x = -20;
        pos.setXY(i, x, y);
      }
      pos.needsUpdate = true;
    }
    this.scene.traverse((o) => {
      if (o.name === 'flag') o.rotation.y = Math.sin(time * 2.2 + (o.userData.phase ?? 0)) * 0.25;
      if (o.name === 'fire') o.scale.y = 1 + Math.sin(time * 14 + o.position.x) * 0.15;
      if (o.name === 'asteroid') {
        o.rotation.x += dt * 0.2;
        o.position.y += Math.sin(time * 0.5 + o.id) * dt * 0.2;
      }
      if (o.name === 'shelf') o.position.y = 5 + Math.sin(time * 0.6) * 0.25;
    });
  }

  /** bounce pieces of a side (victory celebration) */
  celebrate(color: 'w' | 'b') {
    let i = 0;
    for (const g of this.pieces.values()) {
      const p = g.userData.piece as BoardPiece;
      if (p.color !== color) continue;
      const base = g.position.clone();
      setTimeout(() => this.anims.push({ obj: g, from: base, to: base, t: 0, dur: 0.5, arc: 0.6 }), i++ * 60);
    }
  }

  // ---------------------------------------------------------------- checkers (Planet Draughtonia)

  private makeDisc(side: 'p' | 'a', king: boolean): THREE.Group {
    const g = new THREE.Group();
    const mat = side === 'p' ? this.matsW : this.ringB;
    const rim = side === 'p' ? this.ringW : this.matsB;
    const layers = king ? 2 : 1;
    for (let i = 0; i < layers; i++) {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.14, 28), mat);
      d.position.y = 0.07 + i * 0.15;
      d.castShadow = true;
      d.receiveShadow = true;
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.025, 6, 28), rim);
      ridge.rotation.x = Math.PI / 2;
      ridge.position.y = 0.145 + i * 0.15;
      g.add(d, ridge);
    }
    if (king) {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.12, 5, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd166', side: THREE.DoubleSide }));
      crown.position.y = 0.42;
      crown.layers.set(NO_INK_LAYER);
      g.add(crown);
    }
    g.userData.disc = { side, king };
    return g;
  }

  /** Show a checkers position (replaces any chess pieces). */
  setCheckers(b: CBoard) {
    for (const g of this.pieces.values()) this.boardGroup.remove(g);
    this.pieces.clear();
    b.forEach((d, i) => {
      if (!d) return;
      const sq = sqName(i);
      const g = this.makeDisc(d.side, d.king);
      g.position.copy(squareToXZ(sq));
      this.boardGroup.add(g);
      this.pieces.set(sq, g);
    });
  }

  /** Hop a disc along its path, shattering every jumped disc. */
  animateCheckers(m: CMove, done?: () => void) {
    const fromSq = sqName(m.from);
    const g = this.pieces.get(fromSq);
    if (!g) return done?.();
    this.pieces.delete(fromSq);
    const hops = m.path.map(sqName);
    const caps = m.caps.map(sqName);
    const hop = (k: number) => {
      if (k >= hops.length) {
        const last = hops[hops.length - 1];
        if (m.crown) {
          this.boardGroup.remove(g);
          const kg = this.makeDisc(g.userData.disc.side, true);
          kg.position.copy(squareToXZ(last));
          this.boardGroup.add(kg);
          this.pieces.set(last, kg);
          this.burst(squareToXZ(last), '#ffd166', 30);
        } else this.pieces.set(last, g);
        done?.();
        return;
      }
      const to = squareToXZ(hops[k]);
      this.anims.push({
        obj: g,
        from: g.position.clone(),
        to,
        t: 0,
        dur: caps[k] ? 0.34 : 0.26,
        arc: caps[k] ? 0.9 : 0.25,
        done: () => {
          const v = caps[k] ? this.pieces.get(caps[k]) : null;
          if (v) {
            this.pieces.delete(caps[k]);
            this.explodePiece(v);
            this.shake(0.1);
          }
          this.burst(to, '#7df9ff', caps[k] ? 14 : 5, 0.6);
          hop(k + 1);
        },
      });
    };
    hop(0);
  }

  pieceAt(sq: string) {
    return this.pieces.get(sq)?.userData.piece as BoardPiece | undefined;
  }

  dispose() {
    disposeScene(this.scene);
  }
}
