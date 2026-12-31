import { createContext, useContext, useEffect, useRef } from 'react';
import type { Conditions } from '../lib/conditions.ts';
import type { Draw } from '../lib/data.ts';
import type { JobResult } from '../lib/engine.ts';
import type { Ticket } from '../lib/ticket.ts';
import type { Saved } from './services.ts';

export interface Outcome extends JobResult {
  /** 뽑을 때 걸려 있던 조건. 뽑은 뒤 조건을 바꿔도 결과 화면의 설명은 그대로다. */
  conditions: Conditions;
}

export type Route =
  | { name: 'home' }
  | { name: 'conditions'; tab: 'number' | 'pattern' }
  | { name: 'analysis' }
  | { name: 'my' }
  | { name: 'draw'; outcome: Outcome }
  | { name: 'result'; outcome: Outcome }
  | { name: 'auto'; outcome: Outcome }
  | { name: 'qr' }
  /** add: 확인하지 않고 내 번호에 바로 넣는다 */
  | { name: 'manual'; add?: boolean }
  | { name: 'check'; ticket: Ticket }
  | { name: 'info' };

export type Tab = 'home' | 'conditions' | 'analysis' | 'my';

export interface AppState {
  draws: Draw[];
  latest: Draw;
  conditions: Conditions;
  /** 조건 일부만 바꾼다 */
  change: (patch: Partial<Conditions>) => void;
  saved: Saved[];
  /** round를 주지 않으면 다음에 추첨할 회차로 저장한다 */
  save: (games: number[][], round?: number) => Promise<boolean>;
  remove: (id: string) => void;
  toast: (message: string) => void;
  /** 내가 건 조건으로 뽑고 추첨 화면으로 간다 */
  draw: (replace?: boolean) => void;
  /** 원터치 자동조합 */
  auto: (replace?: boolean) => void;
  push: (route: Route) => void;
  replace: (route: Route) => void;
  back: () => void;
  goTab: (tab: Tab) => void;
  /** 처음 화면 위에 이 화면 하나만 남긴다 */
  openFromHome: (route: Route) => void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const app = useContext(AppContext);
  if (!app) throw new Error('AppContext 없음');
  return app;
}

/** 뒤로 가기를 먼저 받을 창들. 마지막에 연 것이 먼저 닫힌다. */
export const backHandlers: (() => void)[] = [];

export function useBackHandler(handler: () => void) {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    const h = () => ref.current();
    backHandlers.push(h);
    return () => {
      backHandlers.splice(backHandlers.indexOf(h), 1);
    };
  }, []);
}
