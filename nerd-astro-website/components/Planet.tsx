/** A drawn (CSS) gas giant used as an illustration: bands, a red spot, limb darkening.
 *  `blur` and `jitter` imitate seeing; `sharp` adds the wavelet-like local contrast. */
export default function Planet({ blur = 0, sharp = false, className = '', style }: {
  blur?: number; sharp?: boolean; className?: string; style?: React.CSSProperties;
}) {
  return (
    <span className={`planet${sharp ? ' planet--sharp' : ''} ${className}`} style={{ ['--pb' as string]: `${blur}px`, ...style }} aria-hidden="true">
      <i className="planet__spot" />
    </span>
  );
}
