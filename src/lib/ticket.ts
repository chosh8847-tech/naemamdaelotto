// 등수 계산과 로또 용지 QR 해석
import { isValidNumbers, type Draw } from './data.ts';

/** 0은 낙첨 */
export type Rank = 0 | 1 | 2 | 3 | 4 | 5;

/** 금액이 정해져 있는 등수만. 1~3등은 회차마다 달라서 표시하지 않는다. */
export const FIXED_PRIZE: Partial<Record<Rank, number>> = { 4: 50_000, 5: 5_000 };

export function rankOf(game: number[], draw: Draw): Rank {
  const hits = game.filter((n) => draw.numbers.includes(n)).length;
  if (hits === 6) return 1;
  if (hits === 5) return game.includes(draw.bonus) ? 2 : 3;
  if (hits === 4) return 4;
  if (hits === 3) return 5;
  return 0;
}

export interface Ticket {
  round: number;
  games: number[][];
}

/** not-lotto: 로또 6/45 용지가 아님 / unreadable: 용지 같지만 내용을 읽을 수 없음 */
export type QrResult = { ok: true; ticket: Ticket } | { ok: false; reason: 'not-lotto' | 'unreadable' };

/**
 * QR 글자에서 회차와 번호만 읽는다. 주소로 접속하지 않는다.
 * 알려진 모양: http://(m.|qr.)dhlottery.co.kr/?v=1204q081628303144q...(게임 5개까지)...일련번호
 */
export function parseQr(text: string): QrResult {
  const trimmed = text.trim();
  const address = /^(?:https?:\/\/)?([^/?#\s]+)/i.exec(trimmed)?.[1].toLowerCase().replace(/:\d+$/, '') ?? '';
  if (address !== 'dhlottery.co.kr' && !address.endsWith('.dhlottery.co.kr')) return { ok: false, reason: 'not-lotto' };
  const value = /[?&]v=([^&#]*)/i.exec(trimmed)?.[1];
  // 연금복권처럼 v= 가 없는 다른 복권
  if (value === undefined) return { ok: false, reason: 'not-lotto' };

  let v = value;
  try {
    v = decodeURIComponent(value);
  } catch {
    // 이상한 % 글자가 섞여 있으면 원래 글자로 읽는다
  }
  const head = /^\s*(\d{4})(?=\D)/.exec(v);
  if (!head || Number(head[1]) < 1) return { ok: false, reason: 'unreadable' };

  const games: number[][] = [];
  // 구분 글자(무슨 글자든) 뒤의 번호 12자리. 마지막 게임 뒤에 붙는 일련번호는 읽지 않는다.
  for (const m of v.slice(head[0].length).matchAll(/\D+(\d{12})/g)) {
    if (/^0+$/.test(m[1])) continue;
    const numbers = m[1].match(/\d\d/g)!.map(Number).sort((a, b) => a - b);
    if (!isValidNumbers(numbers)) return { ok: false, reason: 'unreadable' };
    games.push(numbers);
  }
  if (games.length === 0 || games.length > 5) return { ok: false, reason: 'unreadable' };
  return { ok: true, ticket: { round: Number(head[1]), games } };
}
