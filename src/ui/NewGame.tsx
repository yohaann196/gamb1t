import { useState } from 'react';
import { LEGENDS } from '../data/legends';
import { DIFFICULTIES } from '../core/game';
import { Portrait } from './Portrait';
import { useUI } from './store';
import { startNewGame } from '../app/flow';
import { sfx } from '../audio/audio';

export function NewGame() {
  const set = useUI((s) => s.set);
  const [legend, setLegend] = useState(LEGENDS[0].id);
  const [diff, setDiff] = useState<string>('knight');
  const [rating, setRating] = useState<number>(1000);
  const [size, setSize] = useState<'small' | 'standard' | 'large'>('standard');
  const [rivals, setRivals] = useState(5);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const L = LEGENDS.find((l) => l.id === legend)!;

  const pickDiff = (id: string) => {
    setDiff(id);
    setRating(DIFFICULTIES.find((d) => d.id === id)!.rating);
    sfx('click');
  };

  return (
    <div className="interactive" style={{ position: 'fixed', inset: 0, overflow: 'auto', background: 'linear-gradient(180deg, rgba(13,10,20,0.75), rgba(13,10,20,0.92))', padding: '28px 3vw' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
        <button className="btn" onClick={() => set({ screen: 'title' })}>
          ← Back
        </button>
        <h1 style={{ margin: 0, fontSize: 34 }}>Choose Your Legend</h1>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(320px, 1fr)', gap: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(124px, 1fr))', gap: 10, alignContent: 'start' }}>
          {LEGENDS.map((l) => (
            <button
              key={l.id}
              onClick={() => {
                setLegend(l.id);
                sfx('click');
              }}
              style={{ background: legend === l.id ? `linear-gradient(180deg, ${l.color}, #1b1224)` : 'rgba(255,255,255,0.04)', border: `2px solid ${legend === l.id ? '#ffd166' : 'rgba(255,255,255,0.12)'}`, borderRadius: 10, padding: 6, color: '#fff', transform: legend === l.id ? 'translateY(-3px)' : undefined, transition: 'all .15s' }}
            >
              <Portrait spec={l.portrait} expr={legend === l.id ? 'smirk' : 'neutral'} size={110} style={{ margin: '0 auto' }} />
              <div className="title-font" style={{ fontSize: 12, fontWeight: 700, marginTop: 6 }}>
                {l.name}
              </div>
              <div style={{ fontSize: 10, opacity: 0.7 }}>{l.title}</div>
            </button>
          ))}
        </div>
        <div className="panel" style={{ padding: 20, alignSelf: 'start' }}>
          <div style={{ display: 'flex', gap: 16 }}>
            <Portrait spec={L.portrait} expr="smile" size={140} />
            <div>
              <h2 style={{ margin: 0, color: L.color, textShadow: '0 1px 0 #000' }}>{L.name}</h2>
              <div className="title-font muted">{L.title}</div>
              <div style={{ marginTop: 8, fontSize: 13 }}>
                <span className="tag">Realm: {L.realm}</span>
                <span className="tag">Style: {L.style}</span>
              </div>
              <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: 'rgba(255,209,102,0.08)', border: '1px solid var(--line)' }}>
                <div className="gold-text" style={{ fontWeight: 800, fontSize: 13 }}>★ {L.perk.name}</div>
                <div style={{ fontSize: 12.5, marginTop: 3 }}>{L.perk.desc}</div>
              </div>
            </div>
          </div>
          <p style={{ fontSize: 13.5, lineHeight: 1.5, color: '#e9e1d2' }}>{L.bio}</p>
          <p style={{ fontStyle: 'italic', color: '#ffd166', fontSize: 13 }}>"{L.lines.greet[0]}"</p>

          <h3 style={{ marginBottom: 6 }}>Difficulty & Starting Rating</h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {DIFFICULTIES.map((d) => (
              <button key={d.id} className={`btn small ${diff === d.id ? 'gold' : ''}`} onClick={() => pickDiff(d.id)}>
                {d.name}
              </button>
            ))}
          </div>
          <div className="muted" style={{ fontSize: 12, margin: '6px 0' }}>
            {DIFFICULTIES.find((d) => d.id === diff)?.desc}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input type="range" min={400} max={2800} step={50} value={rating} onChange={(e) => setRating(+e.target.value)} style={{ flex: 1, accentColor: '#ffd166' }} />
            <div className="title-font" style={{ fontSize: 22, width: 70, textAlign: 'right' }}>
              {rating}
            </div>
          </div>
          <div className="muted" style={{ fontSize: 11.5 }}>
            Your rating sets enemy engine strength and puzzle difficulty. It rises and falls as you play.
          </div>

          <h3 style={{ marginBottom: 6 }}>World</h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['small', 'standard', 'large'] as const).map((s) => (
              <button key={s} className={`btn small ${size === s ? 'gold' : ''}`} onClick={() => setSize(s)}>
                {s}
              </button>
            ))}
            <span style={{ marginLeft: 10, fontSize: 13 }}>Rivals</span>
            <input type="range" min={2} max={7} value={rivals} onChange={(e) => setRivals(+e.target.value)} style={{ width: 100, accentColor: '#ffd166' }} />
            <b>{rivals}</b>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 8, fontSize: 12 }}>
            <span className="muted">Seed</span>
            <input value={seed} onChange={(e) => setSeed(+e.target.value.replace(/\D/g, '') || 0)} style={{ width: 120, background: 'rgba(255,255,255,0.06)', color: '#fff', border: '1px solid var(--line)', borderRadius: 6, padding: '4px 8px' }} />
            <button className="btn small" onClick={() => setSeed(Math.floor(Math.random() * 1e9))}>
              🎲
            </button>
          </div>
          <button className="btn gold big" style={{ width: '100%', marginTop: 18 }} onClick={() => startNewGame({ legendId: legend, rating, difficulty: diff, seed, size, rivals })}>
            Begin the Campaign
          </button>
        </div>
      </div>
    </div>
  );
}
