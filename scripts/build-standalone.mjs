/**
 * 打包成单文件 HTML：双击即可离线运行。
 * 浏览器在 file:// 下会拦截 module 脚本，所以用 esbuild 打成 IIFE，CSS 直接内联。
 */
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const result = await build({
  entryPoints: [resolve(root, 'src/main.ts')],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: true,
  write: false,
  outfile: 'bundle.js',
  legalComments: 'none',
});

const js = result.outputFiles[0]?.text ?? '';
const css = await readFile(resolve(root, 'src/ui/styles.css'), 'utf8');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>长征路上 · 红军长征策略小游戏</title>
<style>
${css}
</style>
</head>
<body>
<div id="app"></div>
<script>
${js}
</script>
</body>
</html>
`;

await mkdir(resolve(root, 'dist-standalone'), { recursive: true });
await writeFile(resolve(root, 'dist-standalone/长征路上.html'), html, 'utf8');
console.log(`已生成 dist-standalone/长征路上.html（${(html.length / 1024).toFixed(0)} KB）`);
