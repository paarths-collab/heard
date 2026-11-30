import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Publish the same static export as Firebase Hosting; no source or env files.
const source = path.resolve('out');
const destination = path.resolve('.vercel/output');
await readFile(path.join(source, '.preview-ready')); // Require a completed offline build.
await mkdir(destination, { recursive: true });
await rm(path.join(destination, "static"), { recursive: true, force: true });
await cp(source, path.join(destination, 'static'), {
  recursive: true,
  filter: (file) => !path.basename(file).startsWith('.') && !file.endsWith('.map'),
});
for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md'])
  await cp(name, path.join(destination, 'static', name));

async function htmlFiles(directory, prefix = '') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...await htmlFiles(path.join(directory, entry.name), relative));
    else if (entry.name.endsWith('.html')) files.push(relative);
  }
  return files;
}
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const routes = [
  { src: '/(.*)', headers: { 'Cache-Control': 'no-cache', 'Permissions-Policy': 'camera=(self), microphone=(self)' }, continue: true },
  { src: '/_next/static/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
  { src: '/', dest: '/index.html' },
];
for (const file of await htmlFiles(source)) {
  if (file === 'index.html' || file === '404.html') continue;
  routes.push({ src: `/${escape(file.slice(0, -5))}/?`, dest: `/${file}` });
}
routes.push({ handle: 'filesystem' }, { src: '/(.*)', dest: '/404.html', status: 404 });
await writeFile(path.join(destination, 'config.json'), JSON.stringify({ version: 3, routes }, null, 2) + '\n');
console.log('Prepared Vercel static output from the completed production build.');
