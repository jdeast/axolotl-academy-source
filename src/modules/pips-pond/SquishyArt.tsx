import type { Face, Shape, SquishyDesign } from './logic';

// Original squishy art, drawn from data. ViewBox 120 × 110, sitting on y = 104. No filters: cheap to scale every frame.

const BODY: Record<Shape, string> = {
  // wide steamed bun
  bun: 'M10 100 C 6 62, 30 30, 60 30 C 90 30, 114 62, 110 100 C 92 108, 28 108, 10 100 Z',
  // taller, rounder bao
  bao: 'M14 100 C 8 56, 32 22, 60 22 C 88 22, 112 56, 106 100 C 90 108, 30 108, 14 100 Z',
  // soft flattened mochi blob
  mochi: 'M8 100 C 4 74, 24 48, 60 48 C 96 48, 116 74, 112 100 C 94 107, 26 107, 8 100 Z',
  // gyoza crescent
  gyoza: 'M6 98 C 14 50, 106 50, 114 98 C 96 106, 24 106, 6 98 Z',
  // round tangyuan ball
  ball: 'M60 24 C 88 24, 106 46, 106 68 C 106 92, 88 104, 60 104 C 32 104, 14 92, 14 68 C 14 46, 32 24, 60 24 Z',
  // soup dumpling with a pinched top
  xlb: 'M12 100 C 8 66, 36 34, 56 22 C 58 18, 62 18, 64 22 C 84 34, 112 66, 108 100 C 90 108, 30 108, 12 100 Z',
};

function Topping({ shape, shade }: { shape: Shape; shade: string }) {
  const s = { stroke: shade, strokeWidth: 3, fill: 'none', strokeLinecap: 'round' as const };
  switch (shape) {
    case 'bun':
      return <path {...s} d="M46 40 C 52 34, 68 34, 74 40 M52 36 C 56 32, 64 32, 68 36" />;
    case 'bao':
      return <circle cx={60} cy={30} r={4} fill={shade} />;
    case 'mochi':
      return (
        <g fill={shade} opacity={0.7}>
          <circle cx={40} cy={60} r={1.6} />
          <circle cx={78} cy={56} r={1.6} />
          <circle cx={92} cy={70} r={1.6} />
          <circle cx={28} cy={74} r={1.6} />
        </g>
      );
    case 'gyoza':
      return <path {...s} d="M22 74 q 6 -8 12 0 q 6 -8 12 0 q 6 -8 12 0 q 6 -8 12 0 q 6 -8 12 0 q 6 -8 12 0" />;
    case 'ball':
      return <ellipse cx={42} cy={42} rx={10} ry={6} fill="#ffffff" opacity={0.55} />;
    case 'xlb':
      return <path {...s} d="M60 24 L 44 46 M60 24 L 52 48 M60 24 L 68 48 M60 24 L 76 46" />;
  }
}

function FaceMark({ face, squished, cheek }: { face: Face; squished: boolean; cheek: string }) {
  const ink = '#3a2a2a';
  const line = { stroke: ink, strokeWidth: 3, fill: 'none', strokeLinecap: 'round' as const };
  const cheeks = (
    <g fill={cheek} opacity={0.85}>
      <ellipse cx={36} cy={84} rx={7} ry={4.5} />
      <ellipse cx={84} cy={84} rx={7} ry={4.5} />
    </g>
  );
  if (squished) {
    return (
      <g>
        {cheeks}
        <path {...line} d="M40 70 l 8 5 l -8 5 M80 70 l -8 5 l 8 5" />
        <path {...line} d="M54 88 q 6 5 12 0" />
      </g>
    );
  }
  const eyes =
    face === 'happy' ? (
      <path {...line} d="M40 76 q 6 -8 12 0 M68 76 q 6 -8 12 0" />
    ) : face === 'sleepy' ? (
      <path {...line} d="M40 74 q 6 6 12 0 M68 74 q 6 6 12 0" />
    ) : (
      <g fill={ink}>
        <circle cx={46} cy={74} r={4.5} />
        <circle cx={74} cy={74} r={4.5} />
        <circle cx={47.5} cy={72.5} r={1.5} fill="#fff" />
        <circle cx={75.5} cy={72.5} r={1.5} fill="#fff" />
      </g>
    );
  const mouth =
    face === 'wow' ? (
      <ellipse cx={60} cy={88} rx={4} ry={5} fill={ink} />
    ) : face === 'happy' ? (
      <path d="M52 84 q 8 10 16 0 Z" fill={ink} />
    ) : (
      <path {...line} d="M54 86 q 6 5 12 0" />
    );
  return (
    <g>
      {cheeks}
      {eyes}
      {mouth}
    </g>
  );
}

export function SquishyArt({ design, squished }: { design: SquishyDesign; squished: boolean }) {
  const grad = `sq-${design.id}`;
  return (
    <svg viewBox="0 0 120 110" className="sq-art" aria-hidden>
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.45" stopColor={design.body} />
          <stop offset="1" stopColor={design.shade} />
        </linearGradient>
      </defs>
      <ellipse cx={60} cy={104} rx={46} ry={5} fill="#000" opacity={0.12} />
      <path d={BODY[design.shape]} fill={`url(#${grad})`} stroke={design.shade} strokeWidth={2} />
      <Topping shape={design.shape} shade={design.shade} />
      <FaceMark face={design.face} squished={squished} cheek={design.cheek} />
    </svg>
  );
}
