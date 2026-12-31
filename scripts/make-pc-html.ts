// dist-pc의 결과를 두 번 누르면 바로 열리는 HTML 파일 하나로 합친다.
import { readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'dist-pc');
const out = join(root, '내맘대로또_PC에서열기.html');

let html = readFileSync(join(dir, 'index.html'), 'utf8');
let scripts = '';
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, file: string) => {
  return `<style>${readFileSync(join(dir, file), 'utf8')}</style>`;
});
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, file: string) => {
  scripts += `<script type="module">${readFileSync(join(dir, file), 'utf8').replaceAll('</script', '<\\/script')}</script>`;
  return '';
});
if (!scripts || /(?:src|href)="\.\//.test(html)) throw new Error('합치지 못한 파일이 남아 있습니다.');
html = html.replace('</body>', () => `${scripts}</body>`);
writeFileSync(out, html, 'utf8');
rmSync(dir, { recursive: true });
console.log(`만들었습니다: ${out} (${(statSync(out).size / 1024 / 1024).toFixed(1)}MB)`);
