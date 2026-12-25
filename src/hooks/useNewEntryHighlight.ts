import { useEffect, useRef, useState } from 'react';

/**
 * Tracks newly added item IDs after initial mount so only live-appended entries
 * trigger a brief highlight animation without flashing pre-existing items on view switch.
 */
export function useNewEntryHighlight(ids: string[], durationMs = 1300): Set<string> {
  const seenRef = useRef<Set<string> | null>(null);
  const timersRef = useRef<number[]>([]);
  const [highlighted, setHighlighted] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  const signature = ids.join('|');

  useEffect(() => {
    if (seenRef.current === null) {
      seenRef.current = new Set(ids);
      return;
    }

    const newlyAdded: string[] = [];
    for (const id of ids) {
      if (!seenRef.current.has(id)) {
        seenRef.current.add(id);
        newlyAdded.push(id);
      }
    }

    if (newlyAdded.length === 0) return;

    setHighlighted((prev) => {
      const next = new Set(prev);
      newlyAdded.forEach((id) => next.add(id));
      return next;
    });

    const timer = window.setTimeout(() => {
      setHighlighted((prev) => {
        const next = new Set(prev);
        newlyAdded.forEach((id) => next.delete(id));
        return next;
      });
    }, durationMs);

    timersRef.current.push(timer);
  }, [signature, durationMs]);

  return highlighted;
}
