import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useApp, type Route } from '../app/context.ts';
import { Ball, Balls, Choices, CONDITION_LOOK, HotList, PageTitle, PeriodSelect, Screen, Switch, Tile } from '../app/ui.tsx';
import { activeKeys, CONDITION_NAMES, PATTERN_KEYS, prevRange, SLOTS, slotsOf, type ConditionKey, type PatternKey } from '../lib/conditions.ts';
import { one } from '../lib/report.ts';
import {
  absentNumbers,
  decadeMost,
  endingMost,
  getStats,
  hotNumbers,
  lowCount,
  oddCount,
  pairCount,
  recent,
  sumOf,
} from '../lib/stats.ts';

const ONE_TO_SIX = [1, 2, 3, 4, 5, 6] as const;

export function ConditionsScreen({ route }: { route: Extract<Route, { name: 'conditions' }> }) {
  const { replace, draw, conditions } = useApp();
  const on = activeKeys(conditions);
  const total = on.number.length + on.pattern.length;
  return (
    <Screen
      route={route}
      tab="conditions"
      footer={
        <>
          <p className="footer-note">
            {total === 0 ? (
              '켜진 조건 없이 무작위로 뽑아요'
            ) : (
              <>
                <b>번호 {on.number.length}개</b> + <b>패턴 {on.pattern.length}개</b> 조건을 모두 합쳐서 뽑아요
              </>
            )}
          </p>
          <button className="button yellow" onClick={() => draw()}>
            이 조건으로 추첨하기
          </button>
        </>
      }
    >
      <PageTitle pic="slider">맞춤 조합</PageTitle>
      <div className="sub-tabs" role="tablist">
        {(['number', 'pattern'] as const).map((tab) => (
          <button key={tab} role="tab" aria-selected={route.tab === tab} onClick={() => route.tab !== tab && replace({ name: 'conditions', tab })}>
            {tab === 'number' ? '번호' : '패턴'} 조건 {on[tab].length}개
          </button>
        ))}
      </div>
      {route.tab === 'number' ? <NumberConditions /> : <PatternConditions />}
    </Screen>
  );
}

/** 밀어서 비율을 고르는 레버 */
function Lever({ label, max, value, text, onChange }: { label: string; max: number; value: number; text: string; onChange: (v: number) => void }) {
  const before = useRef(value);
  return (
    <input
      className="lever"
      type="range"
      min={0}
      max={max}
      step={10}
      value={value}
      aria-label={label}
      aria-valuetext={text}
      style={{ '--filled': value / max } as CSSProperties}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerDown={() => (before.current = value)}
      // 화면을 위아래로 밀다가 레버에 닿은 것이면 비율을 되돌린다
      onPointerCancel={() => onChange(before.current)}
    />
  );
}

function NumberCard({ name, select, children }: { name: 'hot' | 'exclude' | 'prev'; select?: ReactNode; children: ReactNode }) {
  const { conditions: c, change } = useApp();
  const look = CONDITION_LOOK[name];
  return (
    <section className={`card tone-${look.tone}`}>
      <div className="card-head">
        <Tile pic={look.pic} />
        <h2>{CONDITION_NAMES[name]}</h2>
        {c[name].on && select}
        <Switch on={c[name].on} label={CONDITION_NAMES[name]} onChange={(on) => change({ [name]: { ...c[name], on } })} />
      </div>
      {c[name].on && children}
    </section>
  );
}

function NumberConditions() {
  const { draws, latest, conditions: c, change } = useApp();
  const hot = hotNumbers(draws, c.hot.period);
  const absent = absentNumbers(draws, c.exclude.period);
  const excluded = c.exclude.numbers;
  const setHot = (patch: Partial<typeof c.hot>) => change({ hot: { ...c.hot, ...patch } });
  const setExcluded = (numbers: number[]) => change({ exclude: { ...c.exclude, numbers } });
  const toggle = (n: number) => setExcluded(excluded.includes(n) ? excluded.filter((x) => x !== n) : [...excluded, n].sort((a, b) => a - b));
  const hotSlots = slotsOf(c.hot.percent);
  return (
    <>
      <NumberCard name="hot" select={<PeriodSelect label="자주 나온 번호 기간" value={c.hot.period} onChange={(period) => setHot({ period })} />}>
        {hot.length > 0 ? <HotList list={hot} /> : <p>두 번 이상 나온 번호가 없어요</p>}
        <Choices
          label="넣는 방법"
          options={['count', 'ratio'] as const}
          value={c.hot.mode}
          text={(m) => (m === 'count' ? '개수로 정하기' : '비율로 정하기')}
          onChange={(mode) => setHot({ mode })}
        />
        {c.hot.mode === 'count' ? (
          <div>
            <p>한 게임에 넣을 최대 개수</p>
            <Choices label="최대 개수" options={ONE_TO_SIX} value={c.hot.max} onChange={(max) => setHot({ max })} />
          </div>
        ) : (
          <div className="ratio">
            <p className="ends">
              <span>
                자주 나온 번호 <b>{c.hot.percent}%</b>
              </span>
              <span>
                그 외 번호 <b>{100 - c.hot.percent}%</b>
              </span>
            </p>
            <Lever label="자주 나온 번호 비율" max={100} value={c.hot.percent} text={`${c.hot.percent}%`} onChange={(percent) => setHot({ percent })} />
            <p className="ends">
              <span>
                {SLOTS}개 중 {hotSlots}개
              </span>
              <span>
                {SLOTS}개 중 {SLOTS - hotSlots}개
              </span>
            </p>
          </div>
        )}
      </NumberCard>

      <NumberCard
        name="exclude"
        select={<PeriodSelect label="제외수 기간" value={c.exclude.period} onChange={(period) => change({ exclude: { ...c.exclude, period } })} />}
      >
        {absent.length > 0 ? (
          <>
            <div className="absent-head">
              <p role="status">
                안 나온 번호 {absent.length}개 중 <b>{excluded.length}개 제외</b>
              </p>
              <div>
                <button className="slim outline-slim" onClick={() => setExcluded(absent)}>
                  전체 선택
                </button>
                <button className="slim outline-slim" onClick={() => setExcluded([])}>
                  전체 해제
                </button>
              </div>
            </div>
            <div className="absent-grid">
              {absent.map((n) => (
                <button key={n} aria-pressed={excluded.includes(n)} aria-label={`${n}번 빼기`} onClick={() => toggle(n)}>
                  <Ball n={n} strike={excluded.includes(n)} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>이 기간에는 모든 번호가 나왔어요</p>
        )}
      </NumberCard>

      <NumberCard name="prev">
        <Balls numbers={latest.numbers} />
        <div className="ratio">
          <p className="ends">
            <span>섞는 비율</span>
            <b className="big">{prevRange(c.prev.percent)}</b>
          </p>
          <Lever label="섞는 비율" max={50} value={c.prev.percent} text={prevRange(c.prev.percent)} onChange={(percent) => change({ prev: { ...c.prev, percent } })} />
          <p role="status">
            {c.prev.percent === 0 ? '이 번호를 하나도 넣지 않기' : `번호 ${SLOTS}개 중 0~${slotsOf(c.prev.percent)}개를 무작위로 섞기`}
          </p>
        </div>
      </NumberCard>
    </>
  );
}

interface PatternRow {
  info: string;
  /** 회차 하나의 실제 값 */
  round?: (numbers: number[]) => string;
  value?: string;
  options?: { text: string; on: boolean; pick: () => void }[];
}

const average = (list: number[]) => one(Math.round((sumOf(list) / list.length) * 10) / 10);

function PatternConditions() {
  const { draws, conditions: c, change } = useApp();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const flip = (id: string) =>
    setOpen((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const period = c.view.pattern;
  const s = getStats(draws, period);
  const list = recent(draws, period);
  const avg = (f: (numbers: number[]) => number) => average(list.map((d) => f(d.numbers)));

  /** 고를 수 있는 값. 지금 값이 목록에 없으면 함께 보여준다. */
  const options = <K extends PatternKey, V>(key: K, values: V[], now: V, text: (v: V) => string, patch: (v: V) => Partial<(typeof c)[K]>) => {
    const all = values.some((v) => text(v) === text(now)) ? values : [now, ...values];
    return all.map((v) => ({ text: text(v), on: text(v) === text(now), pick: () => change({ [key]: { ...c[key], ...patch(v) } }) }));
  };
  const pair = (v: number) => `${v}:${6 - v}`;
  const range = (v: { min: number; max: number }) => `${v.min}~${v.max}`;
  const pairs = (v: number) => (v === 0 ? '없음' : `${v}쌍까지`);
  const upTo = (v: number) => `${v}개까지`;

  const rows: Record<PatternKey, PatternRow> = {
    odd: {
      info: `평균 홀 ${avg(oddCount)} : 짝 ${avg((n) => 6 - oddCount(n))}`,
      round: (n) => pair(oddCount(n)),
      value: pair(c.odd.odd),
      options: options('odd', [1, 2, 3, 4, 5], c.odd.odd, pair, (odd) => ({ odd })),
    },
    sum: {
      info: `평균 ${avg(sumOf)}`,
      round: (n) => String(sumOf(n)),
      value: range(c.sum),
      options: options(
        'sum',
        [{ min: 100, max: 140 }, { min: 120, max: 160 }, { min: 140, max: 180 }, { min: 100, max: 180 }],
        { min: c.sum.min, max: c.sum.max },
        range,
        (v) => v,
      ),
    },
    low: {
      info: `평균 저 ${avg(lowCount)} : 고 ${avg((n) => 6 - lowCount(n))}`,
      round: (n) => pair(lowCount(n)),
      value: pair(c.low.low),
      options: options('low', [2, 3, 4], c.low.low, pair, (low) => ({ low })),
    },
    pairs: {
      info: `${period}회 중 ${s.consecutiveRounds}회 나옴`,
      round: (n) => (pairCount(n) === 0 ? '없음' : `${pairCount(n)}쌍`),
      value: pairs(c.pairs.max),
      options: options('pairs', [0, 1, 2], c.pairs.max, pairs, (max) => ({ max })),
    },
    decade: {
      info: `한 번호대에 평균 최대 ${avg(decadeMost)}개`,
      round: (n) => `${decadeMost(n)}개`,
      value: upTo(c.decade.max),
      options: options('decade', [2, 3, 4], c.decade.max, upTo, (max) => ({ max })),
    },
    ending: {
      info: `같은 끝수 평균 최대 ${avg(endingMost)}개`,
      round: (n) => `${endingMost(n)}개`,
      value: upTo(c.ending.max),
      options: options('ending', [1, 2, 3], c.ending.max, upTo, (max) => ({ max })),
    },
    past: { info: '똑같은 조합은 다시 뽑기' },
  };

  return (
    <section className="card patterns">
      <div className="card-head">
        <h2 className="plain">패턴을 확인할 기간</h2>
        <PeriodSelect label="패턴을 확인할 기간" value={period} onChange={(pattern) => change({ view: { ...c.view, pattern } })} />
      </div>
      {PATTERN_KEYS.map((k) => {
        const { info, round, value, options: choices } = rows[k];
        const showRounds = open.has(`${k}-rounds`);
        const showChoices = open.has(`${k}-values`) && c[k].on;
        const name = CONDITION_NAMES[k satisfies ConditionKey];
        return (
          <div className="pattern" key={k}>
            <div className="card-head">
              <Tile {...CONDITION_LOOK[k]} />
              <div>
                <h2>{name}</h2>
                <p>{info}</p>
              </div>
              <Switch on={c[k].on} label={name} onChange={(on) => change({ [k]: { ...c[k], on } })} />
            </div>
            {round && (
              <div className="pattern-row">
                <button className="slim gray-slim fold" aria-expanded={showRounds} aria-label={`${name} 회차별 보기`} onClick={() => flip(`${k}-rounds`)}>
                  회차별 보기
                </button>
                {c[k].on && (
                  <span className="pattern-value">
                    <b>{value}</b>
                    <button className="slim navy-slim" aria-expanded={showChoices} aria-label={`${name} 바꾸기`} onClick={() => flip(`${k}-values`)}>
                      바꾸기
                    </button>
                  </span>
                )}
              </div>
            )}
            {round && showRounds && (
              <ul className="rounds" aria-label={`${name} 회차별 값`}>
                {list.map((d) => (
                  <li key={d.round}>
                    <small>{d.round}회</small>
                    <b>{round(d.numbers)}</b>
                  </li>
                ))}
              </ul>
            )}
            {choices && showChoices && (
              <div className="choices tray" role="group" aria-label={`${name} 값`}>
                {choices.map((o) => (
                  <button className="slim" key={o.text} aria-pressed={o.on} onClick={o.pick}>
                    {o.text}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
