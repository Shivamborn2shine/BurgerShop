import { config, services } from './config.js';
import { chips } from './vocabulary.js';
import { ids, type ReviewDomain } from '../../src/core/server/reviewHandler.js';
export const domain: ReviewDomain = {
  domain: 'a salon customer',
  doNotInvent: 'services, prices, products, results, staff names or intent to return',
  chips,
  highlightField: 'highlights',
  facts(body) {
    const selected = ids(body.services, new Set(services.map((s) => s.id)));
    return {
      salon: config.business.name,
      services: services.filter((s) => selected.includes(s.id)).map((s) => s.name),
    };
  },
};
