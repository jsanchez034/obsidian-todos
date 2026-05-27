import type { PlanetAttrs } from "@/lib/cosmic-progress/hash-planet";

export interface LandedVistaProps {
  planetAttrs: PlanetAttrs;
  /**
   * When true (landing came from a live animation), the rocket plays its descent
   * animation instead of appearing at its resting position immediately.
   */
  fromAnimation?: boolean;
}

/**
 * Side-view alien-surface vista — displayed when state === LANDED.
 * Inline SVG composition: parameterized sky gradient + moons, fixed mountain
 * silhouette, foreground rocks, parked rocket.
 * Colors driven by PlanetAttrs.hue (HSL) and the curated palette.
 */
export function LandedVista({ planetAttrs, fromAnimation = false }: LandedVistaProps) {
  const { hue, moonAngles } = planetAttrs;

  // Sky colors derived from planet hue
  const skyTop = `hsl(${hue}, 50%, 8%)`;
  const skyMid = `hsl(${hue}, 55%, 18%)`;
  const skyHorizon = `hsl(${hue}, 60%, 28%)`;

  // Moon color: complementary tint (hue + 180)
  const moonColor = `hsl(${(hue + 180) % 360}, 30%, 75%)`;

  // Mountain silhouette: dark with a hint of the planet hue
  const mountainColor = `hsl(${hue}, 20%, 10%)`;
  const foregroundColor = `hsl(${hue}, 15%, 7%)`;

  // Rocket silhouette: bright silver to contrast against dark sky
  const rocketBody = `hsl(${hue}, 15%, 80%)`;
  const rocketAccent = `hsl(${hue}, 40%, 60%)`;
  const rocketFlame = `hsl(${(hue + 30) % 360}, 90%, 60%)`;

  return (
    <svg
      viewBox="0 0 600 800"
      preserveAspectRatio="xMidYMid slice"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
      }}
      aria-hidden="true"
    >
      <defs>
        {/* Sky gradient */}
        <linearGradient id="vista-sky-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="50%" stopColor={skyMid} />
          <stop offset="100%" stopColor={skyHorizon} />
        </linearGradient>
      </defs>

      {/* Sky */}
      <rect
        data-testid="vista-sky"
        x="0"
        y="0"
        width="600"
        height="800"
        fill="url(#vista-sky-grad)"
      />

      {/* Moons — positioned at hash-derived angles in the upper sky half */}
      {moonAngles.map((angle, i) => {
        // Convert angle to a screen-space position in the upper sky region
        const normalized = angle / 360;
        const mx = 60 + normalized * 480;
        const my = 80 + (i % 2 === 0 ? 0 : 40);
        const radius = i === 0 ? 22 : 14;
        return (
          <circle
            key={i}
            data-testid="vista-moon"
            cx={mx}
            cy={my}
            r={radius}
            fill={moonColor}
            opacity={0.85}
          />
        );
      })}

      {/* Background mountains — fixed composition, parameterized tint */}
      <g data-testid="vista-mountains">
        {/* Far mountain range */}
        <path
          d="M0,520 L60,380 L140,440 L220,340 L310,450 L380,360 L460,430 L540,370 L600,420 L600,600 L0,600 Z"
          fill={mountainColor}
          opacity={0.7}
        />
        {/* Mid mountain range */}
        <path
          d="M0,560 L80,450 L160,510 L260,420 L340,490 L420,430 L500,480 L600,450 L600,600 L0,600 Z"
          fill={mountainColor}
          opacity={0.9}
        />
        {/* Crystal spire accents */}
        <path d="M130,480 L145,410 L160,480 Z" fill={`hsl(${hue}, 50%, 55%)`} opacity={0.6} />
        <path d="M340,460 L358,385 L376,460 Z" fill={`hsl(${hue}, 50%, 55%)`} opacity={0.5} />
        <path d="M490,455 L502,395 L514,455 Z" fill={`hsl(${hue}, 50%, 55%)`} opacity={0.55} />
      </g>

      {/* Foreground ground / rocks */}
      <path
        d="M0,640 Q100,620 200,635 Q300,625 400,638 Q500,628 600,635 L600,800 L0,800 Z"
        fill={foregroundColor}
      />
      {/* Foreground rock clusters */}
      <ellipse cx="80" cy="650" rx="40" ry="18" fill={mountainColor} />
      <ellipse cx="520" cy="648" rx="48" ry="20" fill={mountainColor} />
      <ellipse cx="200" cy="658" rx="28" ry="12" fill={mountainColor} />
      <ellipse cx="420" cy="655" rx="35" ry="14" fill={mountainColor} />

      {/* ── Parked rocket ─────────────────────────────────────────────────────── */}
      {/* Positioned on foreground rocks, center of frame.
          CSS controls the transform (not the SVG attribute) so the landing
          animation can drive both X and Y without attribute conflicts. */}
      <g
        data-testid="vista-rocket"
        className={fromAnimation ? "vista-rocket-landing" : undefined}
      >
        {/* Engine bell */}
        <path d="M-12,90 Q-16,100 16,100 Q12,90 12,90 Z" fill={rocketAccent} />
        {/* Exhaust flame (small — parked) */}
        <ellipse cx="0" cy="105" rx="8" ry="6" fill={rocketFlame} opacity={0.7} />

        {/* Fuselage */}
        <rect x="-12" y="10" width="24" height="80" rx="3" fill={rocketBody} />

        {/* Nose cone */}
        <path d="M-12,10 Q0,-30 12,10 Z" fill={rocketBody} />

        {/* Window */}
        <circle cx="0" cy="30" r="7" fill={`hsl(${hue}, 70%, 60%)`} opacity={0.9} />
        <circle cx="0" cy="30" r="5" fill={`hsl(${hue}, 50%, 80%)`} opacity={0.6} />

        {/* Left fin */}
        <path d="M-12,70 L-28,90 L-12,90 Z" fill={rocketAccent} />
        {/* Right fin */}
        <path d="M12,70 L28,90 L12,90 Z" fill={rocketAccent} />

        {/* Stripe detail */}
        <rect x="-12" y="50" width="24" height="4" fill={rocketAccent} opacity={0.6} />
      </g>
    </svg>
  );
}
