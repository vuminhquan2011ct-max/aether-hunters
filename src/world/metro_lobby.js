// Ground floor (1F) category-authentic shop interiors.
// Delegates to metro_shop_interiors.js and returns { screens, stations, discoLights }.
import { furnishCategoryLobby } from './metro_shop_interiors.js';

export function furnishLobby(ctx) {
  return furnishCategoryLobby(ctx);
}
