import { useApp, type Route } from '../app/context.ts';
import { Balls, PageTitle, Pic, Screen, Tile, WinningNumbers } from '../app/ui.tsx';
import type { Draw } from '../lib/data.ts';
import { FIXED_PRIZE, rankOf } from '../lib/ticket.ts';
import { SaveButton } from './Result.tsx';

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;

/** 게임마다 맞은 번호에만 색을 넣고 등수를 붙인다. draw가 없으면 아직 결과가 없는 회차다. */
export function CheckedGames({ games, draw }: { games: number[][]; draw?: Draw }) {
  return (
    <div className="checked">
      {games.map((g, i) => {
        const rank = draw ? rankOf(g, draw) : null;
        // 보너스는 2등일 때만 등수에 쓰인다
        const hit = (n: number) => !!draw && (draw.numbers.includes(n) || (rank === 2 && n === draw.bonus));
        return (
          <div className="checked-row" key={i}>
            <Balls numbers={g} isOff={(n) => !hit(n)} />
            {rank !== null && <b className={rank > 0 ? 'win' : ''}>{rank > 0 ? `${rank}등` : '낙첨'}</b>}
          </div>
        );
      })}
    </div>
  );
}

/** 게임마다의 등수는 아래 목록에 나오므로, 여기에는 가장 높은 등수와 정해진 당첨금만 쓴다 */
function headline(games: number[][], draw: Draw) {
  const ranks = games.map((g) => rankOf(g, draw)).filter((r) => r > 0).sort((a, b) => a - b);
  if (ranks.length === 0) return { win: false, title: '낙첨', detail: '아쉽지만 맞은 게임이 없어요' };
  const title = `${ranks[0]}등 당첨`;
  if (ranks[0] <= 3) return { win: true, title, detail: '당첨금은 동행복권에서 확인하세요' };
  const total = ranks.reduce((a: number, r) => a + (FIXED_PRIZE[r] ?? 0), 0);
  return { win: true, title, detail: ranks.length > 1 ? `${ranks.length}게임 당첨금 ${won(total)}` : `당첨금 ${won(total)}` };
}

export function CheckResult({ route }: { route: Extract<Route, { name: 'check' }> }) {
  const { draws, openFromHome } = useApp();
  const { ticket } = route;
  const draw = draws.find((d) => d.round === ticket.round);
  const head = draw && headline(ticket.games, draw);
  return (
    <Screen
      route={route}
      tab="my"
      footer={
        <div className="two-buttons">
          <SaveButton games={ticket.games} round={ticket.round} tone="tone-pink">
            이 번호 저장
          </SaveButton>
          <button className="button yellow" onClick={() => openFromHome({ name: 'qr' })}>
            <Pic name="qr" />
            다른 용지
          </button>
        </div>
      }
    >
      <PageTitle pic="qr" side={<small>{`${ticket.round}회 · ${ticket.games.length}게임`}</small>}>
        당첨확인 결과
      </PageTitle>
      <section className={`check-head ${head?.win ? 'yellow' : ''}`}>
        <Tile pic={head ? (head.win ? 'cup' : 'smile') : 'cal'} tone={head?.win ? 'white' : 'yellow'} />
        <div>
          <h2>{head ? head.title : '아직 결과가 없어요'}</h2>
          <p>{head ? head.detail : '추첨 전이거나 앱에 없는 회차예요'}</p>
        </div>
      </section>
      {draw && (
        <section className="card tone-green">
          <h2 className="with-pic">
            <Pic name="cal" />
            당첨번호
          </h2>
          <WinningNumbers draw={draw} />
        </section>
      )}
      <section className="card grow">
        <h2 className="with-pic">
          <Pic name="save" />내 용지
        </h2>
        <CheckedGames games={ticket.games} draw={draw} />
      </section>
      <p className="note">받기 전에 동행복권에서 한 번 더 확인하세요.</p>
    </Screen>
  );
}
