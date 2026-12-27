import React from 'react';

export interface ChatStickerDef {
  id: string;
  label: string;
  emoji: string;
  sublabel: string;
  pack: 'vibes' | 'reactions' | 'hype' | 'night';
  bg: string;
  accent: string;
  textColor: string;
}

export const STICKER_PACK_META: Array<{ id: ChatStickerDef['pack']; label: string }> = [
  { id: 'vibes', label: 'Vibes' },
  { id: 'reactions', label: 'Reactions' },
  { id: 'hype', label: 'Hype' },
  { id: 'night', label: 'Late night' },
];

export const CHAT_STICKERS: ChatStickerDef[] = [
  // Vibes
  {
    id: 'vibes_on_my_way',
    label: 'OMW',
    sublabel: 'On my way',
    emoji: '🏃',
    pack: 'vibes',
    bg: 'from-amber-400 via-orange-400 to-rose-500',
    accent: 'border-amber-200/80',
    textColor: 'text-white',
  },
  {
    id: 'vibes_chillin',
    label: 'CHILL',
    sublabel: 'Easy mode',
    emoji: '😌',
    pack: 'vibes',
    bg: 'from-teal-500 via-emerald-500 to-cyan-600',
    accent: 'border-emerald-200/70',
    textColor: 'text-white',
  },
  {
    id: 'vibes_brb',
    label: 'BRB',
    sublabel: 'Back in 5',
    emoji: '☕',
    pack: 'vibes',
    bg: 'from-stone-700 via-neutral-800 to-zinc-900',
    accent: 'border-stone-400/60',
    textColor: 'text-amber-200',
  },
  {
    id: 'vibes_lock_in',
    label: 'LOCK IN',
    sublabel: 'Focus up',
    emoji: '🎧',
    pack: 'vibes',
    bg: 'from-indigo-600 via-blue-600 to-sky-500',
    accent: 'border-sky-200/70',
    textColor: 'text-white',
  },
  // Reactions
  {
    id: 'react_big_w',
    label: 'BIG W',
    sublabel: 'Absolute win',
    emoji: '🏆',
    pack: 'reactions',
    bg: 'from-emerald-500 via-green-500 to-teal-600',
    accent: 'border-lime-200/80',
    textColor: 'text-white',
  },
  {
    id: 'react_no_cap',
    label: 'REAL',
    sublabel: '100% facts',
    emoji: '💯',
    pack: 'reactions',
    bg: 'from-rose-500 via-red-500 to-orange-500',
    accent: 'border-rose-200/80',
    textColor: 'text-white',
  },
  {
    id: 'react_mind_blown',
    label: 'WHOA',
    sublabel: 'No way',
    emoji: '🤯',
    pack: 'reactions',
    bg: 'from-fuchsia-600 via-purple-600 to-indigo-600',
    accent: 'border-fuchsia-200/70',
    textColor: 'text-white',
  },
  {
    id: 'react_dead',
    label: 'LMAO',
    sublabel: 'Too funny',
    emoji: '😂',
    pack: 'reactions',
    bg: 'from-yellow-400 via-amber-400 to-orange-400',
    accent: 'border-yellow-100',
    textColor: 'text-neutral-950',
  },
  // Hype
  {
    id: 'hype_lets_go',
    label: 'LET’S GO',
    sublabel: 'Queue up',
    emoji: '🔥',
    pack: 'hype',
    bg: 'from-orange-500 via-red-500 to-pink-600',
    accent: 'border-orange-200/80',
    textColor: 'text-white',
  },
  {
    id: 'hype_gg',
    label: 'GG WP',
    sublabel: 'Good game',
    emoji: '🎮',
    pack: 'hype',
    bg: 'from-violet-600 via-indigo-600 to-blue-700',
    accent: 'border-violet-200/70',
    textColor: 'text-white',
  },
  {
    id: 'hype_drop_in',
    label: 'VC?',
    sublabel: 'Hop in room',
    emoji: '🎙️',
    pack: 'hype',
    bg: 'from-cyan-500 via-sky-500 to-blue-600',
    accent: 'border-cyan-200/80',
    textColor: 'text-white',
  },
  {
    id: 'hype_clutch',
    label: 'CLUTCH',
    sublabel: 'Clean play',
    emoji: '⚡',
    pack: 'hype',
    bg: 'from-amber-400 via-yellow-500 to-lime-500',
    accent: 'border-yellow-100',
    textColor: 'text-neutral-950',
  },
  // Late night
  {
    id: 'night_lofi',
    label: 'LO-FI',
    sublabel: 'Soft beats',
    emoji: '🌙',
    pack: 'night',
    bg: 'from-slate-900 via-indigo-950 to-violet-950',
    accent: 'border-indigo-300/50',
    textColor: 'text-indigo-100',
  },
  {
    id: 'night_movie',
    label: 'WATCH',
    sublabel: 'Movie night',
    emoji: '🍿',
    pack: 'night',
    bg: 'from-rose-900 via-red-900 to-amber-900',
    accent: 'border-amber-300/50',
    textColor: 'text-amber-100',
  },
  {
    id: 'night_sleep',
    label: 'GN',
    sublabel: 'Catch you tmr',
    emoji: '😴',
    pack: 'night',
    bg: 'from-blue-950 via-slate-900 to-neutral-950',
    accent: 'border-sky-300/40',
    textColor: 'text-sky-100',
  },
  {
    id: 'night_stars',
    label: 'QUIET',
    sublabel: 'Stargazing',
    emoji: '✨',
    pack: 'night',
    bg: 'from-zinc-900 via-purple-950 to-slate-950',
    accent: 'border-purple-300/50',
    textColor: 'text-purple-100',
  },
];

export function getStickerByUrl(mediaUrl: string): ChatStickerDef | null {
  if (!mediaUrl.startsWith('sticker:')) return null;
  const id = mediaUrl.slice('sticker:'.length);
  return CHAT_STICKERS.find((s) => s.id === id) || null;
}

export function buildStickerUrl(id: string): string {
  return `sticker:${id}`;
}

export const ChatStickerBadge: React.FC<{
  sticker: ChatStickerDef;
  size?: 'sm' | 'md' | 'lg';
}> = ({ sticker, size = 'md' }) => {
  const dims =
    size === 'sm'
      ? 'w-16 h-16 p-1.5 rounded-2xl'
      : size === 'lg'
        ? 'w-32 h-32 p-3 rounded-[26px]'
        : 'w-24 h-24 p-2.5 rounded-[22px]';
  const emojiSize = size === 'sm' ? 'text-2xl' : size === 'lg' ? 'text-5xl' : 'text-4xl';
  const labelSize =
    size === 'sm'
      ? 'text-[9px] tracking-[0.12em]'
      : size === 'lg'
        ? 'text-[11px] tracking-[0.16em]'
        : 'text-[10px] tracking-[0.14em]';

  return (
    <div
      className={`relative select-none overflow-hidden bg-gradient-to-br ${sticker.bg} border-2 ${sticker.accent} shadow-md flex flex-col items-center justify-center gap-0.5 rotate-[-2deg] hover:rotate-0 transition-transform ${dims}`}
      role="img"
      aria-label={`${sticker.label} — ${sticker.sublabel}`}
    >
      <div className="pointer-events-none absolute -top-4 -right-4 w-12 h-12 rounded-full bg-white/20 blur-md" />
      <span className={`${emojiSize} leading-none drop-shadow-sm`}>{sticker.emoji}</span>
      <span className={`font-display font-extrabold uppercase leading-none ${labelSize} ${sticker.textColor}`}>
        {sticker.label}
      </span>
      {size !== 'sm' && (
        <span className={`text-[9px] font-medium opacity-80 leading-none truncate max-w-full ${sticker.textColor}`}>
          {sticker.sublabel}
        </span>
      )}
    </div>
  );
};
