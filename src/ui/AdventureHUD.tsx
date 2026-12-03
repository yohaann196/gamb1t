import { TRAINING } from '../adventure/training';
import { RELIC_BY_ID } from '../data/relics';
import { TECH_BY_ID } from '../adventure/state';
import { trackedTarget } from '../adventure/quests';
import { useEffect, useRef, useState } from 'react';
import { useUI } from './store';
import { runtime } from '../app/runtime';
import { getDungeon, getWorldStage, skipTraining, useElixir } from '../app/flow';
import { getWorld, REGION_BY_ID } from '../adventure/world';
import { LEGEND_BY_ID } from '../data/legends';
import { HERO } from '../adventure/state';
import { Portrait } from './Portrait';
import { TouchControls } from './TouchControls';

/** Live HUD for exploration: bars, compass, prompts, title cards, speed lines. */
export function AdventureHUD({ dungeon = false }: { dungeon?: boolean }) {
  const adv = useUI((s) => s.adv)!;
  useUI((s) => s.rev);
  const prompt = useUI((s) => s.prompt);
  const card = useUI((s) => s.titleCard);
  const regionName = useUI((s) => s.regionName);
  const modal = useUI((s) => s.modal);
  const inCutscene = useUI((s) => !!s.cutscene);
  const [locked, setLocked] = useState(false);
  const wheelRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const [photo, setPhoto] = useState(false);
  const [photoFilter, setPhotoFilter] = useState(0);
  const photoRef = useRef(false);
  photoRef.current = photo;
  useEffect(() => {
    const canvas = runtime.pipeline?.renderer.domElement ?? null;
    if (canvas) canvas.style.filter = photo ? PHOTO_FILTERS[photoFilter][1] : '';
    return () => {
      if (canvas) canvas.style.filter = '';
    };
  }, [photo, photoFilter]);
  const compassRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const w = getWorldStage();
      const d = getDungeon();
      const lk = !!document.pointerLockElement;
      setLocked((v) => (v === lk ? v : lk));
      if (w && !dungeon) {
        drawStaminaWheel(wheelRef.current, w);
        w.padAction ??= (a) => {
          const st = useUI.getState();
          if (st.modal || st.cutscene) return;
          if (a === 'gourd') useElixir();
          else if (a === 'map') st.openModal({ kind: 'menu', tab: 'map' });
          else st.openModal({ kind: 'menu', tab: 'quests' });
        };
        const gr = runtime.pipeline?.grade;
        if (gr) {
          gr.uniforms.tint.value.copy(w.gradeTint);
          gr.uniforms.saturation.value = w.gradeSat;
        }
        const rt = reticleRef.current;
        if (rt) {
          const ls = w.lockOnScreen();
          rt.style.display = ls && !ls.behind ? 'block' : 'none';
          if (ls) rt.style.transform = `translate(${ls.x * window.innerWidth - 22}px, ${ls.y * window.innerHeight - 22}px)`;
        }
        drawCompass(compassRef.current, w.yaw, w.pos.x, w.pos.z, w.sensePawn());
        const st = useUI.getState().settings;
        const rm = st.reduceMotion;
        w.reduceMotion = rm;
        w.lookSensitivity = st.sensitivity || 1;
        w.invertY = !!st.invertY;
        w.quality = st.quality;
        drawSpeedLines(linesRef.current, w.sprinting && !rm ? Math.min(1, (w.speed - 8) / 5) : 0);
      } else if (d) drawSpeedLines(linesRef.current, 0);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const onKey = (e: KeyboardEvent) => {
      if (useUI.getState().modal || useUI.getState().cutscene) return;
      const k = e.key.toLowerCase();
      if (k === 'p' && !dungeon) {
        const w = getWorldStage();
        if (w) {
          w.photo = !w.photo;
          w.frozen = w.photo;
          if (w.photo && document.pointerLockElement) document.exitPointerLock();
          setPhoto(w.photo);
          if (!w.photo) setPhotoFilter(0);
        }
        return;
      }
      if (photoRef.current && k >= '1' && k <= '5') {
        setPhotoFilter(+k - 1);
        return;
      }
      if (k === 'r') useElixir();
      if (k === 'm' && !dungeon) useUI.getState().openModal({ kind: 'menu', tab: 'map' });
      if ((k === 'tab' || k === 'j') && !dungeon) {
        e.preventDefault();
        useUI.getState().openModal({ kind: 'menu', tab: 'quests' });
      }
      if (k === 'escape' && !document.pointerLockElement) useUI.getState().openModal({ kind: 'menu', tab: dungeon ? 'settings' : 'quests' });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      const gr = runtime.pipeline?.grade;
      if (gr) {
        gr.uniforms.tint.value.setRGB(1, 1, 1);
        gr.uniforms.saturation.value = 1.18;
      }
      window.removeEventListener('keydown', onKey);
    };
  }, [dungeon]);

  const hp = adv.hero.hp / adv.hero.maxHp;
  if (photo)
    return (
      <div className="photo-panel">
        <b>PHOTO MODE</b>
        <span>Drag to orbit · Wheel to zoom · P to exit</span>
        <div className="pp-filters">
          {PHOTO_FILTERS.map(([name], i) => (
            <span key={name} className={i === photoFilter ? 'on' : ''}>
              <span className="hint-key">{i + 1}</span> {name}
            </span>
          ))}
        </div>
      </div>
    );
  return (
    <>
      <canvas ref={linesRef} className="speedlines" />
      {/* vitals, bottom-left: hearts like Zelda, a rage-style energy blade like God of War */}
      <div className="vitals">
        <div className="vital-portrait">
          <Portrait spec={HERO.portrait} expr={hp < 0.35 ? 'grit' : 'smirk'} size={58} />
        </div>
        <div style={{ flex: 1 }}>
          <div className="vital-name">
            {HERO.short} <span className="muted">· {adv.rating}</span>
          </div>
          <Hearts hp={adv.hero.hp} max={adv.hero.maxHp} />
          <div className={`rage ${adv.hero.ki >= 100 ? 'full' : ''}`} title="Energy: capture, check and sacrifice in battle to fill it">
            <div className="rage-fill" style={{ width: `${Math.max(0, Math.min(100, adv.hero.ki))}%` }} />
            <span className="rage-label">Energy {Math.round(adv.hero.ki)}</span>
          </div>
          <div className="vital-kit">
            {adv.equipped.map((id) => (
              <span key={id} className="vk-tech" title={`${TECH_BY_ID[id]?.name}: ${TECH_BY_ID[id]?.desc}`}>{TECH_BY_ID[id]?.kanji}</span>
            ))}
            {adv.relics.slice(0, 8).map((id) => {
              const r = RELIC_BY_ID[id];
              return r ? <span key={id} className="vk-relic" style={{ color: r.color, borderColor: r.color }} title={`${r.name}: ${r.effectText}`}>◆</span> : null;
            })}
            {adv.relics.length > 8 && <span className="vk-more">+{adv.relics.length - 8}</span>}
          </div>
        </div>
      </div>
      {!dungeon && <div ref={reticleRef} className="lock-reticle"><i /><i /><i /><i /></div>}
      {!dungeon && <div ref={wheelRef} className="stamina-wheel"><svg viewBox="0 0 44 44"><circle className="sw-bg" cx="22" cy="22" r="17" /><circle className="sw-fill" cx="22" cy="22" r="17" /></svg></div>}
      <div className="quickbar">
        <div className={`qslot gourd ${adv.elixirs === 0 ? 'empty' : ''}`} title="Healing gourd (R): drink to restore HP">
          <GourdIcon />
          <div className="pips">
            {Array.from({ length: Math.max(3, adv.elixirs) }, (_, i) => (
              <i key={i} className={i < adv.elixirs ? 'on' : ''} />
            ))}
          </div>
          <span className="hint-key">R</span>
        </div>
        <div className="qslot" title="Gold">
          <span className="qs-icon gold">●</span>
          <b>{adv.gold}</b>
        </div>
        <div className="qslot" title="Lost Pawns returned (every 8 grow a heart)">
          <span className="qs-icon gold">♙</span>
          <b>{adv.lostPawns?.length ?? 0}/40</b>
        </div>
        <div className="qslot" title="Crown shards">
          <span className="qs-icon gold">♛</span>
          <b>{adv.shards.length}/6</b>
        </div>
      </div>
      {!dungeon && <div ref={compassRef} className="compass" />}
      {!dungeon && <div id="quest-tracker" className="quest-tracker" style={{ display: 'none' }} />}
      {!dungeon && (adv.training ?? -1) >= 0 && TRAINING[adv.training!] && (
        <div className="training-panel">
          <div className="tp-head">
            <span className="tp-ep">e.p.</span> TRAINING · LESSON {adv.training! + 1}/{TRAINING.length}
          </div>
          <div className="tp-title">{TRAINING[adv.training!].title}</div>
          <div className="tp-goal">{TRAINING[adv.training!].goal}</div>
          <div className="tp-pips">
            {TRAINING.map((_, i) => (
              <span key={i} className={i < adv.training! ? 'done' : i === adv.training ? 'now' : ''} />
            ))}
          </div>
          <button className="tp-skip interactive" onClick={() => skipTraining()}>Skip training</button>
        </div>
      )}
      {!dungeon && regionName && <div className="region-name">{regionName}</div>}
      {prompt && !modal && !inCutscene && (
        <div className="prompt">
          {!dungeon && (
            <span className="hint-key big">
              <span style={{ transform: 'rotate(-45deg)' }}>E</span>
            </span>
          )}{' '}
          {prompt}
        </div>
      )}
      {!locked && !modal && !useUI.getState().cutscene && (
        <div className="lockhint">Click to look around · Shift: sprint · Space in mid-air: glide · F: lock on · C: camera · P: photo · Tab: quests · M: map</div>
      )}
      {card && <TitleCardView />}
      <PickupFeed />
      {!dungeon && <TouchControls />}
      {dungeon && (
        <div className="controls-hint">
          <span className="hint-key">WASD</span> move <span className="hint-key">Space</span> knight leap <span className="hint-key">E</span> interact
        </div>
      )}
    </>
  );
}

const PHOTO_FILTERS: [string, string][] = [
  ['Natural', ''],
  ['Noir', 'grayscale(1) contrast(1.25) brightness(0.95)'],
  ['Warm', 'sepia(0.45) saturate(1.2) contrast(1.05)'],
  ['Vivid', 'saturate(1.6) contrast(1.12)'],
  ['Manga', 'grayscale(1) contrast(2.2) brightness(1.1)'],
];

function PickupFeed() {
  const feed = useUI((s) => s.feed);
  const pawns = useUI((s) => s.adv?.lostPawns?.length ?? 0);
  return (
    <div className="pickup-feed">
      {feed.map((f) => (
        <div key={f.id} className="pf-item" style={{ borderColor: f.color }}>
          <span className="pf-icon" style={{ color: f.color }}>{f.icon}</span>
          <span>{f.text}</span>
        </div>
      ))}
      {feed.some((f) => f.icon === '♙') && <div className="pf-sub">{8 - (pawns % 8 || 8) === 0 ? 'A heart grows stronger!' : `${8 - (pawns % 8)} more for a new heart`}</div>}
    </div>
  );
}

function Hearts({ hp, max }: { hp: number; max: number }) {
  const per = 20;
  const n = Math.ceil(max / per);
  return (
    <div className="hearts" title={`${hp}/${max} HP`}>
      {Array.from({ length: n }, (_, i) => {
        const f = Math.max(0, Math.min(1, (hp - i * per) / per));
        const q = Math.ceil(f * 4) / 4;
        return (
          <svg key={i} className={`heart ${q === 0 ? 'empty' : ''} ${hp / max < 0.3 && q > 0 ? 'beat' : ''}`} viewBox="0 0 24 22">
            <defs>
              <clipPath id={`hc${i}`}>
                <rect x="0" y="0" width={24 * q} height="22" />
              </clipPath>
            </defs>
            <path className="h-bg" d="M12 21 C 5 15 1 11 1 6.5 C 1 3.4 3.5 1 6.6 1 C 8.8 1 10.8 2.3 12 4.2 C 13.2 2.3 15.2 1 17.4 1 C 20.5 1 23 3.4 23 6.5 C 23 11 19 15 12 21 Z" />
            <path className="h-fg" clipPath={`url(#hc${i})`} d="M12 21 C 5 15 1 11 1 6.5 C 1 3.4 3.5 1 6.6 1 C 8.8 1 10.8 2.3 12 4.2 C 13.2 2.3 15.2 1 17.4 1 C 20.5 1 23 3.4 23 6.5 C 23 11 19 15 12 21 Z" />
            <path className="h-shine" d="M5 5.5 C 5.5 4 7 3.4 8.3 3.8" />
          </svg>
        );
      })}
      <span className="hearts-num">{hp}/{max}</span>
    </div>
  );
}

function GourdIcon() {
  return (
    <svg className="gourd-ic" viewBox="0 0 24 32">
      <path d="M10 2 h4 v3 h-4 z" fill="#8b5a2b" />
      <path d="M12 5 C 8 5 7.5 8 8.5 10 C 9 11 9.6 11.6 9 12.6 C 4 15 3 20 4.5 24 C 6 28 9 30 12 30 C 15 30 18 28 19.5 24 C 21 20 20 15 15 12.6 C 14.4 11.6 15 11 15.5 10 C 16.5 8 16 5 12 5 Z" fill="#e0a64b" stroke="#6b3d14" strokeWidth="1.2" />
      <path d="M6 20 C 9 22 15 22 18 20" stroke="#ff5d73" strokeWidth="1.6" fill="none" />
      <path d="M7.5 16.5 C 8 15 9 14.4 10 14.2" stroke="#fff3cf" strokeWidth="1.2" fill="none" opacity="0.8" />
    </svg>
  );
}

/** Zelda-style stamina wheel beside Levy: shows only while it is not full. */
function drawStaminaWheel(el: HTMLDivElement | null, w: NonNullable<ReturnType<typeof getWorldStage>>) {
  if (!el) return;
  const st = w.stamina;
  const show = st < 99.5;
  el.style.opacity = show ? '1' : '0';
  if (!show) return;
  const p = w.project(w.pos.x, w.pos.y + 1.6, w.pos.z);
  el.style.transform = `translate(${p.x * window.innerWidth + 40}px, ${p.y * window.innerHeight - 44}px)`;
  const C = 2 * Math.PI * 17;
  const fill = el.querySelector('.sw-fill') as SVGCircleElement | null;
  if (fill) {
    fill.style.strokeDasharray = `${C}`;
    fill.style.strokeDashoffset = `${C * (1 - st / 100)}`;
  }
  el.classList.toggle('low', st < 25);
}

function Bar({ value, color, label, height, glow }: { value: number; color: string; label?: string; height: number; glow?: boolean }) {
  return (
    <div className="bar" style={{ height }}>
      <div className="bar-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color, boxShadow: glow ? `0 0 10px ${color}` : undefined }} />
      {label && <span className="bar-label">{label}</span>}
    </div>
  );
}

function TitleCardView() {
  const card = useUI((s) => s.titleCard)!;
  const cut = useUI((s) => !!s.cutscene);
  const modal = useUI((s) => !!s.modal);
  useEffect(() => {
    if (cut || modal) return;
    const t = setTimeout(() => useUI.getState().set({ titleCard: null }), 5200);
    return () => clearTimeout(t);
  }, [cut, modal, card]);
  if (cut || modal) return null;
  return (
    <div className="titlecard" key={card.name}>
      <div className="tc-kanji" style={{ color: card.color }}>
        {card.kanji}
      </div>
      <div className="tc-text">
        <div className="tc-chapter">{card.chapter}</div>
        <div className="tc-name">{card.name}</div>
        <div className="tc-blurb">{card.blurb}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- compass

function drawCompass(el: HTMLDivElement | null, yaw: number, x: number, z: number, pawn: { x: number; z: number; d: number } | null = null) {
  if (!el) return;
  const s = useUI.getState().adv;
  if (!s) return;
  let c = el.querySelector('canvas') as HTMLCanvasElement | null;
  if (!c) {
    c = document.createElement('canvas');
    el.appendChild(c);
  }
  const W = el.clientWidth;
  const H = el.clientHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (c.width !== W * dpr) {
    c.width = W * dpr;
    c.height = H * dpr;
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // camera heading: camera looks toward -(sin yaw, cos yaw)
  const heading = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
  const fov = Math.PI * 0.9;
  const toX = (ang: number) => {
    let d = ang - heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return W / 2 + (d / (fov / 2)) * (W / 2);
  };
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(10, H - 6);
  ctx.lineTo(W - 10, H - 6);
  ctx.stroke();
  const dirs: [string, number][] = [['N', -Math.PI / 2], ['E', 0], ['S', Math.PI / 2], ['W', Math.PI]];
  ctx.font = '700 12px Cinzel, serif';
  ctx.textAlign = 'center';
  for (const [l, a] of dirs) {
    const px = toX(a);
    if (px < 0 || px > W) continue;
    ctx.fillStyle = l === 'N' ? '#ff5d73' : '#f4ead5';
    ctx.fillText(l, px, 14);
  }
  // markers: bosses (unbeaten), active shrines, trials, citadel
  for (const e of getWorld().entities) {
    let color = '';
    let glyph = '';
    if (e.kind === 'boss' && !s.bosses[e.data]) {
      color = LEGEND_BY_ID[e.data].color;
      glyph = '♛';
    } else if (e.kind === 'dungeon' && !s.cleared.includes(e.id) && s.visited.includes(e.region)) {
      color = '#c77dff';
      glyph = '◈';
    } else if (e.kind === 'shrine' && (s.shrines.includes(e.id) || Math.hypot(e.x - x, e.z - z) < 140)) {
      color = s.shrines.includes(e.id) ? '#ffd166' : '#9ab0ff';
      glyph = '⛩';
    } else continue;
    const ang = Math.atan2(e.z - z, e.x - x);
    const px = toX(ang);
    if (px < 8 || px > W - 8) continue;
    const dist = Math.hypot(e.x - x, e.z - z);
    ctx.globalAlpha = Math.max(0.35, 1 - dist / 700);
    ctx.font = '16px "Noto Serif JP", serif';
    ctx.fillStyle = color;
    ctx.fillText(glyph, px, 34);
    ctx.globalAlpha = 1;
  }
  // a hidden Lost Pawn nearby: a shimmering pawn that brightens as you close in
  if (pawn) {
    const px = toX(Math.atan2(pawn.z - z, pawn.x - x));
    if (px > 8 && px < W - 8) {
      const k = 1 - pawn.d / 55;
      ctx.globalAlpha = 0.35 + 0.6 * k * (0.6 + 0.4 * Math.sin(performance.now() / 160));
      ctx.font = '16px serif';
      ctx.fillStyle = '#ffe3a3';
      ctx.shadowColor = '#ffd27a';
      ctx.shadowBlur = 10;
      ctx.fillText('♙', px, 34);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }
  // the tracked quest: a bright diamond, plus the tracker text
  const t = trackedTarget(s);
  const tracker = document.getElementById('quest-tracker');
  if (t) {
    const ang = Math.atan2(t.z - z, t.x - x);
    let px = toX(ang);
    const off = px < 8 || px > W - 8;
    px = Math.max(10, Math.min(W - 10, px));
    ctx.save();
    ctx.translate(px, 34);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = t.color;
    ctx.shadowColor = t.color;
    ctx.shadowBlur = 10;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
    if (off) {
      ctx.fillStyle = t.color;
      ctx.font = '700 12px Inter, sans-serif';
      ctx.fillText(px < W / 2 ? '◀' : '▶', px < W / 2 ? px + 16 : px - 16, 38);
    }
    if (tracker) {
      tracker.style.display = 'block';
      tracker.style.borderColor = t.color;
      const txt = `◆ ${t.title === t.label ? t.title : `${t.title}: ${t.label}`} · ${Math.round(Math.hypot(t.x - x, t.z - z))}m`;
      if (tracker.textContent !== txt) tracker.textContent = txt;
    }
  } else if (tracker) tracker.style.display = 'none';
  void REGION_BY_ID;
}

// ---------------------------------------------------------------- speed lines

function drawSpeedLines(c: HTMLCanvasElement | null, k: number) {
  if (!c) return;
  const W = window.innerWidth;
  const H = window.innerHeight;
  if (c.width !== W) {
    c.width = W;
    c.height = H;
  }
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  if (k <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = 0.5 * k;
  ctx.fillStyle = '#ffffff';
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.hypot(W, H) / 2;
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2;
    const inner = R * (0.55 + Math.random() * 0.2);
    const w = 0.004 + Math.random() * 0.006;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R);
    ctx.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R);
    ctx.fill();
  }
  ctx.restore();
}
