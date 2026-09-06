export default {
  key: 'freelancer',

  terminology: {
    customer:      'Client',
    workOrder:     'Project',
    technician:    'Collaborator',
    appliance:     'Deliverable',
    category:      'Project Category',
    invoice:       'Invoice',
    payment:       'Payment',
    inventoryItem: 'Supply'
  },

  // 'appliances' omitted: a freelancer has no per-client physical-asset
  // record to track (same reasoning as contractor.js/gym.js/restaurant.js/
  // medical.js) — the New Project modal's embedded appliance sub-flow stays
  // fully hidden. 'technicians' is left ON despite freelancing usually being
  // solo work: workorders.js's Technician dropdown/column isn't gated behind
  // enabledModules at all (same pre-existing, not-yet-generalized shape the
  // appliance sub-flow had before it was fixed), so disabling it here would
  // just leave an always-visible, always-empty "Collaborator" picker with no
  // way to populate it — a new, worse gap, not a real simplification.
  // Flagged rather than silently worked around; a true solo-mode toggle is a
  // separate, larger change (generalizing that gate the way the appliance
  // one was) than this vertical registration. 'inventory' stays on for
  // supplies/software/equipment expenses, seeded as inventoryItem: 'Supply'.
  enabledModules: [
    'customers', 'technicians', 'workOrders',
    'inventory', 'invoices', 'payments', 'reports', 'settings'
  ],

  defaultSeed: {
    categories: [
      { name: 'Web Design',              icon: 'web-design' },
      { name: 'Graphic Design',          icon: 'graphic-design' },
      { name: 'Copywriting',             icon: 'copywriting' },
      { name: 'Web Development',         icon: 'web-development' },
      { name: 'Consulting',              icon: 'consulting' },
      { name: 'Photography',             icon: 'photography' },
      { name: 'Video Editing',           icon: 'video-editing' },
      { name: 'Social Media Management', icon: 'social-media' },
      { name: 'Translation',             icon: 'translation' },
      { name: 'Other',                   icon: 'other' }
    ],
    statuses: [
      { name: 'proposal_sent', displayName: 'Proposal Sent', color: '#3B82F6', sortOrder: 1 },
      { name: 'accepted',      displayName: 'Accepted',      color: '#8B5CF6', sortOrder: 2 },
      { name: 'in_progress',   displayName: 'In Progress',   color: '#06B6D4', sortOrder: 3 },
      { name: 'in_review',     displayName: 'In Review',     color: '#F59E0B', sortOrder: 4 },
      { name: 'delivered',     displayName: 'Delivered',     color: '#10B981', sortOrder: 5 },
      { name: 'paid',          displayName: 'Paid',          color: '#6B7280', sortOrder: 6 },
      { name: 'cancelled',     displayName: 'Cancelled',     color: '#EF4444', sortOrder: 7 }
    ]
  }
};
