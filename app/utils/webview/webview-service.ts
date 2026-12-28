// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

export type ScriptEvaluator = <T>(js: string) => Promise<T | null>;

let _evaluator: ScriptEvaluator | null = null;

export const webviewService = {
  register(evaluateFn: ScriptEvaluator): void {
    _evaluator = evaluateFn;
  },
  unregister(): void {
    _evaluator = null;
  },
  async evaluate<T = string>(js: string): Promise<T | null> {
    if (!_evaluator) return null;
    return _evaluator<T>(js);
  },
};
