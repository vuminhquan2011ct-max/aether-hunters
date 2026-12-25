// Mezzanine (2F) category-authentic shop interiors.
// Delegates to metro_shop_interiors.js and returns { screens, stations, discoLights }.
import { furnishCategoryUpstairs } from './metro_shop_interiors.js';

export function furnishUpstairs(ctx) {
  return furnishCategoryUpstairs(ctx);
}
