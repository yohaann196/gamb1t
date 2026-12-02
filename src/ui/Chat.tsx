import { useUI } from './store';
import { Portrait } from './Portrait';
import { ALIEN, PASSANT } from '../adventure/story';

const COLORS = ['#ff7a7a', '#7ad7ff', '#ffd166', '#9dff8a', '#ff9ecd', '#c9a7ff', '#ffb37a'];
const colorOf = (u: string) => {
  let h = 0;
  for (const c of u) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
};

/** Gotham's stream chat: pops up in the corner when something funny happens. */
export function ChatPanel() {
  const chat = useUI((s) => s.chat);
  const cutscene = useUI((s) => !!s.cutscene);
  if (!chat.length || cutscene) return null;
  return (
    <div className="stream-chat">
      <div className="sc-head">● LIVE · STREAM CHAT</div>
      {chat.map((m) => {
        const dono = m.text.startsWith('★');
        const i = m.text.indexOf(': ');
        const user = i > 0 ? m.text.slice(0, i) : '';
        const msg = i > 0 ? m.text.slice(i + 2) : m.text;
        return (
          <div key={m.id} className={`sc-line ${dono ? 'dono' : ''}`}>
            {user && <b style={{ color: dono ? '#ffd166' : colorOf(user) }}>{user}: </b>}
            <span>{msg}</span>
          </div>
        );
      })}
    </div>
  );
}

/** A companion speech bubble (Witty Alien / Passant). */
export function QuipBubble() {
  const q = useUI((s) => s.quip);
  const cutscene = useUI((s) => !!s.cutscene);
  if (!q || cutscene) return null;
  const who = q.who === 'alien' ? ALIEN : PASSANT;
  return (
    <div className="quip" key={q.id} style={{ borderColor: who.color }}>
      <div className="quip-face" style={{ borderColor: who.color }}>
        <Portrait spec={who.spec} expr="smirk" size={54} />
      </div>
      <div>
        <div className="quip-name" style={{ color: who.color }}>{who.name}</div>
        <div className="quip-text">{q.text}</div>
      </div>
    </div>
  );
}
