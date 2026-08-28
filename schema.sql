-- ================================================================
-- RepairPro — Schema MySQL Completo
-- Ejecutar: mysql -u root -p < schema.sql
-- ================================================================

CREATE DATABASE IF NOT EXISTS repairpro
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE repairpro;

-- ── ROLES ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS roles (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(60)  NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  permissions  JSON         NOT NULL DEFAULT ('{}'),
  created_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO roles (name, display_name, permissions) VALUES
('admin',        'Administrador',  '{"all": true}'),
('manager',      'Gerente',        '{"customers":"rw","work_orders":"rw","invoices":"rw","payments":"rw","reports":"r","inventory":"rw","technicians":"r","settings":"r"}'),
('technician',   'Técnico',        '{"customers":"r","work_orders":"rw","inventory":"r"}'),
('receptionist', 'Recepcionista',  '{"customers":"rw","work_orders":"rw","invoices":"r","payments":"r"}'),
('accounting',   'Contabilidad',   '{"invoices":"rw","payments":"rw","reports":"rw"}')
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name);

-- ── COMPANIES ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS companies (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(150) NOT NULL,
  address    VARCHAR(255),
  city       VARCHAR(100),
  state      VARCHAR(50),
  zip        VARCHAR(20),
  phone      VARCHAR(30),
  email      VARCHAR(150),
  website    VARCHAR(200),
  logo_url   VARCHAR(500),
  tax_id     VARCHAR(50),
  tax_rate   DECIMAL(5,4) DEFAULT 0.0800,
  currency   CHAR(3)      DEFAULT 'USD',
  timezone   VARCHAR(50)  DEFAULT 'America/New_York',
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO companies (id, name, address, city, state, zip, phone, email, tax_rate)
VALUES (1, 'RepairPro Services', '123 Main Street', 'Springfield', 'IL', '62701',
        '(555) 234-5678', 'info@repairpro.com', 0.0800)
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- ── USERS ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id          INT UNSIGNED NOT NULL,
  role_id             INT UNSIGNED NOT NULL,
  first_name          VARCHAR(80)  NOT NULL,
  last_name           VARCHAR(80)  NOT NULL,
  email               VARCHAR(150) NOT NULL,
  -- Contraseña hasheada con bcrypt (salt=12)
  -- Valor por defecto corresponde a: Admin123!
  password_hash       VARCHAR(255) NOT NULL,
  phone               VARCHAR(30),
  avatar_url          VARCHAR(500),
  is_active           TINYINT(1)   NOT NULL DEFAULT 1,
  last_login_at       TIMESTAMP    NULL,
  refresh_token_hash  VARCHAR(255),
  created_at          TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_company (company_id),
  INDEX idx_users_role    (role_id),
  CONSTRAINT fk_users_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT fk_users_role    FOREIGN KEY (role_id)    REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Contraseña: Admin123!  (bcrypt, cost=12)
-- Si necesitas regenerar: node -e "const b=require('bcrypt');b.hash('Admin123!',12).then(h=>console.log(h))"
INSERT INTO users (id, company_id, role_id, first_name, last_name, email, password_hash)
VALUES (1, 1, 1, 'Admin', 'RepairPro', 'admin@repairpro.com',
        '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewbqilDhZIl0VYYW')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- ── SETTINGS ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS settings (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id    INT UNSIGNED NOT NULL,
  setting_key   VARCHAR(100) NOT NULL,
  setting_value TEXT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_settings (company_id, setting_key),
  CONSTRAINT fk_settings_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO settings (company_id, setting_key, setting_value)
VALUES
  (1, 'invoice_terms', '14'),
  (1, 'invoice_notes', '¡Gracias por confiar en RepairPro!')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

-- ── CUSTOMERS ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS customers (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id INT UNSIGNED NOT NULL,
  first_name VARCHAR(80)  NOT NULL,
  last_name  VARCHAR(80)  NOT NULL,
  email      VARCHAR(150),
  phone      VARCHAR(30),
  address    VARCHAR(255),
  city       VARCHAR(100),
  state      VARCHAR(50),
  zip        VARCHAR(20),
  notes      TEXT,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_customers_company (company_id),
  INDEX idx_customers_name    (last_name, first_name),
  INDEX idx_customers_email   (email),
  CONSTRAINT fk_customers_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO customers (company_id, first_name, last_name, email, phone, address, city, state, zip)
VALUES
  (1, 'Sarah',    'Johnson',  'sarah@email.com',    '(555) 701-1234', '45 Elm Ave',        'Springfield', 'IL', '62701'),
  (1, 'Robert',   'Martinez', 'rob@email.com',      '(555) 702-5678', '812 Oak Street',    'Springfield', 'IL', '62702'),
  (1, 'Linda',    'Chen',     'linda@email.com',    '(555) 703-9012', '230 Maple Drive',   'Shelbyville', 'IL', '62565'),
  (1, 'David',    'Williams', 'david@email.com',    '(555) 704-3456', '7 Birch Court',     'Springfield', 'IL', '62703'),
  (1, 'Patricia', 'Brown',    'patricia@email.com', '(555) 705-7890', '99 Pine Boulevard', 'Capital City','IL', '62701')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- ── TECHNICIANS ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS technicians (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id         INT UNSIGNED,
  company_id      INT UNSIGNED NOT NULL,
  first_name      VARCHAR(80)  NOT NULL,
  last_name       VARCHAR(80)  NOT NULL,
  email           VARCHAR(150),
  phone           VARCHAR(30),
  specializations JSON         DEFAULT ('[]'),
  commission_rate DECIMAL(5,4) DEFAULT 0.0000,
  is_active       TINYINT(1)   NOT NULL DEFAULT 1,
  notes           TEXT,
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tech_company (company_id),
  CONSTRAINT fk_tech_user    FOREIGN KEY (user_id)    REFERENCES users(id)     ON DELETE SET NULL,
  CONSTRAINT fk_tech_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO technicians (company_id, first_name, last_name, email, phone, specializations)
VALUES
  (1, 'Carlos', 'Rivera',   'carlos@repairpro.com', '(555) 111-2222', '["Refrigerador","Lavadora","Secadora"]'),
  (1, 'María',  'Santos',   'maria@repairpro.com',  '(555) 333-4444', '["Aire Acondicionado","Microondas"]'),
  (1, 'James',  'Thompson', 'james@repairpro.com',  '(555) 555-6666', '["Televisión","Estufa","Electrodomésticos pequeños"]')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- ── APPLIANCE CATEGORIES ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS appliance_categories (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  icon       VARCHAR(50),
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO appliance_categories (id, name) VALUES
  (1,  'Refrigerador'),
  (2,  'Lavadora'),
  (3,  'Secadora'),
  (4,  'Aire Acondicionado'),
  (5,  'Microondas'),
  (6,  'Estufa / Cocina'),
  (7,  'Televisión'),
  (8,  'Lavavajillas'),
  (9,  'Electrodoméstico Pequeño'),
  (10, 'Otro')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- ── APPLIANCES ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS appliances (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id      INT UNSIGNED NOT NULL,
  category_id      INT UNSIGNED NOT NULL,
  brand            VARCHAR(100) NOT NULL,
  model            VARCHAR(150),
  serial_number    VARCHAR(100),
  purchase_date    DATE,
  warranty_expires DATE,
  notes            TEXT,
  created_at       TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_appliances_customer (customer_id),
  INDEX idx_appliances_serial   (serial_number),
  CONSTRAINT fk_appliances_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  CONSTRAINT fk_appliances_category FOREIGN KEY (category_id) REFERENCES appliance_categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO appliances (customer_id, category_id, brand, model, serial_number, purchase_date)
VALUES
  (1, 1, 'Samsung',   'RF23M8070SG', 'SAM-RF23-001', '2021-03-15'),
  (2, 2, 'LG',        'WM3900HBA',   'LG-WM39-002',  '2020-07-22'),
  (3, 4, 'Carrier',   '24ACC636A003','CAR-AC36-003',  '2019-05-10'),
  (4, 7, 'Sony',      'XR-65X90K',   'SNY-65X9-004',  '2022-11-30'),
  (5, 5, 'Whirlpool', 'WMH53521HZ',  'WPL-WMH5-005',  '2020-01-08')
ON DUPLICATE KEY UPDATE brand = VALUES(brand);

-- ── REPAIR STATUSES ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repair_statuses (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(60)  NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  color        VARCHAR(20)  DEFAULT '#6B7280',
  sort_order   TINYINT UNSIGNED DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO repair_statuses (id, name, display_name, color, sort_order) VALUES
  (1, 'received',      'Recibido',           '#3B82F6', 1),
  (2, 'diagnosed',     'Diagnosticado',      '#8B5CF6', 2),
  (3, 'waiting_parts', 'Esperando Partes',   '#F59E0B', 3),
  (4, 'in_repair',     'En Reparación',      '#06B6D4', 4),
  (5, 'ready',         'Listo para Entregar','#10B981', 5),
  (6, 'delivered',     'Entregado',          '#6B7280', 6),
  (7, 'cancelled',     'Cancelado',          '#EF4444', 7)
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), color = VALUES(color);

-- ── WORK ORDERS ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS work_orders (
  id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number         VARCHAR(20)  NOT NULL,
  company_id           INT UNSIGNED NOT NULL,
  customer_id          INT UNSIGNED NOT NULL,
  appliance_id         INT UNSIGNED,
  technician_id        INT UNSIGNED,
  status_id            INT UNSIGNED NOT NULL DEFAULT 1,
  problem_description  TEXT         NOT NULL,
  diagnosis            TEXT,
  estimated_cost       DECIMAL(10,2) DEFAULT 0.00,
  labor_cost           DECIMAL(10,2) DEFAULT 0.00,
  parts_cost           DECIMAL(10,2) DEFAULT 0.00,
  total_cost           DECIMAL(10,2) DEFAULT 0.00,
  intake_date          DATE          NOT NULL,
  estimated_completion DATE,
  completed_date       DATE,
  priority             ENUM('low','normal','high','urgent') DEFAULT 'normal',
  internal_notes       TEXT,
  customer_notes       TEXT,
  created_by           INT UNSIGNED,
  created_at           TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at           TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_order_number (order_number),
  INDEX idx_wo_company    (company_id),
  INDEX idx_wo_customer   (customer_id),
  INDEX idx_wo_technician (technician_id),
  INDEX idx_wo_status     (status_id),
  INDEX idx_wo_intake     (intake_date),
  CONSTRAINT fk_wo_company    FOREIGN KEY (company_id)    REFERENCES companies(id)        ON DELETE CASCADE,
  CONSTRAINT fk_wo_customer   FOREIGN KEY (customer_id)   REFERENCES customers(id),
  CONSTRAINT fk_wo_appliance  FOREIGN KEY (appliance_id)  REFERENCES appliances(id)       ON DELETE SET NULL,
  CONSTRAINT fk_wo_technician FOREIGN KEY (technician_id) REFERENCES technicians(id)      ON DELETE SET NULL,
  CONSTRAINT fk_wo_status     FOREIGN KEY (status_id)     REFERENCES repair_statuses(id),
  CONSTRAINT fk_wo_creator    FOREIGN KEY (created_by)    REFERENCES users(id)            ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO work_orders
  (order_number, company_id, customer_id, appliance_id, technician_id,
   status_id, problem_description, diagnosis, labor_cost, parts_cost, total_cost,
   intake_date, priority, created_by)
VALUES
  ('WO-2024-0001', 1, 1, 1, 1, 5,
   'Refrigerador no enfría. El congelador funciona pero el refrigerador está caliente.',
   'Compresor desgastado y ventilador del evaporador dañado.',
   170.00, 145.00, 315.00, '2024-06-01', 'high', 1),
  ('WO-2024-0002', 1, 2, 2, 1, 3,
   'Lavadora hace ruido fuerte durante el centrifugado.',
   'Rodamiento del tambor desgastado. Se requiere kit de rodamientos.',
   85.00, 52.00, 137.00, '2024-06-05', 'normal', 1),
  ('WO-2024-0003', 1, 3, 3, 2, 4,
   'Aire acondicionado sopla aire caliente. Enciende pero no enfría.',
   'Capacitor averiado. Refrigerante posiblemente bajo.',
   85.00, 28.00, 113.00, '2024-06-08', 'urgent', 1),
  ('WO-2024-0004', 1, 4, 4, 3, 2,
   'Televisor muestra imagen distorsionada con líneas aleatorias.',
   'Problema con la placa principal. Parte pedida.',
   85.00, 80.00, 165.00, '2024-06-10', 'normal', 1)
ON DUPLICATE KEY UPDATE problem_description = VALUES(problem_description);

-- ── REPAIR NOTES ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS repair_notes (
  id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  work_order_id        INT UNSIGNED NOT NULL,
  user_id              INT UNSIGNED,
  note                 TEXT         NOT NULL,
  is_customer_visible  TINYINT(1)   DEFAULT 0,
  created_at           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notes_wo (work_order_id),
  CONSTRAINT fk_notes_wo   FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_notes_user FOREIGN KEY (user_id)       REFERENCES users(id)       ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO repair_notes (work_order_id, user_id, note, is_customer_visible) VALUES
  (1, 1, 'Orden creada. Cliente indica que el problema inició hace 2 semanas.', 0),
  (1, 1, 'Diagnóstico completado. Compresor y ventilador reemplazados.', 1),
  (2, 1, 'Orden creada. Ruido audible durante la prueba inicial.', 0),
  (3, 1, 'Orden urgente. Cliente sin AC en temporada de calor.', 0),
  (4, 1, 'Placa principal pedida al proveedor. ETA 3-5 días.', 0);

-- ── INVENTORY ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory (
  id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id            INT UNSIGNED NOT NULL,
  sku                   VARCHAR(80),
  name                  VARCHAR(200) NOT NULL,
  description           TEXT,
  category              VARCHAR(100),
  brand                 VARCHAR(100),
  unit_cost             DECIMAL(10,2) DEFAULT 0.00,
  sell_price            DECIMAL(10,2) DEFAULT 0.00,
  quantity_on_hand      INT           DEFAULT 0,
  reorder_level         INT           DEFAULT 5,
  supplier              VARCHAR(150),
  supplier_part_number  VARCHAR(100),
  location              VARCHAR(100),
  is_active             TINYINT(1)    DEFAULT 1,
  created_at            TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_inv_company (company_id),
  INDEX idx_inv_sku     (sku),
  CONSTRAINT fk_inv_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO inventory
  (company_id, sku, name, category, brand, unit_cost, sell_price, quantity_on_hand, reorder_level, supplier)
VALUES
  (1,'REF-COMP-001','Compresor Universal Refrigerador', 'Refrigerador','Genérico', 85.00,145.00,  8, 3,'Parts Direct Inc.'),
  (1,'REF-THST-002','Tarjeta de Control Termostato',   'Refrigerador','Samsung',  55.00, 95.00, 12, 5,'Samsung Parts'),
  (1,'WM-DRUM-003', 'Kit Rodamiento Tambor Lavadora',  'Lavadora',    'LG',       28.00, 52.00,  6, 3,'LG Parts USA'),
  (1,'WM-PUMP-004', 'Bomba de Drenaje',                'Lavadora',    'Genérico', 18.00, 38.00, 10, 4,'Parts Direct Inc.'),
  (1,'AC-FILT-005', 'Filtro AC (16x20x1)',             'Aire AC',     'Genérico',  5.00, 14.00, 25,10,'HVAC Supply Co.'),
  (1,'AC-CAPAC-006','Capacitor AC (45/5 MFD)',         'Aire AC',     'Genérico', 12.00, 28.00, 15, 5,'HVAC Supply Co.'),
  (1,'TV-BOARD-007','Placa Principal LED TV 43"',      'Televisión',  'Genérico', 42.00, 80.00,  4, 2,'TV Parts World'),
  (1,'LAB-HOUR-008','Mano de Obra (por hora)',         'Labor',       '',          0.00, 85.00,999, 0,''),
  (1,'SVC-DIAG-009','Diagnóstico',                    'Servicio',    '',           0.00, 65.00,999, 0,'')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- ── INVENTORY MOVEMENTS ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory_movements (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inventory_id    INT UNSIGNED NOT NULL,
  work_order_id   INT UNSIGNED,
  user_id         INT UNSIGNED,
  movement_type   ENUM('in','out','adjustment') NOT NULL,
  quantity        INT          NOT NULL,
  unit_cost       DECIMAL(10,2),
  notes           VARCHAR(255),
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_inv_mov_item (inventory_id),
  INDEX idx_inv_mov_wo   (work_order_id),
  CONSTRAINT fk_inv_mov_item FOREIGN KEY (inventory_id)  REFERENCES inventory(id),
  CONSTRAINT fk_inv_mov_wo   FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_inv_mov_user FOREIGN KEY (user_id)       REFERENCES users(id)       ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── INVOICES ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS invoices (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_number   VARCHAR(20)  NOT NULL,
  company_id       INT UNSIGNED NOT NULL,
  customer_id      INT UNSIGNED NOT NULL,
  work_order_id    INT UNSIGNED,
  status           ENUM('draft','sent','paid','partial','overdue','cancelled','void') DEFAULT 'draft',
  issue_date       DATE         NOT NULL,
  due_date         DATE         NOT NULL,
  subtotal         DECIMAL(10,2) DEFAULT 0.00,
  tax_rate         DECIMAL(5,4)  DEFAULT 0.0800,
  tax_amount       DECIMAL(10,2) DEFAULT 0.00,
  discount_type    ENUM('percent','fixed') DEFAULT 'fixed',
  discount_value   DECIMAL(10,2) DEFAULT 0.00,
  discount_amount  DECIMAL(10,2) DEFAULT 0.00,
  total            DECIMAL(10,2) DEFAULT 0.00,
  amount_paid      DECIMAL(10,2) DEFAULT 0.00,
  amount_due       DECIMAL(10,2) DEFAULT 0.00,
  notes            TEXT,
  terms            TEXT,
  created_by       INT UNSIGNED,
  sent_at          TIMESTAMP NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_invoice_number (invoice_number),
  INDEX idx_inv_company  (company_id),
  INDEX idx_inv_customer (customer_id),
  INDEX idx_inv_wo       (work_order_id),
  INDEX idx_inv_status   (status),
  INDEX idx_inv_due      (due_date),
  CONSTRAINT fk_inv_company  FOREIGN KEY (company_id)    REFERENCES companies(id)    ON DELETE CASCADE,
  CONSTRAINT fk_inv_customer FOREIGN KEY (customer_id)   REFERENCES customers(id),
  CONSTRAINT fk_inv_wo       FOREIGN KEY (work_order_id) REFERENCES work_orders(id)  ON DELETE SET NULL,
  CONSTRAINT fk_inv_creator  FOREIGN KEY (created_by)    REFERENCES users(id)        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO invoices
  (invoice_number, company_id, customer_id, work_order_id, status,
   issue_date, due_date, subtotal, tax_amount, total, amount_paid, amount_due, created_by)
VALUES
  ('INV-2024-0001', 1, 1, 1, 'paid',    '2024-06-03','2024-06-17', 315.00, 25.20, 340.20, 340.20,   0.00, 1),
  ('INV-2024-0002', 1, 2, 2, 'sent',    '2024-06-06','2024-06-20', 137.00, 10.96, 147.96,   0.00, 147.96, 1),
  ('INV-2024-0003', 1, 3, 3, 'partial', '2024-06-09','2024-06-23', 113.00,  9.04, 122.04,  65.00,  57.04, 1),
  ('INV-2024-0004', 1, 4, 4, 'draft',   '2024-06-11','2024-06-25', 165.00, 13.20, 178.20,   0.00, 178.20, 1)
ON DUPLICATE KEY UPDATE status = VALUES(status);

-- ── INVOICE ITEMS ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS invoice_items (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id   INT UNSIGNED NOT NULL,
  inventory_id INT UNSIGNED,
  item_type    ENUM('part','labor','service','other') DEFAULT 'part',
  description  VARCHAR(255) NOT NULL,
  quantity     DECIMAL(10,3) DEFAULT 1.000,
  unit_price   DECIMAL(10,2) NOT NULL,
  total        DECIMAL(10,2) NOT NULL,
  sort_order   TINYINT UNSIGNED DEFAULT 0,
  INDEX idx_items_invoice (invoice_id),
  CONSTRAINT fk_items_invoice   FOREIGN KEY (invoice_id)   REFERENCES invoices(id)   ON DELETE CASCADE,
  CONSTRAINT fk_items_inventory FOREIGN KEY (inventory_id) REFERENCES inventory(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO invoice_items (invoice_id, item_type, description, quantity, unit_price, total, sort_order) VALUES
  (1, 'labor',   'Mano de obra — reemplazo compresor y ventilador', 2,   85.00, 170.00, 0),
  (1, 'part',    'Compresor Universal Refrigerador',                 1,  145.00, 145.00, 1),
  (2, 'service', 'Diagnóstico',                                      1,   65.00,  65.00, 0),
  (2, 'labor',   'Mano de obra — inspección rodamiento',             1,   85.00,  85.00, 1),
  (2, 'part',    'Kit Rodamiento Tambor Lavadora',                   1,   52.00,  52.00, 2),
  (3, 'service', 'Diagnóstico AC',                                   1,   65.00,  65.00, 0),
  (3, 'part',    'Capacitor AC (45/5 MFD)',                          1,   28.00,  28.00, 1),
  (3, 'labor',   'Mano de obra instalación capacitor',               1,   85.00,  85.00, 2),
  (4, 'service', 'Diagnóstico televisor',                            1,   65.00,  65.00, 0),
  (4, 'part',    'Placa Principal LED TV 43"',                       1,   80.00,  80.00, 1),
  (4, 'labor',   'Mano de obra — reemplazo placa',                   1,   85.00,  85.00, 2);

-- ── PAYMENTS ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id       INT UNSIGNED NOT NULL,
  company_id       INT UNSIGNED NOT NULL,
  payment_method   ENUM('cash','credit_card','debit_card','bank_transfer','check','mobile','other') NOT NULL,
  amount           DECIMAL(10,2) NOT NULL,
  reference_number VARCHAR(100),
  notes            VARCHAR(255),
  payment_date     DATE          NOT NULL,
  created_by       INT UNSIGNED,
  created_at       TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pay_invoice (invoice_id),
  INDEX idx_pay_company (company_id),
  INDEX idx_pay_date    (payment_date),
  CONSTRAINT fk_pay_invoice  FOREIGN KEY (invoice_id) REFERENCES invoices(id)   ON DELETE CASCADE,
  CONSTRAINT fk_pay_company  FOREIGN KEY (company_id) REFERENCES companies(id)  ON DELETE CASCADE,
  CONSTRAINT fk_pay_creator  FOREIGN KEY (created_by) REFERENCES users(id)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO payments (invoice_id, company_id, payment_method, amount, reference_number, payment_date, created_by)
VALUES
  (1, 1, 'credit_card', 340.20, 'TXN-8472936', '2024-06-03', 1),
  (3, 1, 'cash',         65.00, NULL,           '2024-06-09', 1);

-- ── APPOINTMENTS (opcional, para módulo de agenda) ───────────────────────────
CREATE TABLE IF NOT EXISTS appointments (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id        INT UNSIGNED NOT NULL,
  customer_id       INT UNSIGNED NOT NULL,
  technician_id     INT UNSIGNED,
  work_order_id     INT UNSIGNED,
  scheduled_at      DATETIME     NOT NULL,
  duration_minutes  SMALLINT UNSIGNED DEFAULT 60,
  appointment_type  ENUM('estimate','intake','repair','pickup','callback') DEFAULT 'repair',
  notes             TEXT,
  status            ENUM('scheduled','confirmed','in_progress','completed','cancelled','no_show') DEFAULT 'scheduled',
  created_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_appt_company (company_id),
  INDEX idx_appt_date    (scheduled_at),
  INDEX idx_appt_tech    (technician_id),
  CONSTRAINT fk_appt_company  FOREIGN KEY (company_id)    REFERENCES companies(id)    ON DELETE CASCADE,
  CONSTRAINT fk_appt_customer FOREIGN KEY (customer_id)   REFERENCES customers(id),
  CONSTRAINT fk_appt_tech     FOREIGN KEY (technician_id) REFERENCES technicians(id)  ON DELETE SET NULL,
  CONSTRAINT fk_appt_wo       FOREIGN KEY (work_order_id) REFERENCES work_orders(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── FIN DEL SCHEMA ───────────────────────────────────────────────────────────
-- Para verificar que todo quedó bien:
-- SHOW TABLES;
-- SELECT id, first_name, email FROM users;
