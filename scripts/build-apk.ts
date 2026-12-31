// 테스트용(디버그 서명) APK를 만들어 프로젝트 폴더에 복사한다.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const android = join(root, 'android');
const windows = process.platform === 'win32';
const sdk = [
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  windows ? join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk') : join(homedir(), 'Android', 'Sdk'),
].find((p) => p && existsSync(p));
if (!sdk) {
  console.error('Android SDK가 없습니다. Android Studio를 설치하고 한 번 실행한 뒤 다시 해 주세요.');
  process.exit(1);
}
const run = spawnSync(windows ? '.\\gradlew.bat' : './gradlew', ['assembleDebug', '--console=plain'], {
  cwd: android,
  stdio: 'inherit',
  shell: windows,
  env: { ...process.env, ANDROID_HOME: sdk },
});
if (run.status !== 0) {
  console.error('\nAPK를 만들지 못했습니다.');
  process.exit(1);
}
const out = join(root, '내맘대로또_테스트용.apk');
copyFileSync(join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'), out);
console.log(`\n만들었습니다: ${out} (${(statSync(out).size / 1024 / 1024).toFixed(1)}MB)`);
