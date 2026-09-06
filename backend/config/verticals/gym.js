export default {
  key: 'gym',

  terminology: {
    customer:      'Member',
    workOrder:     'Session',
    technician:    'Trainer',
    appliance:     'Equipment Item',
    category:      'Class Type',
    invoice:       'Invoice',
    payment:       'Payment',
    inventoryItem: 'Product'
  },

  // 'appliances' omitted: a gym has no per-member physical-asset record to
  // track (same reasoning as contractor.js) — the New Session modal's
  // embedded appliance sub-flow stays fully hidden. 'inventory' stays on,
  // unlike law_firm: gyms sell retail products (supplements, gear) worth a
  // dedicated stock list, tracked here as inventoryItem: 'Product'.
  enabledModules: [
    'customers', 'technicians', 'workOrders',
    'inventory', 'invoices', 'payments', 'reports', 'settings'
  ],

  defaultSeed: {
    categories: [
      { name: 'Personal Training',   icon: 'personal-training' },
      { name: 'Group Fitness',       icon: 'group-fitness' },
      { name: 'Yoga',                icon: 'yoga' },
      { name: 'CrossFit',            icon: 'crossfit' },
      { name: 'Spin / Cycling',      icon: 'spin' },
      { name: 'Swimming',            icon: 'swimming' },
      { name: 'Nutrition Coaching',  icon: 'nutrition' },
      { name: 'Membership',          icon: 'membership' },
      { name: 'Equipment Rental',    icon: 'equipment-rental' },
      { name: 'Other',               icon: 'other' }
    ],
    statuses: [
      { name: 'scheduled',    displayName: 'Scheduled',    color: '#3B82F6', sortOrder: 1 },
      { name: 'checked_in',   displayName: 'Checked In',   color: '#8B5CF6', sortOrder: 2 },
      { name: 'in_progress',  displayName: 'In Progress',  color: '#06B6D4', sortOrder: 3 },
      { name: 'completed',    displayName: 'Completed',    color: '#10B981', sortOrder: 4 },
      { name: 'no_show',      displayName: 'No Show',      color: '#F59E0B', sortOrder: 5 },
      { name: 'rescheduled',  displayName: 'Rescheduled',  color: '#6B7280', sortOrder: 6 },
      { name: 'cancelled',    displayName: 'Cancelled',    color: '#EF4444', sortOrder: 7 }
    ]
  }
};
