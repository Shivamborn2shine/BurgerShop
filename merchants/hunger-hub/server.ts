import * as chips from './data/reviewChips.js';
import { business } from './data/business.js';
import { dishes, dishById, tx } from './data/menu.js';
import { ids, type ReviewDomain } from '../../src/core/server/reviewHandler.js';
export const domain: ReviewDomain = {
  chips,
  domain: 'a real restaurant customer',
  doNotInvent: 'dishes, prices, staff names, ingredients, hygiene claims, or intent to return',
  highlightField: 'dish_highlights',
  facts(body) {
    const selected = ids(body.dishIds, new Set(dishes.map((d) => d.id)), 12);
    return { restaurant: business.name, dishes_tried: selected.map((id) => tx(dishById(id)!.name, 'en')) };
  },
};
