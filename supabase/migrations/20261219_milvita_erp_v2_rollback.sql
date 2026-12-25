-- ROLLBACK SCRIPT for 20261219_milvita_erp_v2.sql
-- WARNING: Only run if rolling back an empty/staging installation of milvita_erp schema.
-- Always export a full pg_dump backup before running DROP statements.

DROP POLICY IF EXISTS "user_own_preferences" ON milvita_erp.user_preferences;
DROP POLICY IF EXISTS "authenticated_read_rations" ON milvita_erp.rations;
DROP POLICY IF EXISTS "authenticated_read_products" ON milvita_erp.products;

DROP TABLE IF EXISTS milvita_erp.user_preferences;
DROP TABLE IF EXISTS milvita_erp.audit_logs;
DROP TABLE IF EXISTS milvita_erp.quality_checks;
DROP TABLE IF EXISTS milvita_erp.expenses;
DROP TABLE IF EXISTS milvita_erp.tasks;
DROP TABLE IF EXISTS milvita_erp.documents;
DROP TABLE IF EXISTS milvita_erp.production_batches;
DROP TABLE IF EXISTS milvita_erp.production_orders;
DROP TABLE IF EXISTS milvita_erp.inventory_batches;
DROP TABLE IF EXISTS milvita_erp.inventory;
DROP TABLE IF EXISTS milvita_erp.purchase_items;
DROP TABLE IF EXISTS milvita_erp.purchases;
DROP TABLE IF EXISTS milvita_erp.ration_versions;
DROP TABLE IF EXISTS milvita_erp.ration_items;
DROP TABLE IF EXISTS milvita_erp.ration_requirements;
DROP TABLE IF EXISTS milvita_erp.rations;
DROP TABLE IF EXISTS milvita_erp.price_history;
DROP TABLE IF EXISTS milvita_erp.supplier_offers;
DROP TABLE IF EXISTS milvita_erp.product_nutrition;
DROP TABLE IF EXISTS milvita_erp.products;
DROP TABLE IF EXISTS milvita_erp.suppliers;
DROP TABLE IF EXISTS milvita_erp.manufacturers;
DROP TABLE IF EXISTS milvita_erp.product_categories;

DROP SCHEMA IF EXISTS milvita_erp;
