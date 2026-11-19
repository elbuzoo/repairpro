-- Links stock movements to the invoice that caused them, so voiding an
-- invoice can return exactly the stock it took (see routes/invoices.js).
-- `npm run db:init` never alters existing tables: apply this by hand to any
-- database created before 2026-11-18.
ALTER TABLE inventory_movements
  ADD COLUMN invoice_id INT UNSIGNED NULL DEFAULT NULL AFTER work_order_id,
  ADD KEY inventory_movements_invoice_id_fkey (invoice_id),
  ADD CONSTRAINT inventory_movements_invoice_id_fkey
    FOREIGN KEY (invoice_id) REFERENCES invoices (id)
    ON DELETE SET NULL ON UPDATE CASCADE;
