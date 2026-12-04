/** The app mark: the sun on the horizon, in the Golden hour colours. Same drawing as app/icon.svg. */
export function Logo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" className={`shrink-0 ${className}`}>
      <rect width="24" height="24" rx="6" fill="#c2410c" />
      <path d="M5 16a7 7 0 0 1 14 0z" fill="#ffd9a0" />
      <path d="M3.5 16h17" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 4.5v2M6.3 7.3l1.4 1.4M17.7 7.3l-1.4 1.4" stroke="#ffd9a0" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
