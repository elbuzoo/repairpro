export default {
  key: 'medical',

  terminology: {
    customer:      'Patient',
    workOrder:     'Visit',
    technician:    'Provider',
    appliance:     'Chart Item',
    category:      'Visit Type',
    invoice:       'Invoice',
    payment:       'Payment',
    inventoryItem: 'Medical Supply'
  },

  // 'appliances' omitted: a medical practice has no per-patient physical-asset
  // record to track (same reasoning as contractor.js/gym.js/restaurant.js) —
  // the New Visit modal's embedded appliance sub-flow stays fully hidden.
  // 'inventory' stays on: practices track medical-supply stock, seeded here
  // as inventoryItem: 'Medical Supply'.
  enabledModules: [
    'customers', 'technicians', 'workOrders',
    'inventory', 'invoices', 'payments', 'reports', 'settings'
  ],

  defaultSeed: {
    categories: [
      { name: 'Annual Checkup',     icon: 'annual-checkup' },
      { name: 'Follow-up',          icon: 'follow-up' },
      { name: 'Urgent Care',        icon: 'urgent-care' },
      { name: 'Vaccination',        icon: 'vaccination' },
      { name: 'Lab Work',           icon: 'lab-work' },
      { name: 'Physical Therapy',   icon: 'physical-therapy' },
      { name: 'Consultation',       icon: 'consultation' },
      { name: 'Telehealth',         icon: 'telehealth' },
      { name: 'Procedure',          icon: 'procedure' },
      { name: 'Other',              icon: 'other' }
    ],
    statuses: [
      { name: 'scheduled',     displayName: 'Scheduled',     color: '#3B82F6', sortOrder: 1 },
      { name: 'checked_in',    displayName: 'Checked In',    color: '#8B5CF6', sortOrder: 2 },
      { name: 'with_provider', displayName: 'With Provider', color: '#06B6D4', sortOrder: 3 },
      { name: 'completed',     displayName: 'Completed',     color: '#10B981', sortOrder: 4 },
      { name: 'no_show',       displayName: 'No Show',       color: '#F59E0B', sortOrder: 5 },
      { name: 'cancelled',     displayName: 'Cancelled',     color: '#EF4444', sortOrder: 6 }
    ]
  }
};
