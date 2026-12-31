import { useState } from 'react';
import { useApp, type Route } from '../app/context.ts';
import type { Saved } from '../app/services.ts';
import { Balls, Modal, PageTitle, Pic, Screen } from '../app/ui.tsx';
import { nextRound, type Draw } from '../lib/data.ts';
import { rankOf } from '../lib/ticket.ts';
import { CheckedGames } from './CheckResult.tsx';

/** 등수마다 몇 게임인지. 당첨이 없으면 낙첨. */
function summary(items: Saved[], draw: Draw): string {
  const ranks = items.flatMap((s) => s.games).map((g) => rankOf(g, draw));
  const won = ([1, 2, 3, 4, 5] as const).filter((r) => ranks.includes(r));
  return won.length > 0 ? won.map((r) => `${r}등 ${ranks.filter((x) => x === r).length}게임`).join(', ') : '낙첨';
}

const monthDay = (date: Date) => `${date.getMonth() + 1}월 ${date.getDate()}일`;

export function MyNumbers({ route }: { route: Route }) {
  const { draws, latest, saved, remove, goTab, push } = useApp();
  const [deleting, setDeleting] = useState<Saved | null>(null);
  const next = nextRound(latest, new Date()).round;
  const rounds = [...new Set(saved.map((s) => s.round))].sort((a, b) => b - a);
  return (
    <Screen route={route} tab="my">
      <PageTitle pic="save">내 번호</PageTitle>
      {saved.length === 0 && (
        <section className="card tone-sky empty">
          <Pic name="smile" />
          <h2>저장한 번호가 없어요</h2>
          <p>추첨이 끝나면 등수도 보여드려요</p>
          <button className="button yellow" onClick={() => goTab('home')}>
            번호 뽑으러 가기
          </button>
        </section>
      )}
      {rounds.map((round) => {
        const items = saved.filter((s) => s.round === round);
        const draw = draws.find((d) => d.round === round);
        const day = monthDay(new Date(items[0].drawDate + 'T00:00:00'));
        return (
          <section className={`card ${draw ? 'tone-yellow' : 'tone-sky'}`} key={round}>
            <div className="line">
              <b>
                <Pic name={draw ? 'cup' : 'cal'} />
                {round}회
              </b>
              <small>{draw ? summary(items, draw) : round < next ? '아직 결과가 없어요' : `${day} 토요일 추첨`}</small>
            </div>
            {items.map((s) => (
              <div className="bundle" key={s.id}>
                {draw ? (
                  <CheckedGames games={s.games} draw={draw} />
                ) : (
                  <div className="saved-games">
                    {s.games.map((g, i) => (
                      <Balls key={i} numbers={g} />
                    ))}
                  </div>
                )}
                <div className="bundle-foot">
                  <small>{monthDay(new Date(s.savedAt))}에 저장</small>
                  <button className="link" aria-label={`${round}회 번호 삭제`} onClick={() => setDeleting(s)}>
                    삭제
                  </button>
                </div>
              </div>
            ))}
          </section>
        );
      })}
      <button className="button dashed" onClick={() => push({ name: 'manual', add: true })}>
        <Pic name="pen" />
        번호 직접 추가
      </button>
      {saved.length > 0 && <p className="note">받기 전에 동행복권에서 한 번 더 확인하세요.</p>}
      <button className="link info-link" onClick={() => push({ name: 'info' })}>
        앱 정보
      </button>
      {deleting && (
        <Modal title="이 번호를 지울까요?" onClose={() => setDeleting(null)}>
          <p>
            {deleting.round}회 {deleting.games.length}게임이 지워지고 되돌릴 수 없어요
          </p>
          <div className="two-buttons">
            <button className="button tone-sky" onClick={() => setDeleting(null)}>
              그대로 두기
            </button>
            <button
              className="button navy"
              onClick={() => {
                remove(deleting.id);
                setDeleting(null);
              }}
            >
              지우기
            </button>
          </div>
        </Modal>
      )}
    </Screen>
  );
}
