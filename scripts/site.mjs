// Builds the documentation page into dist/: the site folder plus the
// browser-safe email checks. Used by the GitHub Pages workflow.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.resolve(root, process.argv[2] || 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'site'), out, { recursive: true });
fs.mkdirSync(path.join(out, 'src'));
fs.copyFileSync(path.join(root, 'src', 'email.js'), path.join(out, 'src', 'email.js'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`Built the page into ${path.relative(process.cwd(), out) || out}.`);
