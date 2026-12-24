import type { MerchantConfig } from '../src/core/merchant';
import { readdirSync, existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { config as demo } from '../merchants/demo-salon/config';
import type { ReviewDomain } from '../src/core/server/reviewHandler';

const folders = readdirSync('merchants', { withFileTypes: true }).filter((d) => d.isDirectory());
const prefixes = new Set<string>();
for (const { name } of folders) {
  it(name + ' exports an isolated merchant configuration', async () => {
    const { config }: { config: MerchantConfig } = await import(`../merchants/${name}/config.ts`);
    const { domain }: { domain: ReviewDomain } = await import(`../merchants/${name}/server.ts`);
    expect(config.slug).toBe(name);
    expect(config.storagePrefix).toMatch(/\S/);
    expect(prefixes.has(config.storagePrefix)).toBe(false);
    prefixes.add(config.storagePrefix);
    expect(config.business.name).toMatch(/\S/);
    for (const key of ['phone', 'address', 'placeId', 'whatsapp'] as const)
      expect(typeof config.business[key]).toBe('string');
    expect(domain.domain).toMatch(/\S/);
    expect(domain.doNotInvent).toMatch(/\S/);
    expect(domain.highlightField).toMatch(/\S/);
    expect(Object.values(domain.facts({}))).toContain(config.business.name);
    expect(domain.chips.BAD.length).toBeGreaterThan(0);
    for (const file of ['index.html', 'main.tsx', 'theme.json'])
      expect(existsSync(`merchants/${name}/${file}`)).toBe(true);
  });
}
it('keeps the fictional example free of real contact details', () => {
  expect(demo.business).toEqual({
    name: 'Demo Salon (Sample)',
    phone: '',
    address: '',
    whatsapp: '',
    placeId: '',
    sampleCatalogue: true,
  });
});
