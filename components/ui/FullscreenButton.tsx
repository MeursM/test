import React, { useState, useEffect, useCallback } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

interface FullscreenButtonProps {
  onBlockedNotice?: (message: string) => void;
  className?: string;
}

const getFullscreenElement = (): Element | null => {
  const doc = document as any;
  return (
    document.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement ||
    null
  );
};

export const FullscreenButton: React.FC<FullscreenButtonProps> = ({
  onBlockedNotice,
  className = ''
}) => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => !!getFullscreenElement());

  useEffect(() => {
    const sync = () => setIsFullscreen(!!getFullscreenElement());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    document.addEventListener('mozfullscreenchange', sync);
    document.addEventListener('MSFullscreenChange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      document.removeEventListener('mozfullscreenchange', sync);
      document.removeEventListener('MSFullscreenChange', sync);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as any;
    const docEl = document.documentElement as any;

    if (getFullscreenElement()) {
      try {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          doc.webkitExitFullscreen();
        }
      } catch {
        // Ignore exit errors
      }
      return;
    }

    try {
      if (docEl.requestFullscreen) {
        try {
          await docEl.requestFullscreen({ navigationUI: 'hide' });
        } catch {
          await docEl.requestFullscreen();
        }
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      } else {
        onBlockedNotice?.(
          'Your browser does not support web fullscreen here. Use "Add to Home Screen" in your browser menu for full-screen mode.'
        );
      }
    } catch {
      onBlockedNotice?.(
        'Fullscreen was blocked in this browser frame. Open the app URL directly in Chrome/Samsung Internet or use "Add to Home Screen".'
      );
    }
  }, [onBlockedNotice]);

  return (
    <button
      type="button"
      onClick={toggleFullscreen}
      aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
      title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
      className={`h-9 px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
        isFullscreen
          ? 'bg-war-red/20 border border-war-red/50 text-white'
          : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
      } ${className}`}
    >
      {isFullscreen ? (
        <Minimize2 className="w-4 h-4 shrink-0" />
      ) : (
        <Maximize2 className="w-4 h-4 shrink-0" />
      )}
      <span className="hidden md:inline">{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
    </button>
  );
};
