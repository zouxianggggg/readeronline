import type { ConversionMode } from '../types';

type ConverterFn = (text: string) => string;

let t2sConverter: ConverterFn | null = null;
let s2tConverter: ConverterFn | null = null;
let loadPromise: Promise<void> | null = null;

export function isConverterReady(mode: ConversionMode): boolean {
  if (mode === 'none') return true;
  if (mode === 't2s') return Boolean(t2sConverter);
  return Boolean(s2tConverter);
}

export async function ensureConverterLoaded(mode: ConversionMode): Promise<void> {
  if (mode === 'none') return;
  if (mode === 't2s' && t2sConverter) return;
  if (mode === 's2t' && s2tConverter) return;

  if (!loadPromise) {
    loadPromise = import('opencc-js')
      .then((OpenCC) => {
        t2sConverter = OpenCC.Converter({ from: 't', to: 'cn' });
        s2tConverter = OpenCC.Converter({ from: 'cn', to: 't' });
      })
      .catch(() => {
        loadPromise = null;
      });
  }
  await loadPromise;
}

export function convertChinese(text: string, mode: ConversionMode): string {
  if (mode === 'none' || !text) return text;
  try {
    if (mode === 't2s' && t2sConverter) return t2sConverter(text);
    if (mode === 's2t' && s2tConverter) return s2tConverter(text);
    return text;
  } catch {
    return text;
  }
}
