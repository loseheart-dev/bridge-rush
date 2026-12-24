import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = file => readFileSync(file, 'utf8');
const js = execFileSync('bun', ['build', 'main.js', '--target=browser', '--format=iife', '--minify'],
  {encoding:'utf8', maxBuffer:4 * 1024 * 1024});
const license = read('vendor/three/LICENSE');
const html = read('index.html')
  .replace(/<script type="importmap">.*?<\/script>\s*/, '')
  .replace('<script type="module" src="main.js"></script>', () =>
    '<!-- Three.js r160\n' + license + '-->\n<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>');
if (!html.includes(license) || /<script[^>]*\bsrc=|\bimport\s*\(/.test(html)) {
  throw new Error('Expected a single offline bundle');
}
mkdirSync('dist', {recursive:true});
writeFileSync('dist/index.html', html);
// zip writes to stdout so rebuilding cannot retain stale entries from an older archive.
const zip = execFileSync('zip', ['-qX', '-', 'index.html'], {cwd:'dist', maxBuffer:50 * 1024 * 1024});
writeFileSync('dist/bridge-rush.zip', zip);
for (const file of ['dist/index.html', 'dist/bridge-rush.zip']) {
  console.log(file, statSync(file).size, 'bytes', createHash('sha256').update(readFileSync(file)).digest('hex'));
}
