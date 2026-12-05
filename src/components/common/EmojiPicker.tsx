import React, { useState } from 'react';
import { Search } from 'lucide-react';

const EMOJI_CATEGORIES: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Quick',
    emojis: ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉', '👏', '✅', '💯', '🚀'],
  },
  {
    label: 'Smileys',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😊', '😇', '🙂', '😉', '😌',
      '😍', '🥰', '😘', '😋', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳',
      '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '😣', '😖', '😫', '😩', '🥺',
      '😭', '😤', '😠', '🤯', '😳', '🥵', '🥶', '😱', '😨', '🤗', '🤔', '🤫',
    ],
  },
  {
    label: 'Gestures',
    emojis: [
      '👋', '🤚', '🖐️', '✋', '👌', '🤌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙',
      '👈', '👉', '👆', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏',
      '🙌', '👐', '🤲', '🤝', '🙏', '💪',
    ],
  },
  {
    label: 'Objects',
    emojis: [
      '💡', '📌', '📎', '📁', '📅', '📝', '💻', '📱', '🎧', '📷', '🎥', '☕',
      '🍕', '🌟', '⚡', '🎯', '🏆', '🔒', '🔑', '🛠️', '📊', '📈', '💬', '✨',
    ],
  },
];

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  compact?: boolean;
}

export const EmojiPicker: React.FC<EmojiPickerProps> = ({ onSelect, compact = false }) => {
  const [activeTab, setActiveTab] = useState(0);
  const [search, setSearch] = useState('');

  if (compact) {
    return (
      <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 shadow-lg">
        {EMOJI_CATEGORIES[0].emojis.slice(0, 7).map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSelect(emoji)}
            className="h-7 w-7 rounded-lg text-base hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center"
          >
            {emoji}
          </button>
        ))}
      </div>
    );
  }

  const displayed = search.trim()
    ? EMOJI_CATEGORIES.flatMap((c) => c.emojis)
    : EMOJI_CATEGORIES[activeTab].emojis;

  return (
    <div className="w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
      <div className="p-2 border-b border-slate-100 dark:border-slate-800">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter emojis..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
          />
        </div>
      </div>

      {!search.trim() && (
        <div className="flex border-b border-slate-100 dark:border-slate-800 px-2 pt-1.5 gap-1">
          {EMOJI_CATEGORIES.map((cat, idx) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => setActiveTab(idx)}
              className={`px-2.5 py-1 text-xs font-medium rounded-t-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === idx
                  ? 'text-teal-600 dark:text-teal-400 border-b-2 border-teal-600 dark:border-teal-400'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      )}

      <div className="p-2.5 grid grid-cols-8 gap-1 max-h-52 overflow-y-auto">
        {displayed.map((emoji, idx) => (
          <button
            key={`${emoji}-${idx}`}
            type="button"
            onClick={() => onSelect(emoji)}
            className="h-8 w-8 rounded-lg text-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
};
