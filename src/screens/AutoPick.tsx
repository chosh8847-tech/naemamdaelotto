import { useApp, type Route } from '../app/context.ts';
import { FAIR_NOTE, PageTitle, Pic, Screen, type PicName } from '../app/ui.tsx';
import { hotNumbers } from '../lib/stats.ts';
import { fewText, GameList, ResultButtons } from './Result.tsx';

/** 한 줄에 들어가게 앞의 5개만 쓴다 */
const short = (list: number[]) => list.slice(0, 5).join(' · ') + (list.length > 5 ? ` 외 ${list.length - 5}개` : '');

export function AutoPick({ route }: { route: Extract<Route, { name: 'auto' }> }) {
  const { auto, draws } = useApp();
  const { outcome } = route;
  const { conditions: c, widenedSum, games } = outcome;
  const sum = widenedSum ?? c.sum;
  const hot = hotNumbers(draws, 5).map((h) => h.number);
  const rows: [PicName, string, string][] = [
    ['fire', '자주 나온 번호', hot.length > 0 ? short(hot) : '없음'],
    ['pair', '홀짝 비율', `${c.odd.odd}:${6 - c.odd.odd}`],
    ['sum', '번호 합계', `${sum.min}~${sum.max}`],
  ];
  return (
    <Screen route={route} tab="home" footer={<ResultButtons key={games.join()} outcome={outcome} again="다시 조합" onAgain={() => auto(true)} />}>
      <PageTitle pic="smile">원터치 자동조합</PageTitle>
      <section className="card tone-yellow why">
        {rows.map(([pic, name, value]) => (
          <div className="line" key={name}>
            <span className="with-pic">
              <Pic name={pic} />
              {name}
            </span>
            <b>{value}</b>
          </div>
        ))}
        {widenedSum && <p>맞는 조합이 없어 합계 범위를 넓혔어요</p>}
        {games.length < 5 && <p>{fewText(games.length)}</p>}
      </section>
      <GameList games={games} />
      <p className="note">{FAIR_NOTE}</p>
    </Screen>
  );
}
