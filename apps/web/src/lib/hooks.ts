'use client';

import { useEffect, useState } from 'react';

/**
 * Reads a query-string parameter on the client without requiring a Suspense
 * boundary during static rendering.
 */
export function useInitialParam(name: string): string {
  const [value, setValue] = useState('');
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setValue(params.get(name) ?? '');
  }, [name]);
  return value;
}

export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
