export default {
  key: 'restaurant',

  terminology: {
    customer:      'Guest',
    workOrder:     'Order',
    technician:    'Server',
    appliance:     'Menu Item',
    category:      'Menu Category',
    invoice:       'Invoice',
    payment:       'Payment',
    inventoryItem: 'Ingredient'
  },

  // 'appliances' omitted: a restaurant has no per-guest physical-asset record
  // to track (same reasoning as contractor.js/gym.js) — the New Order modal's
  // embedded appliance sub-flow stays fully hidden. 'inventory' stays on:
  // restaurants track ingredient stock, seeded here as inventoryItem: 'Ingredient'.
  enabledModules: [
    'customers', 'technicians', 'workOrders',
    'inventory', 'invoices', 'payments', 'reports', 'settings'
  ],

  defaultSeed: {
    categories: [
      { name: 'Appetizers',  icon: 'appetizers' },
      { name: 'Entrees',     icon: 'entrees' },
      { name: 'Sides',       icon: 'sides' },
      { name: 'Salads',      icon: 'salads' },
      { name: 'Desserts',    icon: 'desserts' },
      { name: 'Beverages',   icon: 'beverages' },
      { name: 'Specials',    icon: 'specials' },
      { name: 'Kids Menu',   icon: 'kids-menu' },
      { name: 'Catering',    icon: 'catering' },
      { name: 'Other',       icon: 'other' }
    ],
    statuses: [
      { name: 'placed',      displayName: 'Placed',         color: '#3B82F6', sortOrder: 1 },
      { name: 'in_kitchen',  displayName: 'In Kitchen',     color: '#8B5CF6', sortOrder: 2 },
      { name: 'ready',       displayName: 'Ready to Serve', color: '#06B6D4', sortOrder: 3 },
      { name: 'served',      displayName: 'Served',         color: '#10B981', sortOrder: 4 },
      { name: 'paid',        displayName: 'Paid',           color: '#6B7280', sortOrder: 5 },
      { name: 'cancelled',   displayName: 'Cancelled',      color: '#EF4444', sortOrder: 6 }
    ]
  }
};
