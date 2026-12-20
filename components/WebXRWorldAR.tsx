import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  Lock,
  Unlock,
  RotateCw,
  RotateCcw,
  Move,
  X,
  Crosshair,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Camera
} from 'lucide-react';
import {
  BATTLEFIELD_WIDTH_M,
  BATTLEFIELD_LENGTH_M,
  loadCroppedMatCanvas
} from '../utils/perspectiveTransform';

interface WebXRWorldARProps {
  label: string;
  imageUrl: string;
  subtitle?: string;
  opacity: number;
  onOpacityChange: (value: number) => void;
  onClose: () => void;
  onFallbackTo2D: () => void;
}

type XRState = 'idle' | 'starting' | 'scanning' | 'placed' | 'error';

const NUDGE_STEP_M = 0.02; // 2 cm fine nudge
const FINE_ROTATE_RAD = (2 * Math.PI) / 180; // 2° fine twist

// Reusable math objects (zero GC in XR render loop)
const _tempPos = new THREE.Vector3();
const _tempQuat = new THREE.Quaternion();
const _tempScale = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _nudgeVec = new THREE.Vector3();
const _hitMat4 = new THREE.Matrix4();
const _viewerMat4 = new THREE.Matrix4();

function buildCornerBrackets(width: number, length: number, arm: number, y: number, color: number): THREE.LineSegments {
  const hw = width / 2;
  const hl = length / 2;
  const pts: number[] = [
    // TL
    -hw, y, -hl, -hw + arm, y, -hl,
    -hw, y, -hl, -hw, y, -hl + arm,
    // TR
    hw, y, -hl, hw - arm, y, -hl,
    hw, y, -hl, hw, y, -hl + arm,
    // BR
    hw, y, hl, hw - arm, y, hl,
    hw, y, hl, hw, y, hl - arm,
    // BL
    -hw, y, hl, -hw + arm, y, hl,
    -hw, y, hl, -hw, y, hl - arm
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
  return new THREE.LineSegments(geo, mat);
}

function buildPerimeterLoop(width: number, length: number, y: number, color: number, opacity: number): THREE.LineLoop {
  const hw = width / 2;
  const hl = length / 2;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-hw, y, -hl, hw, y, -hl, hw, y, hl, -hw, y, hl],
      3
    )
  );
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.LineLoop(geo, mat);
}

export const WebXRWorldAR: React.FC<WebXRWorldARProps> = ({
  label,
  imageUrl,
  subtitle,
  opacity,
  onOpacityChange,
  onClose,
  onFallbackTo2D
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const [xrState, setXrState] = useState<XRState>('idle');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [surfaceFound, setSurfaceFound] = useState<boolean>(false);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [showNudge, setShowNudge] = useState<boolean>(false);
  const [yawDeg, setYawDeg] = useState<number>(0);
  const [scanHint, setScanHint] = useState<boolean>(false);

  // Refs for live XR frame loop (avoid tearing down WebXR session on UI updates)
  const opacityRef = useRef<number>(opacity);
  const isLockedRef = useRef<boolean>(false);
  const isPlacedRef = useRef<boolean>(false);
  const surfaceFoundRef = useRef<boolean>(false);
  const baseYawRef = useRef<number>(0);
  const yawOffsetRef = useRef<number>(0);
  const nudgeOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3());

  const sessionRef = useRef<XRSession | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const matGroupRef = useRef<THREE.Group | null>(null);
  const matMaterialRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const reticleGroupRef = useRef<THREE.Group | null>(null);
  const anchorRef = useRef<XRAnchor | null>(null);
  const lastHitResultRef = useRef<XRHitTestResult | null>(null);
  const anchorOriginRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const hitTestSourceRef = useRef<XRHitTestSource | null>(null);
  const disposedRef = useRef<boolean>(false);

  useEffect(() => {
    opacityRef.current = opacity;
    if (matMaterialRef.current) {
      matMaterialRef.current.opacity = opacity;
    }
  }, [opacity]);

  useEffect(() => {
    isLockedRef.current = isLocked;
  }, [isLocked]);

  useEffect(() => {
    if (xrState !== 'scanning' || surfaceFound) {
      setScanHint(false);
      return;
    }
    const timer = window.setTimeout(() => setScanHint(true), 6000);
    return () => window.clearTimeout(timer);
  }, [xrState, surfaceFound]);

  useEffect(() => {
    const active = xrState === 'scanning' || xrState === 'placed';
    document.documentElement.classList.toggle('xr-ar-active', active);
    return () => {
      document.documentElement.classList.remove('xr-ar-active');
    };
  }, [xrState]);

  const cleanupXR = useCallback(() => {
    disposedRef.current = true;
    document.documentElement.classList.remove('xr-ar-active');
    try {
      hitTestSourceRef.current?.cancel();
    } catch {
      // ignore
    }
    hitTestSourceRef.current = null;

    try {
      anchorRef.current?.delete();
    } catch {
      // ignore
    }
    anchorRef.current = null;
    lastHitResultRef.current = null;

    const session = sessionRef.current;
    sessionRef.current = null;
    if (session) {
      session.end().catch(() => {});
    }

    const scene = sceneRef.current;
    sceneRef.current = null;
    if (scene) {
      scene.traverse(obj => {
        const anyObj = obj as any;
        if (anyObj.geometry && typeof anyObj.geometry.dispose === 'function') {
          anyObj.geometry.dispose();
        }
        const mat = anyObj.material;
        if (mat) {
          const mats = Array.isArray(mat) ? mat : [mat];
          mats.forEach(m => {
            if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
            if (typeof m.dispose === 'function') m.dispose();
          });
        }
      });
    }
    matMaterialRef.current = null;
    matGroupRef.current = null;
    reticleGroupRef.current = null;

    const renderer = rendererRef.current;
    rendererRef.current = null;
    if (renderer) {
      renderer.setAnimationLoop(null);
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      renderer.dispose();
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupXR();
    };
  }, [cleanupXR]);

  const applyMatTransform = useCallback(() => {
    const group = matGroupRef.current;
    if (!group) return;
    group.position.copy(anchorOriginRef.current).add(nudgeOffsetRef.current);
    group.rotation.set(0, baseYawRef.current + yawOffsetRef.current, 0);
  }, []);

  const handlePlaceHere = useCallback(async () => {
    const reticle = reticleGroupRef.current;
    const matGroup = matGroupRef.current;
    if (!reticle || !matGroup || !surfaceFoundRef.current) return;

    anchorOriginRef.current.copy(reticle.position);
    nudgeOffsetRef.current.set(0, 0, 0);
    yawOffsetRef.current = 0;
    baseYawRef.current = reticle.rotation.y;
    setYawDeg(0);

    // Clear previous anchor if re-placing
    if (anchorRef.current) {
      try {
        anchorRef.current.delete();
      } catch {
        // ignore
      }
      anchorRef.current = null;
    }

    // Create native ARCore/WebXR world anchor when available for rock-solid drift correction
    const hit = lastHitResultRef.current;
    if (hit && typeof (hit as any).createAnchor === 'function') {
      try {
        const anchor = await (hit as any).createAnchor();
        if (anchor && !disposedRef.current) {
          anchorRef.current = anchor;
        }
      } catch {
        // Fall back smoothly to local reference space placement
      }
    }

    isPlacedRef.current = true;
    setIsLocked(false);
    setXrState('placed');
    reticle.visible = false;
    matGroup.visible = true;
    applyMatTransform();
  }, [applyMatTransform]);

  const handleRePlace = useCallback(() => {
    if (isLockedRef.current) return;
    isPlacedRef.current = false;
    setShowNudge(false);
    if (anchorRef.current) {
      try {
        anchorRef.current.delete();
      } catch {
        // ignore
      }
      anchorRef.current = null;
    }
    if (matGroupRef.current) matGroupRef.current.visible = false;
    if (reticleGroupRef.current) reticleGroupRef.current.visible = surfaceFoundRef.current;
    setXrState('scanning');
  }, []);

  const adjustYaw = useCallback(
    (deltaRad: number) => {
      if (isLockedRef.current) return;
      yawOffsetRef.current += deltaRad;
      const deg = Math.round(((yawOffsetRef.current * 180) / Math.PI) % 360);
      setYawDeg(deg);
      applyMatTransform();
    },
    [applyMatTransform]
  );

  const nudge = useCallback(
    (localX: number, localZ: number) => {
      if (isLockedRef.current) return;
      // Move relative to the layout's current facing so arrows match what you see
      _nudgeVec.set(localX, 0, localZ).applyAxisAngle(_up, baseYawRef.current + yawOffsetRef.current);
      nudgeOffsetRef.current.add(_nudgeVec);
      applyMatTransform();
    },
    [applyMatTransform]
  );

  const startWebXRSession = useCallback(async () => {
    if (!navigator.xr) {
      setXrState('error');
      setErrorMsg('WebXR AR is not available in this browser. Switch to 4-Corner Camera mode instead.');
      return;
    }

    disposedRef.current = false;
    setXrState('starting');
    setErrorMsg('');

    try {
      const mountEl = mountRef.current;
      const overlayEl = overlayRef.current;
      if (!mountEl || !overlayEl) return;

      // Request XR session FIRST inside the user tap handler so Chrome keeps transient activation
      const matCanvasPromise = loadCroppedMatCanvas(imageUrl);

      const sessionOptions: XRSessionInit = {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay', 'anchors', 'local-floor'],
        domOverlay: { root: overlayEl }
      };

      const session = await navigator.xr.requestSession('immersive-ar', sessionOptions);
      if (disposedRef.current) {
        session.end().catch(() => {});
        return;
      }
      sessionRef.current = session;
      document.documentElement.classList.add('xr-ar-active');

      const { canvas: matCanvas } = await matCanvasPromise;
      if (disposedRef.current) {
        session.end().catch(() => {});
        return;
      }

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance'
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setClearColor(0x000000, 0);
      renderer.setClearAlpha(0);
      renderer.autoClear = true;
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local');
      mountEl.innerHTML = '';
      renderer.domElement.style.background = 'transparent';
      mountEl.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      sceneRef.current = scene;
      const camera = new THREE.PerspectiveCamera();

      // Build real-scale 44" × 60" mat group
      const matTexture = new THREE.CanvasTexture(matCanvas);
      matTexture.colorSpace = THREE.SRGBColorSpace;
      matTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      matTexture.minFilter = THREE.LinearMipmapLinearFilter;
      matTexture.magFilter = THREE.LinearFilter;

      const matGeo = new THREE.PlaneGeometry(BATTLEFIELD_WIDTH_M, BATTLEFIELD_LENGTH_M);
      const matMaterial = new THREE.MeshBasicMaterial({
        map: matTexture,
        transparent: true,
        opacity: opacityRef.current,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      matMaterialRef.current = matMaterial;

      const matMesh = new THREE.Mesh(matGeo, matMaterial);
      matMesh.rotation.x = -Math.PI / 2;
      matMesh.position.y = 0.001;

      const matGroup = new THREE.Group();
      matGroup.add(matMesh);
      matGroup.add(buildPerimeterLoop(BATTLEFIELD_WIDTH_M, BATTLEFIELD_LENGTH_M, 0.002, 0xffffff, 0.9));
      matGroup.add(buildCornerBrackets(BATTLEFIELD_WIDTH_M, BATTLEFIELD_LENGTH_M, 0.12, 0.003, 0xdc2626));
      matGroup.visible = false;
      scene.add(matGroup);
      matGroupRef.current = matGroup;

      // Build real-scale placement reticle preview (44" × 60" outline + center crosshair)
      const reticleGroup = new THREE.Group();
      reticleGroup.add(buildPerimeterLoop(BATTLEFIELD_WIDTH_M, BATTLEFIELD_LENGTH_M, 0.002, 0xffffff, 0.85));
      reticleGroup.add(buildCornerBrackets(BATTLEFIELD_WIDTH_M, BATTLEFIELD_LENGTH_M, 0.16, 0.003, 0xef4444));
      const ringGeo = new THREE.RingGeometry(0.045, 0.06, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide
      });
      reticleGroup.add(new THREE.Mesh(ringGeo, ringMat));
      reticleGroup.visible = false;
      scene.add(reticleGroup);
      reticleGroupRef.current = reticleGroup;

      await renderer.xr.setSession(session);

      const viewerSpace = await session.requestReferenceSpace('viewer');
      const hitTestSource = session.requestHitTestSource
        ? await session.requestHitTestSource({ space: viewerSpace })
        : null;
      hitTestSourceRef.current = hitTestSource || null;

      session.addEventListener('end', () => {
        if (!disposedRef.current) {
          cleanupXR();
          onClose();
        }
      });

      setXrState('scanning');
      setSurfaceFound(false);
      surfaceFoundRef.current = false;
      isPlacedRef.current = false;

      renderer.setAnimationLoop((_timestamp, frame) => {
        if (!frame) return;
        const referenceSpace = renderer.xr.getReferenceSpace();
        if (!referenceSpace) return;

        // Track native XRAnchor pose once placed so ARCore keeps correcting drift
        if (isPlacedRef.current && anchorRef.current) {
          const anchorPose = frame.getPose(anchorRef.current.anchorSpace, referenceSpace);
          if (anchorPose) {
            const p = anchorPose.transform.position;
            anchorOriginRef.current.set(p.x, p.y, p.z);
            matGroup.position.copy(anchorOriginRef.current).add(nudgeOffsetRef.current);
            matGroup.rotation.set(0, baseYawRef.current + yawOffsetRef.current, 0);
          }
        } else if (!isPlacedRef.current && hitTestSourceRef.current) {
          const hitResults = frame.getHitTestResults(hitTestSourceRef.current);
          if (hitResults.length > 0) {
            const hit = hitResults[0];
            const pose = hit.getPose(referenceSpace);
            if (pose) {
              lastHitResultRef.current = hit;
              _hitMat4.fromArray(pose.transform.matrix);
              _targetPos.setFromMatrixPosition(_hitMat4);

              // Orient the mat upright relative to the player (red/top edge farther away)
              const viewerPose = frame.getViewerPose(referenceSpace);
              let desiredYaw = reticleGroup.rotation.y;
              if (viewerPose) {
                _viewerMat4.fromArray(viewerPose.transform.matrix);
                _viewerMat4.decompose(_tempPos, _tempQuat, _tempScale);
                _camForward.set(0, 0, -1).applyQuaternion(_tempQuat);
                desiredYaw = Math.atan2(-_camForward.x, -_camForward.z);
              }

              if (!surfaceFoundRef.current) {
                reticleGroup.position.copy(_targetPos);
                reticleGroup.rotation.set(0, desiredYaw, 0);
                surfaceFoundRef.current = true;
                setSurfaceFound(true);
              } else {
                reticleGroup.position.lerp(_targetPos, 0.25);
                reticleGroup.rotation.set(0, desiredYaw, 0);
              }
              reticleGroup.visible = true;
            }
          } else {
            if (surfaceFoundRef.current) {
              surfaceFoundRef.current = false;
              setSurfaceFound(false);
            }
            reticleGroup.visible = false;
          }
        }

        renderer.clear();
        renderer.render(scene, camera);
      });
    } catch (err) {
      cleanupXR();
      const name = err instanceof Error ? err.name : '';
      const message =
        name === 'SecurityError'
          ? 'World-Lock AR cannot start inside an embedded preview frame. Open the published app link directly on Android Chrome over HTTPS—or use 4-Corner Camera mode.'
          : name === 'NotAllowedError'
            ? 'AR camera permission was denied. Allow camera access in Chrome settings and try again.'
            : 'Could not start World-Lock AR on this device. Switch to 4-Corner Camera mode to align manually.';
      setXrState('error');
      setErrorMsg(message);
    }
  }, [cleanupXR, imageUrl, onClose]);

  const handleExit = useCallback(() => {
    cleanupXR();
    onClose();
  }, [cleanupXR, onClose]);

  const handleSwitchTo2D = useCallback(() => {
    cleanupXR();
    onFallbackTo2D();
  }, [cleanupXR, onFallbackTo2D]);

  const isXRLive = xrState === 'scanning' || xrState === 'placed';

  return (
    <div
      className={`fixed inset-0 z-[95] text-white overflow-hidden select-none ${
        isXRLive ? 'bg-transparent' : 'bg-slate-950'
      }`}
    >
      {/* Isolated WebGL / WebXR canvas mount */}
      <div ref={mountRef} className="absolute inset-0 bg-transparent" />

      {/* DOM Overlay Root passed directly to Chrome WebXR */}
      <div ref={overlayRef} className="fixed inset-0 bg-transparent pointer-events-none flex flex-col justify-between">
        {/* Top Bar (solid translucent scrim, no backdrop-filter over WebGL) */}
        <div className="pointer-events-auto px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 bg-black/75 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-display text-base font-bold text-white leading-tight truncate">
              World-Lock AR · {label}
            </div>
            <div className="text-[11px] text-slate-300 truncate">
              {subtitle ? `${subtitle} · ` : ''}True scale 44" × 60"
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isXRLive && (
              <button
                type="button"
                onClick={handleSwitchTo2D}
                className="min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span>4-Corner</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExit}
              aria-label="Close World-Lock AR"
              className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Center Status / Pre-Launch Cards */}
        {xrState === 'idle' && (
          <div className="pointer-events-auto flex-1 flex items-center justify-center p-5">
            <div className="w-full max-w-sm rounded-2xl bg-war-panel border border-white/15 p-5 space-y-4 text-center shadow-2xl">
              <Crosshair className="w-9 h-9 text-war-red mx-auto" />
              <div className="space-y-1.5">
                <div className="font-display text-xl font-bold text-white tracking-wide">
                  World-Lock AR
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Point your Android phone at your table, tap to anchor the exact 44" × 60" layout, and walk freely around the room while it stays pinned in place.
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void startWebXRSession()}
                  className="min-h-[48px] w-full rounded-xl bg-war-red hover:bg-red-600 text-white text-sm font-semibold transition-colors"
                >
                  Start World-Lock AR
                </button>
                <button
                  type="button"
                  onClick={onFallbackTo2D}
                  className="min-h-[44px] w-full rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs font-medium transition-colors"
                >
                  Use 4-Corner Camera Instead
                </button>
              </div>
            </div>
          </div>
        )}

        {xrState === 'starting' && (
          <div className="pointer-events-auto flex-1 flex items-center justify-center p-6">
            <div className="max-w-xs text-center space-y-2 bg-black/80 border border-white/15 rounded-2xl p-5">
              <Crosshair className="w-7 h-7 text-war-red mx-auto" />
              <div className="font-display text-lg font-bold text-white">Preparing World AR</div>
              <p className="text-xs text-slate-300">Loading layout at exact 44" × 60" scale...</p>
            </div>
          </div>
        )}

        {xrState === 'error' && (
          <div className="pointer-events-auto flex-1 flex items-center justify-center p-5">
            <div className="w-full max-w-sm rounded-2xl bg-war-panel border border-white/15 p-5 space-y-4 text-center shadow-2xl">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <div className="space-y-1">
                <div className="font-display text-lg font-bold text-white">World-Lock AR Unavailable</div>
                <p className="text-xs text-slate-300 leading-relaxed">{errorMsg}</p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onFallbackTo2D}
                  className="min-h-[44px] w-full rounded-xl bg-war-red hover:bg-red-600 text-white text-sm font-semibold transition-colors"
                >
                  Switch to 4-Corner Camera
                </button>
                <button
                  type="button"
                  onClick={() => void startWebXRSession()}
                  className="min-h-[44px] w-full rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs font-medium transition-colors"
                >
                  Try Again
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quiet scanning banner */}
        {xrState === 'scanning' && (
          <div className="flex-1 flex flex-col justify-between">
            <div className="flex flex-col items-center gap-2 pt-3 px-4">
              <span className="px-3 py-1 rounded-md bg-black/75 text-[11px] font-medium text-slate-100 text-center">
                {surfaceFound
                  ? 'Line up the white 44" × 60" frame and tap Place Layout'
                  : 'Slowly sweep your phone over your table surface'}
              </span>
              {scanHint && (
                <div className="pointer-events-auto max-w-xs rounded-xl bg-black/85 border border-white/15 px-3 py-2 text-center space-y-1.5">
                  <p className="text-[11px] text-slate-200 leading-snug">
                    If the camera stays black or won’t lock onto the table, try 4-Corner Camera mode.
                  </p>
                  <button
                    type="button"
                    onClick={handleSwitchTo2D}
                    className="min-h-[34px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold"
                  >
                    Switch to 4-Corner Camera
                  </button>
                </div>
              )}
            </div>

            <div className="pointer-events-auto px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/80 border-t border-white/10">
              <button
                type="button"
                disabled={!surfaceFound}
                onClick={() => void handlePlaceHere()}
                className={`min-h-[48px] w-full rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                  surfaceFound
                    ? 'bg-war-red hover:bg-red-600 text-white'
                    : 'bg-white/10 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Crosshair className="w-4 h-4 shrink-0" />
                <span>{surfaceFound ? 'Place Layout on Table' : 'Searching for Table...'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Placed / World-Locked Controls */}
        {xrState === 'placed' && (
          <div className="pointer-events-auto mt-auto px-3.5 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-black/82 border-t border-white/10 space-y-2">
            {/* Optional fine-nudge pad when expanded & unlocked */}
            {showNudge && !isLocked && (
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Nudge left 2 cm"
                    onClick={() => nudge(-NUDGE_STEP_M, 0)}
                    className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      aria-label="Nudge forward 2 cm"
                      onClick={() => nudge(0, -NUDGE_STEP_M)}
                      className="w-10 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Nudge back 2 cm"
                      onClick={() => nudge(0, NUDGE_STEP_M)}
                      className="w-10 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label="Nudge right 2 cm"
                    onClick={() => nudge(NUDGE_STEP_M, 0)}
                    className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => adjustYaw(-FINE_ROTATE_RAD)}
                    className="min-h-[40px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold tabular-nums"
                  >
                    -2°
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustYaw(FINE_ROTATE_RAD)}
                    className="min-h-[40px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold tabular-nums"
                  >
                    +2°
                  </button>
                  <button
                    type="button"
                    onClick={handleRePlace}
                    className="min-h-[40px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Move</span>
                  </button>
                </div>
              </div>
            )}

            {/* Opacity slider */}
            <div className="flex items-center gap-3">
              <label
                htmlFor="xr-opacity-slider"
                className="text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
              >
                Opacity
              </label>
              <input
                id="xr-opacity-slider"
                type="range"
                min={10}
                max={100}
                step={1}
                value={Math.round(opacity * 100)}
                onChange={e => onOpacityChange(Number(e.target.value) / 100)}
                className="flex-1 h-2 accent-war-red cursor-pointer"
              />
              <span className="w-10 text-right text-xs font-mono tabular-nums text-white shrink-0">
                {Math.round(opacity * 100)}%
              </span>
            </div>

            {/* Primary lock / rotate / nudge row */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsLocked(prev => !prev);
                  if (!isLocked) setShowNudge(false);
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
                disabled={isLocked}
                onClick={() => adjustYaw(Math.PI / 2)}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  isLocked
                    ? 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                    : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                }`}
              >
                <RotateCw className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">
                  {yawDeg !== 0 ? `${yawDeg}°` : '90°'}
                </span>
              </button>

              <button
                type="button"
                disabled={isLocked}
                onClick={() => setShowNudge(prev => !prev)}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  isLocked
                    ? 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                    : showNudge
                      ? 'bg-war-red/25 border-war-red text-white'
                      : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                }`}
              >
                <Move className="w-4 h-4 shrink-0" />
                <span>Adjust</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
