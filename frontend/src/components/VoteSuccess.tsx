import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { House, LogOut } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

const RAYS = Array.from({ length: 16 }, (_, i) => {
  const a = (i * 22.5 * Math.PI) / 180,
    a2 = a + 0.09;
  return `M170 244 L${170 + Math.cos(a) * 150} ${244 + Math.sin(a) * 150} L${170 + Math.cos(a2) * 150} ${244 + Math.sin(a2) * 150}Z`;
});
const STARS = [
  [60, 150],
  [285, 140],
  [45, 230],
  [300, 225],
  [90, 95],
  [255, 80],
] as const;
const COLORS = ['#E9B949', '#F0CF7A', '#6A3FD1', '#8A64E0', '#C3B1F5', '#E9B949'];
interface Piece {
  kind: number;
  fill: string;
  radius?: string;
  x: number;
  y: number;
  rotation: number;
  delay: string;
}
function createParticles() {
  const burst: Piece[] = Array.from({ length: 36 }, (_, i) => {
    const kind = i % 4,
      radius = kind >= 2 ? (2 + Math.random() * 2.5).toFixed(1) : undefined;
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3,
      d = 70 + Math.random() * 120;
    return {
      kind,
      radius,
      fill: COLORS[i % COLORS.length] ?? '#E9B949',
      x: Math.round(Math.cos(a) * d),
      y: Math.round(Math.sin(a) * d),
      rotation: Math.round(Math.random() * 540 - 270),
      delay: (3.35 + Math.random() * 0.35).toFixed(2) + 's',
    };
  });
  const rising = Array.from({ length: 8 }, () => ({
    x: 110 + Math.random() * 120,
    y: 230 + Math.random() * 20,
  }));
  return { burst, rising };
}
function BurstPiece({ piece }: { piece: Piece }) {
  const props = {
    fill: piece.fill,
    className: 'vs-burst',
    style: {
      '--x': piece.x + 'px',
      '--y': piece.y + 'px',
      '--r': piece.rotation + 'deg',
      transformOrigin: '170px 244px',
      animationDelay: piece.delay,
    } as CSSProperties,
  };
  if (piece.kind === 0) return <path {...props} d="M170 236l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />;
  if (piece.kind === 1) return <rect {...props} x="166" y="238" width="7" height="11" rx="1.5" />;
  return <circle {...props} cx="170" cy="244" r={piece.radius} />;
}

/** Presentation only. Mount this exclusively behind the existing confirmed-success guard. */
export function VoteSuccess({ onLogout }: { onLogout: () => void }) {
  const { t } = useI18n();
  const titleId = useId();
  const stage = useRef<HTMLElement>(null);
  // Random reference particles are created once per entry, never during a language re-render.
  const [particles] = useState(createParticles);
  useLayoutEffect(() => {
    const element = stage.current;
    const main = element?.closest<HTMLElement>('.page-content');
    const workspace = main?.parentElement;
    if (!element || !main || !workspace) return;
    const chrome = Array.from(workspace.children).filter((child) => child !== main);
    const measure = () => {
      const padding = getComputedStyle(main);
      const chromeHeight = chrome.reduce(
        (total, child) => total + child.getBoundingClientRect().height,
        0,
      );
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      const available = Math.max(
        0,
        viewport -
          chromeHeight -
          parseFloat(padding.paddingTop) -
          parseFloat(padding.paddingBottom),
      );
      element.style.setProperty('--vs-available', available + 'px');
    };
    measure();
    document.scrollingElement?.scrollTo?.({ top: 0, behavior: 'instant' });
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    chrome.forEach((child) => observer?.observe(child));
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, []);
  return (
    <section ref={stage} className="vote-celebration" aria-labelledby={titleId}>
      <div className="vs-artwork">
        <svg className="vs-svg" viewBox="0 0 340 340" focusable="false" aria-hidden="true">
          <g className="vs-rays">
            <g className="vs-rays-inner">
              {RAYS.map((d, i) => (
                <path key={i} d={d} fill={i % 2 ? '#E9B949' : '#C3B1F5'} opacity=".35" />
              ))}
            </g>
          </g>

          <ellipse
            className="vs-glow"
            cx="170"
            cy="270"
            rx="95"
            ry="34"
            fill="#E9B949"
            style={{ filter: 'blur(14px)' }}
          />

          <circle
            className="vs-ring"
            cx="170"
            cy="244"
            r="30"
            fill="none"
            stroke="#E9B949"
            strokeWidth="3"
            style={{ animationDelay: '3.35s' }}
          />
          <circle
            className="vs-ring"
            cx="170"
            cy="244"
            r="30"
            fill="none"
            stroke="#8A64E0"
            strokeWidth="2"
            style={{ animationDelay: '3.55s' }}
          />
          <circle
            className="vs-ring"
            cx="170"
            cy="244"
            r="30"
            fill="none"
            stroke="#E9B949"
            strokeWidth="1.5"
            style={{ animationDelay: '3.75s' }}
          />

          <g className="vs-box">
            <ellipse cx="170" cy="306" rx="92" ry="20" fill="#EDE6FC" />
            <polygon points="170,228 222,252 170,276 118,252" fill="#fff" stroke="#8A64E0" />
            <polygon points="118,252 170,276 170,324 118,300" fill="#EDE6FC" stroke="#8A64E0" />
            <polygon points="170,276 222,252 222,300 170,324" fill="#C3B1F5" stroke="#8A64E0" />
            <polygon points="156,250 170,243 184,250 170,257" fill="#2B1B4F" />
            <g transform="translate(130 280) skewY(26.5)">
              <rect width="30" height="16" rx="3" fill="#E9B949" />
              <text
                x="15"
                y="12"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="#2B1B4F"
                fontFamily="Inter, sans-serif"
                direction="ltr"
                letterSpacing=".5"
              >
                VOTE
              </text>
            </g>
          </g>

          <g className="vs-particles">
            {particles.burst.map((piece, i) => (
              <BurstPiece key={i} piece={piece} />
            ))}
            {particles.rising.map((point, i) => (
              <circle
                key={'rise-' + i}
                cx={point.x}
                cy={point.y}
                r="2.5"
                fill={i % 2 ? '#E9B949' : '#C3B1F5'}
                className="vs-rise"
                style={{ animationDelay: (3.6 + i * 0.18).toFixed(2) + 's' }}
              />
            ))}
            {STARS.map(([x, y], i) => (
              <path
                key={'star-' + i}
                d={`M${x} ${y - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`}
                fill={i % 2 ? '#C3B1F5' : '#E9B949'}
                className="vs-twinkle"
                style={{
                  transformOrigin: x + 'px ' + y + 'px',
                  animationDelay: (3.6 + i * 0.2).toFixed(2) + 's',
                }}
              />
            ))}
          </g>

          <g className="vs-badge">
            <circle cx="170" cy="200" r="20" fill="#E9B949" stroke="#fff" strokeWidth="4" />
            <path
              d="M161 200l6 6 12-13"
              stroke="#2B1B4F"
              strokeWidth="3.5"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          <g className="vs-envelope">
            <g className="vs-shake">
              <rect x="100" y="85" width="140" height="90" rx="8" fill="#4A2A9A" />
              <g className="vs-paper">
                <rect x="116" y="60" width="108" height="70" rx="5" fill="#fff" stroke="#C3B1F5" />
                <rect x="128" y="72" width="60" height="6" rx="3" fill="#EDE6FC" />
                <rect x="128" y="84" width="42" height="6" rx="3" fill="#EDE6FC" />
                <circle cx="206" cy="80" r="9" fill="#6A3FD1" />
                <path
                  d="M201 80l3.5 3.5 6.5-7"
                  stroke="#fff"
                  strokeWidth="2.4"
                  fill="none"
                  strokeLinecap="round"
                />
              </g>
              <path
                d="M100 93 L170 140 L240 93 V167 a8 8 0 0 1 -8 8 H108 a8 8 0 0 1 -8 -8Z"
                fill="#6A3FD1"
              />
              <path d="M100 175 L160 128 M240 175 L180 128" stroke="#5631B8" strokeWidth="2" />
              <path
                className="vs-flap"
                d="M100 85 a8 8 0 0 1 8 0 H232 a8 8 0 0 1 8 0 L170 130Z"
                fill="#8A64E0"
                stroke="#7B4FE0"
              />
              <circle
                className="vs-ripple"
                cx="170"
                cy="118"
                r="20"
                fill="none"
                stroke="#E9B949"
                strokeWidth="3"
              />
              <g className="vs-seal">
                <circle cx="170" cy="118" r="21" fill="#E9B949" />
                <circle
                  cx="170"
                  cy="118"
                  r="17"
                  fill="none"
                  stroke="#C99A2E"
                  strokeWidth="1.5"
                  strokeDasharray="2 3"
                />
                <g
                  fill="none"
                  stroke="#2B1B4F"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  transform="translate(170 118) scale(.26) translate(-50 -52)"
                >
                  <path
                    className="vs-ridge"
                    pathLength="30"
                    style={{ animationDelay: '1.9s' }}
                    d="M47 52a3 3 0 0 1 6 0v10c0 4-1 7-3 10"
                  />
                  <path
                    className="vs-ridge"
                    pathLength="30"
                    style={{ animationDelay: '1.97s' }}
                    d="M41 54a9 9 0 0 1 18 0v8c0 6-2 11-5 15"
                  />
                  <path
                    className="vs-ridge"
                    pathLength="30"
                    style={{ animationDelay: '2.04s' }}
                    d="M35 56a15 15 0 0 1 30 0v5c0 8-2 15-6 21"
                  />
                  <path
                    className="vs-ridge"
                    pathLength="30"
                    style={{ animationDelay: '2.11s' }}
                    d="M29 58a21 21 0 0 1 42 0v3c0 9-2 17-5 24"
                  />
                  <path
                    className="vs-ridge"
                    pathLength="30"
                    style={{ animationDelay: '2.18s' }}
                    d="M23 54a27 27 0 0 1 54 0v5c0 8-1 15-3 22"
                  />
                  <path
                    className="vs-ridge"
                    pathLength="30"
                    style={{ animationDelay: '2.25s' }}
                    d="M18 44a33 33 0 0 1 64 0"
                  />
                  <path
                    className="vs-ridge"
                    pathLength="30"
                    style={{ animationDelay: '2.32s' }}
                    d="M25 27a37 37 0 0 1 50 0"
                  />
                </g>
              </g>
            </g>
          </g>
        </svg>
      </div>
      <div className="vs-copy" role="status" aria-live="polite">
        <h1 id={titleId} className="vs-title">
          {t('sealedVoteTitle')}
        </h1>
        <p className="vs-description">{t('sealedVoteDescription')}</p>
      </div>
      <div className="vs-actions">
        <Link className="vs-button" to="/voter">
          <House size={20} aria-hidden="true" />
          {t('backToHome')}
        </Link>
        <button type="button" className="vs-button vs-button-outline" onClick={onLogout}>
          <LogOut size={20} aria-hidden="true" />
          {t('logout')}
        </button>
      </div>
    </section>
  );
}
