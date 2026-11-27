// A profile avatar: an emoji, or `axolotl`, drawn as a small Pip (there is no axolotl emoji). Sized by font-size.

export const AXOLOTL = 'axolotl';

export function Avatar({ value, className }: { value: string; className?: string }) {
  if (value !== AXOLOTL) return <span className={className}>{value}</span>;
  return (
    <svg className={`avatar-axolotl${className ? ` ${className}` : ''}`} viewBox="0 0 128 80" aria-hidden>
      <path d="M50 52 C 30 40, 12 46, 4 54 C 14 60, 30 66, 50 60 Z" fill="#ffb3cf" stroke="#f08fb3" strokeWidth="2" />
      <ellipse cx="70" cy="56" rx="30" ry="17" fill="#ff9cc1" />
      <path
        d="M92 30 C 86 18, 80 14, 74 12 M98 26 C 98 14, 96 8, 92 2 M106 28 C 112 18, 118 14, 124 12"
        fill="none"
        stroke="#ff5e9a"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="100" cy="46" r="24" fill="#ffa8c8" />
      <circle cx="108" cy="42" r="4.5" fill="#2b2140" />
      <circle cx="109.5" cy="40.5" r="1.5" fill="#fff" />
      <path d="M104 54 q 7 6 14 0" fill="none" stroke="#2b2140" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="90" cy="52" rx="4" ry="2.5" fill="#ff7aa8" opacity="0.7" />
    </svg>
  );
}
