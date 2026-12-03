import { useId } from 'react';

export function LoginScene() {
  const paperMaskId = `auth-paper-${useId()}`;
  return (
    <svg focusable="false" viewBox="0 0 300 230" className="auth-ballot" aria-hidden="true">
      <defs>
        <mask id={paperMaskId} maskUnits="userSpaceOnUse" x="0" y="-50" width="300" height="132">
          <rect x="0" y="-50" width="300" height="132" fill="#fff" />
        </mask>
      </defs>
      <ellipse cx="150" cy="185" rx="120" ry="34" fill="#EDE6FC" />
      <ellipse cx="150" cy="178" rx="98" ry="27" fill="#fff" stroke="#C3B1F5" />
      <g className="auth-ballot-ring">
        <ellipse
          cx="150"
          cy="176"
          rx="108"
          ry="30"
          fill="none"
          stroke="#C3B1F5"
          strokeDasharray="4 6"
        />
      </g>
      <ellipse cx="150" cy="172" rx="62" ry="16" fill="#6A3FD1" className="auth-ballot-glow" />
      <polygon points="150,60 200,85 150,110 100,85" fill="#fff" stroke="#8A64E0" />
      <polygon points="100,85 150,110 150,165 100,140" fill="#EDE6FC" stroke="#8A64E0" />
      <polygon points="150,110 200,85 200,140 150,165" fill="#C3B1F5" stroke="#8A64E0" />
      <polygon points="136,82 150,75 164,82 150,89" fill="#2B1B4F" />
      <g transform="translate(112 118) skewY(26.5)">
        <rect width="30" height="18" rx="3" fill="#E9B949" />
        <text
          x="15"
          y="13"
          textAnchor="middle"
          fontSize="9"
          fontWeight="700"
          fill="#2B1B4F"
          direction="ltr"
          fontFamily="Inter, sans-serif"
          letterSpacing=".5"
        >
          VOTE
        </text>
      </g>
      <g mask={`url(#${paperMaskId})`}>
        <g className="auth-ballot-paper">
          <rect
            x="141"
            y="28"
            width="18"
            height="24"
            rx="2"
            fill="#fff"
            stroke="#6A3FD1"
            strokeWidth="1.5"
          />
          <path
            d="M145 40l3 3 6-6"
            stroke="#6A3FD1"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
        </g>
      </g>
      <g className="auth-f1">
        <circle cx="232" cy="62" r="15" fill="#E9B949" />
        <path
          d="M225 62l5 5 9-10"
          stroke="#2B1B4F"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g className="auth-f2">
        <rect x="40" y="52" width="44" height="30" rx="6" fill="#fff" stroke="#C3B1F5" />
        <rect x="48" y="70" width="6" height="7" fill="#C3B1F5" />
        <rect x="58" y="64" width="6" height="13" fill="#8A64E0" />
        <rect x="68" y="59" width="6" height="18" fill="#E9B949" />
      </g>
      <g className="auth-f3">
        <circle cx="248" cy="128" r="13" fill="#6A3FD1" />
        <rect x="242" y="126" width="12" height="9" rx="2" fill="#fff" />
        <path d="M244 126v-3a4 4 0 0 1 8 0v3" stroke="#fff" strokeWidth="2" fill="none" />
      </g>
      <g className="auth-f1">
        <rect x="34" y="112" width="40" height="20" rx="10" fill="#6A3FD1" />
        <text
          x="54"
          y="126"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#fff"
          direction="ltr"
          fontFamily="Inter, sans-serif"
          letterSpacing=".5"
        >
          VOTE
        </text>
      </g>
      <circle className="auth-f2" cx="270" cy="98" r="4" fill="#C3B1F5" />
      <circle className="auth-f3" cx="84" cy="160" r="5" fill="#8A64E0" />
    </svg>
  );
}

export function AuthBackdrop() {
  return (
    <svg
      focusable="false"
      viewBox="0 0 680 420"
      preserveAspectRatio="none"
      className="auth-backdrop"
      aria-hidden="true"
    >
      <polygon points="0,420 260,0 420,0 120,420" fill="#fff" opacity=".55" />
      <polygon points="420,420 640,0 680,0 680,420" fill="#EDE6FC" opacity=".45" />
      <polygon points="0,0 120,0 0,180" fill="#EDE6FC" opacity=".4" />
    </svg>
  );
}
