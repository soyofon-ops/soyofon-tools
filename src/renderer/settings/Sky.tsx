// The night desktop behind the preview, from the design.
let seed = 7;
const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const dots = (n: number) => Array.from({ length: n }, () => `M${Math.round(next() * 900)} ${Math.round(next() * 430)}h.01`).join('');
const stars = dots(130);
const bright = dots(16);

export function Sky({ day }: { day: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 330 900 308" preserveAspectRatio="xMidYMid slice" className="sky">
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#040c20" /><stop offset="0.45" stopColor="#08294a" /><stop offset="0.76" stopColor="#0f6a82" /><stop offset="1" stopColor="#8cebcf" /></linearGradient></defs>
      <rect width="900" height="640" fill="url(#sky)" />
      <path d={stars} stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
      <path d={bright} stroke="#d6fff0" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
      <g transform="translate(0 60)"><path d="M0 470 C120 430 210 470 320 452 C450 430 560 486 680 456 C770 434 840 452 900 440 L900 580 L0 580 Z" fill="#0a3b4c" />
      <path d="M0 520 C160 480 300 530 460 508 C620 488 760 532 900 500 L900 580 L0 580 Z" fill="#041e2b" /></g>
      {day && <rect y="0" width="900" height="640" fill="#dcecec" />}
    </svg>
  );
}
