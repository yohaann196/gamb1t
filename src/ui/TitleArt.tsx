import { useEffect, useRef } from 'react';

/**
 * Painted key art for the title screen, layered over the 3D flyover:
 * a cliff with Levy silhouetted against the realm, his coat in the wind,
 * the shattered crown hanging in the sky, sakura framing and drifting embers.
 * Layers drift with the mouse for a little parallax.
 */
export function TitleArt() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
    };
    const loop = () => {
      x += (tx - x) * 0.05;
      y += (ty - y) * 0.05;
      const el = root.current;
      if (el) {
        el.style.setProperty('--px', x.toFixed(4));
        el.style.setProperty('--py', y.toFixed(4));
      }
      raf = requestAnimationFrame(loop);
    };
    window.addEventListener('pointermove', onMove);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <div ref={root} className="title-art" aria-hidden>
      {/* the shattered crown, a ghost in the sky */}
      <svg className="ta-layer ta-crown" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="taHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#ffe3a3" stopOpacity="0.55" />
            <stop offset="0.45" stopColor="#ffb35c" stopOpacity="0.18" />
            <stop offset="1" stopColor="#ff7a3d" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="taCrownFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff4d6" stopOpacity="0.32" />
            <stop offset="1" stopColor="#ffd166" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <circle cx="900" cy="190" r="250" fill="url(#taHalo)" />
        <g transform="translate(900 190) scale(0.9)" fill="url(#taCrownFill)" stroke="#ffe9b8" strokeOpacity="0.55" strokeWidth="2.5">
          {/* a king piece, split in two along a crack, the halves drifting apart */}
          <g className="ta-half-l">
            <path d="M -4 -150 L -4 -128 L -22 -128 L -22 -110 L -4 -110 L -4 -92 C -48 -88 -70 -60 -64 -28 C -58 2 -40 22 -34 40 L -46 40 L -46 62 L -30 62 C -36 92 -52 112 -78 130 L -86 148 L -4 148 L 6 100 L -10 60 L 8 10 L -8 -40 L 6 -92 Z" />
          </g>
          <g className="ta-half-r">
            <path d="M 4 -150 L 4 -128 L 22 -128 L 22 -110 L 4 -110 L 4 -92 C 48 -88 70 -60 64 -28 C 58 2 40 22 34 40 L 46 40 L 46 62 L 30 62 C 36 92 52 112 78 130 L 86 148 L 12 148 L 22 100 L 6 60 L 24 10 L 8 -40 L 18 -92 Z" />
          </g>
          {/* crown shards spinning off */}
          <path className="ta-shard s1" d="M -120 -60 l 16 -8 l 6 18 z" />
          <path className="ta-shard s2" d="M 118 -20 l 18 4 l -10 14 z" />
          <path className="ta-shard s3" d="M -96 70 l 10 14 l -16 4 z" />
          <path className="ta-shard s4" d="M 104 96 l 14 -6 l 2 16 z" />
        </g>
      </svg>

      {/* god rays */}
      <div className="ta-rays" />

      {/* far mist band over the 3D horizon */}
      <div className="ta-mist" />

      {/* the cliff and the challenger */}
      <svg className="ta-layer ta-cliff" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="taRock" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2a1a30" />
            <stop offset="1" stopColor="#07040b" />
          </linearGradient>
          <linearGradient id="taRim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffb35c" />
            <stop offset="1" stopColor="#ff5d73" stopOpacity="0" />
          </linearGradient>
          <filter id="taGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        {/* rim light behind the cliff edge */}
        <path d="M 1010 900 L 1060 742 L 1102 720 L 1150 700 L 1215 690 L 1262 664 L 1330 650 L 1390 610 L 1460 596 L 1530 560 L 1600 540 L 1600 900 Z" fill="#ff9a5a" opacity="0.55" filter="url(#taGlow)" />
        <path d="M 1000 900 L 1052 748 L 1100 726 L 1148 708 L 1212 698 L 1262 672 L 1328 658 L 1390 620 L 1460 606 L 1528 570 L 1600 552 L 1600 900 Z" fill="url(#taRock)" />
        {/* cracks and ledges */}
        <path d="M 1100 726 L 1120 790 L 1096 860 M 1262 672 L 1250 740 L 1290 800 M 1390 620 L 1420 700 L 1400 780" stroke="#160c1c" strokeWidth="2" fill="none" />
        <path d="M 1052 748 L 1100 726 L 1148 708 L 1212 698" stroke="url(#taRim)" strokeWidth="3" fill="none" />

        {/* Levy, seen from behind, looking out over the realm */}
        <g transform="translate(1190 702) scale(1.08)">
          <g filter="url(#taGlow)" opacity="0.8">
            <use href="#taHero" fill="#ffb35c" transform="translate(-3 0)" />
          </g>
          <g id="taHero" fill="#06030a">
            {/* coat tails in the wind */}
            <path className="ta-coat" d="M -26 -168 C -40 -120 -52 -80 -40 -40 C -20 -60 10 -50 30 -70 C 60 -60 96 -86 128 -84 C 100 -110 70 -120 52 -150 C 40 -166 20 -172 -26 -168 Z" />
            {/* legs */}
            <path d="M -22 -150 L -36 -2 L -18 0 L -6 -100 L 6 -100 L 16 0 L 34 -2 L 22 -150 Z" />
            {/* torso and shoulders */}
            <path d="M -36 -252 C -44 -230 -40 -190 -26 -150 L 26 -150 C 40 -190 44 -230 36 -252 C 20 -262 -20 -262 -36 -252 Z" />
            {/* arms: left hanging, right clenched */}
            <path d="M -36 -248 C -50 -220 -54 -186 -48 -150 L -38 -148 C -38 -180 -34 -210 -26 -236 Z" />
            <path d="M 36 -248 C 50 -220 56 -190 54 -160 L 44 -156 C 44 -186 38 -212 26 -236 Z" />
            <circle cx="49" cy="-154" r="8" />
            {/* head with his messy hair */}
            <circle cx="0" cy="-280" r="19" />
            <path d="M -20 -286 L -26 -300 L -14 -296 L -12 -312 L -2 -300 L 4 -316 L 10 -300 L 22 -308 L 18 -292 L 26 -288 L 18 -276 L -18 -276 Z" />
            <path d="M -8 -262 L 8 -262 L 10 -252 L -10 -252 Z" />
          </g>
        </g>
      </svg>

      {/* sakura branch framing the top left */}
      <svg className="ta-layer ta-branch" viewBox="0 0 1600 900" preserveAspectRatio="xMinYMin slice">
        <g fill="none" stroke="#120914" strokeLinecap="round">
          <path d="M -20 40 C 120 60 220 90 330 160 C 380 190 420 196 470 190" strokeWidth="16" />
          <path d="M 180 76 C 220 40 260 30 300 34" strokeWidth="8" />
          <path d="M 300 150 C 330 210 330 250 310 290" strokeWidth="7" />
          <path d="M 400 184 C 450 150 500 150 540 160" strokeWidth="5" />
        </g>
        <g fill="#ff9ec0">
          {[
            [300, 34], [330, 44], [282, 22], [470, 190], [500, 176], [540, 160], [452, 205], [310, 290], [322, 268], [296, 262],
            [230, 70], [250, 54], [212, 92], [380, 172], [560, 150], [520, 192], [340, 300], [276, 300], [120, 52], [150, 74],
          ].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${i * 47})`} opacity={0.75 + (i % 3) * 0.08}>
              <ellipse rx="11" ry="7" cx="7" />
              <ellipse rx="11" ry="7" cx="-7" fill="#ffc2d6" />
              <ellipse rx="7" ry="11" cy="7" fill="#ff8fb3" />
              <circle r="3" fill="#ffe08a" />
            </g>
          ))}
        </g>
      </svg>

      {/* drifting petals and embers */}
      <div className="ta-particles">
        {Array.from({ length: 34 }, (_, i) => (
          <span
            key={i}
            className={i % 3 === 0 ? 'ember' : 'petal'}
            style={{
              left: `${(i * 37) % 100}%`,
              animationDelay: `${-((i * 1.7) % 14)}s`,
              animationDuration: `${10 + ((i * 13) % 9)}s`,
              transform: `scale(${0.6 + ((i * 7) % 5) * 0.15})`,
            }}
          />
        ))}
      </div>
      <div className="ta-vignette" />
    </div>
  );
}
