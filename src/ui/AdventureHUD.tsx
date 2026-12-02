import { TRAINING } from '../adventure/training';
import { RELIC_BY_ID } from '../data/relics';
import { TECH_BY_ID } from '../adventure/state';
import { trackedTarget } from '../adventure/quests';
import { useEffect, useRef, useState } from 'react';
import { useUI } from './store';
import { getDungeon, getWorldStage, skipTraining, useElixir } from '../app/flow';
import { getWorld, REGION_BY_ID } from '../adventure/world';
import { LEGEND_BY_ID } from '../data/legends';
import { HERO } from '../adventure/state';
import { Portrait } from './Portrait';

/** Live HUD for exploration: bars, compass, prompts, title cards, speed lines. */
export function AdventureHUD({ dungeon = false }: { dungeon?: boolean }) {
  const adv = useUI((s) => s.adv)!;
  useUI((s) => s.rev);
  const prompt = useUI((s) => s.prompt);
  const card = useUI((s) => s.titleCard);
  const regionName = useUI((s) => s.regionName);
  const modal = useUI((s) => s.modal);
  const inCutscene = useUI((s) => !!s.cutscene);
  const [stamina, setStamina] = useState(100);
  const [locked, setLocked] = useState(false);
  const compassRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const w = getWorldStage();
      const d = getDungeon();
      setLocked(!!document.pointerLockElement);
      if (w && !dungeon) {
        setStamina(Math.round(w.stamina));
        drawCompass(compassRef.current, w.yaw, w.pos.x, w.pos.z);
        drawSpeedLines(linesRef.current, w.sprinting ? Math.min(1, (w.speed - 8) / 5) : 0);
      } else if (d) drawSpeedLines(linesRef.current, 0);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const onKey = (e: KeyboardEvent) => {
      if (useUI.getState().modal || useUI.getState().cutscene) return;
      const k = e.key.toLowerCase();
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
      window.removeEventListener('keydown', onKey);
    };
  }, [dungeon]);

  const hp = adv.hero.hp / adv.hero.maxHp;
  return (
    <>
      <canvas ref={linesRef} className="speedlines" />
      {/* vitals, bottom-left like an action game */}
      <div className="vitals">
        <div className="vital-portrait">
          <Portrait spec={HERO.portrait} expr={hp < 0.35 ? 'grit' : 'smirk'} size={64} />
        </div>
        <div style={{ flex: 1 }}>
          <div className="vital-name">
            {HERO.short} <span className="muted">· {adv.rating}</span>
          </div>
          <Bar value={hp} color={hp < 0.3 ? '#ff2d55' : '#ff5d73'} label={`${adv.hero.hp}/${adv.hero.maxHp}`} height={12} />
          <Bar value={adv.hero.ki / 100} color="#7df9ff" label={`Energy ${Math.round(adv.hero.ki)}`} height={8} glow />
          {!dungeon && stamina < 99 && <Bar value={stamina / 100} color="#ffd166" height={5} />}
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
      <div className="quickbar">
        <div className="qslot" title="Elixir (R)">
          <span style={{ fontSize: 20 }}>⚗</span>
          <b>{adv.elixirs}</b>
          <span className="hint-key">R</span>
        </div>
        <div className="qslot" title="Gold">
          <span style={{ fontSize: 18, color: '#ffd166' }}>●</span>
          <b>{adv.gold}</b>
        </div>
        <div className="qslot" title="Crown shards">
          <span style={{ fontSize: 18, color: '#ffd166' }}>♛</span>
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
          {!dungeon && <span className="hint-key big">E</span>} {prompt}
        </div>
      )}
      {!locked && !modal && !useUI.getState().cutscene && (
        <div className="lockhint">Click to look around · Tab: quests · M: map · Esc: menu</div>
      )}
      {card && <TitleCardView />}
      {dungeon && (
        <div className="controls-hint">
          <span className="hint-key">WASD</span> move <span className="hint-key">Space</span> knight leap <span className="hint-key">E</span> interact
        </div>
      )}
    </>
  );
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

function drawCompass(el: HTMLDivElement | null, yaw: number, x: number, z: number) {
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
