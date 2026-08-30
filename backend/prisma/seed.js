import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // 1. Company
  const company = await prisma.company.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      name: 'RepairPro Services',
      address: '123 Main Street',
      city: 'Springfield',
      state: 'IL',
      zip: '62701',
      phone: '(555) 234-5678',
      email: 'info@repairpro.com',
      taxRate: 0.0800
    }
  });
  console.log('✅ Company seeded');

  // 2. Roles
  const rolesData = [
    { id: 1, name: 'admin', displayName: 'Administrator', permissions: { all: true } },
    { id: 2, name: 'manager', displayName: 'Manager', permissions: { customers: 'rw', work_orders: 'rw', invoices: 'rw', payments: 'rw', reports: 'r', inventory: 'rw', technicians: 'r', settings: 'r' } },
    { id: 3, name: 'technician', displayName: 'Technician', permissions: { customers: 'r', work_orders: 'rw', inventory: 'r' } },
    { id: 4, name: 'receptionist', displayName: 'Receptionist', permissions: { customers: 'rw', work_orders: 'rw', invoices: 'r', payments: 'r' } },
    { id: 5, name: 'accounting', displayName: 'Accounting', permissions: { invoices: 'rw', payments: 'rw', reports: 'rw' } }
  ];

  for (const r of rolesData) {
    await prisma.role.upsert({
      where: { id: r.id },
      update: {
        name: r.name,
        displayName: r.displayName,
        permissions: r.permissions
      },
      create: {
        id: r.id,
        name: r.name,
        displayName: r.displayName,
        permissions: r.permissions
      }
    });
  }
  console.log('✅ Roles seeded');

  // 3. Users (Password: Admin123!)
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@repairpro.com' },
    update: {},
    create: {
      id: 1,
      companyId: 1,
      roleId: 1,
      firstName: 'Admin',
      lastName: 'User',
      email: 'admin@repairpro.com',
      passwordHash: '$2b$10$AzKACCJzsWGTmRjuz4IdAOzt1Dh6u4vSt7.dJiUzjfcMgG3fNJ6yu', // bcrypt hash of 'Admin123!'
      phone: '(555) 000-1111',
      isActive: 1
    }
  });
  console.log('✅ Users seeded');

  // 4. Technicians
  const techniciansData = [
    { id: 1, companyId: 1, firstName: 'Carlos', lastName: 'Rivera', email: 'carlos@repairpro.com', phone: '(555) 111-2222', specializations: ['Refrigerator', 'Washing Machine', 'Dryer'], commissionRate: 0.0000 },
    { id: 2, companyId: 1, firstName: 'Maria', lastName: 'Santos', email: 'maria@repairpro.com', phone: '(555) 333-4444', specializations: ['Air Conditioner', 'Microwave'], commissionRate: 0.0000 },
    { id: 3, companyId: 1, firstName: 'James', lastName: 'Thompson', email: 'james@repairpro.com', phone: '(555) 555-6666', specializations: ['Television', 'Small Appliance', 'Stove / Range'], commissionRate: 0.0000 }
  ];

  for (const t of techniciansData) {
    await prisma.technician.upsert({
      where: { id: t.id },
      update: {
        firstName: t.firstName,
        lastName: t.lastName,
        email: t.email,
        phone: t.phone,
        specializations: t.specializations,
        commissionRate: t.commissionRate
      },
      create: t
    });
  }
  console.log('✅ Technicians seeded');

  // 5. Appliance Categories
  const categoriesData = [
    { id: 1, companyId: 1, name: 'Refrigerator', icon: 'refrigerator' },
    { id: 2, companyId: 1, name: 'Washing Machine', icon: 'washing-machine' },
    { id: 3, companyId: 1, name: 'Dryer', icon: 'dryer' },
    { id: 4, companyId: 1, name: 'Air Conditioner', icon: 'air-conditioner' },
    { id: 5, companyId: 1, name: 'Microwave', icon: 'microwave' },
    { id: 6, companyId: 1, name: 'Stove / Range', icon: 'stove' },
    { id: 7, companyId: 1, name: 'Television', icon: 'tv' },
    { id: 8, companyId: 1, name: 'Dishwasher', icon: 'dishwasher' },
    { id: 9, companyId: 1, name: 'Small Appliance', icon: 'small-appliance' },
    { id: 10, companyId: 1, name: 'Other', icon: 'other' }
  ];

  for (const c of categoriesData) {
    await prisma.applianceCategory.upsert({
      where: { id: c.id },
      update: { name: c.name, icon: c.icon },
      create: c
    });
  }
  console.log('✅ Appliance Categories seeded');

  // 6. Customers
  const customersData = [
    { id: 1, companyId: 1, firstName: 'Sarah', lastName: 'Johnson', email: 'sarah@email.com', phone: '(555) 701-1234', address: '45 Elm Ave', city: 'Springfield', state: 'IL', zip: '62701' },
    { id: 2, companyId: 1, firstName: 'Robert', lastName: 'Martinez', email: 'rob@email.com', phone: '(555) 702-5678', address: '812 Oak Street', city: 'Springfield', state: 'IL', zip: '62702' },
    { id: 3, companyId: 1, firstName: 'Linda', lastName: 'Chen', email: 'linda@email.com', phone: '(555) 703-9012', address: '230 Maple Drive', city: 'Shelbyville', state: 'IL', zip: '62565' },
    { id: 4, companyId: 1, firstName: 'David', lastName: 'Williams', email: 'david@email.com', phone: '(555) 704-3456', address: '7 Birch Court', city: 'Springfield', state: 'IL', zip: '62703' },
    { id: 5, companyId: 1, firstName: 'Patricia', lastName: 'Brown', email: 'patricia@email.com', phone: '(555) 705-7890', address: '99 Pine Boulevard', city: 'Capital City', state: 'IL', zip: '62701' }
  ];

  for (const c of customersData) {
    await prisma.customer.upsert({
      where: { id: c.id },
      update: {
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email,
        phone: c.phone,
        address: c.address,
        city: c.city,
        state: c.state,
        zip: c.zip
      },
      create: c
    });
  }
  console.log('✅ Customers seeded');

  // 7. Appliances
  const appliancesData = [
    { id: 1, customerId: 1, categoryId: 1, brand: 'Samsung', model: 'RF23M8070SG', serialNumber: 'SAM-RF23-001', purchaseDate: new Date('2021-03-15') },
    { id: 2, customerId: 2, categoryId: 2, brand: 'LG', model: 'WM3900HBA', serialNumber: 'LG-WM39-002', purchaseDate: new Date('2020-07-22') },
    { id: 3, customerId: 3, categoryId: 4, brand: 'Carrier', model: '24ACC636A003', serialNumber: 'CAR-AC36-003', purchaseDate: new Date('2019-05-10') },
    { id: 4, customerId: 4, categoryId: 7, brand: 'Sony', model: 'XR-65X90K', serialNumber: 'SNY-65X9-004', purchaseDate: new Date('2022-11-30') },
    { id: 5, customerId: 5, categoryId: 5, brand: 'Whirlpool', model: 'WMH53521HZ', serialNumber: 'WPL-WMH5-005', purchaseDate: new Date('2020-01-08') }
  ];

  for (const a of appliancesData) {
    await prisma.appliance.upsert({
      where: { id: a.id },
      update: {
        brand: a.brand,
        model: a.model,
        serialNumber: a.serialNumber,
        purchaseDate: a.purchaseDate
      },
      create: a
    });
  }
  console.log('✅ Appliances seeded');

  // 8. Repair Statuses
  const statusesData = [
    { id: 1, companyId: 1, name: 'received', displayName: 'Received', color: '#3B82F6', sortOrder: 1 },
    { id: 2, companyId: 1, name: 'diagnosed', displayName: 'Diagnosed', color: '#8B5CF6', sortOrder: 2 },
    { id: 3, companyId: 1, name: 'waiting_parts', displayName: 'Waiting for Parts', color: '#F59E0B', sortOrder: 3 },
    { id: 4, companyId: 1, name: 'in_repair', displayName: 'In Repair', color: '#06B6D4', sortOrder: 4 },
    { id: 5, companyId: 1, name: 'ready', displayName: 'Ready for Pickup', color: '#10B981', sortOrder: 5 },
    { id: 6, companyId: 1, name: 'delivered', displayName: 'Delivered', color: '#6B7280', sortOrder: 6 },
    { id: 7, companyId: 1, name: 'cancelled', displayName: 'Cancelled', color: '#EF4444', sortOrder: 7 }
  ];

  for (const s of statusesData) {
    await prisma.repairStatus.upsert({
      where: { id: s.id },
      update: { displayName: s.displayName, color: s.color, sortOrder: s.sortOrder },
      create: s
    });
  }
  console.log('✅ Repair Statuses seeded');

  // 9. Inventory
  const inventoryData = [
    { id: 1, companyId: 1, sku: 'REF-COMP-001', name: 'Refrigerator Compressor (Universal)', category: 'Refrigerator', brand: 'Generic', unitCost: 85.00, sellPrice: 145.00, quantityOnHand: 8, reorderLevel: 3, supplier: 'Parts Direct Inc.' },
    { id: 2, companyId: 1, sku: 'REF-THST-002', name: 'Thermostat Control Board', category: 'Refrigerator', brand: 'Samsung', unitCost: 55.00, sellPrice: 95.00, quantityOnHand: 12, reorderLevel: 5, supplier: 'Samsung Parts' },
    { id: 3, companyId: 1, sku: 'WM-DRUM-003', name: 'Washing Machine Drum Bearing Kit', category: 'Washing Machine', brand: 'LG', unitCost: 28.00, sellPrice: 52.00, quantityOnHand: 6, reorderLevel: 3, supplier: 'LG Parts USA' },
    { id: 4, companyId: 1, sku: 'WM-PUMP-004', name: 'Drain Pump Assembly', category: 'Washing Machine', brand: 'Generic', unitCost: 18.00, sellPrice: 38.00, quantityOnHand: 10, reorderLevel: 4, supplier: 'Parts Direct Inc.' },
    { id: 5, companyId: 1, sku: 'AC-FILT-005', name: 'AC Filter (16x20x1)', category: 'Air Conditioner', brand: 'Generic', unitCost: 5.00, sellPrice: 14.00, quantityOnHand: 25, reorderLevel: 10, supplier: 'HVAC Supply Co.' },
    { id: 6, companyId: 1, sku: 'AC-CAPAC-006', name: 'AC Capacitor (45/5 MFD)', category: 'Air Conditioner', brand: 'Generic', unitCost: 12.00, sellPrice: 28.00, quantityOnHand: 15, reorderLevel: 5, supplier: 'HVAC Supply Co.' },
    { id: 7, companyId: 1, sku: 'TV-BOARD-007', name: 'LED TV Main Board (Universal 43")', category: 'Television', brand: 'Generic', unitCost: 42.00, sellPrice: 80.00, quantityOnHand: 4, reorderLevel: 2, supplier: 'TV Parts World' },
    { id: 8, companyId: 1, sku: 'LAB-HOUR-008', name: 'Labor (per hour)', category: 'Labor', brand: '', unitCost: 0.00, sellPrice: 85.00, quantityOnHand: 999, reorderLevel: 0, supplier: '' },
    { id: 9, companyId: 1, sku: 'SVC-DIAG-009', name: 'Diagnostic Fee', category: 'Service', brand: '', unitCost: 0.00, sellPrice: 65.00, quantityOnHand: 999, reorderLevel: 0, supplier: '' }
  ];

  for (const i of inventoryData) {
    await prisma.inventory.upsert({
      where: { id: i.id },
      update: {
        sku: i.sku,
        name: i.name,
        category: i.category,
        brand: i.brand,
        unitCost: i.unitCost,
        sellPrice: i.sellPrice,
        quantityOnHand: i.quantityOnHand,
        reorderLevel: i.reorderLevel,
        supplier: i.supplier
      },
      create: i
    });
  }
  console.log('✅ Inventory seeded');

  // 10. Work Orders
  const workOrdersData = [
    { id: 1, orderNumber: 'WO-2024-0001', companyId: 1, customerId: 1, applianceId: 1, technicianId: 1, statusId: 5, problemDescription: 'Refrigerator not cooling properly. Ice maker also stopped working.', diagnosis: 'Compressor worn. Fan motor also needs replacement.', laborCost: 170.00, partsCost: 145.00, totalCost: 315.00, intakeDate: new Date('2024-06-01'), priority: 'high', createdBy: 1 },
    { id: 2, orderNumber: 'WO-2024-0002', companyId: 1, customerId: 2, applianceId: 2, technicianId: 1, statusId: 3, problemDescription: 'Washing machine making loud banging noise during spin cycle.', diagnosis: 'Drum bearing worn out. Will need bearing kit and drum seal.', laborCost: 85.00, partsCost: 52.00, totalCost: 137.00, intakeDate: new Date('2024-06-05'), priority: 'normal', createdBy: 1 },
    { id: 3, orderNumber: 'WO-2024-0003', companyId: 1, customerId: 3, applianceId: 3, technicianId: 2, statusId: 4, problemDescription: 'AC unit blowing warm air. Runs but no cooling.', diagnosis: 'Capacitor failed. Refrigerant may also be low.', laborCost: 85.00, partsCost: 28.00, totalCost: 113.00, intakeDate: new Date('2024-06-08'), priority: 'urgent', createdBy: 1 },
    { id: 4, orderNumber: 'WO-2024-0004', companyId: 1, customerId: 4, applianceId: 4, technicianId: 3, statusId: 2, problemDescription: 'TV shows distorted picture. Random lines appearing.', diagnosis: 'Main board issue. Part ordered.', laborCost: 85.00, partsCost: 80.00, totalCost: 165.00, intakeDate: new Date('2024-06-10'), priority: 'normal', createdBy: 1 }
  ];

  for (const w of workOrdersData) {
    await prisma.workOrder.upsert({
      where: { id: w.id },
      update: {
        statusId: w.statusId,
        diagnosis: w.diagnosis,
        laborCost: w.laborCost,
        partsCost: w.partsCost,
        totalCost: w.totalCost,
        priority: w.priority
      },
      create: w
    });
  }
  console.log('✅ Work Orders seeded');

  // 11. Invoices
  const invoicesData = [
    { id: 1, invoiceNumber: 'INV-2024-0001', companyId: 1, customerId: 1, workOrderId: 1, status: 'paid', issueDate: new Date('2024-06-03'), dueDate: new Date('2024-06-17'), subtotal: 315.00, taxAmount: 25.20, total: 340.20, amountPaid: 340.20, amountDue: 0.00, createdBy: 1 },
    { id: 2, invoiceNumber: 'INV-2024-0002', companyId: 1, customerId: 2, workOrderId: 2, status: 'sent', issueDate: new Date('2024-06-06'), dueDate: new Date('2024-06-20'), subtotal: 137.00, taxAmount: 10.96, total: 147.96, amountPaid: 0.00, amountDue: 147.96, createdBy: 1 },
    { id: 3, invoiceNumber: 'INV-2024-0003', companyId: 1, customerId: 3, workOrderId: 3, status: 'partial', issueDate: new Date('2024-06-09'), dueDate: new Date('2024-06-23'), subtotal: 113.00, taxAmount: 9.04, total: 122.04, amountPaid: 65.00, amountDue: 57.04, createdBy: 1 },
    { id: 4, invoiceNumber: 'INV-2024-0004', companyId: 1, customerId: 4, workOrderId: 4, status: 'draft', issueDate: new Date('2024-06-11'), dueDate: new Date('2024-06-25'), subtotal: 165.00, taxAmount: 13.20, total: 178.20, amountPaid: 0.00, amountDue: 178.20, createdBy: 1 }
  ];

  for (const inv of invoicesData) {
    await prisma.invoice.upsert({
      where: { id: inv.id },
      update: {
        status: inv.status,
        amountPaid: inv.amountPaid,
        amountDue: inv.amountDue
      },
      create: inv
    });
  }

  // 12. Invoice Items
  const invoiceItemsData = [
    { id: 1, invoiceId: 1, description: 'Refrigerator Compressor (Universal)', itemType: 'part', quantity: 1.000, unitPrice: 145.00, total: 145.00, sortOrder: 0 },
    { id: 2, invoiceId: 1, description: 'Labor (2 hours)', itemType: 'labor', quantity: 2.000, unitPrice: 85.00, total: 170.00, sortOrder: 1 },
    { id: 3, invoiceId: 2, description: 'Washing Machine Drum Bearing Kit', itemType: 'part', quantity: 1.000, unitPrice: 52.00, total: 52.00, sortOrder: 0 },
    { id: 4, invoiceId: 2, description: 'Labor (1 hour)', itemType: 'labor', quantity: 1.000, unitPrice: 85.00, total: 85.00, sortOrder: 1 },
    { id: 5, invoiceId: 3, description: 'AC Capacitor (45/5 MFD)', itemType: 'part', quantity: 1.000, unitPrice: 28.00, total: 28.00, sortOrder: 0 },
    { id: 6, invoiceId: 3, description: 'Labor (1 hour)', itemType: 'labor', quantity: 1.000, unitPrice: 85.00, total: 85.00, sortOrder: 1 },
    { id: 7, invoiceId: 4, description: 'LED TV Main Board (Universal 43")', itemType: 'part', quantity: 1.000, unitPrice: 80.00, total: 80.00, sortOrder: 0 },
    { id: 8, invoiceId: 4, description: 'Labor (1 hour)', itemType: 'labor', quantity: 1.000, unitPrice: 85.00, total: 85.00, sortOrder: 1 }
  ];

  for (const item of invoiceItemsData) {
    const existing = await prisma.invoiceItem.findFirst({
      where: { invoiceId: item.invoiceId, description: item.description }
    });
    if (!existing) {
      await prisma.invoiceItem.create({
        data: item
      });
    }
  }
  console.log('✅ Invoices and items seeded');

  // 13. Payments
  const paymentsData = [
    { id: 1, invoiceId: 1, companyId: 1, paymentMethod: 'credit_card', amount: 340.20, referenceNumber: 'TXN-8472936', paymentDate: new Date('2024-06-03'), createdBy: 1 },
    { id: 2, invoiceId: 3, companyId: 1, paymentMethod: 'cash', amount: 65.00, referenceNumber: null, paymentDate: new Date('2024-06-09'), createdBy: 1 }
  ];

  for (const p of paymentsData) {
    await prisma.payment.upsert({
      where: { id: p.id },
      update: {},
      create: p
    });
  }
  console.log('✅ Payments seeded');

  console.log('🌱 Database seeding completed successfully.');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
