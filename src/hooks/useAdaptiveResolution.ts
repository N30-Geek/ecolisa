import { useState, useEffect, useCallback } from 'react';

export type ResolutionCategory = 'compact' | 'laptop' | 'desktop' | 'wide';

export interface ResolutionState {
  width: number;
  height: number;
  dpr: number;
  zoomFactor: number;
  category: ResolutionCategory;
  isCompact: boolean;
  isLaptop: boolean;
  isDesktop: boolean;
  isWide: boolean;
  optimalZoomPercent: number;
}

function getCategory(width: number, height: number): ResolutionCategory {
  if (width < 1250 || height < 740) return 'compact';
  if (width < 1600) return 'laptop';
  if (width < 2300) return 'desktop';
  return 'wide';
}

export function useAdaptiveResolution() {
  const [resolution, setResolution] = useState<ResolutionState>(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1920;
    const h = typeof window !== 'undefined' ? window.innerHeight : 1080;
    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    const cat = getCategory(w, h);
    return {
      width: w,
      height: h,
      dpr,
      zoomFactor: 1.0,
      category: cat,
      isCompact: cat === 'compact',
      isLaptop: cat === 'laptop',
      isDesktop: cat === 'desktop',
      isWide: cat === 'wide',
      optimalZoomPercent: 100,
    };
  });

  const syncToDOM = useCallback((state: ResolutionState) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.resCategory = state.category;
    root.style.setProperty('--viewport-w', `${state.width}px`);
    root.style.setProperty('--viewport-h', `${state.height}px`);
    root.style.setProperty('--dpr', String(state.dpr));
    root.style.setProperty('--res-zoom-factor', String(state.zoomFactor));
    root.style.setProperty('--res-zoom-percent', `${state.optimalZoomPercent}%`);
  }, []);

  const refreshResolution = useCallback(async () => {
    let w = typeof window !== 'undefined' ? window.innerWidth : 1920;
    let h = typeof window !== 'undefined' ? window.innerHeight : 1080;
    let dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    let zoomFactor = 1.0;

    if (window.electronAPI?.getDisplayInfo) {
      try {
        const info = await window.electronAPI.getDisplayInfo();
        if (info) {
          // Utiliser les dimensions effectives de la fenêtre pour la réactivité
          w = (info as any).windowWidth || window.innerWidth || w;
          h = (info as any).windowHeight || window.innerHeight || h;
          dpr = info.scaleFactor || dpr;
          zoomFactor = typeof info.currentZoom === 'number' ? info.currentZoom : (info.optimalZoom || 1.0);
        }
      } catch (e) {
        console.warn('[useAdaptiveResolution] getDisplayInfo error:', e);
      }
    }

    const category = getCategory(w, h);
    const newState: ResolutionState = {
      width: w,
      height: h,
      dpr,
      zoomFactor,
      category,
      isCompact: category === 'compact',
      isLaptop: category === 'laptop',
      isDesktop: category === 'desktop',
      isWide: category === 'wide',
      optimalZoomPercent: Math.round(zoomFactor * 100),
    };

    setResolution(newState);
    syncToDOM(newState);
  }, [syncToDOM]);

  useEffect(() => {
    refreshResolution();

    const onResize = () => {
      refreshResolution();
    };
    window.addEventListener('resize', onResize);

    let unlistenElectron: (() => void) | undefined;
    if (window.electronAPI?.onResolutionChange) {
      unlistenElectron = window.electronAPI.onResolutionChange((data: any) => {
        if (data) {
          refreshResolution();
        }
      });
    }

    return () => {
      window.removeEventListener('resize', onResize);
      if (unlistenElectron) unlistenElectron();
    };
  }, [refreshResolution]);

  const setZoom = useCallback(async (factor: number) => {
    const clamped = Math.max(0.6, Math.min(1.8, Number(factor.toFixed(2))));
    if (window.electronAPI?.setZoomFactor) {
      try {
        await window.electronAPI.setZoomFactor(clamped);
      } catch (e) {
        console.warn('[useAdaptiveResolution] setZoomFactor error:', e);
      }
    }
    await refreshResolution();
  }, [refreshResolution]);

  const zoomIn = useCallback(async () => {
    await setZoom(resolution.zoomFactor + 0.05);
  }, [resolution.zoomFactor, setZoom]);

  const zoomOut = useCallback(async () => {
    await setZoom(resolution.zoomFactor - 0.05);
  }, [resolution.zoomFactor, setZoom]);

  const resetZoom = useCallback(async () => {
    await setZoom(1.0);
  }, [setZoom]);

  const triggerAutoAdapt = useCallback(async () => {
    if (window.electronAPI?.autoAdaptResolution) {
      try {
        await window.electronAPI.autoAdaptResolution();
      } catch (e) {
        console.warn('[useAdaptiveResolution] autoAdaptResolution error:', e);
      }
    }
    window.dispatchEvent(new CustomEvent('ecolisa:auto-adapt-resolution'));
    await refreshResolution();
  }, [refreshResolution]);

  return {
    ...resolution,
    refreshResolution,
    triggerAutoAdapt,
    setZoom,
    zoomIn,
    zoomOut,
    resetZoom,
  };
}

export default useAdaptiveResolution;
