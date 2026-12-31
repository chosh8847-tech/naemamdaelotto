import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.naemamdaelotto.app',
  appName: '내맘대로또',
  webDir: 'dist',
  backgroundColor: '#14213D',
  plugins: {
    // 상태 막대와 아래 막대에 화면이 가리지 않게 그 크기를 CSS로 받는다
    SystemBars: { insetsHandling: 'css' },
  },
};

export default config;
