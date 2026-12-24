import type { MerchantConfig } from '../../src/core/merchant';
export const config = {
  slug: 'demo-salon',
  storagePrefix: 'demo-salon.v1.',
  business: { name: 'Demo Salon (Sample)', phone: '', whatsapp: '', address: '', placeId: '', sampleCatalogue: true },
} satisfies MerchantConfig;
export const services = [
  { id: 'cut', name: 'Haircut' },
  { id: 'style', name: 'Styling' },
  { id: 'wash', name: 'Hair wash' },
];
