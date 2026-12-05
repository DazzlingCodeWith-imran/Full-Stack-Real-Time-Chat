import React, { useState } from 'react';
import { getInitials, isSafeMediaUrl } from '../../utils/formatters';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  showPresence?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
};

const DOT_MAP = {
  xs: 'h-2 w-2',
  sm: 'h-2.5 w-2.5',
  md: 'h-3 w-3',
  lg: 'h-3.5 w-3.5',
  xl: 'h-4 w-4',
};

const PALETTE = [
  'bg-teal-600 text-white',
  'bg-slate-700 text-white',
  'bg-cyan-700 text-white',
  'bg-emerald-700 text-white',
  'bg-indigo-700 text-white',
  'bg-amber-700 text-white',
];

function pickColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  isOnline = false,
  showPresence = false,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const validSrc = src && !failed && isSafeMediaUrl(src) ? src : '';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {validSrc ? (
        <img
          src={validSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${SIZE_MAP[size]} rounded-full object-cover border border-slate-200 dark:border-slate-700`}
        />
      ) : (
        <div
          className={`${SIZE_MAP[size]} ${pickColor(name)} rounded-full flex items-center justify-center font-semibold tracking-tight select-none`}
          aria-label={name}
        >
          {getInitials(name)}
        </div>
      )}
      {showPresence && isOnline && (
        <span
          title="Online"
          className={`absolute bottom-0 right-0 ${DOT_MAP[size]} rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900`}
        />
      )}
    </div>
  );
};
