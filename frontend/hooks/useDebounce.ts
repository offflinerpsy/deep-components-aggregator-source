// v0-components-aggregator-page/hooks/useDebounce.ts
// Debounce hook для autocomplete (250-300ms)

import { useEffect, useState } from 'react';

/**
 * Debounce hook
 * @param value - Значение для debounce
 * @param delay - Задержка в ms (default: 300)
 * @returns Debounced значение
 */
export function useDebounce<T>(value: T, delay: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}
