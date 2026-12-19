import React, { useRef, useState, useEffect } from 'react';
import { Camera, Upload, Trash2, Expand, X, Loader2 } from 'lucide-react';
import { compressImageFile } from '../services/photoStorage';

interface PhotoSlotProps {
  label: string;
  subtitle?: string;
  photo?: string;
  onChange: (dataUrl: string | null) => void | Promise<void>;
  compact?: boolean;
}

export const PhotoSlot: React.FC<PhotoSlotProps> = ({
  label,
  subtitle,
  photo,
  onChange,
  compact = false
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLightboxOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isLightboxOpen]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setIsProcessing(true);
    try {
      const compressed = await compressImageFile(file);
      await onChange(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load photo.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setIsProcessing(true);
    try {
      await onChange(null);
    } catch {
      setError('Failed to remove photo.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bg-war-dark/60 border border-white/10 rounded-xl p-3 sm:p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white">{label}</div>
          {subtitle && <div className="text-[11px] text-slate-400 mt-0.5">{subtitle}</div>}
        </div>
        {photo && (
          <button
            type="button"
            onClick={handleRemove}
            disabled={isProcessing}
            aria-label={`Remove ${label}`}
            className="min-h-[34px] px-2.5 rounded-lg border border-white/10 bg-war-surface text-xs text-slate-400 hover:text-red-400 hover:border-red-500/40 inline-flex items-center gap-1 transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove</span>
          </button>
        )}
      </div>

      {/* Hidden inputs for Camera and Gallery/File Picker */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {photo ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setIsLightboxOpen(true)}
            className={`relative w-full overflow-hidden rounded-lg border border-white/10 bg-war-surface group block ${
              compact ? 'h-32' : 'h-44 sm:h-52'
            }`}
          >
            <img
              src={photo}
              alt={label}
              className="w-full h-full object-cover"
            />
            <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-black/70 text-[11px] font-medium text-white inline-flex items-center gap-1 backdrop-blur-sm">
              <Expand className="w-3 h-3" />
              View
            </span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[42px] px-3 rounded-lg bg-war-surface border border-white/10 hover:bg-white/10 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
              <span>Retake</span>
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-3 rounded-lg bg-war-surface border border-white/10 hover:bg-white/10 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Replace</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => cameraInputRef.current?.click()}
            className="min-h-[46px] px-3 rounded-lg bg-war-surface border border-white/10 hover:border-white/25 hover:bg-white/10 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4 text-slate-300" />}
            <span>{isProcessing ? 'Saving...' : 'Take Photo'}</span>
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] px-3 rounded-lg bg-war-surface border border-white/10 hover:border-white/25 hover:bg-white/10 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Upload className="w-4 h-4 text-slate-300" />
            <span>Upload</span>
          </button>
        </div>
      )}

      {error && (
        <p className="text-[11px] text-red-400 leading-snug">{error}</p>
      )}

      {isLightboxOpen && photo && (
        <div
          className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
          onClick={() => setIsLightboxOpen(false)}
        >
          <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3" onClick={e => e.stopPropagation()}>
            <span className="font-display text-base font-bold text-white tracking-wide">{label}</span>
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              aria-label="Close photo preview"
              className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={photo}
            alt={label}
            onClick={e => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-xl border border-white/15 object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
