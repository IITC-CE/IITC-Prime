// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE
declare module 'scored-fuzzysearch' {
  interface SearcherOptions {
    scoreIncreasePerSequencialMatchedLetter?: number;
    initialScoreDecreasePerLetter?: number;
    scoreDecreasePerLetterBeforeMatch?: number;
    scoreDecreasePerLetterAfterMatch?: number;
  }

  interface MatchIndex {
    start: number;
    length: number;
  }

  // Strings of equal length are compared as a whole, and the result is a boolean
  type Searcher = (needle: string, haystack: string) => number | boolean;

  export function createSearcher(options: SearcherOptions): Searcher;
  export const fuzzysearch: Searcher;
  export function findMatchIndices(needle: string, haystack: string): MatchIndex[] | 0;
}
