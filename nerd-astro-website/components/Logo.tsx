/** Word mark: a tiny ringed planet + "nerd·astro". */
export default function Logo({ id = "lg" }: { id?: string }) {
  return (
    <span className="logo__in">
      <svg className="logo__mark" viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#38d3c5" /><stop offset=".5" stopColor="#ece6d9" /><stop offset="1" stopColor="#ff5b3a" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="7.5" fill={`url(#${id})`} />
        <ellipse cx="16" cy="16" rx="14" ry="4.6" fill="none" stroke={`url(#${id})`} strokeWidth="1.6" transform="rotate(-24 16 16)" />
      </svg>
      <span>nerd<span className="logo__dot">·</span>astro</span>
    </span>
  );
}
