import { useId, type CSSProperties } from 'react';

export interface AmanVoteLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'light';
  showText?: boolean;
}

const ridges = [
  'M19 27C34 10 66 10 81 27',
  'M12 39C15 21 31 8 50 8S85 21 88 39',
  'M9 51C9 28 27 15 50 15S91 31 91 51V61',
  'M15 63V51C15 31 30 22 50 22S85 35 85 52V69',
  'M21 73V52C21 36 33 29 50 29S79 40 79 54V77',
  'M27 81V53C27 41 37 36 50 36S73 45 73 56V69C73 76 72 82 70 87',
  'M33 87V55C33 47 40 43 50 43S67 50 67 58V69C67 78 65 86 62 92',
  'M39 91V57C39 52 43 50 50 50S61 54 61 60V69C61 80 59 88 55 95',
  'M45 80V60C45 57 47 56 50 56S55 58 55 62V69C55 80 52 88 48 94',
  'M50 63V70C50 76 49 81 47 85',
  'M18 80C15 75 12 71 11 66',
  'M82 84C86 78 89 73 90 68',
];

const styles = `
.amanvote-logo { display:inline-flex; align-items:center; gap:8px; vertical-align:middle; direction:ltr; white-space:nowrap; line-height:1; isolation:isolate; }
.amanvote-logo .amanvote-logo-icon { position:relative; display:inline-flex; flex-shrink:0; width:var(--amanvote-icon); height:var(--amanvote-icon); }
.amanvote-logo svg { display:block; width:100%; height:100%; max-width:100%; overflow:visible; pointer-events:none; }
.amanvote-logo .amanvote-wordmark { font-family:Inter,sans-serif; font-weight:700; font-size:var(--amanvote-type); letter-spacing:-.04em; color:#2B1B4F; }
.amanvote-logo .amanvote-wordmark > span { color:#6A3FD1; }
.amanvote-logo[data-variant="light"] .amanvote-wordmark { color:#FFFFFF; }
.amanvote-logo[data-variant="light"] .amanvote-wordmark > span { color:#E9B949; }
.amanvote-logo[data-size="sm"] { --amanvote-icon:36px; --amanvote-type:22px; }
.amanvote-logo[data-size="md"] { --amanvote-icon:48px; --amanvote-type:28px; }
.amanvote-logo[data-size="lg"] { --amanvote-icon:64px; --amanvote-type:34px; }
.amanvote-logo .amanvote-ridge { stroke-dasharray:100; stroke-dashoffset:100; animation-duration:4.5s; animation-timing-function:ease-in-out; animation-iteration-count:infinite; animation-delay:calc(var(--amanvote-ridge) * .12s); }
.amanvote-logo .amanvote-glow { position:absolute; inset:12%; border-radius:50%; background:#C3B1F5; filter:blur(10px); opacity:.12; z-index:-1; animation:amanvote-glow-loop 4.5s ease-in-out infinite; }
.amanvote-brand-link { display:inline-flex; align-items:center; direction:ltr; max-width:100%; }
.amanvote-brand-link::before { display:none !important; }
.amanvote-auth-scene { grid-column:2; grid-row:1; position:relative; z-index:2; width:100%; aspect-ratio:560 / 620; display:flex; justify-content:center; align-items:flex-start; pointer-events:none; padding-top:4px; }
.amanvote-auth-scene > .amanvote-logo { --amanvote-icon:54px; --amanvote-type:30px; }
${ridges
  .map(
    (_, index) => `
.amanvote-logo .amanvote-ridge:nth-child(${index + 1}) { animation-name:amanvote-ridge-${index}; }
@keyframes amanvote-ridge-${index} {
  0% { stroke-dashoffset:100; }
  11.111%,${((3.32 - index * 0.12) / 4.5) * 100}% { stroke-dashoffset:0; }
  ${((4.1 - index * 0.12) / 4.5) * 100}%,100% { stroke-dashoffset:-100; }
}`,
  )
  .join('')}
@keyframes amanvote-glow-loop { 0%,100% { opacity:.08; transform:scale(.9); } 45%,65% { opacity:.22; transform:scale(1.15); } }
@media(max-width:900px) { .amanvote-auth-scene { position:absolute; top:24px; left:50%; transform:translateX(-50%); width:min(320px,calc(100% - 48px)); } .amanvote-auth-scene > .amanvote-logo { --amanvote-icon:32px; --amanvote-type:20px; } }
@media(max-width:600px) { .amanvote-auth-scene { top:18px; width:min(270px,calc(100% - 40px)); } .amanvote-auth-scene > .amanvote-logo { --amanvote-icon:28px; --amanvote-type:18px; } }
@media(max-width:400px) { .amanvote-logo[data-size="lg"] { --amanvote-icon:52px; --amanvote-type:28px; } }
@media(prefers-reduced-motion:reduce) { .amanvote-logo .amanvote-ridge { animation:none !important; stroke-dashoffset:0; } .amanvote-logo .amanvote-glow { animation:none !important; opacity:.12; transform:none; } }
`;

export function AmanVoteLogo({
  size = 'md',
  variant = 'default',
  showText = true,
}: AmanVoteLogoProps) {
  const gradientId = `amanvote-fingerprint-${useId()}`;
  return (
    <span
      className="amanvote-logo"
      dir="ltr"
      aria-label="AmanVote"
      role="img"
      data-size={size}
      data-variant={variant}
    >
      <style>{styles}</style>
      <span className="amanvote-logo-icon">
        {size !== 'sm' && <span className="amanvote-glow" aria-hidden="true" />}
        <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" fill="none">
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop stopColor={variant === 'light' ? '#EDE6FC' : '#2B1B4F'} />
              <stop offset="45%" stopColor="#6A3FD1" />
              <stop offset="100%" stopColor="#E9B949" />
            </linearGradient>
          </defs>
          <g
            stroke={`url(#${gradientId})`}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {ridges.map((d, index) => (
              <path
                key={d}
                className="amanvote-ridge"
                d={d}
                pathLength="100"
                style={{ '--amanvote-ridge': index } as CSSProperties}
              />
            ))}
          </g>
        </svg>
      </span>
      {showText && (
        <span className="amanvote-wordmark" lang="en">
          Aman<span>Vote</span>
        </span>
      )}
    </span>
  );
}
