-- Lets an invoice line bill a product without taking it out of stock again,
-- for a part that already left by a manual "out" adjustment (the technician
-- took it for the repair). 1 = the line takes stock when the invoice leaves
-- draft (services/invoiceStock.js), as every line did before; 0 = bill only.
-- Lines without inventory_id ignore it. See CLAUDE.md, "One part can leave
-- stock twice".
-- `npm run db:init` never alters existing tables: apply this by hand to any
-- database created before 2026-12-08.
ALTER TABLE invoice_items
  ADD COLUMN takes_stock TINYINT(1) NOT NULL DEFAULT 1 AFTER inventory_id;
