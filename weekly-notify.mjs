// 매주 추천 번호 5게임을 텔레그램으로 보내는 스크립트 (Node 18+, 의존성 없음)
// 사용법:
//   node weekly-notify.mjs          월~금 중 이번 주에 아직 안 보냈으면 보냄 (작업 스케줄러가 실행)
//   node weekly-notify.mjs --dry    보내지 않고 메시지만 출력
//   node weekly-notify.mjs --force  요일·발송 기록과 관계없이 보냄 (기록은 남기지 않음, 테스트용)
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
const CONFIG = here('./telegram.config.json');
const STATE = here('./.notify-state.json');
const LOG = here('./weekly-notify.log');
const LOCAL_DATA = here('./data/lotto-data.js');
const REMOTE_DATA = 'https://jspullwork.github.io/lotto645/data/lotto-data.js';
const GAMES = 5;

const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry'), FORCE = args.has('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

async function log(msg) {
  const line = `[${new Date().toLocaleString('sv-SE')}] ${msg}`;
  console.log(line);
  await appendFile(LOG, line + '\n').catch(() => {});
}

const parseData = (src) => JSON.parse(src.slice(src.indexOf('[', src.indexOf('window.LOTTO_DATA')), src.lastIndexOf(']') + 1));

// 사이트에 올라간 최신 데이터 우선, 실패하면 로컬 파일
async function loadDraws() {
  try {
    const res = await fetch(`${REMOTE_DATA}?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseData(await res.text());
  } catch (e) {
    await log(`사이트 데이터 실패(${e.message}) → 로컬 데이터 사용`);
    return parseData(await readFile(LOCAL_DATA, 'utf8'));
  }
}

async function sendTelegram({ botToken, chatId }, text) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
        signal: AbortSignal.timeout(15000),
      });
      const body = await res.json();
      if (!body.ok) throw new Error(body.description || `HTTP ${res.status}`);
      return;
    } catch (e) {
      // 부팅 직후엔 네트워크가 늦게 잡힐 수 있어 몇 번 재시도
      if (i >= 4) throw e;
      await log(`텔레그램 전송 실패(${e.message}), 30초 후 재시도 ${i}/3`);
      await sleep(30000);
    }
  }
}

async function main() {
  const today = new Date();
  const day = today.getDay(); // 0 일 … 6 토
  const monday = addDays(today, day === 0 ? -6 : 1 - day);
  const week = ymd(monday);
  const state = existsSync(STATE) ? JSON.parse(await readFile(STATE, 'utf8')) : { lastWeek: null, history: [] };

  if (!FORCE && !DRY) {
    if (day === 0 || day === 6) return log('주말이라 건너뜀');
    if (state.lastWeek === week) return log(`이번 주(${week}~) 이미 발송함`);
  }

  if (!existsSync(CONFIG)) throw new Error('telegram.config.json 이 없습니다');
  const config = JSON.parse(await readFile(CONFIG, 'utf8'));
  if (!DRY && (!config.botToken || !config.chatId)) throw new Error('telegram.config.json 에 botToken, chatId 를 입력하세요');

  const rows = await loadDraws();
  const draws = rows.map((r) => ({ no: r[0], date: r[1], nums: r.slice(2, 8) }));
  const { LottoRecommend } = await import(here('./recommend.js')).then(() => globalThis);
  const games = LottoRecommend.recommend(draws, GAMES);
  if (games.length < GAMES) throw new Error(`추천 번호를 ${games.length}게임밖에 만들지 못했습니다`);

  // 이번 주 토요일 추첨 회차 = 최신 회차 + 경과 주 수
  const saturday = addDays(monday, 5);
  const last = draws.at(-1);
  const round = last.no + Math.round((saturday - new Date(last.date + 'T00:00:00')) / 864e5 / 7);

  const pad = (n) => String(n).padStart(2, ' ');
  const text = [
    `🎱 <b>로또 6/45 제${round}회 추천 번호</b>`,
    `추첨: ${ymd(saturday)} (토) 20:35`,
    '',
    `<pre>${games.map((g, i) => `${String.fromCharCode(65 + i)}  ${g.map(pad).join('  ')}`).join('\n')}</pre>`,
    `서로 다른 번호 ${new Set(games.flat()).size}개 · 남들이 많이 고르는 조합 제외`,
    '',
    '구매: https://www.dhlottery.co.kr',
    '<i>어떤 조합이든 1등 확률은 같아요. 재미로 즐기세요.</i>',
  ].join('\n');

  if (DRY) { console.log(text.replace(/<[^>]+>/g, '')); return; }

  await sendTelegram(config, text);
  await log(`제${round}회 추천 번호 발송: ${games.map((g) => g.join(',')).join(' / ')}`);
  if (!FORCE) {
    state.lastWeek = week;
    state.history = [...(state.history || []), { week, round, sentAt: new Date().toISOString(), games }].slice(-104);
    await writeFile(STATE, JSON.stringify(state, null, 2));
  }
}

main().catch(async (e) => { await log(`실패: ${e.message}`); process.exit(1); });
