import React from 'react';
import { Download, X } from 'lucide-react';
import { isSafeMediaUrl } from '../../utils/formatters';

interface MediaLightboxProps {
  url: string;
  name: string;
  mimeType: string;
  onClose: () => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({ url, name, mimeType, onClose }) => {
  if (!isSafeMediaUrl(url)) return null;
  const isVideo = mimeType.startsWith('video/');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between px-5 py-3.5 text-white border-b border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-sm font-medium truncate max-w-md">{name}</span>
        <div className="flex items-center gap-2">
          <a
            href={url}
            download={name}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            Download
          </a>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 flex items-center justify-center p-6 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {isVideo ? (
          <video
            src={url}
            controls
            autoPlay
            className="max-h-full max-w-full rounded-lg shadow-2xl"
          />
        ) : (
          <img
            src={url}
            alt={name}
            referrerPolicy="no-referrer"
            className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
          />
        )}
      </div>
    </div>
  );
};
