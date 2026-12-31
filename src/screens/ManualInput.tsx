import { useState } from 'react';
import { useApp, type Route } from '../app/context.ts';
import { Ball, Icon, PageTitle, Pic, Screen } from '../app/ui.tsx';
import { nextRound } from '../lib/data.ts';

export function ManualInput({ route }: { route: Extract<Route, { name: 'manual' }> }) {
  const { latest, push, back, save, toast } = useApp();
  const { add } = route;
  const [round, setRound] = useState(() => String(add ? nextRound(latest, new Date()).round : latest.round));
  const [saving, setSaving] = useState(false);
  const [games, setGames] = useState<number[][]>([[]]);
  const [current, setCurrent] = useState(0);
  const game = games[current];

  const roundNumber = Number(round);
  const setGame = (numbers: number[]) => setGames((list) => list.map((g, i) => (i === current ? numbers : g)));
  const toggle = (n: number) => {
    if (game.includes(n)) setGame(game.filter((x) => x !== n));
    else if (game.length === 6) toast('바꾸려면 고른 번호를 먼저 빼 주세요');
    else setGame([...game, n].sort((a, b) => a - b));
  };
  const step = (d: number) => setRound(String(Math.min(9999, Math.max(1, (roundNumber || latest.round) + d))));

  const done = async () => {
    if (!(roundNumber >= 1)) return toast('회차를 넣어 주세요');
    const filled = games.filter((g) => g.length > 0);
    if (filled.length === 0) return toast('번호 6개를 눌러 주세요');
    const short = games.findIndex((g) => g.length > 0 && g.length < 6);
    if (short >= 0) {
      setCurrent(short);
      return toast(`${short + 1}게임은 ${6 - games[short].length}개를 더 골라 주세요`);
    }
    if (!add) return push({ name: 'check', ticket: { round: roundNumber, games: filled } });
    setSaving(true);
    if (await save(filled, roundNumber)) back();
    else setSaving(false);
  };

  return (
    <Screen
      route={route}
      footer={
        <button className="button yellow" disabled={saving} onClick={() => void done()}>
          <Pic name={add ? 'save' : 'cup'} />
          {add ? '내 번호에 저장' : '당첨 확인하기'}
        </button>
      }
    >
      <PageTitle pic="pen" close>
        {add ? '번호 직접 추가' : '번호 직접 입력'}
      </PageTitle>
      <section className="card tone-yellow">
        <div className="stepper">
          <span>회차</span>
          <button className="icon-button" aria-label="앞 회차" onClick={() => step(-1)}>
            <Icon name="minus" />
          </button>
          <input inputMode="numeric" aria-label="회차" value={round} onChange={(e) => setRound(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          <button className="icon-button" aria-label="다음 회차" onClick={() => step(1)}>
            <Icon name="plus" />
          </button>
        </div>
      </section>
      <section className="card">
        {(games.length > 1 || game.length === 6) && (
          <div className="choices" role="group" aria-label="게임 고르기">
            {games.map((g, i) => (
              <button className="slim" key={i} aria-pressed={i === current} onClick={() => setCurrent(i)}>
                {i + 1}게임{g.length > 0 && g.length < 6 ? ` (${g.length})` : ''}
              </button>
            ))}
            {games.length < 5 && games.every((g) => g.length === 6) && (
              <button
                className="slim"
                onClick={() => {
                  setGames([...games, []]);
                  setCurrent(games.length);
                }}
              >
                게임 더하기
              </button>
            )}
          </div>
        )}
        <div className="balls manual-slots" aria-label={`${current + 1}게임에서 고른 번호`}>
          {[0, 1, 2, 3, 4, 5].map((i) => (game[i] ? <Ball key={i} n={game[i]} /> : <span key={i} className="ball ball-empty" />))}
        </div>
        <p>{game.length < 6 ? `${add ? '저장할' : '용지에 적힌'} 번호를 눌러 주세요 (${game.length}/6)` : '6개를 모두 골랐어요'}</p>
        <div className="number-grid">
          {Array.from({ length: 45 }, (_, i) => i + 1).map((n) => (
            <button key={n} aria-pressed={game.includes(n)} onClick={() => toggle(n)}>
              {n}
            </button>
          ))}
        </div>
      </section>
    </Screen>
  );
}
