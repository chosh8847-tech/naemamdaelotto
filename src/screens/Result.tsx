import { useState } from 'react';
import { useApp, type Outcome, type Route } from '../app/context.ts';
import { Balls, ConditionTags, FAIR_NOTE, PageTitle, Pic, Screen, type Tone } from '../app/ui.tsx';
import { activeKeys } from '../lib/conditions.ts';
import { lowCount, oddCount, sumOf } from '../lib/stats.ts';

const TONES: Tone[] = ['yellow', 'sky', 'green', 'pink', 'purple'];

export function GameList({ games }: { games: number[][] }) {
  return (
    <section className="card games">
      {games.map((g, i) => (
        <div className="game" key={g.join()}>
          <div className="line">
            <b className={`tag tone-${TONES[i % 5]}`}>{i + 1}게임</b>
            <small>{`홀짝 ${oddCount(g)}:${6 - oddCount(g)} · 고저 ${lowCount(g)}:${6 - lowCount(g)} · 합계 ${sumOf(g)}`}</small>
          </div>
          <Balls numbers={g} />
        </div>
      ))}
    </section>
  );
}

/** 맞는 조합이 5개보다 적을 때 알리는 말 */
export const fewText = (count: number) => `맞는 조합이 ${count}개뿐이라 ${count}게임만 나왔어요`;

/** 저장 단추. 한 번 저장하면 다시 누를 수 없다. */
export function SaveButton({ games, round, tone, children }: { games: number[][]; round?: number; tone: string; children: string }) {
  const { save } = useApp();
  const [state, setState] = useState<'ready' | 'saving' | 'saved'>('ready');
  return (
    <button
      className={`button ${tone}`}
      disabled={state !== 'ready'}
      onClick={async () => {
        setState('saving');
        setState((await save(games, round)) ? 'saved' : 'ready');
      }}
    >
      <Pic name="save" />
      {state === 'saved' ? '저장했어요' : children}
    </button>
  );
}

export function ResultButtons({ outcome, again, onAgain }: { outcome: Outcome; again: string; onAgain: () => void }) {
  return (
    <div className="two-buttons">
      <button className="button tone-sky" onClick={onAgain}>
        <Pic name="again" />
        {again}
      </button>
      <SaveButton games={outcome.games} tone="yellow">
        번호 저장
      </SaveButton>
    </div>
  );
}

export function Result({ route }: { route: Extract<Route, { name: 'result' }> }) {
  const { draw } = useApp();
  const { outcome } = route;
  const on = activeKeys(outcome.conditions);
  const n = outcome.games.length;
  const free = on.number.length + on.pattern.length === 0;
  return (
    <Screen route={route} tab="home" footer={<ResultButtons key={outcome.games.join()} outcome={outcome} again="다시 뽑기" onAgain={() => draw(true)} />}>
      <PageTitle pic="smile">추첨 결과</PageTitle>
      <section className="card tone-sky">
        <h2 className="with-pic">
          <Pic name="slider" />
          {free ? '조건 없이 무작위로 뽑았어요' : `번호 ${on.number.length}개 + 패턴 ${on.pattern.length}개 조건에 모두 맞아요`}
        </h2>
        {n < 5 && <p>{fewText(n)}</p>}
        {!free && <ConditionTags conditions={outcome.conditions} white />}
      </section>
      <GameList games={outcome.games} />
      <p className="note">{FAIR_NOTE}</p>
    </Screen>
  );
}
