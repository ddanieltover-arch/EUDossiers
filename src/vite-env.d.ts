/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SMARTSUPP_KEY?: string;
  readonly VITE_SMARTSUPP_MOBILE_OFFSET_Y?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  _smartsupp?: {
    key?: string;
    offsetY?: number;
    offsetX?: number;
    [key: string]: any;
  };
  smartsupp?: ((...args: any[]) => void) & {
    _?: any[];
  };
}

