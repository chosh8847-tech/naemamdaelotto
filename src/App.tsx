import { App as NativeApp } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppContext, backHandlers, type AppState, type Route, type Tab } from './app/context.ts';
import { calculate, fetchNewDraws, isSample, saveConditions, storeSaved, type Saved } from './app/services.ts';
import { Modal } from './app/ui.tsx';
import { adviceText, autoConditions, GAMES, keepAbsent, toRule, type Conditions } from './lib/conditions.ts';
import { dateOfRound, nextRound, type Draw } from './lib/data.ts';
import type { Advice } from './lib/engine.ts';
import { Analysis } from './screens/Analysis.tsx';
import { AppInfo } from './screens/AppInfo.tsx';
import { AutoPick } from './screens/AutoPick.tsx';
import { CheckResult } from './screens/CheckResult.tsx';
import { ConditionsScreen } from './screens/Conditions.tsx';
import { DrawScreen } from './screens/DrawScreen.tsx';
import { Home } from './screens/Home.tsx';
import { ManualInput } from './screens/ManualInput.tsx';
import { MyNumbers } from './screens/MyNumbers.tsx';
import { QrScan } from './screens/QrScan.tsx';
import { Result } from './screens/Result.tsx';

const HOME: Route = { name: 'home' };
const tabRoute = (tab: Tab): Route => (tab === 'conditions' ? { name: 'conditions', tab: 'number' } : { name: tab });

function View({ route }: { route: Route }) {
  switch (route.name) {
    case 'home':
      return <Home route={route} />;
    case 'conditions':
      return <ConditionsScreen route={route} />;
    case 'analysis':
      return <Analysis route={route} />;
    case 'my':
      return <MyNumbers route={route} />;
    case 'draw':
      return <DrawScreen route={route} />;
    case 'result':
      return <Result route={route} />;
    case 'auto':
      return <AutoPick route={route} />;
    case 'qr':
      return <QrScan route={route} />;
    case 'manual':
      return <ManualInput route={route} />;
    case 'check':
      return <CheckResult route={route} />;
    case 'info':
      return <AppInfo route={route} />;
  }
}

export function App(props: { draws: Draw[]; conditions: Conditions; saved: Saved[] }) {
  const [draws, setDraws] = useState(props.draws);
  const [conditions, setConditions] = useState(() => keepAbsent(props.conditions, props.draws));
  const [saved, setSaved] = useState(props.saved);
  const [stack, setStack] = useState<Route[]>([HOME]);
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null);
  const [failed, setFailed] = useState<{ advice: Advice; from: 'draw' | 'auto' } | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const route = stack[stack.length - 1];

  const toast = useCallback((text: string) => setMessage({ text, id: Date.now() }), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(t);
  }, [message]);

  // 알림이 다음 화면까지 따라가 제목을 가리지 않게 한다
  // 저장하고 바로 앞 화면으로 돌아갈 때처럼 방금 띄운 알림은 남긴다
  useEffect(() => setMessage((m) => (m && Date.now() - m.id < 300 ? m : null)), [route]);

  // 새 회차는 주소가 설정돼 있을 때만, 켤 때 한 번 받는다
  useEffect(() => {
    void fetchNewDraws(props.draws).then((next) => {
      setDraws(next);
      // 새 회차에 나온 번호는 뺀 번호에서 지운다
      setConditions((c) => keepAbsent(c, next));
    });
  }, [props.draws]);

  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    void saveConditions(conditions).then((ok) => ok || toast('조건 저장 실패. 저장 공간을 확인해 주세요'));
  }, [conditions, toast]);

  // ---- 화면 이동 ----
  const stackRef = useRef(stack);
  useEffect(() => {
    stackRef.current = stack;
  });

  /** 처리했으면 true. 처음 화면이라 더 갈 곳이 없으면 false. */
  const goBack = useCallback((): boolean => {
    const top = backHandlers[backHandlers.length - 1];
    if (top) {
      top();
      return true;
    }
    if (stackRef.current.length <= 1) return false;
    setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
    return true;
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      const listener = NativeApp.addListener('backButton', () => {
        if (!goBack()) void NativeApp.minimizeApp();
      });
      return () => void listener.then((l) => l.remove());
    }
    // 브라우저: 뒤로 가기를 받을 칸을 여러 개 끼워 두고, 처리할 때마다 다시 채운다.
    // 한 칸만 두면 느린 PC에서 빠르게 연달아 누를 때 채우기 전에 앱 밖으로 나간다.
    const GUARDS = 6;
    const fill = (from: number) => {
      for (let i = from + 1; i <= GUARDS; i++) history.pushState(i, '');
    };
    history.replaceState(0, '');
    fill(0);
    const onPop = (e: PopStateEvent) => {
      const at = Number(e.state) || 0;
      if (goBack()) fill(at);
      else history.go(-at - 1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [goBack]);

  // 위(시계)와 아래(뒤로, 홈)의 그림 색을 그 자리의 바탕색에 맞춘다. Dark는 어두운 바탕이라는 뜻이다.
  const darkTop = ['home', 'draw', 'qr'].includes(route.name);
  const darkBottom = route.name === 'qr';
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const style = (dark: boolean) => (dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light);
    void SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: style(darkTop) });
    void SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: style(darkBottom) });
  }, [darkTop, darkBottom]);

  // ---- 뽑기 ----
  const run = useCallback(
    async (kind: 'draw' | 'auto', c: Conditions, replace: boolean) => {
      if (running.current) return;
      running.current = true;
      const slow = setTimeout(() => setBusy(true), 300);
      const startedAt = stackRef.current;
      try {
        const result = await calculate({ kind, rule: toRule(c, draws), count: GAMES });
        // 계산하는 동안 다른 화면으로 갔으면 끌고 오지 않는다
        if (stackRef.current !== startedAt) return;
        if (result.advice) setFailed({ advice: result.advice, from: kind });
        else setStack((s) => [...(replace ? s.slice(0, -1) : s), { name: kind, outcome: { ...result, conditions: c } }]);
      } catch {
        toast('뽑지 못했어요. 다시 눌러 주세요');
      } finally {
        clearTimeout(slow);
        setBusy(false);
        running.current = false;
      }
    },
    [draws, toast],
  );

  const latest = draws[draws.length - 1];
  const app = useMemo<AppState>(
    () => ({
      draws,
      latest,
      conditions,
      change: (patch) => setConditions((c) => keepAbsent({ ...c, ...patch }, draws)),
      saved,
      save: async (games, round) => {
        const now = new Date();
        const at = round ?? nextRound(latest, now).round;
        const draw = draws.find((d) => d.round === at);
        if (saved.some((s) => s.round === at && s.games.join('/') === games.join('/'))) {
          toast('이미 저장한 번호예요');
          return true;
        }
        const list: Saved[] = [
          { id: `${now.getTime()}-${games.join('.')}`, round: at, drawDate: draw?.date ?? dateOfRound(latest, at), savedAt: now.toISOString(), games },
          ...saved,
        ];
        if (!(await storeSaved(list))) {
          toast('저장 실패. 저장 공간을 확인해 주세요');
          return false;
        }
        setSaved(list);
        toast(`내 번호에 ${at}회로 저장했어요`);
        return true;
      },
      remove: (id) => {
        const list = saved.filter((s) => s.id !== id);
        void storeSaved(list).then((ok) => {
          if (ok) setSaved(list);
          else toast('지우지 못했어요. 다시 눌러 주세요');
        });
      },
      toast,
      draw: (replace = false) => void run('draw', conditions, replace),
      auto: (replace = false) => void run('auto', autoConditions(draws), replace),
      push: (r) => setStack((s) => [...s, r]),
      replace: (r) => setStack((s) => [...s.slice(0, -1), r]),
      back: () => void goBack(),
      goTab: (tab) => setStack(tab === 'home' ? [HOME] : [HOME, tabRoute(tab)]),
      openFromHome: (r) => setStack([HOME, r]),
    }),
    [draws, latest, conditions, saved, toast, run, goBack],
  );

  const advice = failed && adviceText(failed.advice);
  return (
    <AppContext value={app}>
      {isSample && (
        <div className="sample" role="alert">
          예시 데이터 (실제 당첨번호가 아니에요)
        </div>
      )}
      <View route={route} />
      {busy && (
        <div className="modal-back" role="status">
          <div className="modal busy">조건에 맞는 번호를 찾고 있어요…</div>
        </div>
      )}
      {failed && advice && (
        <Modal title="이 조건으로는 뽑을 수 없어요" onClose={() => setFailed(null)}>
          <p>{advice.lead}</p>
          <div className="tags">
            {advice.names.map((n) => (
              <b className="tag tone-pink" key={n}>
                {n}
              </b>
            ))}
          </div>
          <button
            className="button yellow"
            onClick={() => {
              setFailed(null);
              if (route.name !== 'conditions') app.goTab('conditions');
            }}
          >
            조건 바꾸기
          </button>
        </Modal>
      )}
      <div className="toast-area" role="status">
        {message && (
          <div className="toast" key={message.id}>
            {message.text}
          </div>
        )}
      </div>
    </AppContext>
  );
}
