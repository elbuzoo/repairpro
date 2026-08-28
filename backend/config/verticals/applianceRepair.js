export default {
  key: 'appliance_repair',

  terminology: {
    customer:      'Customer',
    workOrder:     'Work Order',
    technician:    'Technician',
    appliance:     'Appliance',
    category:      'Appliance Category',
    invoice:       'Invoice',
    payment:       'Payment',
    inventoryItem: 'Part'
  },

  enabledModules: [
    'customers', 'technicians', 'appliances', 'workOrders',
    'inventory', 'invoices', 'payments', 'reports', 'settings'
  ],

  defaultSeed: {
    categories: [
      { name: 'Refrigerator',     icon: 'refrigerator' },
      { name: 'Washing Machine',  icon: 'washing-machine' },
      { name: 'Dryer',            icon: 'dryer' },
      { name: 'Air Conditioner',  icon: 'air-conditioner' },
      { name: 'Microwave',        icon: 'microwave' },
      { name: 'Stove / Range',    icon: 'stove' },
      { name: 'Television',       icon: 'tv' },
      { name: 'Dishwasher',       icon: 'dishwasher' },
      { name: 'Small Appliance',  icon: 'small-appliance' },
      { name: 'Other',            icon: 'other' }
    ],
    statuses: [
      { name: 'received',      displayName: 'Received',            color: '#3B82F6', sortOrder: 1 },
      { name: 'diagnosed',     displayName: 'Diagnosed',            color: '#8B5CF6', sortOrder: 2 },
      { name: 'waiting_parts', displayName: 'Waiting for Parts',    color: '#F59E0B', sortOrder: 3 },
      { name: 'in_repair',     displayName: 'In Repair',            color: '#06B6D4', sortOrder: 4 },
      { name: 'ready',         displayName: 'Ready for Pickup',     color: '#10B981', sortOrder: 5 },
      { name: 'delivered',     displayName: 'Delivered',            color: '#6B7280', sortOrder: 6 },
      { name: 'cancelled',     displayName: 'Cancelled',            color: '#EF4444', sortOrder: 7 }
    ]
  }
};
