import { useApp, type Route } from '../app/context.ts';
import { Balls, HotList, Pic, Screen, Tile, WinningNumbers } from '../app/ui.tsx';
import { formatDate, nextRound } from '../lib/data.ts';
import { hotNumbers } from '../lib/stats.ts';

export function Home({ route }: { route: Route }) {
  const { draws, latest, saved, auto, goTab, push } = useApp();
  const missing = nextRound(latest, new Date()).round - latest.round - 1;
  const hot = hotNumbers(draws, 5).slice(0, 5);
  // 가장 최근에 저장한 회차의 번호
  const round = saved[0]?.round;
  const games = saved.filter((s) => s.round === round).flatMap((s) => s.games);
  return (
    <Screen route={route} tab="home" className="home">
      <header className="hero">
        <div className="line">
          <b>
            <Pic name="smile" />
            내맘대로또
          </b>
          <small>{formatDate(latest.date)} 추첨</small>
        </div>
        <h1>{latest.round}회 당첨번호</h1>
        <WinningNumbers draw={latest} />
        {missing > 0 && <p>그 뒤 {missing}개 회차는 아직 앱에 없어요</p>}
      </header>
      <button className="one-touch yellow" onClick={() => auto()}>
        <Tile pic="smile" />
        <span>
          <b>원터치 자동조합</b>
          <small>한 번만 누르면 5게임 완성</small>
        </span>
      </button>
      <div className="menu">
        <button className="tone-sky" onClick={() => goTab('conditions')}>
          <Tile pic="slider" />
          <span>
            <b>맞춤 조합</b>
            <small>내 조건대로 추첨</small>
          </span>
        </button>
        <button className="tone-green" onClick={() => push({ name: 'qr' })}>
          <Tile pic="qr" />
          <span>
            <b>QR 당첨확인</b>
            <small>비추면 바로 확인</small>
          </span>
        </button>
      </div>
      <button className="card home-card tone-purple" onClick={() => goTab('analysis')}>
        <span className="line">
          <b>
            <Pic name="fire" />
            자주 나온 번호
          </b>
          <small>최근 5회</small>
        </span>
        {hot.length > 0 ? <HotList list={hot} /> : <span>두 번 이상 나온 번호가 없어요</span>}
      </button>
      <button className="card home-card my-card tone-pink" onClick={() => goTab('my')}>
        <span className="line">
          <b>
            <Pic name="save" />
            내가 저장한 번호
          </b>
          {games.length > 0 && (
            <small>
              {round}회 · {games.length}게임
            </small>
          )}
        </span>
        {games.length > 0 ? games.slice(0, 5).map((g, i) => <Balls key={i} numbers={g} />) : <span>번호를 뽑아 저장해 보세요</span>}
      </button>
    </Screen>
  );
}
