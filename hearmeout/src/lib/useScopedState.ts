import { useState } from 'react';

// Reset local edits before rendering a different record, without remounting
// controls on unrelated updates or exposing an old value for one frame.
export function useScopedState<T>(key: string | null | undefined, initial: T) {
  const [previous, setPrevious] = useState(key);
  const [value, setValue] = useState(initial);
  if (previous !== key) {
    setPrevious(key);
    setValue(initial);
  }
  return [previous === key ? value : initial, setValue] as const;
}
