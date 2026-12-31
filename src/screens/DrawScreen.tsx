import { useEffect, useRef, useState } from 'react';
import { useApp, type Route } from '../app/context.ts';
import { Ball, ballColor, ConditionTags, Pic, Screen } from '../app/ui.tsx';
import { activeKeys } from '../lib/conditions.ts';

const COLORS = { y: '#F5C22B', b: '#2F6BD6', r: '#D63A3A', g: '#69717F', n: '#26803F' };

const SIZE = 300;
const C = SIZE / 2;
const R = 140;
const BALL = 15;

interface Body {
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** 통 안에 겹치지 않게 놓을 자리 */
function startBodies(numbers: number[]): Body[] {
  const spots: { x: number; y: number }[] = [];
  const step = BALL * 2 + 1;
  for (let row = 0; spots.length < numbers.length && row < 12; row++) {
    const y = C + R - BALL - 6 - row * step * 0.87;
    const half = Math.sqrt(Math.max(0, (R - BALL - 2) ** 2 - (y - C) ** 2));
    const cols = Math.floor((half * 2) / step) + 1;
    for (let i = 0; i < cols; i++) spots.push({ x: C - ((cols - 1) * step) / 2 + i * step, y });
  }
  // 어떤 공이 어디에 놓이는지는 보이는 모양일 뿐이라 결과와 상관없다
  const mixed = numbers.map((n) => ({ n, k: Math.random() })).sort((a, b) => a.k - b.k);
  return mixed.map(({ n }, i) => ({ n, x: spots[i].x, y: spots[i].y, vx: 0, vy: 0 }));
}

function move(bodies: Body[], dt: number) {
  for (const b of bodies) {
    // 아래에서 올라오는 바람: 가운데가 가장 세다
    const depth = Math.max(0, (b.y - C + 40) / R);
    const wind = Math.exp(-(((b.x - C) / 55) ** 2)) * depth * 4200;
    b.vy += (900 - wind) * dt + (Math.random() - 0.5) * 60;
    b.vx += (Math.random() - 0.5) * 110 + (C - b.x) * 2.2 * dt * depth * 4;
    const speed = Math.hypot(b.vx, b.vy);
    const limit = 520;
    const slow = speed > limit ? limit / speed : 0.998;
    b.vx *= slow;
    b.vy *= slow;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * BALL * BALL || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const push = (2 * BALL - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (hit > 0) {
          a.vx -= hit * nx * 0.9;
          a.vy -= hit * ny * 0.9;
          b.vx += hit * nx * 0.9;
          b.vy += hit * ny * 0.9;
        }
      }
      const dx = a.x - C;
      const dy = a.y - C;
      const d = Math.hypot(dx, dy);
      if (d > R - BALL) {
        const nx = dx / d;
        const ny = dy / d;
        a.x = C + nx * (R - BALL);
        a.y = C + ny * (R - BALL);
        const out = a.vx * nx + a.vy * ny;
        if (out > 0) {
          a.vx -= 1.7 * out * nx;
          a.vy -= 1.7 * out * ny;
        }
      }
    }
  }
}

function paintBall(ctx: CanvasRenderingContext2D, b: { n: number; x: number; y: number }, scale = 1) {
  ctx.beginPath();
  ctx.arc(b.x, b.y, BALL * scale, 0, Math.PI * 2);
  ctx.fillStyle = COLORS[ballColor(b.n)];
  ctx.fill();
  ctx.fillStyle = b.n <= 10 ? '#14213D' : '#fff';
  ctx.font = `700 ${16 * scale}px "IBM Plex Sans KR", sans-serif`;
  ctx.fillText(String(b.n), b.x, b.y + 1);
}

/** 공이 나오는 시각(ms). 첫 게임은 천천히, 다음부터는 빠르게. */
function schedule(games: number): number[] {
  const times: number[] = [];
  let t = 1300;
  for (let g = 0; g < games; g++) {
    for (let i = 0; i < 6; i++) {
      times.push(t);
      t += g === 0 ? 850 : 330;
    }
    t += 650;
  }
  return times;
}

const EXIT_MS = 260;

export function DrawScreen({ route }: { route: Extract<Route, { name: 'draw' }> }) {
  const { replace } = useApp();
  const { outcome } = route;
  const { games, conditions } = outcome;
  const [out, setOut] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const finish = useRef(() => {});
  useEffect(() => {
    finish.current = () => replace({ name: 'result', outcome });
  });

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    el.width = SIZE * ratio;
    el.height = SIZE * ratio;
    ctx.scale(ratio, ratio);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 제외수는 통에 넣지 않는다
    const excluded = conditions.exclude.on ? conditions.exclude.numbers : [];
    const numbers = Array.from({ length: 45 }, (_, i) => i + 1).filter((n) => !excluded.includes(n));
    let bodies = startBodies(numbers);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const times = schedule(games.length);
    const order = games.flat();
    const end = times[times.length - 1] + 1100;
    let shown = 0;
    let leaving: { n: number; x: number; y: number; at: number } | null = null;
    let frame = 0;
    let last = performance.now();
    let clock = 0;

    const tick = (now: number) => {
      // 화면이 가려졌다 돌아와도 한꺼번에 건너뛰지 않는다
      const step = Math.min(50, now - last);
      last = now;
      clock += step;
      while (shown < order.length && clock >= times[shown]) {
        if (shown > 0 && shown % 6 === 0) {
          // 다음 게임: 나온 공을 통에 다시 넣는다
          const back = order.slice(shown - 6, shown).filter((n) => !bodies.some((b) => b.n === n));
          bodies.push(...back.map((n, i) => ({ n, x: C - 50 + i * 20, y: C - 60, vx: 0, vy: 0 })));
        }
        const n = order[shown];
        const b = bodies.find((v) => v.n === n);
        if (b) leaving = { n, x: b.x, y: b.y, at: clock };
        bodies = bodies.filter((v) => v.n !== n);
        shown++;
        setOut(shown);
      }
      if (!calm) for (let i = 0; i < 2; i++) move(bodies, step / 2000);
      ctx.clearRect(0, 0, SIZE, SIZE);
      for (const b of bodies) paintBall(ctx, b);
      if (leaving) {
        const p = (clock - leaving.at) / EXIT_MS;
        if (p >= 1) leaving = null;
        else paintBall(ctx, { n: leaving.n, x: leaving.x + (C - leaving.x) * p, y: leaving.y + (C + R - leaving.y) * p }, 1 + p * 0.25);
      }
      if (clock >= end) finish.current();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [games, conditions]);

  const game = out === 0 ? 0 : Math.floor((out - 1) / 6);
  const inGame = out === 0 ? 0 : out - game * 6;
  const on = activeKeys(conditions);
  const free = on.number.length + on.pattern.length === 0;

  return (
    <Screen
      route={route}
      tab="home"
      dark
      className="draw"
      footer={
        <>
          <h2 className="with-pic">
            <Pic name="slider" />
            {free ? '조건 없이 무작위로 뽑기' : `번호 ${on.number.length}개 + 패턴 ${on.pattern.length}개 조건 적용`}
          </h2>
          {!free && <ConditionTags conditions={conditions} />}
          <button className="button yellow" onClick={() => finish.current()}>
            결과 바로 보기
          </button>
        </>
      }
    >
      <header className="draw-head">
        <Pic name="smile" />
        <h1>번호 뽑는 중</h1>
        <small>
          {game + 1} / {games.length}게임
        </small>
        <span className="dots" role="img" aria-label={`${games.length}게임 중 ${game + 1}번째`}>
          {games.map((_, i) => (
            <i key={i} className={i === game ? 'on' : i < game ? 'done' : ''} />
          ))}
        </span>
      </header>
      <div className="drum" aria-hidden="true">
        <svg viewBox="0 0 300 340">
          <path d="M92 278 L70 326 H230 L208 278Z" className="drum-leg" />
          <rect x="46" y="322" width="208" height="12" rx="5" className="drum-foot" />
        </svg>
        <canvas ref={canvas} />
        <svg viewBox="0 0 300 340" className="drum-front">
          <circle cx="150" cy="150" r="146" className="drum-glass" />
          <path d="M42 96 A122 122 0 0 1 104 38" className="drum-shine" />
        </svg>
      </div>
      <div className="balls draw-slots">
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const n = i < inGame ? games[game][i] : null;
          return n === null ? <span key={i} className="ball ball-empty" /> : <Ball key={`${game}-${n}`} n={n} />;
        })}
      </div>
    </Screen>
  );
}
