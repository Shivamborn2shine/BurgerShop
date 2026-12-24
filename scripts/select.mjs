import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const slug = process.env.MERCHANT || JSON.parse(readFileSync(root + 'package.json', 'utf8')).onescan360.merchant;
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !existsSync(`${root}merchants/${slug}/server.ts`))
  throw Error('Invalid merchant');
writeFileSync(root + 'merchants/active.ts', `export {domain} from './${slug}/server.js';\n`);
