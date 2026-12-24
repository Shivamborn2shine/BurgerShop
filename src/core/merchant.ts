/** Common identity and contact fields. Merchants can extend the business record. */
export interface MerchantConfig {
  slug: string;
  storagePrefix: string;
  business: {
    name: string;
    phone: string;
    whatsapp: string;
    address: string;
    placeId: string;
    sampleCatalogue?: boolean;
  };
}
