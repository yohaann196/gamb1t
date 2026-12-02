import type { PortraitSpec } from '../../data/legends';

export type Expression = 'neutral' | 'smile' | 'smirk' | 'angry' | 'shout' | 'shock' | 'sad' | 'determined' | 'smug' | 'grit';

const INK = '#1b1224';

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amt < 0) {
    r = Math.round(r * (1 + amt));
    g = Math.round(g * (1 + amt));
    b = Math.round(b * (1 + amt));
  } else {
    r = Math.round(r + (255 - r) * amt);
    g = Math.round(g + (255 - g) * amt);
    b = Math.round(b + (255 - b) * amt);
  }
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

let uid = 0;

/**
 * Procedural anime bust portrait as an SVG string (viewBox 0 0 200 240).
 * Layered: back hair → outfit → neck → face → features → front hair → accessories.
 */
export interface PortraitOpts {
  bg?: string;
  flip?: boolean;
  /** animation frames: closed eyes (blink) and open mouth (talking) */
  blink?: boolean;
  talk?: boolean;
  /** glowing eyes (silhouettes, power-ups) */
  glow?: string;
}

export function portraitSVG(spec: PortraitSpec, expr: Expression = 'neutral', opts: PortraitOpts = {}): string {
  if (spec.kind === 'spirit') return spiritSVG(spec, expr, opts);
  if (spec.kind === 'alien') return alienSVG(spec, expr, opts);
  const id = `p${uid++}`;
  const skinShadow = shade(spec.skin, -0.16);
  const hairShadow = shade(spec.hair, -0.35);
  const hairLight = shade(spec.hair, 0.35);
  const fem = !!spec.fem;
  const parts: string[] = [];

  parts.push(`<defs>
    <linearGradient id="${id}iris" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${shade(spec.eyes, -0.45)}"/>
      <stop offset="0.55" stop-color="${spec.eyes}"/>
      <stop offset="1" stop-color="${shade(spec.eyes, 0.45)}"/>
    </linearGradient>
    <linearGradient id="${id}outfit" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${shade(spec.outfit, 0.12)}"/>
      <stop offset="1" stop-color="${shade(spec.outfit, -0.3)}"/>
    </linearGradient>
  </defs>`);

  if (opts.bg) parts.push(`<rect width="200" height="240" fill="${opts.bg}"/>`);

  // ---------------- back hair
  parts.push(backHair(spec, hairShadow));

  // ---------------- outfit / shoulders
  parts.push(outfit(spec, id));

  // ---------------- neck
  parts.push(`<path d="M86 146 L86 186 Q100 194 114 186 L114 146 Z" fill="${spec.skin}" stroke="${INK}" stroke-width="2.2"/>`);
  parts.push(`<path d="M86 160 Q100 176 114 160 L114 150 L86 150 Z" fill="${skinShadow}"/>`);

  // ---------------- ears
  parts.push(`<path d="M53 108 C43 104 42 126 54 130" fill="${spec.skin}" stroke="${INK}" stroke-width="2.2"/>`);
  parts.push(`<path d="M147 108 C157 104 158 126 146 130" fill="${spec.skin}" stroke="${INK}" stroke-width="2.2"/>`);

  // ---------------- face
  const face = fem
    ? 'M52 96 C52 52 148 52 148 96 L147 118 C145 140 126 160 100 166 C74 160 55 140 53 118 Z'
    : spec.age === 'elder'
      ? 'M52 94 C52 50 148 50 148 94 L147 122 C145 144 128 160 100 166 C72 160 55 144 53 122 Z'
      : 'M53 94 C53 50 147 50 147 94 L145 122 C141 144 122 162 100 172 C78 162 59 144 55 122 Z';
  parts.push(`<path d="${face}" fill="${spec.skin}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`);
  // cheek shadow (cel)
  parts.push(`<path d="M136 120 C134 140 120 156 100 162 C118 150 130 138 136 120 Z" fill="${skinShadow}" opacity="0.7"/>`);

  // ---------------- features
  if (opts.blink) parts.push(closedEyes(spec));
  else parts.push(eyes(spec, expr, id));
  if (opts.glow) {
    // luminous irises: a blurred halo, a bright coloured iris, a white-hot core and a streak
    const g = opts.glow;
    parts.push(
      `<defs><filter id="${id}gl" x="-1" y="-2" width="3" height="5"><feGaussianBlur stdDeviation="4"/></filter></defs>` +
        `<g filter="url(#${id}gl)" opacity="0.9"><ellipse cx="78" cy="111" rx="16" ry="8" fill="${g}"/><ellipse cx="122" cy="111" rx="16" ry="8" fill="${g}"/></g>` +
        `<g><circle cx="80" cy="112" r="6.5" fill="${g}"/><circle cx="120" cy="112" r="6.5" fill="${g}"/>` +
        `<circle cx="80" cy="112" r="3.2" fill="#ffffff"/><circle cx="120" cy="112" r="3.2" fill="#ffffff"/>` +
        `</g>`,
    );
  }
  parts.push(brows(spec, expr));
  parts.push(`<path d="M101 124 L98 134 L103 134" fill="none" stroke="${shade(spec.skin, -0.4)}" stroke-width="1.8" stroke-linecap="round"/>`);
  parts.push(opts.talk && !['shout', 'shock', 'smile'].includes(expr) ? talkMouth(expr) : mouth(spec, expr));
  if (spec.age === 'elder') {
    parts.push(`<path d="M62 128 Q66 134 64 140 M138 128 Q134 134 136 140 M80 98 Q86 96 90 98 M110 98 Q114 96 120 98" fill="none" stroke="${shade(spec.skin, -0.35)}" stroke-width="1.2"/>`);
  }
  if (expr === 'smile' || expr === 'smug' || fem) {
    parts.push(`<ellipse cx="68" cy="128" rx="8" ry="3.5" fill="#ff7b9c" opacity="${fem ? 0.35 : 0.2}"/><ellipse cx="132" cy="128" rx="8" ry="3.5" fill="#ff7b9c" opacity="${fem ? 0.35 : 0.2}"/>`);
  }
  parts.push(facialHair(spec));

  // ---------------- front hair
  parts.push(frontHair(spec, hairShadow, hairLight));

  // ---------------- accessories
  parts.push(accessory(spec));

  // ---------------- expression marks
  if (expr === 'angry' || expr === 'shout') {
    parts.push(`<g transform="translate(140 62)" stroke="#d62828" stroke-width="3" fill="none" stroke-linecap="round"><path d="M-6 -2 Q0 -6 0 -12 M6 2 Q0 6 0 12 M-2 6 Q-6 0 -12 0 M2 -6 Q6 0 12 0"/></g>`);
  }
  if (expr === 'shock' || expr === 'sad') {
    parts.push(`<path d="M150 80 C146 90 146 96 150 98 C154 96 154 90 150 80 Z" fill="#9ad1ff" stroke="${INK}" stroke-width="1.5"/>`);
  }

  const flip = opts.flip ? ' transform="translate(200 0) scale(-1 1)"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="480" viewBox="0 0 200 240"><g${flip}>${parts.join('')}</g></svg>`;
}

function outfit(spec: PortraitSpec, id: string) {
  const trim = spec.trim;
  const s: string[] = [];
  s.push(`<path d="M14 240 C18 206 50 188 82 180 L118 180 C150 188 182 206 186 240 Z" fill="url(#${id}outfit)" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`);
  // pauldrons for royalty / warriors
  s.push(`<path d="M22 222 C24 200 44 188 66 186 C62 198 56 212 50 232 Z" fill="${shade(spec.outfit, 0.25)}" stroke="${INK}" stroke-width="2"/>`);
  s.push(`<path d="M178 222 C176 200 156 188 134 186 C138 198 144 212 150 232 Z" fill="${shade(spec.outfit, 0.25)}" stroke="${INK}" stroke-width="2"/>`);
  // collar
  s.push(`<path d="M76 178 L100 214 L124 178 L116 176 L100 198 L84 176 Z" fill="${trim}" stroke="${INK}" stroke-width="2"/>`);
  // trim lines
  s.push(`<path d="M100 214 L100 240" stroke="${trim}" stroke-width="5"/>`);
  s.push(`<circle cx="100" cy="222" r="5" fill="${trim}" stroke="${INK}" stroke-width="1.6"/>`);
  return s.join('');
}

function backHair(spec: PortraitSpec, dark: string) {
  const c = spec.hair;
  switch (spec.hairStyle) {
    case 'long':
      return `<path d="M42 92 C34 26 166 26 158 92 L170 228 C150 236 130 226 122 214 L78 214 C70 226 50 236 30 228 Z" fill="${dark}" stroke="${INK}" stroke-width="2.6"/>`;
    case 'bob':
      return `<path d="M40 96 C34 30 166 30 160 96 L164 166 C150 172 140 168 134 160 L66 160 C60 168 50 172 36 166 Z" fill="${dark}" stroke="${INK}" stroke-width="2.6"/>`;
    case 'ponytail':
      return `<path d="M140 60 C176 60 186 110 172 160 C168 176 158 186 150 190 C160 160 162 110 136 84 Z" fill="${c}" stroke="${INK}" stroke-width="2.4"/>`;
    case 'wild':
      return `<path d="M40 110 L28 92 L42 88 L30 64 L50 66 L50 44 L66 54 L76 30 L90 46 L104 24 L114 44 L132 30 L136 52 L156 46 L152 68 L172 66 L160 90 L174 96 L158 110 Z" fill="${dark}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
    case 'curly':
      return `<path d="M44 110 C30 100 34 80 44 76 C34 60 50 44 62 48 C64 32 84 28 92 36 C100 24 120 26 124 38 C138 32 156 44 150 58 C166 64 168 84 156 92 C168 102 162 116 152 112 Z" fill="${dark}" stroke="${INK}" stroke-width="2.4"/>`;
    default:
      return '';
  }
}

function frontHair(spec: PortraitSpec, dark: string, light: string) {
  const c = spec.hair;
  const stroke = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"`;
  let main = '';
  let shadow = '';
  switch (spec.hairStyle) {
    case 'spiky':
      main = 'M46 106 L36 70 L52 76 L44 38 L66 58 L70 18 L88 46 L100 10 L112 46 L130 18 L134 58 L156 38 L148 76 L164 70 L154 106 L146 84 L134 98 L124 76 L110 96 L98 74 L86 96 L74 76 L64 98 L56 84 Z';
      shadow = 'M58 92 L64 74 L74 86 L84 70 L96 88 L108 70 L120 86 L130 72 L140 90 L140 80 L132 66 L120 78 L108 62 L96 80 L84 62 L72 78 L62 66 Z';
      break;
    case 'wild':
      main = 'M44 108 L40 76 L54 80 L50 50 L70 62 L76 34 L90 54 L102 30 L112 56 L128 36 L132 62 L150 52 L148 80 L160 82 L156 108 L148 90 L140 112 L132 86 L120 104 L112 82 L100 108 L92 84 L80 102 L74 84 L64 108 L58 88 Z';
      shadow = 'M62 92 L70 76 L80 88 L92 72 L102 90 L114 74 L124 90 L136 76 L144 90 L138 70 L124 80 L114 64 L102 80 L92 62 L80 78 L70 66 Z';
      break;
    case 'short':
      main = 'M48 104 C42 44 158 44 152 104 L146 88 L136 98 L130 80 L116 94 L106 78 L94 94 L82 80 L72 96 L62 84 L54 100 Z';
      shadow = 'M60 92 L70 80 L80 88 L92 76 L104 86 L116 76 L128 86 L140 80 L146 90 L144 74 C120 62 80 62 56 76 Z';
      break;
    case 'swept':
      main = 'M46 108 C38 40 162 40 154 104 L150 92 C140 70 110 66 64 108 L70 88 C60 92 52 100 50 110 Z';
      shadow = 'M72 98 C96 76 122 70 146 84 C130 66 98 66 70 92 Z';
      break;
    case 'slick':
      main = 'M50 94 C46 40 154 40 150 94 C144 66 120 58 100 58 C80 58 56 66 50 94 Z';
      shadow = 'M62 76 C78 62 122 62 138 76 C120 56 80 56 62 76 Z';
      break;
    case 'receding':
      main = 'M50 98 C48 58 60 44 74 42 C70 56 66 72 58 98 Z M150 98 C152 58 140 44 126 42 C130 56 134 72 142 98 Z M74 44 C88 38 112 38 126 44 C114 48 86 48 74 44 Z';
      break;
    case 'bob':
      main = 'M44 112 C38 38 162 38 156 112 L150 94 L50 94 Z';
      shadow = 'M54 94 L146 94 L146 88 L54 88 Z';
      break;
    case 'long':
      main = 'M46 106 C40 40 160 40 154 106 L150 150 L142 102 C132 82 112 72 100 64 C88 72 68 82 58 102 L50 150 Z';
      shadow = 'M100 64 C112 72 132 82 142 100 L140 82 C126 70 110 64 100 60 C90 64 74 70 60 82 L58 100 C68 82 88 72 100 64 Z';
      break;
    case 'ponytail':
      main = 'M46 106 C40 42 160 42 154 104 L148 92 C138 74 112 70 72 102 L76 86 C66 92 56 100 50 110 Z';
      shadow = 'M74 96 C96 80 124 74 146 86 C130 70 98 70 72 92 Z';
      break;
    case 'curly':
      main = 'M48 104 C38 96 42 82 50 80 C42 66 56 54 66 58 C66 44 84 40 92 48 C100 38 118 40 120 50 C132 44 148 54 144 66 C156 72 156 86 148 90 C156 98 150 108 144 104 C140 92 130 84 120 88 C112 80 98 80 92 88 C82 82 70 86 66 96 C58 92 52 98 48 104 Z';
      break;
  }
  if (!main) return '';
  const lum = parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16);
  const hl = lum < 150 ? '#5d6d96' : light;
  const shine = spec.hairStyle === 'receding' || spec.hairStyle === 'slick' ? '' : `<path d="M70 66 Q78 58 86 62 Q80 64 76 70 Z M92 58 Q100 54 108 58 Q100 60 96 66 Z M114 62 Q122 58 130 66 Q122 64 118 70 Z" fill="${hl}" opacity="0.85"/>`;
  return `<path d="${main}" fill="${c}" ${stroke}/>${shadow ? `<path d="${shadow}" fill="${dark}" opacity="0.55"/>` : ''}${shine}`;
}

function eyes(spec: PortraitSpec, expr: Expression, id: string) {
  const shape = spec.eyeShape;
  const fem = !!spec.fem;
  let h = shape === 'narrow' ? 12 : shape === 'tired' ? 13 : shape === 'fierce' ? 14 : shape === 'sharp' ? 15 : 18;
  if (expr === 'shock') h += 3;
  if (expr === 'smile') h -= 4;
  if (expr === 'smug') h -= 3;
  const tilt = shape === 'sharp' || shape === 'fierce' ? -5 : shape === 'tired' ? 3 : 0;
  const eye = (cx: number) => {
    const cy = 112;
    const w = 17;
    const top = `M${cx - w} ${cy + 2} Q${cx - 4} ${cy - h - 2 + tilt * 0.5} ${cx + w} ${cy - 2 + tilt}`;
    const sclera = `${top} Q${cx + 2} ${cy + h * 0.55} ${cx - w} ${cy + 2} Z`;
    const irisR = expr === 'shock' ? 4.5 : shape === 'fierce' ? 8 : shape === 'narrow' ? 8.5 : 10.5;
    const parts: string[] = [];
    parts.push(`<path d="${sclera}" fill="#ffffff"/>`);
    parts.push(`<clipPath id="${id}c${cx}"><path d="${sclera}"/></clipPath>`);
    parts.push(`<g clip-path="url(#${id}c${cx})">`);
    parts.push(`<ellipse cx="${cx + 1}" cy="${cy}" rx="${irisR}" ry="${irisR * 1.2}" fill="url(#${id}iris)" stroke="${INK}" stroke-width="1.2"/>`);
    parts.push(`<ellipse cx="${cx + 1}" cy="${cy + 1}" rx="${irisR * 0.45}" ry="${irisR * 0.6}" fill="${INK}"/>`);
    parts.push(`<circle cx="${cx - 2}" cy="${cy - 4}" r="${Math.max(1.5, irisR * 0.35)}" fill="#ffffff"/>`);
    parts.push(`<circle cx="${cx + 4}" cy="${cy + 4}" r="1.4" fill="#ffffff" opacity="0.9"/>`);
    if (shape === 'tired') parts.push(`<path d="M${cx - w} ${cy - h} L${cx + w} ${cy - h} L${cx + w} ${cy - 1} Q${cx} ${cy - 5} ${cx - w} ${cy - 1} Z" fill="${spec.skin}"/>`);
    parts.push(`</g>`);
    // upper lid line (thick)
    parts.push(`<path d="${top}" fill="none" stroke="${INK}" stroke-width="${fem ? 4.2 : 3.4}" stroke-linecap="round"/>`);
    if (fem) parts.push(`<path d="M${cx + w} ${cy - 2 + tilt} l5 -4 M${cx + w - 2} ${cy - 4 + tilt} l4 -6" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`);
    if (shape === 'tired') parts.push(`<path d="M${cx - w + 2} ${cy - 1} Q${cx} ${cy - 6} ${cx + w - 2} ${cy - 2 + tilt}" fill="none" stroke="${INK}" stroke-width="2"/>`);
    // lower lid
    parts.push(`<path d="M${cx - w + 5} ${cy + h * 0.5} Q${cx} ${cy + h * 0.7} ${cx + w - 4} ${cy + h * 0.35}" fill="none" stroke="${INK}" stroke-width="1.3" opacity="0.7"/>`);
    return parts.join('');
  };
  if (expr === 'smile' && !spec.fem) {
    // closed happy eyes ^ ^
    return `<path d="M64 112 Q78 98 92 112 M108 112 Q122 98 136 112" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;
  }
  const left = eye(78);
  const right = `<g transform="translate(200 0) scale(-1 1)">${eye(78)}</g>`;
  return left + right;
}

function brows(spec: PortraitSpec, expr: Expression) {
  const c = shade(spec.hair, -0.25);
  let inner = 0;
  let outer = 0;
  switch (expr) {
    case 'angry':
    case 'shout':
    case 'grit':
    case 'determined':
      inner = 8;
      outer = -4;
      break;
    case 'sad':
    case 'shock':
      inner = -7;
      outer = 3;
      break;
    case 'smug':
    case 'smirk':
      inner = 2;
      outer = -3;
      break;
  }
  if (spec.eyeShape === 'fierce' || spec.eyeShape === 'sharp') {
    inner += 3;
  }
  const y = 90;
  const l = `M62 ${y - outer} Q74 ${y - 6 - outer} 90 ${y + inner * 0.6}`;
  const smirkR = expr === 'smirk' ? -6 : 0;
  const r = `M138 ${y - outer + smirkR} Q126 ${y - 6 - outer + smirkR} 110 ${y + inner * 0.6 + smirkR}`;
  return `<path d="${l}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/><path d="${r}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
}

function closedEyes(spec: PortraitSpec) {
  const lash = spec.fem ? 4 : 3.4;
  return `<path d="M62 112 Q78 120 94 112 M106 112 Q122 120 138 112" fill="none" stroke="${INK}" stroke-width="${lash}" stroke-linecap="round"/>`;
}

function talkMouth(expr: Expression) {
  const angry = expr === 'angry' || expr === 'grit' || expr === 'determined';
  return angry
    ? `<path d="M87 143 L113 142 L110 153 Q100 157 90 153 Z" fill="#6b1d2a" stroke="${INK}" stroke-width="2.2"/><path d="M88 143 L112 142 L111 146 L89 147 Z" fill="#fff"/>`
    : `<path d="M88 145 Q100 141 112 145 Q108 157 100 157 Q92 157 88 145 Z" fill="#6b1d2a" stroke="${INK}" stroke-width="2.2"/><path d="M93 153 Q100 149 107 153" fill="#e5677d"/>`;
}

function mouth(spec: PortraitSpec, expr: Expression) {
  const lip = shade(spec.skin, -0.45);
  switch (expr) {
    case 'smile':
      return `<path d="M86 144 Q100 158 114 144 Q100 150 86 144 Z" fill="#8a2c3a" stroke="${INK}" stroke-width="2"/>`;
    case 'smirk':
    case 'smug':
      return `<path d="M88 148 Q102 150 114 142" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'shout':
      return `<path d="M84 140 Q100 136 116 140 Q114 162 100 164 Q86 162 84 140 Z" fill="#6b1d2a" stroke="${INK}" stroke-width="2.4"/><path d="M87 141 Q100 138 113 141 L112 145 Q100 143 88 145 Z" fill="#fff"/><path d="M92 158 Q100 152 108 158" fill="#e5677d"/>`;
    case 'shock':
      return `<ellipse cx="100" cy="149" rx="5" ry="7" fill="#6b1d2a" stroke="${INK}" stroke-width="2"/>`;
    case 'grit':
      return `<path d="M84 144 L116 144 L114 152 L86 152 Z" fill="#fff" stroke="${INK}" stroke-width="2.2"/><path d="M92 144 V152 M100 144 V152 M108 144 V152 M85 148 H115" stroke="${INK}" stroke-width="1"/>`;
    case 'sad':
      return `<path d="M90 151 Q100 144 110 151" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'angry':
    case 'determined':
      return `<path d="M88 148 L112 147" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`;
    default:
      return `<path d="M90 148 Q100 151 110 147" fill="none" stroke="${lip}" stroke-width="2.2" stroke-linecap="round"/>`;
  }
}

function facialHair(spec: PortraitSpec) {
  const c = shade(spec.hair, -0.15);
  switch (spec.facialHair) {
    case 'moustache':
      return `<path d="M84 140 Q92 134 100 138 Q108 134 116 140 Q108 142 100 140 Q92 142 84 140 Z" fill="${c}" stroke="${INK}" stroke-width="1.5"/>`;
    case 'goatee':
      return `<path d="M92 156 Q100 170 108 156 Q100 160 92 156 Z" fill="${c}" stroke="${INK}" stroke-width="1.5"/><path d="M88 140 Q100 136 112 140" fill="none" stroke="${c}" stroke-width="3"/>`;
    case 'beard':
      return `<path d="M56 122 C60 150 80 168 100 172 C120 168 140 150 144 122 C136 140 120 150 100 152 C80 150 64 140 56 122 Z" fill="${c}" stroke="${INK}" stroke-width="2"/>`;
    case 'stubble': {
      let dots = '';
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI;
        const r = 30 + (i % 3) * 4;
        const x = 100 + Math.cos(a) * r * 1.05;
        const y = 132 + Math.sin(a) * r * 0.75;
        dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="0.9"/>`;
      }
      return `<g fill="${shade(spec.hair, -0.2)}" opacity="0.55">${dots}</g>`;
    }
    default:
      return '';
  }
}

function accessory(spec: PortraitSpec) {
  switch (spec.accessory) {
    case 'crown':
      return `<path d="M62 56 L66 26 L80 44 L92 18 L100 40 L108 18 L120 44 L134 26 L138 56 Q100 48 62 56 Z" fill="#ffd166" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="100" cy="46" r="4.5" fill="#e63946" stroke="${INK}" stroke-width="1.5"/><circle cx="80" cy="50" r="3" fill="#4cc9f0" stroke="${INK}" stroke-width="1.2"/><circle cx="120" cy="50" r="3" fill="#4cc9f0" stroke="${INK}" stroke-width="1.2"/><path d="M70 50 L130 50" stroke="#fff3b0" stroke-width="2" opacity="0.7"/>`;
    case 'glasses':
      return `<g fill="none" stroke="${INK}" stroke-width="2.4"><rect x="62" y="98" width="32" height="24" rx="8" fill="#bde0fe" fill-opacity="0.18"/><rect x="106" y="98" width="32" height="24" rx="8" fill="#bde0fe" fill-opacity="0.18"/><path d="M94 108 Q100 104 106 108 M62 106 L52 104 M138 106 L148 104"/></g><path d="M68 102 l8 0" stroke="#fff" stroke-width="2"/>`;
    case 'monocle':
      return `<circle cx="122" cy="111" r="15" fill="#bde0fe" fill-opacity="0.15" stroke="#d4a017" stroke-width="2.6"/><path d="M134 120 Q146 150 138 190" fill="none" stroke="#d4a017" stroke-width="1.4"/>`;
    case 'circlet':
      return `<path d="M50 80 Q100 64 150 80" fill="none" stroke="#ffd166" stroke-width="4"/><path d="M50 80 Q100 64 150 80" fill="none" stroke="${INK}" stroke-width="1" /><path d="M100 64 L94 74 L100 82 L106 74 Z" fill="#e63946" stroke="${INK}" stroke-width="1.5"/>`;
    case 'tiara':
      return `<path d="M66 60 Q100 46 134 60 L128 52 L116 54 L108 40 L100 50 L92 40 L84 54 L72 52 Z" fill="#e9ecef" stroke="${INK}" stroke-width="2"/><circle cx="100" cy="50" r="3.5" fill="#2ec4b6" stroke="${INK}" stroke-width="1.2"/>`;
    case 'headband':
      return `<path d="M48 82 Q100 70 152 82 L152 92 Q100 80 48 92 Z" fill="#f8f9fa" stroke="${INK}" stroke-width="2"/><circle cx="100" cy="82" r="6" fill="#e63946" stroke="${INK}" stroke-width="1.5"/><path d="M152 86 L176 100 L170 82 Z" fill="#f8f9fa" stroke="${INK}" stroke-width="2"/>`;
    case 'scar':
      return `<path d="M126 92 L136 128 M124 104 L134 102 M128 114 L138 112" stroke="#b5485d" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'hood':
      return `<path d="M36 120 C28 40 172 40 164 120 L156 116 C156 60 44 60 44 116 Z" fill="${shade(spec.outfit, -0.2)}" stroke="${INK}" stroke-width="2.4"/>`;
    default:
      return '';
  }
}

/** Data URL for use as an <img> src or canvas image. */
export function portraitDataUrl(spec: PortraitSpec, expr: Expression = 'neutral', opts: PortraitOpts = {}) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(portraitSVG(spec, expr, opts));
}

/** Generic NPC portrait derived from a seed (wardens, masters). */
export function npcSpec(seed: number): PortraitSpec {
  const r = (n: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  const skins = ['#f3d6c0', '#e8c2a0', '#c99a6e', '#8d5b3e', '#f6dcc8', '#b9845e'];
  const hairs = ['#2b2220', '#5a3a22', '#c8a36a', '#7a2e1d', '#9a8b7a', '#121212', '#d9d9d9'];
  const styles = ['short', 'swept', 'slick', 'curly', 'receding', 'wild', 'spiky'] as const;
  const eyes = ['#4a7bb0', '#5b3a1e', '#3f5e3a', '#2a1b0f', '#5d4e75'];
  const outfits = ['#5c4033', '#2f3e46', '#6a040f', '#344e41', '#3d405b', '#7f5539'];
  const fem = r(3) === 0;
  return {
    skin: skins[r(skins.length)],
    hair: hairs[r(hairs.length)],
    hairStyle: fem ? (['long', 'bob', 'ponytail'] as const)[r(3)] : styles[r(styles.length)],
    eyes: eyes[r(eyes.length)],
    eyeShape: (['round', 'narrow', 'sharp', 'tired'] as const)[r(4)],
    accessory: (['none', 'none', 'scar', 'hood', 'glasses'] as const)[r(5)],
    outfit: outfits[r(outfits.length)],
    trim: ['#d4a373', '#adb5bd', '#e9c46a', '#a3b18a'][r(4)],
    age: (['young', 'adult', 'elder'] as const)[r(3)],
    facialHair: fem ? undefined : (['beard', 'moustache', 'stubble', undefined, undefined] as const)[r(5)],
    fem,
  };
}

// ---------------------------------------------------------------- special characters

function wrapSVG(body: string, opts: PortraitOpts) {
  const flip = opts.flip ? ' transform="translate(200 0) scale(-1 1)"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="480" viewBox="0 0 200 240"><g${flip}>${body}</g></svg>`;
}

/** Big cartoon eyes shared by Passant and Witty Alien. */
function bigEyes(expr: Expression, opts: PortraitOpts, cfg: { lx: number; rx: number; y: number; rx0: number; ry0: number; iris: string; sclera: string; tilt: number }) {
  if (opts.blink) return `<path d="M${cfg.lx - cfg.rx0} ${cfg.y} Q${cfg.lx} ${cfg.y + 8} ${cfg.lx + cfg.rx0} ${cfg.y} M${cfg.rx - cfg.rx0} ${cfg.y} Q${cfg.rx} ${cfg.y + 8} ${cfg.rx + cfg.rx0} ${cfg.y}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`;
  const squint = expr === 'smug' || expr === 'smirk' ? 0.62 : expr === 'angry' || expr === 'grit' || expr === 'determined' ? 0.72 : expr === 'shock' ? 1.18 : 1;
  const ry = cfg.ry0 * squint;
  const eye = (x: number, side: number) => {
    const t = cfg.tilt * side * (expr === 'angry' || expr === 'grit' ? 2 : 1);
    const glow = opts.glow ?? cfg.iris;
    return `<g transform="rotate(${t} ${x} ${cfg.y})">
      <ellipse cx="${x}" cy="${cfg.y}" rx="${cfg.rx0}" ry="${ry}" fill="${cfg.sclera}" stroke="${INK}" stroke-width="2.6"/>
      <ellipse cx="${x + side * 1.5}" cy="${cfg.y + ry * 0.12}" rx="${cfg.rx0 * 0.55}" ry="${ry * 0.7}" fill="${glow}"/>
      <ellipse cx="${x + side * 1.5}" cy="${cfg.y + ry * 0.15}" rx="${cfg.rx0 * 0.28}" ry="${ry * 0.38}" fill="${INK}"/>
      <circle cx="${x - cfg.rx0 * 0.25}" cy="${cfg.y - ry * 0.35}" r="${cfg.rx0 * 0.18}" fill="#fff"/>
    </g>`;
  };
  let lids = '';
  if (expr === 'angry' || expr === 'grit' || expr === 'determined')
    lids = `<path d="M${cfg.lx - cfg.rx0 - 4} ${cfg.y - ry - 6} L${cfg.lx + cfg.rx0 + 2} ${cfg.y - ry + 2} M${cfg.rx + cfg.rx0 + 4} ${cfg.y - ry - 6} L${cfg.rx - cfg.rx0 - 2} ${cfg.y - ry + 2}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
  if (expr === 'sad') lids = `<path d="M${cfg.lx - cfg.rx0} ${cfg.y - ry + 2} L${cfg.lx + cfg.rx0} ${cfg.y - ry - 6} M${cfg.rx + cfg.rx0} ${cfg.y - ry + 2} L${cfg.rx - cfg.rx0} ${cfg.y - ry - 6}" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`;
  return eye(cfg.lx, -1) + eye(cfg.rx, 1) + lids;
}

function cartoonMouth(expr: Expression, opts: PortraitOpts, x: number, y: number, w: number) {
  if (opts.talk && expr !== 'shout' && expr !== 'shock') return `<ellipse cx="${x}" cy="${y + 4}" rx="${w * 0.45}" ry="${w * 0.32}" fill="#3a0f2a" stroke="${INK}" stroke-width="2.4"/>`;
  switch (expr) {
    case 'smile':
      return `<path d="M${x - w} ${y} Q${x} ${y + w * 1.1} ${x + w} ${y} Z" fill="#3a0f2a" stroke="${INK}" stroke-width="2.4"/><path d="M${x - w * 0.5} ${y + w * 0.55} Q${x} ${y + w * 0.3} ${x + w * 0.5} ${y + w * 0.55}" fill="#ff7aa2"/>`;
    case 'smirk':
    case 'smug':
      return `<path d="M${x - w} ${y + 3} Q${x + w * 0.2} ${y + w * 0.6} ${x + w} ${y - 4}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    case 'shout':
      return `<path d="M${x - w} ${y - 3} Q${x} ${y - 8} ${x + w} ${y - 3} Q${x + w * 0.8} ${y + w * 1.4} ${x} ${y + w * 1.5} Q${x - w * 0.8} ${y + w * 1.4} ${x - w} ${y - 3} Z" fill="#3a0f2a" stroke="${INK}" stroke-width="2.6"/><path d="M${x - w * 0.5} ${y + w} Q${x} ${y + w * 0.7} ${x + w * 0.5} ${y + w}" fill="#ff7aa2"/>`;
    case 'shock':
      return `<ellipse cx="${x}" cy="${y + 6}" rx="${w * 0.35}" ry="${w * 0.55}" fill="#3a0f2a" stroke="${INK}" stroke-width="2.4"/>`;
    case 'sad':
      return `<path d="M${x - w * 0.7} ${y + 8} Q${x} ${y - 2} ${x + w * 0.7} ${y + 8}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    case 'grit':
      return `<rect x="${x - w}" y="${y - 3}" width="${w * 2}" height="${w * 0.7}" rx="3" fill="#fff" stroke="${INK}" stroke-width="2.4"/><path d="M${x - w * 0.33} ${y - 3} v${w * 0.7} M${x + w * 0.33} ${y - 3} v${w * 0.7}" stroke="${INK}" stroke-width="1.4"/>`;
    default:
      return `<path d="M${x - w * 0.6} ${y + 2} Q${x} ${y + 7} ${x + w * 0.6} ${y + 2}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  }
}

/** Passant, the spirit of en passant: a translucent ghost-pawn with a wispy tail. */
function spiritSVG(spec: PortraitSpec, expr: Expression, opts: PortraitOpts) {
  const id = `s${uid++}`;
  const body = spec.skin || '#8ff3ff';
  const deep = shade(body, -0.35);
  const parts: string[] = [];
  parts.push(`<defs>
    <radialGradient id="${id}g" cx="0.5" cy="0.4" r="0.6"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="${body}"/><stop offset="1" stop-color="${deep}"/></radialGradient>
    <radialGradient id="${id}h" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${body}" stop-opacity="0.55"/><stop offset="1" stop-color="${body}" stop-opacity="0"/></radialGradient>
    <filter id="${id}b"><feGaussianBlur stdDeviation="3"/></filter>
  </defs>`);
  if (opts.bg) parts.push(`<rect width="200" height="240" fill="${opts.bg}"/>`);
  // aura
  parts.push(`<ellipse cx="100" cy="120" rx="96" ry="112" fill="url(#${id}h)"/>`);
  // wispy tail
  parts.push(`<path d="M46 170 C40 200 70 214 62 238 L80 240 C90 220 82 206 96 196 C104 214 96 228 108 240 L128 240 C122 222 134 206 128 190 C144 204 140 222 152 236 L166 232 C158 206 166 186 154 168 Z" fill="${body}" opacity="0.55" filter="url(#${id}b)"/>`);
  // pawn body (collar + flared base)
  parts.push(`<path d="M58 176 C58 150 76 140 86 132 L114 132 C124 140 142 150 142 176 C142 186 124 192 100 192 C76 192 58 186 58 176 Z" fill="url(#${id}g)" stroke="${INK}" stroke-width="2.6" opacity="0.92"/>`);
  parts.push(`<ellipse cx="100" cy="130" rx="34" ry="9" fill="${body}" stroke="${INK}" stroke-width="2.4" opacity="0.95"/>`);
  // the "e.p." badge
  parts.push(`<text x="100" y="172" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-weight="700" font-size="17" fill="${deep}">e.p.</text>`);
  // head
  parts.push(`<circle cx="100" cy="86" r="48" fill="url(#${id}g)" stroke="${INK}" stroke-width="2.8" opacity="0.95"/>`);
  parts.push(`<path d="M68 62 Q84 44 104 46" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.7"/>`);
  // blush
  parts.push(`<ellipse cx="70" cy="104" rx="8" ry="4" fill="#ff9ecd" opacity="0.55"/><ellipse cx="130" cy="104" rx="8" ry="4" fill="#ff9ecd" opacity="0.55"/>`);
  parts.push(bigEyes(expr, opts, { lx: 80, rx: 120, y: 86, rx0: 13, ry0: 16, iris: '#2bd9ff', sclera: '#ffffff', tilt: 6 }));
  parts.push(cartoonMouth(expr, opts, 100, 110, 12));
  // floating sparkles
  parts.push(`<path d="M30 60 l3 -9 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3 Z M168 46 l2 -6 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 Z" fill="#ffffff" opacity="0.85"/>`);
  return wrapSVG(parts.join(''), opts);
}

/** Witty Alien: a green chess-streamer alien with a headset and antennae. */
function alienSVG(spec: PortraitSpec, expr: Expression, opts: PortraitOpts) {
  const id = `a${uid++}`;
  const skin = spec.skin || '#7ddc6b';
  const dark = shade(skin, -0.35);
  const parts: string[] = [];
  parts.push(`<defs><radialGradient id="${id}g" cx="0.45" cy="0.35" r="0.7"><stop offset="0" stop-color="${shade(skin, 0.35)}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs>`);
  if (opts.bg) parts.push(`<rect width="200" height="240" fill="${opts.bg}"/>`);
  // hoodie
  parts.push(`<path d="M24 240 C26 196 54 176 100 174 C146 176 174 196 176 240 Z" fill="${spec.outfit || '#2b2d42'}" stroke="${INK}" stroke-width="2.6"/>`);
  parts.push(`<path d="M80 176 L100 206 L120 176" fill="none" stroke="${spec.trim || '#7ddc6b'}" stroke-width="4"/>`);
  parts.push(`<text x="100" y="230" text-anchor="middle" font-family="Impact, sans-serif" font-size="15" fill="${spec.trim || '#7ddc6b'}">WITTY</text>`);
  // neck
  parts.push(`<path d="M88 150 L88 180 Q100 186 112 180 L112 150 Z" fill="${skin}" stroke="${INK}" stroke-width="2.2"/>`);
  // antennae
  parts.push(`<path d="M76 40 C70 22 60 14 52 12 M124 40 C130 22 140 14 148 12" fill="none" stroke="${INK}" stroke-width="3"/><circle cx="52" cy="12" r="7" fill="${shade(skin, 0.3)}" stroke="${INK}" stroke-width="2.4"/><circle cx="148" cy="12" r="7" fill="${shade(skin, 0.3)}" stroke="${INK}" stroke-width="2.4"/>`);
  // head: big cranium tapering to a small chin
  parts.push(`<path d="M100 30 C160 30 172 76 162 104 C152 132 126 160 100 162 C74 160 48 132 38 104 C28 76 40 30 100 30 Z" fill="url(#${id}g)" stroke="${INK}" stroke-width="2.8"/>`);
  // headset
  parts.push(`<path d="M40 92 C38 40 162 40 160 92" fill="none" stroke="#1b1b2a" stroke-width="7"/><rect x="28" y="84" width="16" height="30" rx="6" fill="#1b1b2a"/><rect x="156" y="84" width="16" height="30" rx="6" fill="#1b1b2a"/><path d="M36 112 C40 132 56 140 74 140" fill="none" stroke="#1b1b2a" stroke-width="3.5"/><circle cx="76" cy="140" r="4.5" fill="#ff4d6d"/>`);
  // almond alien eyes
  if (opts.blink) parts.push(`<path d="M58 98 Q78 108 92 98 M108 98 Q122 108 142 98" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>`);
  else {
    const sq = expr === 'smug' || expr === 'smirk' ? 0.6 : expr === 'shock' ? 1.2 : 1;
    const eye = opts.glow ?? '#0b0b12';
    parts.push(`<path d="M56 96 C62 ${84 - 4 * sq} 86 ${86 - 6 * sq} 94 ${100} C${84} ${108 + 6 * sq} 62 ${108 + 2 * sq} 56 96 Z" fill="${eye}" stroke="${INK}" stroke-width="2"/>`);
    parts.push(`<path d="M144 96 C138 ${84 - 4 * sq} 114 ${86 - 6 * sq} 106 ${100} C${116} ${108 + 6 * sq} 138 ${108 + 2 * sq} 144 96 Z" fill="${eye}" stroke="${INK}" stroke-width="2"/>`);
    parts.push(`<ellipse cx="70" cy="93" rx="5" ry="3.5" fill="#fff"/><ellipse cx="130" cy="93" rx="5" ry="3.5" fill="#fff"/>`);
    if (expr === 'angry' || expr === 'grit') parts.push(`<path d="M54 82 L92 90 M146 82 L108 90" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`);
  }
  parts.push(cartoonMouth(expr, opts, 100, 132, 11));
  return wrapSVG(parts.join(''), opts);
}
