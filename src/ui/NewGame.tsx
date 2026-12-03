import { useState } from 'react';
import { DIFFICULTIES, HERO } from '../adventure/state';
import { Portrait } from './Portrait';
import { useUI } from './store';
import { startNewGame } from '../app/flow';
import { sfx } from '../audio/audio';
import { REGIONS } from '../adventure/world';
import { LEGEND_BY_ID } from '../data/legends';
import { loadProfile } from '../data/profile';

export function NewGame() {
  const set = useUI((s) => s.set);
  const [diff, setDiff] = useState<string>('knight');
  const profile = loadProfile();
  const placed = profile.record.w + profile.record.l + profile.record.d > 0;
  // start where your career is; a brand-new profile is placed at whatever you pick here
  const [rating, setRating] = useState<number>(() => Math.min(2800, Math.max(400, Math.round(profile.rating / 50) * 50)));
  const [skip, setSkip] = useState(false);
  const pickDiff = (id: string) => {
    setDiff(id);
    setRating(DIFFICULTIES.find((d) => d.id === id)!.rating);
    sfx('click');
  };
  const bosses = REGIONS.filter((r) => r.boss).map((r) => LEGEND_BY_ID[r.boss!]);
  return (
    <div className="interactive newgame">
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18 }}>
        <button className="btn" onClick={() => set({ screen: 'title' })}>← Back</button>
        <h1 style={{ margin: 0, fontSize: 34 }}>A New Challenger</h1>
      </div>
      <div className="ng-grid">
        <div className="hero-card">
          <div className="hero-art">
            <Portrait spec={HERO.portrait} expr="smirk" size={230} />
            <div className="hero-kanji">下克上</div>
          </div>
          <div>
            <div className="title-font" style={{ letterSpacing: '0.25em', color: HERO.color, fontSize: 13 }}>THE CHALLENGER</div>
            <h2 style={{ margin: '4px 0', fontSize: 30 }}>{HERO.name}</h2>
            <div className="title-font muted">{HERO.title}</div>
            <p style={{ lineHeight: 1.6, fontSize: 14.5 }}>
              A lone wanderer with a rook-hilted blade and a voice that has narrated ten thousand blunders. Seven crowned legends rule the Realm of Sixty-Four from seven thrones. You intend to take every single one of them down.
            </p>
            <p style={{ fontStyle: 'italic', color: '#ffd166' }}>"{HERO.lines.greet[0]}"</p>
          </div>
        </div>
        <div className="panel" style={{ padding: 20 }}>
          <h3 style={{ marginTop: 0 }}>The Seven Thrones</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            {bosses.map((l) => (
              <div key={l.id} title={`${l.name}, ${l.title}`} style={{ textAlign: 'center', width: 70 }}>
                <Portrait spec={l.portrait} expr="smirk" size={62} style={{ margin: '0 auto', borderColor: l.color }} />
                <div style={{ fontSize: 9.5, marginTop: 3, lineHeight: 1.2 }}>{l.name.split(' ').slice(-1)[0]}</div>
              </div>
            ))}
          </div>
          <h3>Difficulty & Starting Rating</h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {DIFFICULTIES.map((d) => (
              <button key={d.id} className={`btn small ${diff === d.id ? 'gold' : ''}`} onClick={() => pickDiff(d.id)}>{d.name}</button>
            ))}
          </div>
          <div className="muted" style={{ fontSize: 12, margin: '6px 0' }}>{DIFFICULTIES.find((d) => d.id === diff)?.desc}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input type="range" min={400} max={2800} step={50} value={rating} onChange={(e) => setRating(+e.target.value)} style={{ flex: 1, accentColor: '#ffd166' }} />
            <div className="title-font" style={{ fontSize: 24, width: 70, textAlign: 'right' }}>{rating}</div>
          </div>
          <div className="muted" style={{ fontSize: 11.5 }}>
            This sets how strong the legends, warriors and puzzles are on this journey.{' '}
            {placed
              ? <>Your career rating is <b>{profile.rating}</b>; every rated game moves it, on any journey.</>
              : <>You have not played a rated game yet, so your career rating will start at <b>{rating}</b>.</>}
          </div>
          <label className="ng-skip">
            <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Skip the training ground (for returning players)
          </label>
          <button className="btn gold big" style={{ width: '100%', marginTop: 12 }} onClick={() => startNewGame({ rating, difficulty: diff, skipTraining: skip })}>
            Begin the Journey
          </button>
        </div>
      </div>
    </div>
  );
}
