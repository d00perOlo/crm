-- MILVITA COMMANDER — SYSTEM UPGRADE 2.0
-- Non-destructive PostgreSQL / Supabase Migration Schema
-- Target project: milvitacommander | Schema: public (or sku_all_new)
-- NOTE: Review and execute in staging before production. Do NOT run against populated tables without backup.

CREATE SCHEMA IF NOT EXISTS milvita_erp;

-- 1. product_categories
CREATE TABLE IF NOT EXISTS milvita_erp.product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  parent_id UUID REFERENCES milvita_erp.product_categories(id),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. manufacturers
CREATE TABLE IF NOT EXISTS milvita_erp.manufacturers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  country TEXT,
  website TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. suppliers
CREATE TABLE IF NOT EXISTS milvita_erp.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  category TEXT,
  country TEXT,
  cooperation_status TEXT NOT NULL DEFAULT 'ACTIVE',
  on_time_rate NUMERIC(5,2),
  contact_email TEXT,
  contact_phone TEXT,
  last_audit_date DATE,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. products (Master SKU Catalog — NULL for unknown data, never 0 placeholders)
CREATE TABLE IF NOT EXISTS milvita_erp.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  trade_name TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('FOOD','NON_FOOD','PACKAGING','RATION')),
  category_id UUID REFERENCES milvita_erp.product_categories(id),
  subcategory TEXT,
  ration_category TEXT,
  manufacturer_id UUID REFERENCES milvita_erp.manufacturers(id),
  supplier_id UUID REFERENCES milvita_erp.suppliers(id),
  country_of_origin TEXT,
  ean TEXT,
  pack_weight_g NUMERIC(10,2),
  portion_weight_g NUMERIC(10,2),
  unit TEXT NOT NULL DEFAULT 'szt.',
  portions_count NUMERIC(10,2),
  allergens TEXT,
  ingredients TEXT,
  shelf_life_months INTEGER,
  storage_conditions TEXT,
  retail_price_pln NUMERIC(12,4),
  wholesale_price_pln NUMERIC(12,4),
  unit_price_pln NUMERIC(12,4),
  ration_component_price_pln NUMERIC(12,4),
  vat_percent NUMERIC(5,2),
  moq INTEGER,
  manufacturer_url TEXT,
  product_url TEXT,
  image_url TEXT,
  data_source TEXT,
  verified_at TIMESTAMPTZ,
  verification_status TEXT NOT NULL DEFAULT 'INCOMPLETE',
  notes TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  is_sample_purchased BOOLEAN NOT NULL DEFAULT false,
  meal_slot TEXT NOT NULL DEFAULT 'NONE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. product_nutrition
CREATE TABLE IF NOT EXISTS milvita_erp.product_nutrition (
  product_id UUID PRIMARY KEY REFERENCES milvita_erp.products(id) ON DELETE CASCADE,
  kcal_per_100g NUMERIC(10,2),
  kcal_per_portion NUMERIC(10,2),
  protein_g NUMERIC(10,2),
  fat_g NUMERIC(10,2),
  carbs_g NUMERIC(10,2),
  sugars_g NUMERIC(10,2),
  fiber_g NUMERIC(10,2),
  salt_g NUMERIC(10,2),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. supplier_offers
CREATE TABLE IF NOT EXISTS milvita_erp.supplier_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES milvita_erp.suppliers(id),
  product_id UUID REFERENCES milvita_erp.products(id),
  component_sku TEXT NOT NULL,
  unit_price_pln NUMERIC(12,4) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'PLN',
  moq INTEGER,
  lead_time_days INTEGER,
  valid_until DATE,
  source_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. price_history (Immutable historical trail)
CREATE TABLE IF NOT EXISTS milvita_erp.price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES milvita_erp.products(id),
  supplier_id UUID REFERENCES milvita_erp.suppliers(id),
  price_type TEXT NOT NULL,
  price_pln NUMERIC(12,4) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by TEXT
);

-- 8. rations
CREATE TABLE IF NOT EXISTS milvita_erp.rations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  profile TEXT NOT NULL DEFAULT 'CUSTOM',
  current_version TEXT NOT NULL DEFAULT 'v1.0',
  status TEXT NOT NULL DEFAULT 'DRAFT',
  packaging_cost_pln NUMERIC(12,4),
  assembly_cost_pln NUMERIC(12,4),
  sale_price_net_pln NUMERIC(12,4),
  vat_percent NUMERIC(5,2) NOT NULL DEFAULT 8,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. ration_requirements
CREATE TABLE IF NOT EXISTS milvita_erp.ration_requirements (
  ration_id UUID PRIMARY KEY REFERENCES milvita_erp.rations(id) ON DELETE CASCADE,
  min_positions INTEGER NOT NULL DEFAULT 26,
  min_kcal NUMERIC(10,2),
  max_weight_g NUMERIC(10,2),
  min_shelf_life_months INTEGER NOT NULL DEFAULT 18,
  min_main_dishes INTEGER NOT NULL DEFAULT 1,
  require_frh BOOLEAN NOT NULL DEFAULT true,
  require_breakfast_and_lunch BOOLEAN NOT NULL DEFAULT false,
  require_utility_accessory BOOLEAN NOT NULL DEFAULT false,
  required_categories JSONB NOT NULL DEFAULT '[]'::jsonb
);

-- 10. ration_items (Live link by product_id)
CREATE TABLE IF NOT EXISTS milvita_erp.ration_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ration_id UUID NOT NULL REFERENCES milvita_erp.rations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES milvita_erp.products(id),
  category TEXT NOT NULL,
  quantity NUMERIC(10,2) NOT NULL CHECK (quantity > 0),
  note TEXT
);

-- 11. ration_versions (Immutable price & composition snapshots)
CREATE TABLE IF NOT EXISTS milvita_erp.ration_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ration_id UUID NOT NULL REFERENCES milvita_erp.rations(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  note TEXT,
  snapshot_json JSONB NOT NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(ration_id, version)
);

-- 12. purchases
CREATE TABLE IF NOT EXISTS milvita_erp.purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no TEXT UNIQUE NOT NULL,
  supplier_id UUID REFERENCES milvita_erp.suppliers(id),
  status TEXT NOT NULL DEFAULT 'DRAFT',
  total_net_pln NUMERIC(14,2),
  total_gross_pln NUMERIC(14,2),
  ordered_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. purchase_items
CREATE TABLE IF NOT EXISTS milvita_erp.purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES milvita_erp.purchases(id) ON DELETE CASCADE,
  product_id UUID REFERENCES milvita_erp.products(id),
  quantity NUMERIC(12,2) NOT NULL,
  unit_price_net_pln NUMERIC(12,4) NOT NULL,
  vat_percent NUMERIC(5,2) NOT NULL DEFAULT 8
);

-- 14. inventory
CREATE TABLE IF NOT EXISTS milvita_erp.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID UNIQUE NOT NULL REFERENCES milvita_erp.products(id),
  quantity_on_hand NUMERIC(12,2) NOT NULL DEFAULT 0,
  quantity_reserved NUMERIC(12,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. inventory_batches
CREATE TABLE IF NOT EXISTS milvita_erp.inventory_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES milvita_erp.products(id),
  batch_code TEXT NOT NULL,
  quantity NUMERIC(12,2) NOT NULL,
  expiry_date DATE,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 16. production_orders
CREATE TABLE IF NOT EXISTS milvita_erp.production_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no TEXT UNIQUE NOT NULL,
  ration_id UUID REFERENCES milvita_erp.rations(id),
  ration_version TEXT NOT NULL,
  planned_qty INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PLANNED',
  unit_cost_snapshot_pln NUMERIC(12,4),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 17. production_batches
CREATE TABLE IF NOT EXISTS milvita_erp.production_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  production_order_id UUID REFERENCES milvita_erp.production_orders(id),
  batch_code TEXT UNIQUE NOT NULL,
  produced_qty INTEGER NOT NULL,
  best_before_date DATE,
  qa_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 18. documents
CREATE TABLE IF NOT EXISTS milvita_erp.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  doc_type TEXT NOT NULL,
  product_id UUID REFERENCES milvita_erp.products(id),
  storage_path TEXT,
  valid_until DATE,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 19. tasks
CREATE TABLE IF NOT EXISTS milvita_erp.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  module TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'MEDIUM',
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'OPEN',
  assigned_to TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 20. expenses
CREATE TABLE IF NOT EXISTS milvita_erp.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  amount_net_pln NUMERIC(14,2) NOT NULL,
  vat_percent NUMERIC(5,2) NOT NULL DEFAULT 23,
  expense_date DATE NOT NULL,
  is_fixed_cost BOOLEAN NOT NULL DEFAULT false,
  notes TEXT
);

-- 21. quality_checks
CREATE TABLE IF NOT EXISTS milvita_erp.quality_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL,
  target_id UUID NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('GREEN','YELLOW','RED','GRAY')),
  completeness_percent INTEGER NOT NULL,
  issues_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 22. audit_logs
CREATE TABLE IF NOT EXISTS milvita_erp.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 23. user_preferences
CREATE TABLE IF NOT EXISTS milvita_erp.user_preferences (
  user_id UUID PRIMARY KEY,
  sidebar_width INTEGER NOT NULL DEFAULT 250,
  expanded_nodes JSONB NOT NULL DEFAULT '{}'::jsonb,
  favorites JSONB NOT NULL DEFAULT '[]'::jsonb,
  saved_views JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Row Level Security (enable on all tables; tighten role policies upon Supabase Auth setup)
ALTER TABLE milvita_erp.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE milvita_erp.product_nutrition ENABLE ROW LEVEL SECURITY;
ALTER TABLE milvita_erp.rations ENABLE ROW LEVEL SECURITY;
ALTER TABLE milvita_erp.ration_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE milvita_erp.ration_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE milvita_erp.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE milvita_erp.user_preferences ENABLE ROW LEVEL SECURITY;

-- Example authenticated-read policy (replace with role-based JWT claims in production)
CREATE POLICY "authenticated_read_products" ON milvita_erp.products
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read_rations" ON milvita_erp.rations
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "user_own_preferences" ON milvita_erp.user_preferences
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
