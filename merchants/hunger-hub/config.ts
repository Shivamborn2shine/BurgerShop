import type { MerchantConfig } from '../../src/core/merchant';
import { business } from './data/business';
export const config = { slug: 'hunger-hub', storagePrefix: 'hh.v1.', business } satisfies MerchantConfig;
