import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode single` produces one self-contained index.html (used for previews).
// The default build is what GitHub Pages serves under /boids/.
export default defineConfig(({ mode }) => ({
  base: mode === 'single' ? './' : '/boids/',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', target: 'es2022' },
  test: { environment: 'node' },
}));
