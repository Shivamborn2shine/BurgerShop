import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
const slug = process.env.MERCHANT || JSON.parse(readFileSync(root + 'package.json', 'utf8')).onescan360.merchant;
const { theme, tokens } = JSON.parse(readFileSync(`${root}merchants/${slug}/theme.json`, 'utf8'));
export default {
  content: [`${root}src/**/*.{ts,tsx}`, `${root}merchants/${slug}/**/*.{ts,tsx,html}`],
  theme: { extend: theme },
  plugins: [
    ({ addBase }) => addBase({ ':root': Object.fromEntries(Object.entries(tokens).map(([k, v]) => ['--' + k, v])) }),
  ],
};
