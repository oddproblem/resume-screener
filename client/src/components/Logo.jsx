import { useId } from 'react';

/**
 * HRez brand mark: a bold white "H" on a violet-to-cyan gradient squircle, with a spark.
 * The same artwork lives in /public/favicon.svg — keep the two in sync.
 */
export function LogoMark({ size = 32, title = 'HRez' }) {
  const uid = useId().replace(/:/g, '');
  const bg = `hrez-bg-${uid}`;
  const shine = `hrez-shine-${uid}`;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title} style={{ flexShrink: 0, display: 'block' }}>
      <defs>
        <linearGradient id={bg} x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#A855F7" />
          <stop offset="0.5" stopColor="#6366F1" />
          <stop offset="1" stopColor="#06B6D4" />
        </linearGradient>
        <linearGradient id={shine} x1="0" y1="0" x2="0" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#${bg})`} />
      <path d="M18 0h28a18 18 0 0 1 18 18v8C46 34 18 34 0 26v-8A18 18 0 0 1 18 0z" fill={`url(#${shine})`} />
      <rect x="15" y="15" width="8" height="34" rx="4" fill="#fff" />
      <rect x="41" y="15" width="8" height="34" rx="4" fill="#fff" />
      <rect x="19" y="28.5" width="26" height="7.5" rx="3.75" fill="#fff" />
      <path d="M53 6.5l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#fff" />
    </svg>
  );
}

export default function Logo({ size = 30, showWordmark = true }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
      <LogoMark size={size} />
      {showWordmark && (
        <span className="hrez-wordmark" style={{ fontSize: size * 0.68 }}>
          HR<span className="hrez-wordmark-accent">ez</span>
        </span>
      )}
    </span>
  );
}
