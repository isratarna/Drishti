import { useSyncExternalStore } from 'react';

let status = 'প্রস্তুত';
const listeners = new Set<() => void>();

export function setStatus(next: string) {
  status = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useStatus = () => useSyncExternalStore(subscribe, () => status);
