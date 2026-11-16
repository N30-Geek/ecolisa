export interface ElectronAPI {
  getHwid: () => Promise<string>;
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  setZoomFactor?: (factor: number) => Promise<number>;
  getZoomFactor?: () => Promise<number>;
  getDisplayInfo?: () => Promise<{
    width: number;
    height: number;
    windowWidth?: number;
    windowHeight?: number;
    workArea: { width: number; height: number };
    scaleFactor: number;
    currentZoom: number;
    optimalZoom: number;
  }>;
  autoAdaptResolution?: () => Promise<{ success: boolean; factor: number }>;
  onResolutionChange?: (callback: (data: any) => void) => () => void;
  dbLoad?: () => Promise<any>;
  dbSave?: (state: any) => Promise<{ success: boolean; error?: string }>;
  platform?: string;
  isElectron?: boolean;
  [key: string]: any;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
