import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans-kr/400.css';
import '@fontsource/ibm-plex-sans-kr/500.css';
import '@fontsource/ibm-plex-sans-kr/700.css';
import './style.css';
import { App } from './App.tsx';
import { loadConditions, loadDraws, loadSaved } from './app/services.ts';
import { readConditions } from './lib/conditions.ts';

/**
 * 폰의 글자 크기 설정이 아주 크면 공 안의 숫자만 1.4배까지만 키운다.
 * 공은 화면 폭에 맞춰야 해서 더 커질 수 없고, 숫자가 공 밖으로 나가면 읽기 어렵기 때문이다.
 */
function limitBallText() {
  const probe = document.createElement('span');
  probe.textContent = '0000000000';
  probe.style.cssText = 'position:absolute;visibility:hidden;font:100px monospace;white-space:nowrap';
  document.body.append(probe);
  const ctx = document.createElement('canvas').getContext('2d');
  if (ctx) {
    ctx.font = '100px monospace';
    const zoom = probe.getBoundingClientRect().width / ctx.measureText('0000000000').width;
    document.documentElement.style.setProperty('--ball-scale', String(zoom > 1.4 ? 1.4 / zoom : 1));
    // 글자가 크면 좁은 칸에 나란히 두지 않는 배치를 쓴다 (style.css의 큰 글자)
    document.documentElement.classList.toggle('big-text', zoom > 1.35);
  }
  probe.remove();
}

const [draws, conditions, saved] = await Promise.all([loadDraws(), loadConditions(), loadSaved()]);
limitBallText();
window.addEventListener('resize', limitBallText);
createRoot(document.getElementById('root')!).render(<App draws={draws} conditions={readConditions(conditions)} saved={saved} />);
