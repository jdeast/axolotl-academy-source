import type { DecorItem, DecorKind } from './pond';

// Original decor art from data. ViewBox 100 × 100; every item stands on y = 100 (its anchor in the pond).

/** Width of each kind as a fraction of the pond width. */
export const DECOR_WIDTH: Record<DecorKind, number> = {
  seaweed: 0.104,
  rock: 0.13,
  shell: 0.091,
  starfish: 0.091,
  coral: 0.143,
  lantern: 0.078,
  bubbler: 0.104,
  chest: 0.156,
  castle: 0.221,
};

export function DecorArt({ item }: { item: DecorItem }) {
  const { color: c, accent: a } = item;
  const body = (() => {
    switch (item.kind) {
      case 'seaweed':
        return (
          <g fill="none" strokeLinecap="round" strokeWidth={9}>
            <path stroke={c} d="M50 100 C 30 80, 70 60, 48 38 C 34 24, 56 10, 52 2" />
            <path stroke={a} d="M38 100 C 24 84, 44 70, 30 54" />
            <path stroke={a} d="M62 100 C 76 86, 58 72, 72 58" />
          </g>
        );
      case 'rock':
        return (
          <g>
            <path fill={c} d="M8 100 C 4 74, 24 50, 52 50 C 80 50, 98 72, 94 100 Z" />
            <path fill={a} d="M60 100 C 74 92, 84 82, 94 100 Z" opacity={0.6} />
            <ellipse cx={38} cy={64} rx={10} ry={5} fill="#fff" opacity={0.25} />
          </g>
        );
      case 'shell':
        return (
          <g>
            <path fill={c} stroke={a} strokeWidth={3} d="M50 34 L 92 92 Q 50 106 8 92 Z" />
            <path fill="none" stroke={a} strokeWidth={3} d="M50 34 L 30 96 M50 34 L 50 100 M50 34 L 70 96" />
          </g>
        );
      case 'starfish':
        return (
          <path
            fill={c}
            stroke={a}
            strokeWidth={3}
            strokeLinejoin="round"
            d="M50 46 L 60 70 L 92 72 L 66 86 L 76 100 L 50 92 L 24 100 L 34 86 L 8 72 L 40 70 Z"
          />
        );
      case 'coral':
        return (
          <g fill="none" stroke={c} strokeWidth={10} strokeLinecap="round">
            <path d="M50 100 L 50 50 M50 70 L 26 46 L 22 24 M50 62 L 74 40 L 80 18 M26 46 L 12 40 M74 40 L 90 36" />
            <path stroke={a} strokeWidth={5} d="M50 50 L 52 30" />
          </g>
        );
      case 'lantern':
        return (
          <g>
            <rect x={44} y={20} width={12} height={8} rx={2} fill={a} />
            <rect x={28} y={28} width={44} height={58} rx={14} fill={c} />
            <rect x={36} y={38} width={28} height={38} rx={8} fill="#fff8d6" opacity={0.85} />
            <rect x={40} y={86} width={20} height={14} rx={3} fill={a} />
          </g>
        );
      case 'bubbler':
        return (
          <g>
            <path fill={a} d="M14 100 C 12 84, 30 72, 50 72 C 70 72, 88 84, 86 100 Z" />
            <g className="pp-bubbles" fill="none" stroke={c} strokeWidth={3}>
              <circle cx={50} cy={58} r={6} />
              <circle cx={56} cy={38} r={4} />
              <circle cx={46} cy={20} r={3} />
            </g>
          </g>
        );
      case 'chest':
        return (
          <g>
            <rect x={10} y={56} width={80} height={44} rx={6} fill={c} />
            <path fill={c} d="M10 60 C 10 36, 90 36, 90 60 Z" />
            <path stroke="#7a522c" strokeWidth={3} fill="none" d="M10 60 L 90 60" />
            <rect x={44} y={56} width={12} height={16} rx={2} fill={a} />
            <rect x={24} y={56} width={6} height={44} fill={a} opacity={0.8} />
            <rect x={70} y={56} width={6} height={44} fill={a} opacity={0.8} />
          </g>
        );
      case 'castle':
        return (
          <g fill={c} stroke={a} strokeWidth={2}>
            <rect x={14} y={52} width={72} height={48} />
            <rect x={6} y={34} width={22} height={66} />
            <rect x={72} y={34} width={22} height={66} />
            <path d="M6 34 l 0 -8 l 6 0 l 0 8 m 4 0 l 0 -8 l 6 0 l 0 8 M72 34 l 0 -8 l 6 0 l 0 8 m 4 0 l 0 -8 l 6 0 l 0 8" />
            <path fill={a} d="M40 100 L 40 78 Q 50 66 60 78 L 60 100 Z" />
            <path fill="none" d="M17 22 L 17 6 L 26 10 L 17 14" stroke={a} />
          </g>
        );
    }
  })();
  return (
    <svg viewBox="0 0 100 100" className="pp-decor-art" aria-hidden>
      {body}
    </svg>
  );
}
