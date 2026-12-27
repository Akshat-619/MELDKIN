import React, { useEffect, useState } from 'react';

interface AvatarProps {
  name: string;
  initials: string;
  src?: string;
  toneClass?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-10 h-10 text-xs',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  initials,
  src,
  toneClass = 'bg-navy-900 text-white',
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover object-top shrink-0 bg-slate-200 ${className}`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={`${SIZE_CLASSES[size]} ${toneClass} rounded-full inline-flex items-center justify-center font-display font-semibold tracking-tight shrink-0 select-none ${className}`}
    >
      {initials}
    </span>
  );
};
