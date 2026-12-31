// 여러 화면이 함께 쓰는 부품
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { activeKeys, describe, type ConditionKey, type Conditions } from '../lib/conditions.ts';
import type { Draw } from '../lib/data.ts';
import { PERIODS, type Counted, type Period } from '../lib/stats.ts';
import { useApp, useBackHandler, type Route, type Tab } from './context.ts';

export const ballColor = (n: number) => (n <= 10 ? 'y' : n <= 20 ? 'b' : n <= 30 ? 'r' : n <= 40 ? 'g' : 'n');

export function Ball({ n, off, strike }: { n: number; off?: boolean; strike?: boolean }) {
  return <span className={`ball ${off || strike ? 'ball-off' : `ball-${ballColor(n)}`}${strike ? ' ball-strike' : ''}`}>{n}</span>;
}

export function Balls({ numbers, isOff }: { numbers: number[]; isOff?: (n: number) => boolean }) {
  return (
    <div className="balls">
      {numbers.map((n) => (
        <Ball key={n} n={n} off={isOff?.(n)} />
      ))}
    </div>
  );
}

export function WinningNumbers({ draw }: { draw: Draw }) {
  return (
    <div className="balls balls-bonus">
      {draw.numbers.map((n) => (
        <Ball key={n} n={n} />
      ))}
      <span aria-label="보너스">+</span>
      <Ball n={draw.bonus} />
    </div>
  );
}

/** 번호와 나온 횟수 */
export function HotList({ list }: { list: Counted[] }) {
  return (
    <span className="hot-list">
      {list.map((h) => (
        <span key={h.number}>
          <Ball n={h.number} />
          <small>{h.count}번</small>
        </span>
      ))}
    </span>
  );
}

/** 단추에 쓰는 단순한 기호 */
export function Icon({ name }: { name: 'close' | 'minus' | 'plus' }) {
  const d = { close: 'M5 5l14 14M19 5L5 19', minus: 'M5 12h14', plus: 'M5 12h14M12 5v14' }[name];
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const pics = import.meta.glob<string>('../assets/icons/*.svg', { eager: true, query: '?inline', import: 'default' });

export type PicName =
  | 'again' | 'ban' | 'bars' | 'bulb' | 'cal' | 'cup' | 'fire' | 'link' | 'pair' | 'pen'
  | 'photo' | 'qr' | 'save' | 'slider' | 'smile' | 'sum' | 'tail' | 'torch' | 'updown';
export type Tone = 'white' | 'yellow' | 'sky' | 'green' | 'pink' | 'purple';

/** src/assets/icons 폴더의 그림. 옆에 늘 글자가 있어서 읽어 주는 말은 비워 둔다. */
export function Pic({ name }: { name: PicName }) {
  return <img className="pic" src={pics[`../assets/icons/${name}.svg`]} alt="" draggable={false} />;
}

export function Tile({ pic, tone = 'white' }: { pic: PicName; tone?: Tone }) {
  return (
    <span className={`tile tone-${tone}`}>
      <Pic name={pic} />
    </span>
  );
}

/** 조건마다 쓰는 그림과 색 */
export const CONDITION_LOOK: Record<ConditionKey, { pic: PicName; tone: Tone }> = {
  hot: { pic: 'fire', tone: 'pink' },
  exclude: { pic: 'ban', tone: 'purple' },
  prev: { pic: 'cal', tone: 'green' },
  odd: { pic: 'pair', tone: 'sky' },
  sum: { pic: 'sum', tone: 'purple' },
  low: { pic: 'updown', tone: 'pink' },
  pairs: { pic: 'link', tone: 'green' },
  decade: { pic: 'bars', tone: 'yellow' },
  ending: { pic: 'tail', tone: 'pink' },
  past: { pic: 'cup', tone: 'yellow' },
};

/** 걸려 있는 조건을 이름표로. 패턴은 개수만 보여준다. */
export function ConditionTags({ conditions, white }: { conditions: Conditions; white?: boolean }) {
  const on = activeKeys(conditions);
  const tone = (t: Tone) => `tag tone-${white ? 'white' : t}`;
  return (
    <div className="tags">
      {(['hot', 'exclude', 'prev'] as const)
        .filter((k) => on.number.includes(k))
        .map((k) => (
          <span key={k} className={tone(CONDITION_LOOK[k].tone)}>
            {describe(k, conditions)}
          </span>
        ))}
      {on.pattern.length > 0 && <span className={tone('sky')}>패턴 {on.pattern.length}개</span>}
    </div>
  );
}

const TABS: { tab: Tab; label: string; pic: PicName }[] = [
  { tab: 'home', label: '추첨', pic: 'smile' },
  { tab: 'conditions', label: '조건', pic: 'slider' },
  { tab: 'analysis', label: '분석', pic: 'bars' },
  { tab: 'my', label: '내 번호', pic: 'save' },
];

// 뒤로 왔을 때 보던 자리로 돌아가기 위해 화면마다 스크롤 위치를 기억한다
const scrollTops = new WeakMap<Route, number>();

export function Screen(props: {
  route: Route;
  tab?: Tab;
  dark?: boolean;
  className?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { route, tab, dark, className = '', footer, children } = props;
  const { goTab } = useApp();
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scroll.current!;
    el.scrollTop = scrollTops.get(route) ?? 0;
    const keep = () => scrollTops.set(route, el.scrollTop);
    el.addEventListener('scroll', keep, { passive: true });
    return () => el.removeEventListener('scroll', keep);
  }, [route]);
  return (
    <div className={`screen ${dark ? 'dark' : ''} ${className}`}>
      <main className="scroll" ref={scroll}>
        <div className="content">{children}</div>
      </main>
      {!footer && !tab && <div className="bottom-space" />}
      {(footer || tab) && (
        <div className="bottom">
          {footer && <div className="footer">{footer}</div>}
          {tab && (
            <nav className="tabs" aria-label="메뉴">
              {TABS.map((t) => (
                <button key={t.tab} aria-current={t.tab === tab ? 'page' : undefined} onClick={() => goTab(t.tab)}>
                  <Pic name={t.pic} />
                  {t.label}
                </button>
              ))}
            </nav>
          )}
        </div>
      )}
    </div>
  );
}

/** 화면 제목. 아래 메뉴가 없는 화면에는 닫기 단추를 함께 둔다. side는 오른쪽 끝에 둔다. */
export function PageTitle({ pic, side, close, children }: { pic: PicName; side?: ReactNode; close?: boolean; children: ReactNode }) {
  const { back } = useApp();
  return (
    <header className="title">
      <Tile pic={pic} />
      <h1>{children}</h1>
      {side}
      {close && (
        <button className="icon-button" aria-label="닫기" onClick={back}>
          <Icon name="close" />
        </button>
      )}
    </header>
  );
}

export function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span className="switch-track" />
    </button>
  );
}

export function Choices<T extends string | number>(props: {
  label: string;
  options: readonly T[];
  value: T | null;
  text?: (v: T) => string;
  onChange: (v: T) => void;
}) {
  const { label, options, value, text = String, onChange } = props;
  return (
    <div className="choices" role="group" aria-label={label}>
      {options.map((o) => (
        <button className="slim" key={o} aria-pressed={o === value} onClick={() => onChange(o)}>
          {text(o)}
        </button>
      ))}
    </div>
  );
}

/** 최근 몇 회를 볼지 고르는 드롭다운 */
export function PeriodSelect({ label, value, onChange }: { label: string; value: Period; onChange: (p: Period) => void }) {
  return (
    <span className="select">
      <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value) as Period)}>
        {PERIODS.map((p) => (
          <option key={p} value={p}>{`최근 ${p}회`}</option>
        ))}
      </select>
    </span>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useBackHandler(onClose);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
    // 열릴 때 한 번만 초점을 옮긴다
    // eslint-disable-next-line
  }, []);
  return (
    <div className="modal-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={box}>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export const FAIR_NOTE = '재미로 보는 조합이에요. 당첨 확률은 모두 같아요.';
