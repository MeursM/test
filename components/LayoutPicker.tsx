import React, { useState, useEffect } from 'react';
import { Camera, Check, Expand, Map as MapIcon, X } from 'lucide-react';
import { Edition, ForceDisposition } from '../types';
import { LAYOUTS_10TH, getLayoutOptions11th } from '../constants';
import { ARTerrainOverlay } from './ARTerrainOverlay';

interface LayoutPickerProps {
  edition: Edition;
  value?: string;
  p1ForceDisposition?: ForceDisposition;
  p2ForceDisposition?: ForceDisposition;
  onChange: (layout: string) => void;
}

export const LayoutPicker: React.FC<LayoutPickerProps> = ({
  edition,
  value = '',
  p1ForceDisposition,
  p2ForceDisposition,
  onChange
}) => {
  const [zoomed, setZoomed] = useState<{ label: string; imageUrl: string } | null>(null);
  const [arTarget, setArTarget] = useState<{ label: string; imageUrl: string } | null>(null);

  useEffect(() => {
    if (!zoomed || arTarget) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [zoomed, arTarget]);

  const options11th =
    edition === '11th'
      ? getLayoutOptions11th(p1ForceDisposition, p2ForceDisposition)
      : [];

  return (
    <div className="bg-war-dark/60 border border-white/10 rounded-xl p-3 sm:p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <MapIcon className="w-3.5 h-3.5 text-war-red shrink-0" />
            <span>Terrain Layout</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {edition === '11th'
              ? 'Official Chapter Approved 2026–27 layouts · Shown in History Scorecard'
              : 'Optional · Record the terrain layout played for this match'}
          </p>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[11px] text-slate-400 hover:text-white px-2.5 min-h-[32px] rounded-lg border border-white/10 bg-war-surface shrink-0 transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      {edition === '11th' ? (
        options11th.length === 0 ? (
          <div className="text-xs text-slate-400 bg-war-surface/60 border border-white/10 rounded-lg px-3.5 py-3">
            Select both Force Dispositions above to preview Layouts A, B, and C.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {options11th.map(opt => {
              const isSelected = value === opt.id;
              return (
                <div
                  key={opt.id}
                  className={`rounded-xl border overflow-hidden transition-colors flex flex-col ${
                    isSelected
                      ? 'bg-war-red/10 border-war-red ring-1 ring-war-red/40'
                      : 'bg-war-surface border-white/10 hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onChange(isSelected ? '' : opt.id)}
                    className="relative aspect-[3/4] w-full overflow-hidden bg-white text-left"
                  >
                    <img
                      src={opt.imageUrl}
                      alt={opt.label}
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                    {isSelected && (
                      <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-war-red text-white flex items-center justify-center shadow">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                  <div className="border-t border-white/10 p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => onChange(isSelected ? '' : opt.id)}
                      className={`text-xs font-semibold w-full text-center leading-tight min-h-[22px] ${
                        isSelected ? 'text-white' : 'text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        aria-label={`Open AR alignment for ${opt.label}`}
                        onClick={() => setArTarget({ label: opt.label, imageUrl: opt.imageUrl })}
                        className="min-h-[32px] rounded-md bg-white/5 hover:bg-war-red/20 border border-white/10 text-[11px] font-medium text-slate-200 hover:text-white flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <Camera className="w-3 h-3 shrink-0" />
                        <span>AR</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Zoom ${opt.label}`}
                        onClick={() => setZoomed({ label: opt.label, imageUrl: opt.imageUrl })}
                        className="min-h-[32px] rounded-md bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-200 hover:text-white flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <Expand className="w-3 h-3 shrink-0" />
                        <span className="hidden sm:inline">Zoom</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {LAYOUTS_10TH.map(layout => {
            const isSelected = value === layout;
            return (
              <button
                key={layout}
                type="button"
                onClick={() => onChange(isSelected ? '' : layout)}
                className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold border transition-colors ${
                  isSelected
                    ? 'bg-war-red border-war-red text-white'
                    : 'bg-war-surface border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {layout}
              </button>
            );
          })}
        </div>
      )}

      {zoomed && (
        <div
          className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
          onClick={() => setZoomed(null)}
        >
          <div
            className="w-full max-w-3xl flex items-center justify-between gap-3 mb-3"
            onClick={e => e.stopPropagation()}
          >
            <div>
              <div className="font-display text-lg font-bold text-white tracking-wide">
                {zoomed.label}
              </div>
              {p1ForceDisposition && p2ForceDisposition && (
                <div className="text-xs text-slate-400">
                  {p1ForceDisposition} vs {p2ForceDisposition}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const target = zoomed;
                  setZoomed(null);
                  setArTarget(target);
                }}
                className="min-h-[40px] px-3 rounded-lg bg-war-red hover:bg-red-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>AR Align</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomed(null)}
                aria-label="Close layout preview"
                className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <img
            src={zoomed.imageUrl}
            alt={zoomed.label}
            onClick={e => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-xl bg-white border border-white/15 object-contain shadow-2xl"
          />
        </div>
      )}

      {arTarget && (
        <ARTerrainOverlay
          isOpen
          label={arTarget.label}
          imageUrl={arTarget.imageUrl}
          subtitle={
            p1ForceDisposition && p2ForceDisposition
              ? `${p1ForceDisposition} vs ${p2ForceDisposition}`
              : undefined
          }
          onClose={() => setArTarget(null)}
        />
      )}
    </div>
  );
};
