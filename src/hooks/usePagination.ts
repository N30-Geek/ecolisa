import { useEffect, useMemo, useState } from 'react';

export const MIN_TABLE_PAGE_SIZE = 25;
export const DEFAULT_TABLE_PAGE_SIZE = 25;
const PAGE_SIZE_STORAGE_KEY = 'ecolisa_default_page_size';
const PAGE_SIZE_EVENT = 'ecolisa:page-size-changed';

export function clampTablePageSize(value?: number | null): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < MIN_TABLE_PAGE_SIZE) return DEFAULT_TABLE_PAGE_SIZE;
  return Math.min(500, Math.round(n));
}

export function getGlobalPageSize(): number {
  try {
    const raw = localStorage.getItem(PAGE_SIZE_STORAGE_KEY);
    if (!raw) return DEFAULT_TABLE_PAGE_SIZE;
    return clampTablePageSize(Number(raw));
  } catch {
    return DEFAULT_TABLE_PAGE_SIZE;
  }
}

export function setGlobalPageSize(value: number): number {
  const clamped = clampTablePageSize(value);
  try {
    localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(clamped));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PAGE_SIZE_EVENT, { detail: clamped }));
  }
  return clamped;
}

export function useGlobalPageSize(): number {
  const [size, setSize] = useState<number>(() => getGlobalPageSize());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      setSize(clampTablePageSize(detail ?? getGlobalPageSize()));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === PAGE_SIZE_STORAGE_KEY) {
        setSize(getGlobalPageSize());
      }
    };
    window.addEventListener(PAGE_SIZE_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PAGE_SIZE_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return size;
}

export function buildPageSizeOptions(currentSize: number, baseOptions: number[] = [25, 50, 100, 200]): number[] {
  const merged = new Set<number>(
    baseOptions.filter((n) => n >= MIN_TABLE_PAGE_SIZE)
  );
  merged.add(MIN_TABLE_PAGE_SIZE);
  merged.add(50);
  merged.add(100);
  if (currentSize >= MIN_TABLE_PAGE_SIZE) merged.add(currentSize);
  return Array.from(merged).sort((a, b) => a - b);
}

export interface UsePaginationOptions {
  defaultPage?: number;
  defaultPageSize?: number;
  pageSizeOptions?: number[];
}

export function usePagination<T>(items: T[], options: UsePaginationOptions = {}) {
  const globalPageSize = useGlobalPageSize();
  const { defaultPage = 1, defaultPageSize, pageSizeOptions = [25, 50, 100, 200] } = options;

  // Garantit au moins 25 éléments par page par défaut, et suit la préférence globale des Paramètres
  const resolvedInitial = Math.max(globalPageSize, clampTablePageSize(defaultPageSize));

  const [page, setPage] = useState(defaultPage);
  const [pageSize, setPageSize] = useState(resolvedInitial);

  // Synchroniser automatiquement si l'utilisateur change le nombre d'éléments dans Paramètres
  useEffect(() => {
    setPageSize(globalPageSize);
  }, [globalPageSize]);

  const effectiveOptions = useMemo(
    () => buildPageSizeOptions(pageSize, pageSizeOptions),
    [pageSize, pageSizeOptions]
  );

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    setPage(1);
  }, [items, pageSize]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize]);

  return {
    page,
    setPage,
    pageSize,
    setPageSize: (next: number) => setPageSize(clampTablePageSize(next)),
    pageSizeOptions: effectiveOptions,
    paginated,
    total,
    totalPages,
    start: Math.min(total, (page - 1) * pageSize + 1),
    end: Math.min(total, page * pageSize),
  };
}
