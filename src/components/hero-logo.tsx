import type { ReactNode } from "react";

export interface HeroLogoProps {
  className?: string;
}

export interface HomeBrandLockupProps {
  subtitle?: ReactNode | undefined;
}

/** Hero MotoCorp emblem with paired white and Hero-Red hover transition classes. */
export function HeroLogo({ className = "h-12 w-12 shrink-0" }: HeroLogoProps) {
  return (
    <svg
      role="img"
      aria-label="Hero logo"
      viewBox="-8 0 41 41"
      className={`hero-logo ${className}`.trim()}
    >
      <path
        className="hero-logo-white"
        d="M24.5705 7.06641L15.625 0.335938V19.5074L24.5705 13.1919V7.06641Z"
      />
      <path
        className="hero-logo-white"
        d="M24.5705 34.4812V21.3125L15.625 27.8618L24.5705 34.4812Z"
      />
      <path
        className="hero-logo-red"
        d="M0.00390625 33.7114L8.95224 40.3338V12.918L0.00390625 6.1875V33.7114Z"
      />
    </svg>
  );
}

/** Animated Home header brand lockup combining the Hero emblem and showroom title. */
export function HomeBrandLockup({ subtitle }: HomeBrandLockupProps) {
  return (
    <div className="home-header-brand">
      <div className="home-brand-lockup">
        <div className="home-brand-emblem">
          <HeroLogo className="h-10 w-10 sm:h-11 sm:w-11 shrink-0" />
        </div>
        <div className="flex min-w-0 flex-col items-start">
          <div className="eyebrow home-brand-eyebrow">YOUR SHOWROOM, AT A GLANCE</div>
          <h1 className="home-brand-title">Shree Falodi Automobile</h1>
        </div>
      </div>
      {subtitle && <p className="subtitle mt-2.5">{subtitle}</p>}
    </div>
  );
}
