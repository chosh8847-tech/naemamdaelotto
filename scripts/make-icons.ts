// 앱 아이콘(남색 바탕에 웃는 공, src/assets/icons/smile.svg)을 안드로이드 크기별로 만든다.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const root = join(import.meta.dirname, '..');
const res = join(root, 'android', 'app', 'src', 'main', 'res');

// 108칸 기준. 적응형 아이콘은 가운데 66칸 안쪽만 늘 보인다.
const smile = readFileSync(join(root, 'src', 'assets', 'icons', 'smile.svg'), 'utf8').replace(/^[^>]*>|<\/svg>\s*$/g, '');
const ball = `<g transform="translate(27 27) scale(1.35)">${smile}</g>`;
const svg = (body: string, view = '0 0 108 108') => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${body}</svg>`);
const png = (s: Buffer, size: number, file: string) => sharp(s, { density: 600 }).resize(size, size).png().toFile(file);

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, k] of Object.entries(densities)) {
  const dir = join(res, `mipmap-${name}`);
  mkdirSync(dir, { recursive: true });
  await png(svg(ball), 108 * k, join(dir, 'ic_launcher_foreground.png'));
  await png(svg(`<rect x="18" y="18" width="72" height="72" rx="16" fill="#14213D"/>${ball}`, '16 16 76 76'), 48 * k, join(dir, 'ic_launcher.png'));
  await png(svg(`<circle cx="54" cy="54" r="36" fill="#14213D"/>${ball}`, '16 16 76 76'), 48 * k, join(dir, 'ic_launcher_round.png'));
}
const any = join(res, 'mipmap-anydpi-v26');
mkdirSync(any, { recursive: true });
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
writeFileSync(join(any, 'ic_launcher.xml'), adaptive);
writeFileSync(join(any, 'ic_launcher_round.xml'), adaptive);
writeFileSync(join(res, 'values', 'ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#14213D</color>\n</resources>\n');

// 기본으로 들어 있는 시작 그림(Capacitor 로고) 대신 우리 그림을 쓴다
for (const dir of readdirSync(res).filter((d) => d.startsWith('drawable'))) {
  const file = join(res, dir, 'splash.png');
  if (!existsSync(file)) continue;
  const { width, height } = await sharp(file).metadata();
  const size = Math.round(Math.min(width, height) * 0.5);
  const image = await sharp({ create: { width, height, channels: 3, background: '#14213D' } })
    .composite([{ input: await sharp(svg(ball), { density: 600 }).resize(size, size).png().toBuffer() }])
    .png()
    .toBuffer();
  rmSync(file);
  writeFileSync(file, image);
}
// 스토어 등록용 512x512
await png(svg(`<rect width="108" height="108" fill="#14213D"/>${ball}`, '12 12 84 84'), 512, join(root, '앱아이콘_512.png'));
console.log('아이콘을 만들었습니다.');
