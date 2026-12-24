import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const slugs = readdirSync('merchants', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
for (const slug of slugs) {
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist/' + slug], {
    stdio: 'inherit',
    env: { ...process.env, MERCHANT: slug },
  });
}
