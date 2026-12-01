import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { NO_INK_LAYER } from './toon';

/**
 * Anime render pipeline:
 *  1. colour pass (toon materials)
 *  2. normal+depth pass → ink lines (Sobel on depth & normals)
 *  3. bloom
 *  4. grade: saturation, warm highlights / cool shadows, vignette, optional "impact" inversion
 */
const InkShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tNormal: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    resolution: { value: new THREE.Vector2(1, 1) },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 500 },
    inkColor: { value: new THREE.Color('#1b1224') },
    strength: { value: 1.0 },
    thickness: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform sampler2D tDepth;
    uniform vec2 resolution;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform vec3 inkColor;
    uniform float strength;
    uniform float thickness;
    varying vec2 vUv;
    float lin(vec2 uv) {
      float d = texture2D(tDepth, uv).x;
      float vz = perspectiveDepthToViewZ(d, cameraNear, cameraFar);
      return -vz;
    }
    vec3 nrm(vec2 uv) { return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }
    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      vec2 px = thickness / resolution;
      float d0 = lin(vUv);
      float dl = lin(vUv - vec2(px.x, 0.0));
      float dr = lin(vUv + vec2(px.x, 0.0));
      float du = lin(vUv + vec2(0.0, px.y));
      float dd = lin(vUv - vec2(0.0, px.y));
      // depth edge, scaled by distance so far geometry is not over-inked
      float dEdge = (abs(dl + dr - 2.0 * d0) + abs(du + dd - 2.0 * d0)) / max(d0, 0.001);
      float depthLine = smoothstep(0.035, 0.09, dEdge);
      vec3 n0 = nrm(vUv);
      float nEdge = 0.0;
      nEdge += 1.0 - dot(n0, nrm(vUv - vec2(px.x, 0.0)));
      nEdge += 1.0 - dot(n0, nrm(vUv + vec2(px.x, 0.0)));
      nEdge += 1.0 - dot(n0, nrm(vUv + vec2(0.0, px.y)));
      nEdge += 1.0 - dot(n0, nrm(vUv - vec2(0.0, px.y)));
      float normalLine = smoothstep(0.35, 0.8, nEdge);
      float fade = 1.0 - smoothstep(60.0, 140.0, d0);
      float line = clamp(max(depthLine, normalLine) * strength * fade, 0.0, 1.0);
      // skip sky (depth at far plane)
      if (texture2D(tDepth, vUv).x > 0.99999) line = 0.0;
      gl_FragColor = vec4(mix(col.rgb, inkColor, line * 0.85), col.a);
    }
  `,
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    saturation: { value: 1.18 },
    vignette: { value: 0.35 },
    impact: { value: 0.0 },
    flash: { value: 0.0 },
    tint: { value: new THREE.Color(1, 1, 1) },
    time: { value: 0 },
    desaturate: { value: 0 },
  },
  vertexShader: InkShader.vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float saturation;
    uniform float vignette;
    uniform float impact;
    uniform float flash;
    uniform vec3 tint;
    uniform float time;
    uniform float desaturate;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      vec3 col = mix(vec3(l), c.rgb, saturation * (1.0 - desaturate));
      // split-tone: cool shadows, warm highlights
      col += mix(vec3(-0.02, 0.0, 0.035), vec3(0.03, 0.015, -0.02), smoothstep(0.2, 0.8, l));
      col *= tint;
      vec2 v = vUv - 0.5;
      col *= 1.0 - vignette * dot(v, v) * 2.2;
      // impact frame: high-contrast inverted manga look
      if (impact > 0.0) {
        float ink = step(0.42, l);
        vec3 manga = vec3(1.0 - ink);
        col = mix(col, manga, impact);
      }
      col = mix(col, vec3(1.0), flash);
      // subtle grain
      float g = fract(sin(dot(vUv * (time + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      col += (g - 0.5) * 0.025;
      gl_FragColor = vec4(col, c.a);
    }
  `,
};

export class Pipeline {
  renderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  renderPass: RenderPass;
  ink: ShaderPass;
  bloom: UnrealBloomPass;
  grade: ShaderPass;
  ndTarget: THREE.WebGLRenderTarget;
  normalMat = new THREE.MeshNormalMaterial();
  scene: THREE.Scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera = new THREE.PerspectiveCamera();
  quality: 'low' | 'medium' | 'high' = 'high';
  inkEnabled = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;

    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.ndTarget = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
    this.ndTarget.depthTexture = new THREE.DepthTexture(size.x, size.y);
    this.ndTarget.depthTexture.type = THREE.UnsignedIntType;

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.ink = new ShaderPass(InkShader);
    this.ink.uniforms.tNormal.value = this.ndTarget.texture;
    this.ink.uniforms.tDepth.value = this.ndTarget.depthTexture;
    this.composer.addPass(this.ink);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.28, 0.5, 0.94);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.resize();
  }

  setQuality(q: 'low' | 'medium' | 'high') {
    this.quality = q;
    this.renderer.setPixelRatio(q === 'high' ? Math.min(window.devicePixelRatio, 2) : q === 'medium' ? 1 : 0.75);
    this.renderer.shadowMap.enabled = q !== 'low';
    this.bloom.enabled = q !== 'low';
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.ndTarget.setSize(size.x, size.y);
    this.ink.uniforms.resolution.value.set(size.x, size.y);
    this.ink.uniforms.thickness.value = Math.max(1, this.renderer.getPixelRatio() * 0.9);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setView(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    camera.layers.enable(NO_INK_LAYER);
    this.resize();
  }

  render(time: number) {
    const { renderer, scene, camera } = this;
    this.grade.uniforms.time.value = time % 100;
    if (this.inkEnabled) {
      // normal/depth pass excluding the no-ink layer
      const prevMask = camera.layers.mask;
      camera.layers.set(0);
      const prevOverride = scene.overrideMaterial;
      const prevBg = scene.background;
      const prevFog = scene.fog;
      scene.overrideMaterial = this.normalMat;
      scene.background = null;
      scene.fog = null;
      const prevShadow = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(this.ndTarget);
      renderer.setClearColor(0x8080ff, 1);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = prevShadow;
      scene.overrideMaterial = prevOverride;
      scene.background = prevBg;
      scene.fog = prevFog;
      camera.layers.mask = prevMask;
      this.ink.uniforms.cameraNear.value = camera.near;
      this.ink.uniforms.cameraFar.value = camera.far;
      this.ink.enabled = true;
    } else this.ink.enabled = false;
    this.composer.render();
  }
}
