// 검사 6: 여러 크기로 모든 화면을 직접 열어 잘린 글자, 겹침, 작은 글자, 작은 단추를 찾는다.
//   npm run build 한 뒤 npm run test:screens
// PC에 깔린 크롬을 쓴다. 화면 사진은 화면사진 폴더에 저장된다.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { preview } from 'vite';
import data from '../src/data/draws.json' with { type: 'json' };

const root = join(import.meta.dirname, '..');
const shots = join(root, '화면사진');
// text는 폰 설정의 글자 크기 배율. 안드로이드 화면처럼 글자만 커지고 칸은 그대로인 상황을 흉내 낸다.
const sizes: { width: number; height: number; text?: number }[] = [
  { width: 360, height: 800 },
  { width: 412, height: 915 },
  { width: 360, height: 640 },
  { width: 820, height: 1180 },
  { width: 360, height: 800, text: 1.5 },
  { width: 360, height: 800, text: 2 },
  // 갤럭시 Z 플립6에서 글자를 크게 쓰는 경우
  { width: 411, height: 930, text: 1.7 },
];
const latest = data.draws[data.draws.length - 1];
const two = (n: number) => String(n).padStart(2, '0');
const problems: string[] = [];
const fail = (where: string, what: string) => problems.push(`${where}: ${what}`);

// 5등 1게임, 낙첨 1게임, 비어 있는 게임 3개가 든 용지
const miss = Array.from({ length: 45 }, (_, i) => i + 1).filter((n) => !latest.numbers.includes(n) && n !== latest.bonus);
const fifth = [...latest.numbers.slice(0, 3), ...miss.slice(0, 3)].map(two).join('');
const none = miss.slice(3, 9).map(two).join('');
const ticket = (round: number) =>
  `http://m.dhlottery.co.kr/?v=${String(round).padStart(4, '0')}q${fifth}q${none}n000000000000n000000000000n0000000000001234567890`;

/** 글자 크기만 키운다. 공 안의 숫자는 앱의 limitBallText와 같은 규칙으로 맞춘다. */
function enlarge(zoom: number) {
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSStyleRule) || !rule.style.fontSize.includes('px')) continue;
      rule.style.fontSize = `calc(${zoom} * (${rule.style.fontSize}))`;
    }
  }
  // 창 크기가 바뀔 때 앱이 다시 계산해도 덮이지 않게 안쪽에 넣는다
  document.getElementById('root')!.classList.toggle('big-text', zoom > 1.35);
  document.getElementById('root')!.style.setProperty('--ball-scale', String(zoom > 1.4 ? 1.4 / zoom : 1));
}

/** 브라우저 안에서 돌며 눈에 보이는 문제를 찾는다 */
function audit(oneLine: boolean): string[] {
  const found = new Set<string>();
  const vw = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > vw) found.add('화면이 옆으로 넘침');
  const scope = document.querySelector('.modal') ?? document.querySelector('#root')!;
  const name = (el: Element) => `<${el.className || el.tagName}> "${(el.textContent ?? '').trim().slice(0, 24)}"`;
  const texts: { el: Element; r: DOMRect }[] = [];
  for (const el of scope.querySelectorAll<HTMLElement>('*')) {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (style.visibility === 'hidden' || box.width === 0 || el.closest('svg, canvas')) continue;
    if (el.scrollWidth > el.clientWidth + 1 && style.display !== 'inline' && el.clientWidth > 0) found.add(`내용이 옆으로 넘침 ${name(el)}`);
    if (el.matches('button, select, input:not([type=file])') && (box.height < 43.5 || box.width < 43.5)) {
      found.add(`누르는 곳이 작음 ${box.width.toFixed(0)}x${box.height.toFixed(0)} ${name(el)}`);
    }
    if (el.closest('select') && el.tagName !== 'SELECT') continue;
    if (el.matches('.checked-row') && el.scrollHeight > el.clientHeight + 1) found.add(`등수가 칸을 넘침 ${name(el)}`);
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent!.trim()) continue;
      if (parseFloat(style.fontSize) < 11.9) found.add(`글자가 12px보다 작음 ${style.fontSize} ${name(el)}`);
      const range = document.createRange();
      range.selectNodeContents(node);
      // 보통 글자 크기에서는 제목, 설명, 단추가 모두 한 줄이어야 한다. 긴 안내가 있는 앱 정보만 뺀다.
      const tops = [...range.getClientRects()].map((r) => r.top);
      if (oneLine && !el.closest('.prose, select') && Math.max(...tops) - Math.min(...tops) > 6) found.add(`두 줄로 넘어감 ${name(el)}`);
      for (const r of range.getClientRects()) {
        if (r.left < -0.5 || r.right > vw + 0.5) found.add(`글자가 화면 밖 ${name(el)}`);
        if (el.classList.contains('ball') && r.width > box.width) found.add(`숫자가 공보다 큼 ${name(el)}`);
        texts.push({ el, r });
      }
    }
  }
  // 같은 묶음(본문, 아래 단추) 안에서 글자끼리 겹치는지
  const area = (el: Element) => el.closest('.content, .bottom, .modal');
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      if (a.el === b.el || area(a.el) !== area(b.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      // 글자 상자 위아래의 빈 여백은 겹침으로 보지 않는다
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1 && h > 8) found.add(`글자 겹침 ${name(a.el)} / ${name(b.el)}`);
    }
  }
  return [...found];
}

async function walk(browser: Browser, url: string, { text = 1, ...size }: (typeof sizes)[number]) {
  const label = `${size.width}x${size.height}${text > 1 ? ` 글자 ${text}배` : ''}`;
  const dir = join(shots, label);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1.5, hasTouch: true, permissions: ['camera'] });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const requests: string[] = [];
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(url) && requests.push(r.url()));
  page.on('pageerror', (e) => fail(label, `오류 ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && fail(label, `콘솔 오류 ${m.text()}`));

  const shot = async (name: string, long = true) => {
    await page.evaluate(() => document.fonts.ready);
    for (const p of await page.evaluate(audit, text === 1)) fail(`${label} ${name}`, p);
    if (long) {
      // 아래쪽까지 한 장에 담는다
      const extra = await page.evaluate(() => {
        const s = document.querySelector('.scroll')!;
        return s.scrollHeight - s.clientHeight;
      });
      if (extra > 0) await page.setViewportSize({ width: size.width, height: size.height + extra });
      await page.screenshot({ path: join(dir, `${name}.png`) });
      if (extra > 0) await page.setViewportSize(size);
    } else await page.screenshot({ path: join(dir, `${name}.png`) });
  };
  const tap = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).first().click();
  const toggle = (name: string) => page.getByRole('switch', { name }).click();
  const heading = (name: string | RegExp) => page.getByRole('heading', { name }).first().waitFor({ timeout: 15_000 });
  const quiet = () => page.locator('.toast').waitFor({ state: 'detached', timeout: 8000 });

  await page.goto(url);
  if (text > 1) await page.evaluate(enlarge, text);
  await heading(`${latest.round}회 당첨번호`);
  await shot('01 첫 화면', false);

  await tap('조건');
  await shot('03 번호 조건(처음)');
  const seg = (part: string) => page.getByRole('tab', { name: part, exact: true });
  await seg('번호 조건 1개').waitFor();
  await seg('패턴 조건 5개').waitFor();
  await toggle('제외수');
  await seg('번호 조건 1개').waitFor(); // 뺀 번호가 없으면 세지 않는다
  await toggle('이전 회차 번호 섞기');
  await seg('번호 조건 2개').waitFor();
  const period = (name: string, n: number) => page.getByRole('combobox', { name }).selectOption(String(n));
  await period('자주 나온 번호 기간', 20);
  // 제외수: 같은 카드 안에 그 기간에 안 나온 번호만 나오는지
  const cells = page.locator('.absent-grid button');
  const listed = async () => (await cells.allInnerTexts()).map(Number);
  const absent = (count: number) => {
    const appeared = data.draws.slice(-count).flatMap((d) => d.numbers);
    return Array.from({ length: 45 }, (_, i) => i + 1).filter((n) => !appeared.includes(n));
  };
  for (const n of [10, 15, 20, 5]) {
    await period('제외수 기간', n);
    if ((await listed()).join() !== absent(n).join()) fail(label, `제외수 목록이 다름(최근 ${n}회)`);
  }
  const all5 = absent(5);
  const removed = (n: number) => page.getByText(`안 나온 번호 ${all5.length}개 중 ${n}개 제외`).waitFor();
  const pressed = async () => (await page.locator('.absent-grid [aria-pressed=true]').allInnerTexts()).map(Number);
  await removed(0);
  await tap('전체 선택');
  await removed(all5.length);
  if ((await pressed()).join() !== all5.join()) fail(label, '전체 선택이 모두 빼지 않음');
  await seg('번호 조건 3개').waitFor();
  await tap('전체 해제');
  await removed(0);
  if ((await pressed()).length) fail(label, '전체 해제가 모두 되돌리지 않음');
  const gone = all5.find((n) => !absent(20).includes(n))!;
  const picks = [...new Set([all5[0], gone, all5[all5.length - 1]])].sort((a, b) => a - b);
  for (const n of picks) await tap(`${n}번 빼기`);
  await removed(picks.length);
  await tap(`${picks[0]}번 빼기`);
  await removed(picks.length - 1);
  await tap(`${picks[0]}번 빼기`);
  // 이전 회차 비율 레버
  const lever = page.getByRole('slider', { name: '섞는 비율' });
  if ((await lever.inputValue()) !== '20') fail(label, '비율의 처음 값이 20%가 아님');
  await lever.fill('0');
  await page.getByText('이 번호를 하나도 넣지 않기').waitFor();
  await lever.focus();
  for (const p of [10, 20, 30, 40, 50]) {
    await page.keyboard.press('ArrowRight');
    await page.getByText(`0~${p}%`, { exact: true }).waitFor();
    await page.getByText(`번호 30개 중 0~${(p / 10) * 3}개를 무작위로 섞기`).waitFor();
  }
  await lever.scrollIntoViewIfNeeded();
  const track = (await lever.boundingBox())!;
  const at = (part: number) => [12 + (track.width - 24) * part, track.height / 2] as const;
  // click은 다른 것에 가려져 있으면 실패한다
  await lever.click({ position: { x: at(0.2)[0], y: at(0.2)[1] } });
  if ((await lever.inputValue()) !== '10') fail(label, '레버의 10% 자리를 눌러도 10%가 안 됨');
  await page.mouse.move(track.x + at(0.2)[0], track.y + at(0.2)[1]);
  await page.mouse.down();
  await page.mouse.move(track.x + at(0.6)[0], track.y + at(0.6)[1], { steps: 8 });
  await page.mouse.up();
  if ((await lever.inputValue()) !== '30') fail(label, '레버를 30%까지 끌어도 30%가 안 됨');
  await period('자주 나온 번호 기간', 5);
  await shot('03 번호 조건(모두 켬)');
  // 비율로 정하기
  await tap('비율로 정하기');
  const hotLever = page.getByRole('slider', { name: '자주 나온 번호 비율' });
  for (const p of [0, 100, 40]) {
    await hotLever.fill(String(p));
    await page.getByText(`자주 나온 번호 ${p}%`).waitFor();
    await page.getByText(`그 외 번호 ${100 - p}%`).waitFor();
    await page.getByText(`30개 중 ${(p / 10) * 3}개`, { exact: true }).waitFor();
    await page.getByText(`30개 중 ${30 - (p / 10) * 3}개`, { exact: true }).waitFor();
  }
  await shot('03 번호 조건(비율)');

  // 패턴: 두 탭의 조건이 함께 남아 있는지
  await seg('패턴 조건 5개').click();
  const names = ['홀짝 비율', '번호 합계', '고저 비율', '연속번호', '번호대별 개수', '끝수 제한'];
  await shot('04 패턴 조건');
  // 꺼진 패턴도 회차별 값을 볼 수 있다
  for (const k of names) await tap(`${k} 회차별 보기`);
  const seen = async (k: string) => (await page.getByRole('list', { name: `${k} 회차별 값` }).locator('li').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  const count = (list: number[], f: (n: number) => boolean) => list.filter(f).length;
  const real: Record<string, (n: number[]) => string> = {
    '홀짝 비율': (n) => `${count(n, (x) => x % 2 === 1)}:${count(n, (x) => x % 2 === 0)}`,
    '번호 합계': (n) => String(n.reduce((a, b) => a + b)),
    '고저 비율': (n) => `${count(n, (x) => x < 23)}:${count(n, (x) => x > 22)}`,
    연속번호: (n) => (count(n, (x) => n.includes(x + 1)) ? `${count(n, (x) => n.includes(x + 1))}쌍` : '없음'),
    '번호대별 개수': (n) => `${Math.max(...[0, 1, 2, 3, 4].map((d) => count(n, (x) => Math.floor(x / 10) === d)))}개`,
    '끝수 제한': (n) => `${Math.max(...n.map((y) => count(n, (x) => x % 10 === y % 10)))}개`,
  };
  for (const n of [10, 15, 20, 5]) {
    await period('패턴을 확인할 기간', n);
    for (const k of names) {
      const want = data.draws.slice(-n).reverse().map((d) => `${d.round}회 ${real[k](d.numbers)}`);
      if ((await seen(k)).join() !== want.join()) fail(label, `회차별 값이 다름(${k}, 최근 ${n}회)`);
    }
    if (n === 20) await shot('04 패턴 조건(회차별 20회)');
  }
  await seg('패턴 조건 5개').waitFor(); // 기간은 조건을 바꾸지 않는다
  await toggle('고저 비율');
  await toggle('끝수 제한');
  await seg('패턴 조건 7개').waitFor();
  for (const k of names) await tap(`${k} 바꾸기`);
  const values: Record<string, string[]> = {
    '홀짝 비율': ['1:5', '2:4', '3:3', '4:2', '5:1'],
    '번호 합계': ['100~140', '120~160', '140~180', '100~180'],
    '고저 비율': ['2:4', '3:3', '4:2'],
    연속번호: ['없음', '1쌍까지', '2쌍까지'],
    '번호대별 개수': ['2개까지', '3개까지', '4개까지'],
    '끝수 제한': ['1개까지', '2개까지', '3개까지'],
  };
  const tray = (k: string) => page.getByRole('group', { name: `${k} 값` });
  for (const k of names) {
    const shown = await tray(k).getByRole('button').allInnerTexts();
    if (shown.join() !== values[k].join()) fail(label, `고를 수 있는 값이 다름(${k}): ${shown}`);
  }
  await shot('04 패턴 조건(모두 펼침)');
  await tray('홀짝 비율').getByRole('button', { name: '4:2' }).click();
  await page.locator('.pattern-value b').first().getByText('4:2').waitFor();
  await tray('홀짝 비율').getByRole('button', { name: '3:3' }).click();
  await seg('번호 조건 3개').click();
  if ((await hotLever.inputValue()) !== '40' || (await pressed()).join() !== picks.join()) fail(label, '탭을 바꾸면 번호 조건이 안 남음');
  // 기간을 바꾸면 그 기간에 나온 번호는 뺀 번호에서 사라진다
  await period('제외수 기간', 20);
  if ((await pressed()).includes(gone)) fail(label, '기간을 바꿔도 뺀 번호가 안 지워짐');
  await period('제외수 기간', 5);

  // 두 탭의 조건을 합쳐서 뽑는지: 화면에 나온 5게임으로 확인
  await page.getByText(/조건을 모두 합쳐서 뽑아요/).waitFor();
  await tap('이 조건으로 추첨하기');
  await page.locator('.drum').waitFor();
  await shot('02 추첨(조건 모두)', false);
  await tap('결과 바로 보기');
  await heading('추첨 결과');
  await shot('06 추첨 결과(조건 모두)');
  const games = await page.locator('.game .balls').evaluateAll((list) => list.map((b) => [...b.children].map((c) => Number(c.textContent))));
  const times = new Map<number, number>();
  for (const d of data.draws.slice(-5)) for (const n of d.numbers) times.set(n, (times.get(n) ?? 0) + 1);
  const hots = games.flat().filter((n) => (times.get(n) ?? 0) >= 2).length;
  const prevs = games.flat().filter((n) => latest.numbers.includes(n)).length;
  if (games.length !== 5 || hots !== 12 || prevs > 9) fail(label, `번호 조건을 안 지킴(자주 ${hots}, 이전 ${prevs})`);
  for (const g of games) {
    const total = g.reduce((a, b) => a + b);
    if (real['홀짝 비율'](g) !== '3:3' || real['고저 비율'](g) !== '3:3' || total < 120 || total > 160) fail(label, `패턴 조건을 안 지킴 ${g}`);
  }
  await page.goBack();
  await heading('맞춤 조합');

  // 불가능한 조건: 안 나온 번호를 모두 빼고 자주 나온 번호 비율 0%, 합계는 저장소에서 21~22로
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('conditions'))!;
    const c = JSON.parse(localStorage.getItem(key)!);
    c.odd = { on: true, odd: 0 };
    c.sum = { on: true, min: 21, max: 22 };
    localStorage.setItem(key, JSON.stringify(c));
  });
  await page.reload();
  if (text > 1) await page.evaluate(enlarge, text);
  await tap('조건');
  await tap('이 조건으로 추첨하기');
  await heading('이 조건으로는 뽑을 수 없어요');
  await shot('04 뽑을 수 없음', false);
  await tap('조건 바꾸기');

  await tap('분석');
  await heading('자동 패턴 분석');
  for (const p of [10, 15, 20, 5]) {
    await period('분석 기간', p);
    await shot(`05 패턴 분석 ${p}회`);
  }
  await tap('이 조건 그대로 넣기');
  await shot('05 알림', false);
  await tap('조건');
  await quiet();
  await tap('이 조건으로 추첨하기');
  await page.locator('.drum').waitFor();
  await shot('02 추첨(섞기)', false);
  await page.locator('.draw-slots .ball:not(.ball-empty)').nth(3).waitFor({ timeout: 15_000 });
  await shot('02 추첨(네 번째 공)', false);
  await tap('결과 바로 보기');
  await heading('추첨 결과');
  await shot('06 추첨 결과');
  await tap('번호 저장');
  await page.getByRole('button', { name: '저장했어요' }).waitFor();

  await tap('추첨');
  await tap(/^원터치 자동조합/);
  await heading('원터치 자동조합');
  await quiet();
  await shot('07 원터치 자동조합');
  // 게임마다 적힌 홀짝, 고저(저:고), 합계가 번호와 맞는지
  for (const row of await page.locator('.game').all()) {
    const g = (await row.locator('.ball').allInnerTexts()).map(Number);
    const want = `홀짝 ${real['홀짝 비율'](g)} · 고저 ${real['고저 비율'](g)} · 합계 ${real['번호 합계'](g)}`;
    if ((await row.locator('small').innerText()) !== want) fail(label, `게임 설명이 다름 ${g}`);
  }
  await tap('번호 저장');
  await page.getByRole('button', { name: '저장했어요' }).waitFor();
  await page.goBack();
  await heading(`${latest.round}회 당첨번호`);

  await shot('01 첫 화면(저장한 번호)', false);

  // 카메라(가짜 카메라 영상 속 QR)로 읽기
  await tap(/^QR 당첨확인/);
  await heading('5등 당첨');
  await shot('09 당첨확인(카메라)');
  await tap('다른 용지');
  await heading('5등 당첨');
  await page.goBack();

  // 손전등: 되는 폰에서만 단추가 나오고, 누르면 켜고 끈다
  const torchCalls = await page.evaluate(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    const calls: unknown[] = ((window as never as { torchCalls: unknown[] }).torchCalls = []);
    // 폰처럼 손전등 없는 보조 카메라를 먼저 주고, 주 카메라는 따로 골라야 열린다
    const camera = (deviceId: string, label: string) => ({ deviceId, label, kind: 'videoinput', groupId: '' }) as MediaDeviceInfo;
    navigator.mediaDevices.enumerateDevices = async () => [camera('f', 'camera 1, facing front'), camera('sub', 'camera 2, facing back'), camera('main', 'camera 0, facing back')];
    navigator.mediaDevices.getUserMedia = async (want) => {
      const id = ((want!.video as MediaTrackConstraints).deviceId as { exact: string } | undefined)?.exact ?? 'sub';
      // 아무것도 안 비추는 카메라 흉내
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      canvas.getContext('2d')!.fillRect(0, 0, 1280, 720);
      const s = canvas.captureStream(5);
      setInterval(() => canvas.getContext('2d')!.fillRect(0, 0, 1280, 720), 200);
      const t = s.getVideoTracks()[0];
      t.getSettings = () => ({ deviceId: id });
      t.getCapabilities = () => (id === 'main' ? { torch: true } : {}) as never;
      t.applyConstraints = async (c) => void calls.push((c as { advanced: { torch: boolean }[] }).advanced[0].torch);
      return s;
    };
    void real;
    return calls;
  });
  if (torchCalls.length) fail(label, '손전등을 누르기 전에 켜짐');
  await tap(/^QR 당첨확인/);
  await tap('손전등');
  await page.getByRole('button', { name: '손전등 끄기' }).waitFor();
  await shot('08 QR(손전등)', false);
  await tap('손전등 끄기');
  await page.getByRole('button', { name: '손전등', exact: true }).waitFor();
  if ((await page.evaluate(() => (window as never as { torchCalls: boolean[] }).torchCalls)).join() !== 'true,false') fail(label, '손전등이 켜고 꺼지지 않음');
  await page.goBack();

  // 카메라를 거절한 경우, 그리고 사진으로 읽기
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await tap(/^QR 당첨확인/);
  await tap('카메라 다시 켜기');
  if (await page.getByRole('button', { name: /손전등/ }).count()) fail(label, '손전등을 못 쓰는데 단추가 보임');
  await shot('08 QR(카메라 거절)', false);
  const upload = async (text: string) => {
    const png = await sharp(await QRCode.toBuffer(text, { width: 500, margin: 4 })).extend({ top: 300, bottom: 500, left: 200, right: 300, background: '#c9b79a' }).jpeg().toBuffer();
    await page.locator('input[type=file]').setInputFiles({ name: 'qr.jpg', mimeType: 'image/jpeg', buffer: png });
  };
  await upload('https://example.com/?v=1234');
  await page.getByText('로또 용지의 QR코드가 아니에요').waitFor();
  await shot('08 QR(로또 용지 아님)', false);
  await upload('http://m.dhlottery.co.kr/?v=12');
  await page.getByText('읽지 못했어요. 직접 입력해 주세요').waitFor();
  await upload(ticket(latest.round + 1));
  await heading('아직 결과가 없어요');
  if (await page.getByText('낙첨').count()) fail(label, '추첨 전인데 낙첨이라고 나옴');
  await shot('09 아직 결과 없음');
  await tap('다른 용지');
  await upload(ticket(latest.round));
  await heading('5등 당첨');
  await tap('다른 용지');

  await tap('직접 입력');
  await heading('번호 직접 입력');
  for (const n of [...latest.numbers.slice(0, 5), latest.bonus]) await page.locator('.number-grid button').nth(n - 1).click();
  await tap('게임 더하기');
  for (const n of latest.numbers.slice(0, 2)) await page.locator('.number-grid button').nth(n - 1).click();
  await shot('08 번호 직접 입력');
  await tap('당첨 확인하기');
  await page.getByText('2게임은 4개를 더 골라 주세요').waitFor();
  for (const n of [...latest.numbers.slice(2, 4), ...miss.slice(0, 2)]) await page.locator('.number-grid button').nth(n - 1).click();
  await quiet();
  await tap('당첨 확인하기');
  await heading('2등 당첨');
  await shot('09 당첨확인(2등)');
  await tap('이 번호 저장');
  await page.getByRole('button', { name: '저장했어요' }).waitFor();
  for (const before of ['번호 직접 입력', 'QR 당첨확인']) {
    await page.goBack();
    await heading(before);
  }
  await page.goBack();
  await heading(`${latest.round}회 당첨번호`);

  // 껐다 켜도 남아 있는지. 한 묶음은 이미 추첨한 회차로 바꿔 등수도 본다.
  await page.evaluate(
    ({ round, date, games }) => {
      const key = Object.keys(localStorage).find((k) => k.endsWith('saved'))!;
      const list = JSON.parse(localStorage.getItem(key)!);
      list[1] = { ...list[1], round, drawDate: date, games };
      localStorage.setItem(key, JSON.stringify(list));
    },
    { round: latest.round, date: latest.date, games: [latest.numbers, [...latest.numbers.slice(0, 4), miss[0], miss[1]].sort((a, b) => a - b), miss.slice(0, 6)] },
  );
  await page.reload();
  if (text > 1) await page.evaluate(enlarge, text);
  await tap('내 번호');
  await heading('내 번호');
  await page.getByText('1등', { exact: true }).waitFor();
  if ((await page.locator('.card').count()) !== 2) fail(label, '회차별로 묶이지 않음');
  await shot('10 내 번호');
  await tap(`${latest.round}회 번호 삭제`);
  await shot('10 삭제 확인', false);
  await tap('지우기');
  for (let left = 2; left > 0; left--) {
    const buttons = page.getByRole('button', { name: /번호 삭제$/ });
    if ((await buttons.count()) !== left) fail(label, `삭제 뒤 남은 묶음이 ${left}개가 아님`);
    await buttons.first().click();
    await tap('지우기');
  }
  await heading('저장한 번호가 없어요');
  await shot('10 내 번호(비어 있음)', false);
  await tap('번호 직접 추가');
  await heading('번호 직접 추가');
  for (const n of miss.slice(0, 6)) await page.locator('.number-grid button').nth(n - 1).click();
  await shot('10 번호 직접 추가');
  await tap('내 번호에 저장');
  await heading('내 번호');
  await page.locator('.toast').waitFor();
  await page.getByText('토요일 추첨').or(page.getByText('아직 결과가 없어요')).first().waitFor();
  await quiet();
  await tap('앱 정보');
  await heading('앱 정보');
  await page.getByText('이 앱은 동행복권의 공식 앱이 아닙니다.').waitFor();
  await page.getByText('재미로 보는 번호 추첨이며 당첨을 보장하지 않습니다.').waitFor();
  await shot('11 앱 정보');
  await tap('닫기');
  await tap('조건');
  if ((await page.getByRole('switch', { name: '이전 회차 번호 섞기' }).getAttribute('aria-checked')) !== 'true') fail(label, '조건이 껐다 켠 뒤 남아 있지 않음');
  if (requests.length > 0) fail(label, `바깥 인터넷 접속: ${requests.join(', ')}`);
  await context.close();
  console.log(`${label} 끝`);
}

/** 두 번 눌러 여는 PC용 파일도 인터넷 없이 열리고 뽑히는지 */
async function checkPcFile(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, offline: true });
  const page: Page = await context.newPage();
  page.on('pageerror', (e) => fail('PC용 파일', e.message));
  const file = 'file:///' + encodeURI(join(root, '내맘대로또_PC에서열기.html').replaceAll('\\', '/'));
  await page.goto(file);
  await page.getByRole('button', { name: /^원터치 자동조합/ }).click();
  await page.getByRole('heading', { name: '원터치 자동조합' }).waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: '번호 저장' }).click();
  await page.getByRole('button', { name: '저장했어요' }).waitFor();
  if (!(await page.evaluate(() => document.fonts.check('16px "IBM Plex Sans KR"', '가')))) fail('PC용 파일', '글꼴이 안 들어감');
  await page.screenshot({ path: join(shots, 'PC용 파일.png') });
  await page.reload();
  await page.getByRole('button', { name: '내 번호' }).click();
  await page.getByText(/에 저장$/).waitFor();
  await context.close();
  console.log('PC용 파일 끝');
}

// 가짜 카메라에 비출 QR 영상 (흑백 y4m 한 장면)
rmSync(shots, { recursive: true, force: true });
mkdirSync(shots, { recursive: true });
const W = 1280;
const H = 720;
const gray = await sharp({ create: { width: W, height: H, channels: 3, background: '#9a8f7c' } })
  .composite([{ input: await QRCode.toBuffer(ticket(latest.round), { width: 420, margin: 4 }) }])
  .greyscale()
  .raw()
  .toBuffer({ resolveWithObject: true });
const luma = Buffer.alloc(W * H);
for (let i = 0; i < W * H; i++) luma[i] = gray.data[i * gray.info.channels];
const video = join(shots, 'camera.y4m');
writeFileSync(video, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\nFRAME\n`), luma, Buffer.alloc((W * H) / 2, 128)]));

const server = await preview({ root, preview: { port: 4319, host: '127.0.0.1' }, logLevel: 'error' });
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${video}`],
});
const url = 'http://127.0.0.1:4319/';
try {
  const jobs = [...sizes.map((s) => walk(browser, url, s)), checkPcFile(browser)];
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') problems.push(`중간에 멈춤: ${String((r.reason as Error)?.stack ?? r.reason).slice(0, 1200)}`);
} finally {
  await browser.close();
  await server.close();
  rmSync(video, { force: true });
}
if (problems.length > 0) {
  console.log(`\n문제 ${problems.length}개\n- ${problems.join('\n- ')}`);
  process.exitCode = 1;
} else console.log('\n문제 없음');
