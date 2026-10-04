"use client";

import { useState, useEffect } from "react";

/**
 * Custom React hook that debounces any fast-changing value.
 *
 * @param value The value to debounce (e.g. search input text)
 * @param delay The delay in milliseconds (default: 300ms)
 * @returns The debounced value, updated only after `delay` ms of inactivity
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
