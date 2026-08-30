export default {
  key: 'contractor',

  terminology: {
    customer:      'Client',
    workOrder:     'Project',
    technician:    'Subcontractor',
    appliance:     'Asset',
    category:      'Project Category',
    invoice:       'Invoice',
    payment:       'Payment',
    inventoryItem: 'Material'
  },

  // 'appliances' intentionally omitted: contractors don't track individual
  // appliance records the way appliance_repair does. The New Project form
  // still has an embedded "create an Appliance" sub-flow (brand/model/category)
  // inherited from that vertical's shape — this config doesn't fix that, it
  // only hides the now-empty "Appliances" tab on the client-history modal.
  enabledModules: [
    'customers', 'technicians', 'workOrders',
    'inventory', 'invoices', 'payments', 'reports', 'settings'
  ],

  defaultSeed: {
    categories: [
      { name: 'Kitchen Remodel',      icon: 'kitchen' },
      { name: 'Bathroom Renovation',  icon: 'bathroom' },
      { name: 'Roofing',              icon: 'roofing' },
      { name: 'Electrical',           icon: 'electrical' },
      { name: 'Plumbing',             icon: 'plumbing' },
      { name: 'Flooring',             icon: 'flooring' },
      { name: 'Painting',             icon: 'painting' },
      { name: 'HVAC',                 icon: 'hvac' },
      { name: 'Landscaping',          icon: 'landscaping' },
      { name: 'Other',                icon: 'other' }
    ],
    statuses: [
      { name: 'estimate_sent',       displayName: 'Estimate Sent',       color: '#3B82F6', sortOrder: 1 },
      { name: 'approved',            displayName: 'Approved',            color: '#8B5CF6', sortOrder: 2 },
      { name: 'in_progress',         displayName: 'In Progress',         color: '#06B6D4', sortOrder: 3 },
      { name: 'awaiting_materials',  displayName: 'Awaiting Materials',  color: '#F59E0B', sortOrder: 4 },
      { name: 'completed',           displayName: 'Completed',           color: '#10B981', sortOrder: 5 },
      { name: 'invoiced',            displayName: 'Invoiced',            color: '#6B7280', sortOrder: 6 },
      { name: 'cancelled',           displayName: 'Cancelled',           color: '#EF4444', sortOrder: 7 }
    ]
  }
};
