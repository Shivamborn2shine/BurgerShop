/**
 * Generates supabase/seed.sql directly from merchants/hunger-hub/data/menu.ts so there is a single source of truth.
 * Uses the repo's already-installed TypeScript compiler to transpile menu.ts cleanly on any Node version.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const menuPath = path.join(root, 'merchants', 'hunger-hub', 'data', 'menu.ts');
const outPath = path.join(root, 'supabase', 'seed.sql');

const src = fs.readFileSync(menuPath, 'utf8');
const transpiled = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

const mod = { exports: {} };
vm.runInNewContext(transpiled, { module: mod, exports: mod.exports, console }, { filename: menuPath });

const { dishes = [], categories = [] } = mod.exports;
const catOrder = new Map(categories.map((c, i) => [c.id, i]));
const esc = (s) => String(s).replace(/'/g, "''");

const rows = [];
let sortOrder = 1;
const orderedDishes = [...dishes].sort((a, b) => (catOrder.get(a.category) ?? 99) - (catOrder.get(b.category) ?? 99));

for (const dish of orderedDishes) {
  for (const variant of dish.variants) {
    rows.push(
      `  ('${esc(variant.id)}', '${esc(dish.id)}', '${esc(dish.name.en)}', '${esc(dish.category)}', '${esc(variant.label.en)}', ${variant.pricePaise}, ${variant.available ? 'true' : 'false'}, ${sortOrder++})`
    );
  }
}

const sql = `-- ============================================================================
-- The Hunger Hub — Menu Seed SQL (AUTO-GENERATED from merchants/hunger-hub/data/menu.ts)
-- Run \`npm run db:seed-sql\` after editing menu.ts.
-- WARNING: Verify printed-menu vs live-site prices with the owner before go-live!
-- Total: ${dishes.length} dishes, ${rows.length} orderable variants.
-- ============================================================================

insert into public.menu_items (
  id, dish_id, name, category, variant_label, price_paise, available, sort_order
)
values
${rows.join(',\n')}
on conflict (id) do update set
  dish_id = excluded.dish_id,
  name = excluded.name,
  category = excluded.category,
  variant_label = excluded.variant_label,
  price_paise = excluded.price_paise,
  sort_order = excluded.sort_order,
  updated_at = now();
`;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, sql, 'utf8');
console.log(`Generated ${outPath} (${dishes.length} dishes, ${rows.length} variants).`);
