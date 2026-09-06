import applianceRepair from './applianceRepair.js';
import contractor from './contractor.js';
import lawFirm from './lawFirm.js';
import gym from './gym.js';
import restaurant from './restaurant.js';
import medical from './medical.js';
import freelancer from './freelancer.js';

// Verticals with a real, working configuration. Add one entry here (and a
// sibling config file) to bring a new vertical online — nothing else in the
// platform should need to change.
const VERTICALS = {
  appliance_repair: applianceRepair,
  contractor: contractor,
  law_firm: lawFirm,
  gym: gym,
  restaurant: restaurant,
  medical: medical,
  freelancer: freelancer
};

// Full roadmap of business types signup is allowed to select, per the product
// vision (section 2 of the master prompt). As of the seventh vertical
// (freelancer), every entry here now has a real config in VERTICALS above —
// getVerticalConfig's appliance_repair fallback below is now purely
// defensive (an unrecognized businessType should never reach it in practice).
export const TARGET_BUSINESS_TYPES = [
  'appliance_repair', 'freelancer', 'contractor',
  'law_firm', 'gym', 'restaurant', 'medical'
];

export function getVerticalConfig(businessType) {
  return VERTICALS[businessType] || applianceRepair;
}
