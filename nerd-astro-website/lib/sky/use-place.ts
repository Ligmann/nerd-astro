'use client';
import { useEffect, useState } from 'react';
import type { Lang } from '../site';
import type { Place } from './ephem';
import { guessPlace } from './places';
import { useSaved } from './store';

/** The chosen place, or the one guessed from the time zone; null until it is known (and on the server). */
export function usePlace(lang: Lang): Place | null {
  const s = useSaved(), [guess, setGuess] = useState<Place | null>(null), [up, setUp] = useState(false);
  useEffect(() => { setUp(true); if (!s.place) void guessPlace(lang).then(setGuess); }, [lang, s.place]);
  return up ? s.place ?? guess : null;
}
