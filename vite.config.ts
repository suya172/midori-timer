import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * GitHub Pages 等のサブパス配信向けに base パスを正規化する。
 * 未指定時は相対パス './' を返し、指定時は末尾に '/' を補完する。
 */
function normalizeBasePath(rawBase?: string): string {
  const trimmed = rawBase?.trim();
  if (!trimmed) {
    return './';
  }
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

// Vite設定: Reactプラグイン・ES形式Web Worker・サブパス配信用 base を有効化
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const base = normalizeBasePath(env.VITE_BASE_PATH);

  return {
    base,
    plugins: [react()],
    // 本番ビルドでソースマップを出力しない（ソースコード露出防止）
    build: {
      sourcemap: false,
    },
    worker: {
      format: 'es',
    },
  };
});
