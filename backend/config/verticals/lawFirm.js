export default {
  key: 'law_firm',

  terminology: {
    customer:      'Client',
    workOrder:     'Case',
    technician:    'Attorney',
    appliance:     'Exhibit',
    category:      'Practice Area',
    invoice:       'Invoice',
    payment:       'Payment',
    inventoryItem: 'Supply'
  },

  // 'appliances' omitted: a law firm has no physical-asset tracking need, so
  // the New Case modal's embedded appliance sub-flow stays fully hidden (same
  // gating contractor.js relies on). 'inventory' omitted too: unlike a
  // contractor's materials or a gym's equipment, a law practice has no
  // parts/materials list worth a dedicated module.
  enabledModules: [
    'customers', 'technicians', 'workOrders',
    'invoices', 'payments', 'reports', 'settings'
  ],

  defaultSeed: {
    categories: [
      { name: 'Family Law',        icon: 'family-law' },
      { name: 'Criminal Defense',  icon: 'criminal-defense' },
      { name: 'Personal Injury',   icon: 'personal-injury' },
      { name: 'Corporate Law',     icon: 'corporate-law' },
      { name: 'Real Estate',       icon: 'real-estate' },
      { name: 'Estate Planning',   icon: 'estate-planning' },
      { name: 'Immigration',       icon: 'immigration' },
      { name: 'Bankruptcy',        icon: 'bankruptcy' },
      { name: 'Employment Law',    icon: 'employment-law' },
      { name: 'Other',             icon: 'other' }
    ],
    statuses: [
      { name: 'intake',         displayName: 'Intake',         color: '#3B82F6', sortOrder: 1 },
      { name: 'under_review',   displayName: 'Under Review',   color: '#8B5CF6', sortOrder: 2 },
      { name: 'discovery',      displayName: 'Discovery',      color: '#06B6D4', sortOrder: 3 },
      { name: 'negotiation',    displayName: 'Negotiation',    color: '#F59E0B', sortOrder: 4 },
      { name: 'in_litigation',  displayName: 'In Litigation',  color: '#F97316', sortOrder: 5 },
      { name: 'settled',        displayName: 'Settled',        color: '#10B981', sortOrder: 6 },
      { name: 'closed',         displayName: 'Closed',         color: '#6B7280', sortOrder: 7 },
      { name: 'cancelled',      displayName: 'Cancelled',      color: '#EF4444', sortOrder: 8 }
    ]
  }
};
