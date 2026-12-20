import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Camera,
  Lock,
  Unlock,
  RotateCw,
  RotateCcw,
  X,
  AlertTriangle,
  Crosshair
} from 'lucide-react';
import {
  Quad,
  Point2D,
  createDefaultQuad,
  isConvexQuad,
  rotateQuadCorners,
  computeHomographyMatrix3d,
  getMatCropForImage
} from '../utils/perspectiveTransform';
import { WebXRWorldAR } from './WebXRWorldAR';

interface ARTerrainOverlayProps {
  isOpen: boolean;
  label: string;
  imageUrl: string;
  subtitle?: string;
  onClose: () => void;
}

type CameraStatus = 'idle' | 'requesting' | 'active' | 'error';
type ARMode = '2d' | 'world';

const OPACITY_STORAGE_KEY = 'battleforge_ar_opacity';
const PIN_LABELS = ['TL', 'TR', 'BR', 'BL'] as const;

const readStoredOpacity = (): number => {
  try {
    const raw = localStorage.getItem(OPACITY_STORAGE_KEY);
    if (raw === null) return 0.55;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0.1 && parsed <= 1) return parsed;
  } catch {
    // ignore storage errors
  }
  return 0.55;
};

export const ARTerrainOverlay: React.FC<ARTerrainOverlayProps> = ({
  isOpen,
  label,
  imageUrl,
  subtitle,
  onClose
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraReqIdRef = useRef<number>(0);

  const [mode, setMode] = useState<ARMode>('2d');
  const [xrChecked, setXrChecked] = useState<boolean>(false);
  const [xrAvailable, setXrAvailable] = useState<boolean>(false);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [imgDims, setImgDims] = useState<{ w: number; h: number }>({ w: 900, h: 1150 });
  const [quad, setQuad] = useState<Quad>(() => createDefaultQuad());
  const [rotationSteps, setRotationSteps] = useState<0 | 1 | 2 | 3>(0);
  const [opacity, setOpacity] = useState<number>(readStoredOpacity);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [activePin, setActivePin] = useState<number | null>(null);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string>('');
  const [useFallbackBackdrop, setUseFallbackBackdrop] = useState<boolean>(false);

  // Detect WebXR World-Lock AR capability BEFORE opening getUserMedia so Android camera never locks twice
  useEffect(() => {
    if (!isOpen) {
      setXrChecked(false);
      return;
    }
    let active = true;
    const checkXR = async () => {
      if (!navigator.xr || typeof navigator.xr.isSessionSupported !== 'function') {
        if (active) {
          setXrAvailable(false);
          setMode('2d');
          setXrChecked(true);
        }
        return;
      }
      try {
        const supported = await navigator.xr.isSessionSupported('immersive-ar');
        if (active) {
          setXrAvailable(supported);
          setMode(supported ? 'world' : '2d');
          setXrChecked(true);
        }
      } catch {
        // E.g. SecurityError inside an embedded iframe: fall back to 2D camera, keep button visible
        if (active) {
          setXrAvailable(true);
          setMode('2d');
          setXrChecked(true);
        }
      }
    };
    void checkXR();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const stopCamera = useCallback(() => {
    cameraReqIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    const reqId = cameraReqIdRef.current;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('error');
      setCameraError('Camera streaming is unavailable in this browser.');
      return;
    }
    setCameraStatus('requesting');
    setCameraError('');
    setUseFallbackBackdrop(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      });

      // If mode switched, stopped, or closed while waiting for permission, release hardware camera immediately
      if (cameraReqIdRef.current !== reqId) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // iOS Safari may resolve play on metadata load
        }
      }
      if (cameraReqIdRef.current === reqId) {
        setCameraStatus('active');
      }
    } catch (err) {
      if (cameraReqIdRef.current !== reqId) return;
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser settings to align over your live table.'
          : err instanceof Error && err.name === 'NotFoundError'
            ? 'No rear camera was detected on this device.'
            : 'Could not open the camera stream on this device.';
      setCameraStatus('error');
      setCameraError(message);
    }
  }, [stopCamera]);

  // Reset layout state when opening or switching layouts; handle Escape key
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCameraStatus('idle');
      setMode('2d');
      return;
    }

    setQuad(createDefaultQuad());
    setRotationSteps(0);
    setIsLocked(false);
    setActivePin(null);
    setUseFallbackBackdrop(false);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.removeEventListener('keydown', handleKey);
      stopCamera();
    };
  }, [isOpen, imageUrl, stopCamera, onClose]);

  // Only hold rear camera stream while in 2D 4-corner mode AFTER XR detection completes
  useEffect(() => {
    if (!isOpen || !xrChecked) return;
    if (mode === '2d') {
      void startCamera();
    } else {
      stopCamera();
      setCameraStatus('idle');
    }
  }, [isOpen, xrChecked, mode, startCamera, stopCamera]);

  // Track stage size for exact pixel homography across rotations & resizes
  useEffect(() => {
    if (!isOpen) return;
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({ w: rect.width, h: rect.height });
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    window.addEventListener('orientationchange', updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', updateSize);
    };
  }, [isOpen]);

  const handleOpacityChange = (value: number) => {
    const clamped = Math.min(1, Math.max(0.1, value));
    setOpacity(clamped);
    try {
      localStorage.setItem(OPACITY_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  const handleRotate = () => {
    setRotationSteps(prev => ((prev + 1) % 4) as 0 | 1 | 2 | 3);
  };

  const handleReset = () => {
    if (isLocked) return;
    setQuad(createDefaultQuad());
    setRotationSteps(0);
  };

  const crop = useMemo(
    () => getMatCropForImage(imgDims.w, imgDims.h),
    [imgDims.w, imgDims.h]
  );

  // Base source box matches exact cropped 44"×60" mat aspect ratio
  const sourceBox = useMemo(() => {
    const cropW = Math.max(0.05, crop.x1 - crop.x0);
    const cropH = Math.max(0.05, crop.y1 - crop.y0);
    const pixelRatio = (cropH * imgDims.h) / (cropW * imgDims.w);
    const width = 500;
    const height = Math.round(width * pixelRatio);
    return {
      width,
      height,
      imgWidthPct: (1 / cropW) * 100,
      imgHeightPct: (1 / cropH) * 100,
      imgLeftPct: -(crop.x0 / cropW) * 100,
      imgTopPct: -(crop.y0 / cropH) * 100
    };
  }, [crop, imgDims.w, imgDims.h]);

  const pixelQuad = useMemo<Quad>(() => {
    return quad.map(p => ({ x: p.x * stageSize.w, y: p.y * stageSize.h })) as Quad;
  }, [quad, stageSize.w, stageSize.h]);

  const matrix3d = useMemo(() => {
    if (stageSize.w < 10 || stageSize.h < 10) return null;
    const rotated = rotateQuadCorners(pixelQuad, rotationSteps);
    return computeHomographyMatrix3d(sourceBox.width, sourceBox.height, rotated);
  }, [pixelQuad, rotationSteps, sourceBox.width, sourceBox.height, stageSize.w, stageSize.h]);

  const updatePinPosition = (index: number, clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.min(0.98, Math.max(0.02, (clientX - rect.left) / rect.width));
    const ny = Math.min(0.97, Math.max(0.03, (clientY - rect.top) / rect.height));

    setQuad(prev => {
      const next: Quad = [...prev] as Quad;
      next[index] = { x: nx, y: ny };
      return isConvexQuad(next) ? next : prev;
    });
  };

  const handlePinPointerDown = (index: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (isLocked) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActivePin(index);
    updatePinPosition(index, e.clientX, e.clientY);
  };

  const handlePinPointerMove = (index: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePin !== index || isLocked) return;
    e.preventDefault();
    updatePinPosition(index, e.clientX, e.clientY);
  };

  const handlePinPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setActivePin(null);
  };

  if (!isOpen) return null;

  if (mode === 'world') {
    return (
      <WebXRWorldAR
        label={label}
        imageUrl={imageUrl}
        subtitle={subtitle}
        opacity={opacity}
        onOpacityChange={handleOpacityChange}
        onClose={onClose}
        onFallbackTo2D={() => setMode('2d')}
      />
    );
  }

  const polygonPoints = pixelQuad.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const activePoint: Point2D | null = activePin !== null ? pixelQuad[activePin] : null;
  const showCameraError = cameraStatus === 'error' && !useFallbackBackdrop;
  const rotationDegrees = rotationSteps * 90;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black text-white select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`AR terrain alignment for ${label}`}
    >
      {/* Full-bleed live camera / alignment stage */}
      <div ref={stageRef} className="absolute inset-0 overflow-hidden bg-slate-950">
        {useFallbackBackdrop ? (
          <div
            className="absolute inset-0 bg-gradient-to-b from-slate-900 via-slate-950 to-black"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
              backgroundSize: '28px 28px'
            }}
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Perspective-warped exact 44"×60" mat overlay */}
        {matrix3d && (
          <div
            className="absolute top-0 left-0 pointer-events-none overflow-hidden"
            style={{
              width: `${sourceBox.width}px`,
              height: `${sourceBox.height}px`,
              transformOrigin: '0 0',
              transform: matrix3d,
              opacity,
              willChange: 'transform'
            }}
          >
            <img
              src={imageUrl}
              alt={label}
              draggable={false}
              onLoad={e => {
                const img = e.currentTarget;
                if (img.naturalWidth && img.naturalHeight) {
                  setImgDims({ w: img.naturalWidth, h: img.naturalHeight });
                }
              }}
              style={{
                position: 'absolute',
                width: `${sourceBox.imgWidthPct}%`,
                height: `${sourceBox.imgHeightPct}%`,
                left: `${sourceBox.imgLeftPct}%`,
                top: `${sourceBox.imgTopPct}%`,
                maxWidth: 'none',
                maxHeight: 'none',
                pointerEvents: 'none'
              }}
            />
          </div>
        )}

        {/* Quad outline + draggable corner pins */}
        <svg
          className={`absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-200 ${
            isLocked ? 'opacity-0' : 'opacity-100'
          }`}
          viewBox={`0 0 ${Math.max(1, stageSize.w)} ${Math.max(1, stageSize.h)}`}
          preserveAspectRatio="none"
        >
          <polygon
            points={polygonPoints}
            fill="none"
            stroke="rgba(0,0,0,0.65)"
            strokeWidth="3.5"
            strokeDasharray="10 7"
          />
          <polygon
            points={polygonPoints}
            fill="none"
            stroke="rgba(255,255,255,0.9)"
            strokeWidth="1.75"
            strokeDasharray="10 7"
          />
        </svg>

        {!isLocked &&
          pixelQuad.map((pt, idx) => {
            const isDragging = activePin === idx;
            return (
              <button
                key={PIN_LABELS[idx]}
                type="button"
                aria-label={`Drag ${PIN_LABELS[idx]} corner to mat edge`}
                onPointerDown={e => handlePinPointerDown(idx, e)}
                onPointerMove={e => handlePinPointerMove(idx, e)}
                onPointerUp={handlePinPointerEnd}
                onPointerCancel={handlePinPointerEnd}
                style={{
                  transform: `translate3d(${pt.x}px, ${pt.y}px, 0) translate(-50%, -50%)`,
                  touchAction: 'none'
                }}
                className="absolute top-0 left-0 w-[52px] h-[52px] flex items-center justify-center z-20 cursor-grab active:cursor-grabbing focus-visible:outline-none"
              >
                <span
                  className={`w-8 h-8 rounded-full border-2 flex items-center justify-center shadow-[0_0_0_2px_rgba(0,0,0,0.75)] transition-transform duration-100 ${
                    isDragging
                      ? 'bg-war-red/90 border-white scale-125'
                      : 'bg-black/45 border-white/95'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-war-red ring-1 ring-white/80" />
                </span>
              </button>
            );
          })}

        {/* Floating corner readout above fingertip while dragging */}
        {!isLocked && activePin !== null && activePoint && (
          <div
            className="absolute top-0 left-0 pointer-events-none z-30 px-2.5 py-1 rounded-md bg-black/85 border border-white/25 text-xs font-semibold text-white whitespace-nowrap shadow-lg"
            style={{
              transform: `translate3d(${activePoint.x}px, ${Math.max(56, activePoint.y - 52)}px, 0) translate(-50%, -50%)`
            }}
          >
            {PIN_LABELS[activePin]} Corner
          </div>
        )}

        {/* Requesting permission prompt */}
        {cameraStatus === 'requesting' && !useFallbackBackdrop && (
          <div className="absolute inset-0 z-30 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6">
            <div className="max-w-xs text-center space-y-2">
              <Camera className="w-8 h-8 text-war-red mx-auto" />
              <div className="font-display text-lg font-bold text-white tracking-wide">
                Starting Camera
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Allow rear camera access to line this layout up with your physical table. Video stays strictly on your device.
              </p>
            </div>
          </div>
        )}

        {/* Camera unavailable / denied fallback */}
        {showCameraError && (
          <div className="absolute inset-0 z-30 bg-black/85 backdrop-blur-sm flex items-center justify-center p-6">
            <div className="w-full max-w-sm rounded-2xl bg-war-panel border border-white/15 p-5 space-y-4 text-center shadow-2xl">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <div className="space-y-1">
                <div className="font-display text-lg font-bold text-white tracking-wide">
                  Camera Unavailable
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="min-h-[44px] w-full rounded-xl bg-war-red hover:bg-red-600 text-white text-sm font-semibold transition-colors"
                >
                  Retry Camera
                </button>
                <button
                  type="button"
                  onClick={() => setUseFallbackBackdrop(true)}
                  className="min-h-[44px] w-full rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-sm font-medium transition-colors"
                >
                  Use Dark Table Backdrop
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Compact Top Bar */}
      <div className="fixed top-0 left-0 right-0 z-40 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 bg-black/70 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="font-display text-base font-bold text-white leading-tight truncate">
            AR Align · {label}
          </div>
          <div className="text-[11px] text-slate-300 truncate">
            {subtitle ? `${subtitle} · ` : ''}44" × 60" mat
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {xrAvailable && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setMode('world');
              }}
              className="min-h-[40px] px-2.5 rounded-xl bg-war-red hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span>World AR</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AR alignment"
            className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Quiet contextual guidance when unlocked */}
      {!isLocked && !showCameraError && cameraStatus !== 'requesting' && (
        <div className="fixed top-[calc(max(0.5rem,env(safe-area-inset-top))+56px)] left-0 right-0 z-30 flex justify-center pointer-events-none px-4">
          <span className="px-3 py-1 rounded-md bg-black/70 backdrop-blur-sm text-[11px] font-medium text-slate-100">
            Drag the 4 pins to the corners of your mat
          </span>
        </div>
      )}

      {/* Thumb-Zone Bottom Control Dock */}
      <div className="fixed bottom-0 left-0 right-0 z-40 px-3.5 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-black/80 backdrop-blur-md border-t border-white/10 space-y-2">
        <div className="flex items-center gap-3">
          <label
            htmlFor="ar-opacity-slider"
            className="text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
          >
            Opacity
          </label>
          <input
            id="ar-opacity-slider"
            type="range"
            min={10}
            max={100}
            step={1}
            value={Math.round(opacity * 100)}
            onChange={e => handleOpacityChange(Number(e.target.value) / 100)}
            className="flex-1 h-2 accent-war-red cursor-pointer"
          />
          <span className="w-10 text-right text-xs font-mono tabular-nums text-white shrink-0">
            {Math.round(opacity * 100)}%
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setActivePin(null);
              setIsLocked(prev => !prev);
            }}
            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              isLocked
                ? 'bg-war-red text-white hover:bg-red-600'
                : 'bg-white text-slate-950 hover:bg-slate-200'
            }`}
          >
            {isLocked ? <Lock className="w-4 h-4 shrink-0" /> : <Unlock className="w-4 h-4 shrink-0" />}
            <span>{isLocked ? 'Locked' : 'Lock'}</span>
          </button>

          <button
            type="button"
            onClick={handleRotate}
            className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <RotateCw className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">
              {rotationDegrees > 0 ? `Rotate ${rotationDegrees}°` : 'Rotate'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            disabled={isLocked}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              isLocked
                ? 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
            }`}
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
};
