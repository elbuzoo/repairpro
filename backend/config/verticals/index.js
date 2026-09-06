import applianceRepair from './applianceRepair.js';
import contractor from './contractor.js';
import lawFirm from './lawFirm.js';
import gym from './gym.js';
import restaurant from './restaurant.js';
import medical from './medical.js';

// Verticals with a real, working configuration. Add one entry here (and a
// sibling config file) to bring a new vertical online — nothing else in the
// platform should need to change.
const VERTICALS = {
  appliance_repair: applianceRepair,
  contractor: contractor,
  law_firm: lawFirm,
  gym: gym,
  restaurant: restaurant,
  medical: medical
};

// Full roadmap of business types signup is allowed to select, per the product
// vision (section 2 of the master prompt). Only the ones present in VERTICALS
// above have real terminology/modules/seed data; the rest fall back to
// appliance_repair's config until they're built out.
export const TARGET_BUSINESS_TYPES = [
  'appliance_repair', 'freelancer', 'contractor',
  'law_firm', 'gym', 'restaurant', 'medical'
];

export function getVerticalConfig(businessType) {
  return VERTICALS[businessType] || applianceRepair;
}
