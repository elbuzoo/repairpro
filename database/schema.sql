-- =====================================================
-- RepairPro - Appliance Repair Management System
-- MySQL Database Schema
-- =====================================================

CREATE DATABASE IF NOT EXISTS repairpro CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE repairpro;

-- =====================================================
-- COMPANIES
-- =====================================================
CREATE TABLE companies (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  address VARCHAR(255),
  city VARCHAR(100),
  state VARCHAR(50),
  zip VARCHAR(20),
  phone VARCHAR(30),
  email VARCHAR(150),
  website VARCHAR(200),
  logo_url VARCHAR(500),
  tax_id VARCHAR(50),
  tax_rate DECIMAL(5,4) DEFAULT 0.0800,
  currency CHAR(3) DEFAULT 'USD',
  timezone VARCHAR(50) DEFAULT 'America/New_York',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- =====================================================
-- ROLES
-- =====================================================
CREATE TABLE roles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  permissions JSON NOT NULL DEFAULT ('{}'),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO roles (name, display_name, permissions) VALUES
('admin',       'Administrator', '{"all": true}'),
('manager',     'Manager',       '{"customers":"rw","work_orders":"rw","invoices":"rw","payments":"rw","reports":"r","inventory":"rw","technicians":"r","settings":"r"}'),
('technician',  'Technician',    '{"customers":"r","work_orders":"rw","inventory":"r"}'),
('receptionist','Receptionist',  '{"customers":"rw","work_orders":"rw","invoices":"r","payments":"r"}'),
('accounting',  'Accounting',    '{"invoices":"rw","payments":"rw","reports":"rw"}');

-- =====================================================
-- USERS
-- =====================================================
CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id INT UNSIGNED NOT NULL,
  role_id INT UNSIGNED NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(30),
  avatar_url VARCHAR(500),
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at TIMESTAMP NULL,
  refresh_token_hash VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_company (company_id),
  INDEX idx_users_role (role_id),
  CONSTRAINT fk_users_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT fk_users_role    FOREIGN KEY (role_id)    REFERENCES roles(id)
);

-- =====================================================
-- CUSTOMERS
-- =====================================================
CREATE TABLE customers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id INT UNSIGNED NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(150),
  phone VARCHAR(30),
  address VARCHAR(255),
  city VARCHAR(100),
  state VARCHAR(50),
  zip VARCHAR(20),
  notes TEXT,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_customers_company (company_id),
  INDEX idx_customers_name (last_name, first_name),
  INDEX idx_customers_email (email),
  CONSTRAINT fk_customers_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

-- =====================================================
-- TECHNICIANS
-- =====================================================
CREATE TABLE technicians (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED,
  company_id INT UNSIGNED NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(150),
  phone VARCHAR(30),
  specializations JSON DEFAULT ('[]'),
  commission_rate DECIMAL(5,4) DEFAULT 0.0000,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tech_company (company_id),
  CONSTRAINT fk_tech_user    FOREIGN KEY (user_id)    REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tech_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

-- =====================================================
-- APPLIANCE CATEGORIES
-- =====================================================
CREATE TABLE appliance_categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  icon VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO appliance_categories (name, icon) VALUES
('Refrigerator', 'refrigerator'),
('Washing Machine', 'washing-machine'),
('Dryer', 'dryer'),
('Air Conditioner', 'air-conditioner'),
('Microwave', 'microwave'),
('Stove / Range', 'stove'),
('Television', 'tv'),
('Dishwasher', 'dishwasher'),
('Small Appliance', 'small-appliance'),
('Other', 'other');

-- =====================================================
-- APPLIANCES (belonging to customers)
-- =====================================================
CREATE TABLE appliances (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  brand VARCHAR(100) NOT NULL,
  model VARCHAR(150),
  serial_number VARCHAR(100),
  purchase_date DATE,
  warranty_expires DATE,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_appliances_customer (customer_id),
  INDEX idx_appliances_serial (serial_number),
  CONSTRAINT fk_appliances_customer  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  CONSTRAINT fk_appliances_category  FOREIGN KEY (category_id) REFERENCES appliance_categories(id)
);

-- =====================================================
-- REPAIR STATUSES
-- =====================================================
CREATE TABLE repair_statuses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  color VARCHAR(20) DEFAULT '#6B7280',
  sort_order TINYINT UNSIGNED DEFAULT 0
);

INSERT INTO repair_statuses (name, display_name, color, sort_order) VALUES
('received',       'Received',        '#3B82F6', 1),
('diagnosed',      'Diagnosed',       '#8B5CF6', 2),
('waiting_parts',  'Waiting for Parts','#F59E0B', 3),
('in_repair',      'In Repair',       '#06B6D4', 4),
('ready',          'Ready for Pickup','#10B981', 5),
('delivered',      'Delivered',       '#6B7280', 6),
('cancelled',      'Cancelled',       '#EF4444', 7);

-- =====================================================
-- WORK ORDERS
-- =====================================================
CREATE TABLE work_orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(20) NOT NULL,
  company_id INT UNSIGNED NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  appliance_id INT UNSIGNED,
  technician_id INT UNSIGNED,
  status_id INT UNSIGNED NOT NULL DEFAULT 1,
  problem_description TEXT NOT NULL,
  diagnosis TEXT,
  estimated_cost DECIMAL(10,2) DEFAULT 0.00,
  labor_cost DECIMAL(10,2) DEFAULT 0.00,
  parts_cost DECIMAL(10,2) DEFAULT 0.00,
  total_cost DECIMAL(10,2) DEFAULT 0.00,
  intake_date DATE NOT NULL,
  estimated_completion DATE,
  completed_date DATE,
  priority ENUM('low','normal','high','urgent') DEFAULT 'normal',
  internal_notes TEXT,
  customer_notes TEXT,
  created_by INT UNSIGNED,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_order_number (order_number),
  INDEX idx_wo_company (company_id),
  INDEX idx_wo_customer (customer_id),
  INDEX idx_wo_technician (technician_id),
  INDEX idx_wo_status (status_id),
  INDEX idx_wo_intake (intake_date),
  CONSTRAINT fk_wo_company    FOREIGN KEY (company_id)    REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT fk_wo_customer   FOREIGN KEY (customer_id)   REFERENCES customers(id),
  CONSTRAINT fk_wo_appliance  FOREIGN KEY (appliance_id)  REFERENCES appliances(id) ON DELETE SET NULL,
  CONSTRAINT fk_wo_technician FOREIGN KEY (technician_id) REFERENCES technicians(id) ON DELETE SET NULL,
  CONSTRAINT fk_wo_status     FOREIGN KEY (status_id)     REFERENCES repair_statuses(id),
  CONSTRAINT fk_wo_creator    FOREIGN KEY (created_by)    REFERENCES users(id) ON DELETE SET NULL
);

-- =====================================================
-- REPAIR NOTES (activity log per work order)
-- =====================================================
CREATE TABLE repair_notes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_order_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED,
  note TEXT NOT NULL,
  is_customer_visible TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notes_wo (work_order_id),
  CONSTRAINT fk_notes_wo   FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_notes_user FOREIGN KEY (user_id)       REFERENCES users(id) ON DELETE SET NULL
);

-- =====================================================
-- INVENTORY
-- =====================================================
CREATE TABLE inventory (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id INT UNSIGNED NOT NULL,
  sku VARCHAR(80),
  name VARCHAR(200) NOT NULL,
  description TEXT,
  category VARCHAR(100),
  brand VARCHAR(100),
  unit_cost DECIMAL(10,2) DEFAULT 0.00,
  sell_price DECIMAL(10,2) DEFAULT 0.00,
  quantity_on_hand INT DEFAULT 0,
  reorder_level INT DEFAULT 5,
  supplier VARCHAR(150),
  supplier_part_number VARCHAR(100),
  location VARCHAR(100),
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_inv_company (company_id),
  INDEX idx_inv_sku (sku),
  CONSTRAINT fk_inv_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

-- =====================================================
-- INVENTORY MOVEMENTS
-- =====================================================
CREATE TABLE inventory_movements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inventory_id INT UNSIGNED NOT NULL,
  work_order_id INT UNSIGNED,
  user_id INT UNSIGNED,
  movement_type ENUM('in','out','adjustment') NOT NULL,
  quantity INT NOT NULL,
  unit_cost DECIMAL(10,2),
  notes VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_inv_mov_item (inventory_id),
  INDEX idx_inv_mov_wo (work_order_id),
  CONSTRAINT fk_inv_mov_item FOREIGN KEY (inventory_id)  REFERENCES inventory(id),
  CONSTRAINT fk_inv_mov_wo   FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_inv_mov_user FOREIGN KEY (user_id)       REFERENCES users(id) ON DELETE SET NULL
);

-- =====================================================
-- INVOICES
-- =====================================================
CREATE TABLE invoices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(20) NOT NULL,
  company_id INT UNSIGNED NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  work_order_id INT UNSIGNED,
  status ENUM('draft','sent','paid','partial','overdue','cancelled','void') DEFAULT 'draft',
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  subtotal DECIMAL(10,2) DEFAULT 0.00,
  tax_rate DECIMAL(5,4) DEFAULT 0.0800,
  tax_amount DECIMAL(10,2) DEFAULT 0.00,
  discount_type ENUM('percent','fixed') DEFAULT 'fixed',
  discount_value DECIMAL(10,2) DEFAULT 0.00,
  discount_amount DECIMAL(10,2) DEFAULT 0.00,
  total DECIMAL(10,2) DEFAULT 0.00,
  amount_paid DECIMAL(10,2) DEFAULT 0.00,
  amount_due DECIMAL(10,2) DEFAULT 0.00,
  notes TEXT,
  terms TEXT,
  created_by INT UNSIGNED,
  sent_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_invoice_number (invoice_number),
  INDEX idx_inv_company (company_id),
  INDEX idx_inv_customer (customer_id),
  INDEX idx_inv_wo (work_order_id),
  INDEX idx_inv_status (status),
  INDEX idx_inv_due (due_date),
  CONSTRAINT fk_invoice_company  FOREIGN KEY (company_id)   REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_customer FOREIGN KEY (customer_id)  REFERENCES customers(id),
  CONSTRAINT fk_inv_wo       FOREIGN KEY (work_order_id)REFERENCES work_orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_inv_creator  FOREIGN KEY (created_by)   REFERENCES users(id) ON DELETE SET NULL
);

-- =====================================================
-- INVOICE LINE ITEMS
-- =====================================================
CREATE TABLE invoice_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  inventory_id INT UNSIGNED,
  item_type ENUM('part','labor','service','other') DEFAULT 'part',
  description VARCHAR(255) NOT NULL,
  quantity DECIMAL(10,3) DEFAULT 1.000,
  unit_price DECIMAL(10,2) NOT NULL,
  total DECIMAL(10,2) NOT NULL,
  sort_order TINYINT UNSIGNED DEFAULT 0,
  INDEX idx_items_invoice (invoice_id),
  CONSTRAINT fk_items_invoice   FOREIGN KEY (invoice_id)   REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_inventory FOREIGN KEY (inventory_id) REFERENCES inventory(id) ON DELETE SET NULL
);

-- =====================================================
-- PAYMENTS
-- =====================================================
CREATE TABLE payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  company_id INT UNSIGNED NOT NULL,
  payment_method ENUM('cash','credit_card','debit_card','bank_transfer','check','mobile','other') NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  reference_number VARCHAR(100),
  notes VARCHAR(255),
  payment_date DATE NOT NULL,
  created_by INT UNSIGNED,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pay_invoice (invoice_id),
  INDEX idx_pay_company (company_id),
  INDEX idx_pay_date (payment_date),
  CONSTRAINT fk_pay_invoice  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_pay_company  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT fk_pay_creator  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- =====================================================
-- SETTINGS
-- =====================================================
CREATE TABLE settings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id INT UNSIGNED NOT NULL,
  setting_key VARCHAR(100) NOT NULL,
  setting_value TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_settings (company_id, setting_key),
  CONSTRAINT fk_settings_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

-- =====================================================
-- SEED: Demo company + admin user (password: Admin123!)
-- =====================================================
INSERT INTO companies (name, address, city, state, zip, phone, email, tax_rate) VALUES
('RepairPro Services', '123 Main Street', 'Springfield', 'IL', '62701', '(555) 234-5678', 'info@repairpro.com', 0.0800);

INSERT INTO users (company_id, role_id, first_name, last_name, email, password_hash) VALUES
(1, 1, 'Admin', 'User', 'admin@repairpro.com',
 '$2b$12$rJ8L7tL5qF3RpZ0vK8mXuO8sGhXIl3mRMpR1OX6hh2l.K3mBxZqiS');
-- ^ bcrypt of 'Admin123!'

INSERT INTO technicians (company_id, first_name, last_name, email, phone, specializations) VALUES
(1, 'Carlos', 'Rivera',   'carlos@repairpro.com', '(555) 111-2222', '["Refrigerator","Washing Machine","Dryer"]'),
(1, 'Maria',  'Santos',   'maria@repairpro.com',  '(555) 333-4444', '["Air Conditioner","Microwave"]'),
(1, 'James',  'Thompson', 'james@repairpro.com',  '(555) 555-6666', '["Television","Small Appliance","Stove / Range"]');

INSERT INTO customers (company_id, first_name, last_name, email, phone, address, city, state, zip) VALUES
(1, 'Sarah',   'Johnson',  'sarah@email.com',   '(555) 701-1234', '45 Elm Ave',       'Springfield', 'IL', '62701'),
(1, 'Robert',  'Martinez', 'rob@email.com',     '(555) 702-5678', '812 Oak Street',   'Springfield', 'IL', '62702'),
(1, 'Linda',   'Chen',     'linda@email.com',   '(555) 703-9012', '230 Maple Drive',  'Shelbyville', 'IL', '62565'),
(1, 'David',   'Williams', 'david@email.com',   '(555) 704-3456', '7 Birch Court',    'Springfield', 'IL', '62703'),
(1, 'Patricia','Brown',    'patricia@email.com','(555) 705-7890', '99 Pine Boulevard','Capital City','IL', '62701');

INSERT INTO appliances (customer_id, category_id, brand, model, serial_number, purchase_date) VALUES
(1, 1, 'Samsung',  'RF23M8070SG', 'SAM-RF23-001', '2021-03-15'),
(2, 2, 'LG',       'WM3900HBA',   'LG-WM39-002',  '2020-07-22'),
(3, 4, 'Carrier',  '24ACC636A003','CAR-AC36-003',  '2019-05-10'),
(4, 7, 'Sony',     'XR-65X90K',   'SNY-65X9-004',  '2022-11-30'),
(5, 5, 'Whirlpool','WMH53521HZ',  'WPL-WMH5-005',  '2020-01-08');

INSERT INTO inventory (company_id, sku, name, category, brand, unit_cost, sell_price, quantity_on_hand, reorder_level, supplier) VALUES
(1,'REF-COMP-001','Refrigerator Compressor (Universal)','Refrigerator','Generic',  85.00, 145.00, 8,  3, 'Parts Direct Inc.'),
(1,'REF-THST-002','Thermostat Control Board',           'Refrigerator','Samsung',  55.00,  95.00, 12, 5, 'Samsung Parts'),
(1,'WM-DRUM-003', 'Washing Machine Drum Bearing Kit',   'Washing Machine','LG',   28.00,  52.00, 6,  3, 'LG Parts USA'),
(1,'WM-PUMP-004', 'Drain Pump Assembly',                'Washing Machine','Generic',18.00, 38.00, 10, 4, 'Parts Direct Inc.'),
(1,'AC-FILT-005', 'AC Filter (16x20x1)',                'Air Conditioner','Generic', 5.00, 14.00, 25, 10,'HVAC Supply Co.'),
(1,'AC-CAPAC-006','AC Capacitor (45/5 MFD)',            'Air Conditioner','Generic',12.00,  28.00, 15, 5,'HVAC Supply Co.'),
(1,'TV-BOARD-007','LED TV Main Board (Universal 43")',  'Television','Generic',     42.00,  80.00, 4,  2,'TV Parts World'),
(1,'LAB-HOUR-008','Labor (per hour)',                   'Labor','',                  0.00,  85.00, 999,0,''),
(1,'SVC-DIAG-009','Diagnostic Fee',                     'Service','',                0.00,  65.00, 999,0,'');

INSERT INTO work_orders (order_number, company_id, customer_id, appliance_id, technician_id, status_id, problem_description, diagnosis, labor_cost, parts_cost, total_cost, intake_date, priority, created_by) VALUES
('WO-2024-0001', 1, 1, 1, 1, 5, 'Refrigerator not cooling properly. Ice maker also stopped working.',
 'Compressor worn. Fan motor also needs replacement.', 170.00, 145.00, 315.00, '2024-06-01', 'high', 1),
('WO-2024-0002', 1, 2, 2, 1, 3, 'Washing machine making loud banging noise during spin cycle.',
 'Drum bearing worn out. Will need bearing kit and drum seal.', 85.00, 52.00, 137.00, '2024-06-05', 'normal', 1),
('WO-2024-0003', 1, 3, 3, 2, 4, 'AC unit blowing warm air. Runs but no cooling.',
 'Capacitor failed. Refrigerant may also be low.', 85.00, 28.00, 113.00, '2024-06-08', 'urgent', 1),
('WO-2024-0004', 1, 4, 4, 3, 2, 'TV shows distorted picture. Random lines appearing.',
 'Main board issue. Part ordered.', 85.00, 80.00, 165.00, '2024-06-10', 'normal', 1);

INSERT INTO invoices (invoice_number, company_id, customer_id, work_order_id, status, issue_date, due_date, subtotal, tax_amount, total, amount_paid, amount_due, created_by) VALUES
('INV-2024-0001', 1, 1, 1, 'paid',    '2024-06-03','2024-06-17', 315.00, 25.20, 340.20, 340.20, 0.00,   1),
('INV-2024-0002', 1, 2, 2, 'sent',    '2024-06-06','2024-06-20', 137.00, 10.96, 147.96, 0.00,   147.96, 1),
('INV-2024-0003', 1, 3, 3, 'partial', '2024-06-09','2024-06-23', 113.00,  9.04, 122.04, 65.00,  57.04,  1),
('INV-2024-0004', 1, 4, 4, 'draft',   '2024-06-11','2024-06-25', 165.00, 13.20, 178.20, 0.00,   178.20, 1);

INSERT INTO payments (invoice_id, company_id, payment_method, amount, reference_number, payment_date, created_by) VALUES
(1, 1, 'credit_card', 340.20, 'TXN-8472936', '2024-06-03', 1),
(3, 1, 'cash',         65.00, NULL,           '2024-06-09', 1);
