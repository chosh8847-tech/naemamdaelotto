import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** 글꼴은 woff2만 쓴다. 모든 최신 안드로이드가 읽을 수 있고, 앱 크기가 줄어든다. */
const woff2Only: Plugin = {
  name: 'woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (id.includes('@fontsource') && id.includes('.css')) {
      return code.replace(/,\s*url\([^)]*\.woff\)\s*format\([^)]*\)/g, '');
    }
  },
};

// mode가 pc면 파일 하나로 합치기 좋게 글꼴까지 안에 넣는다 (scripts/make-pc-html.ts)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [woff2Only, react()],
  build: {
    target: 'es2022',
    outDir: mode === 'pc' ? 'dist-pc' : 'dist',
    assetsInlineLimit: mode === 'pc' ? 100_000_000 : 0,
    chunkSizeWarningLimit: 20_000,
    modulePreload: false,
    rolldownOptions: mode === 'pc' ? { output: { codeSplitting: false } } : {},
  },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
}));
