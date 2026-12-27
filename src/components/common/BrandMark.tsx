import React from 'react';

export const BRAND_LOGOS = {
  docHorizontal: '/assets/logos/meldkin-doc-horizontal.png',
  colorDark: '/assets/logos/meldkin-color-dark.png',
  monoDark: '/assets/logos/meldkin-mono-dark.png',
  fullDark: '/assets/logos/meldkin-full-dark.png',
  docCircle: '/assets/logos/meldkin-doc-circle.png',
  circleDark: '/assets/logos/meldkin-circle-dark.png',
  miniDark: '/assets/logos/meldkin-mini.png',
} as const;

interface BrandMarkProps {
  onClick?: () => void;
  showIcon?: boolean;
  tone?: 'auto' | 'light';
  size?: 'sm' | 'md' | 'lg';
  variant?: 'horizontal' | 'full' | 'circle' | 'mini';
  className?: string;
}

/**
 * Tightly trimmed official MELDKIN logos sized proportionally across every theme
 * while preserving the original purple-blue-cyan brand colors.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({
  onClick,
  tone = 'auto',
  size = 'md',
  variant = 'horizontal',
  className = '',
}) => {
  // After trimming empty margins, horizontal aspect ratio is ~5.3:1 (1491x280)
  // so h-7 (28px) renders ~149px wide, h-8 (32px) ~170px wide, h-9 (36px) ~191px wide.
  const sizeClass =
    variant === 'circle' || variant === 'mini'
      ? size === 'sm'
        ? 'w-10 h-10'
        : size === 'lg'
          ? 'w-20 h-20'
          : 'w-12 h-12'
      : variant === 'full'
        ? size === 'sm'
          ? 'h-9 w-auto'
          : size === 'lg'
            ? 'h-14 sm:h-16 w-auto'
            : 'h-11 w-auto'
        : size === 'sm'
          ? 'h-[26px] sm:h-7 w-auto'
          : size === 'lg'
            ? 'h-10 sm:h-11 w-auto'
            : 'h-8 sm:h-[34px] w-auto';

  const renderLogos = () => {
    if (variant === 'mini') {
      return (
        <img
          src={BRAND_LOGOS.miniDark}
          alt="MELDKIN"
          className={`${sizeClass} rounded-xl object-contain shrink-0 ${className}`}
        />
      );
    }

    if (variant === 'circle') {
      if (tone === 'light') {
        return (
          <img
            src={BRAND_LOGOS.circleDark}
            alt="MELDKIN"
            className={`${sizeClass} rounded-full object-contain shrink-0 mix-blend-screen ${className}`}
          />
        );
      }
      return (
        <>
          <img
            src={BRAND_LOGOS.docCircle}
            alt="MELDKIN"
            className={`${sizeClass} rounded-full object-contain shrink-0 mix-blend-multiply block dark:hidden ${className}`}
          />
          <img
            src={BRAND_LOGOS.circleDark}
            alt="MELDKIN"
            className={`${sizeClass} rounded-full object-contain shrink-0 mix-blend-screen hidden dark:block ${className}`}
          />
        </>
      );
    }

    if (variant === 'full') {
      if (tone === 'light') {
        return (
          <img
            src={BRAND_LOGOS.fullDark}
            alt="MELDKIN — Different worlds. One community."
            className={`${sizeClass} object-contain shrink-0 mix-blend-screen ${className}`}
          />
        );
      }
      return (
        <>
          <img
            src={BRAND_LOGOS.docHorizontal}
            alt="MELDKIN"
            className={`${sizeClass} object-contain shrink-0 mix-blend-multiply block dark:hidden ${className}`}
          />
          <img
            src={BRAND_LOGOS.fullDark}
            alt="MELDKIN"
            className={`${sizeClass} object-contain shrink-0 mix-blend-screen hidden dark:block ${className}`}
          />
        </>
      );
    }

    // Horizontal lockup: always preserves the original purple-blue-cyan gradient mark on every theme
    if (tone === 'light') {
      return (
        <img
          src={BRAND_LOGOS.colorDark}
          alt="MELDKIN"
          className={`${sizeClass} object-contain shrink-0 ${className}`}
        />
      );
    }

    return (
      <>
        <img
          src={BRAND_LOGOS.docHorizontal}
          alt="MELDKIN"
          className={`${sizeClass} object-contain shrink-0 mix-blend-multiply block dark:hidden ${className}`}
        />
        <img
          src={BRAND_LOGOS.colorDark}
          alt="MELDKIN"
          className={`${sizeClass} object-contain shrink-0 hidden dark:block ${className}`}
        />
      </>
    );
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink rounded-md cursor-pointer shrink-0"
        aria-label="MELDKIN Home"
      >
        {renderLogos()}
      </button>
    );
  }

  return <span className="inline-flex items-center shrink-0">{renderLogos()}</span>;
};
