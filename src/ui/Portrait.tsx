import { useMemo } from 'react';
import type { PortraitSpec } from '../data/legends';
import { portraitSVG, type Expression } from '../cutscene/portrait/portrait';

export function Portrait({ spec, expr = 'neutral', size = 120, flip, className, style }: { spec: PortraitSpec; expr?: Expression; size?: number; flip?: boolean; className?: string; style?: React.CSSProperties }) {
  const svg = useMemo(() => portraitSVG(spec, expr, { flip }), [spec, expr, flip]);
  return <div className={`portrait-frame ${className ?? ''}`} style={{ width: size, height: size * 1.2, ...style }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
