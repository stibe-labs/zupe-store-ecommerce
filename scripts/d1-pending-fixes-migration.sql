-- =============================================================================
-- Zupe Store D1 Migration & Data Cleanup (Pending Fixes #1-#15 + Section E)
-- Review carefully before running against remote zupe-store-db.
-- Backup exported to: scratch/zupe-store-db-backup.sql
-- =============================================================================

-- 1. Additive Schema Columns (missing on remote D1)
ALTER TABLE suppliers ADD COLUMN cod_collector TEXT DEFAULT 'shiprocket';
ALTER TABLE suppliers ADD COLUMN payout_model TEXT DEFAULT 'full_cod';
ALTER TABLE suppliers ADD COLUMN cod_advance_amount REAL DEFAULT 0;
ALTER TABLE suppliers ADD COLUMN cod_advance_refundable INTEGER DEFAULT 0;
ALTER TABLE suppliers ADD COLUMN payout_days INTEGER DEFAULT 7;
ALTER TABLE suppliers ADD COLUMN rto_policy TEXT DEFAULT 'credit_balance';

ALTER TABLE orders ADD COLUMN payout_owner TEXT;
ALTER TABLE orders ADD COLUMN payout_model TEXT;
ALTER TABLE orders ADD COLUMN rto_policy TEXT;
ALTER TABLE orders ADD COLUMN supplier_quote REAL DEFAULT 0;
ALTER TABLE orders ADD COLUMN extra_cost REAL DEFAULT 0;
ALTER TABLE orders ADD COLUMN remittance_date TEXT;
ALTER TABLE orders ADD COLUMN remittance_utr TEXT;
ALTER TABLE orders ADD COLUMN razorpay_fee REAL DEFAULT 0;

-- 2. Configure Existing Supplier Payout Profiles & Add SR Gadgets (Item #4)
UPDATE suppliers
SET cod_collector = 'shiprocket', payout_model = 'full_cod', cod_advance_amount = 0, cod_advance_refundable = 0, payout_days = 7, rto_policy = 'credit_balance'
WHERE id = 'sup-1793944449459'; -- JV ECOM

UPDATE suppliers
SET cod_collector = 'supplier_courier', payout_model = 'full_cod', cod_advance_amount = 0, cod_advance_refundable = 0, payout_days = 10, rto_policy = 'refund_to_bank'
WHERE id = 'sup-1796283895941'; -- Droppiler

UPDATE suppliers
SET cod_collector = 'shiprocket', payout_model = 'full_cod', cod_advance_amount = 0, cod_advance_refundable = 0, payout_days = 7, rto_policy = 'swap_next_order'
WHERE id = 'sup-1796468022976'; -- A2K WORK

INSERT OR IGNORE INTO suppliers (
  id, name, code, contact_person, email, phone, address,
  available_rto_balance, total_credits_added, total_credits_used, pending_credits,
  cod_collector, payout_model, cod_advance_amount, cod_advance_refundable, payout_days, rto_policy
) VALUES (
  'sup-sr-gadgets', 'SR Gadgets', 'SRGADGETS', 'SR Gadgets', '', '', '',
  0, 0, 0, 0,
  'supplier_courier', 'cod_minus_quote', 100, 0, 7, 'none'
);

-- 3. Unify Payment Method ('Cash on Delivery' -> 'COD') (Item #5)
UPDATE orders
SET payment_method = 'COD'
WHERE LOWER(payment_method) LIKE '%cash on delivery%'
   OR LOWER(payment_method) = 'cod';

-- 4. Fix Doubled COD Charge in Shipping Cost (Item #1)
UPDATE orders
SET shipping_cost = ROUND(shipping_cost - cod_charge, 2)
WHERE cod_charge > 0
  AND shipping_cost > cod_charge
  AND shopify_order_id IN ('#1946', '#1947', '#1951');

-- 5. Normalize Customer Phones to +91XXXXXXXXXX (Item #11)
UPDATE orders
SET customer_phone = '+91' || SUBSTR(REPLACE(REPLACE(REPLACE(customer_phone, ' ', ''), '-', ''), '+', ''), -10)
WHERE customer_phone IS NOT NULL
  AND LENGTH(REPLACE(REPLACE(REPLACE(customer_phone, ' ', ''), '-', ''), '+', '')) >= 10;

UPDATE users
SET phone = '+91' || SUBSTR(REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', ''), -10)
WHERE phone IS NOT NULL
  AND LENGTH(REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', '')) >= 10;

-- 6. Section E Order Corrections & #1942/#1943 Receivable Reset (Items #3, #4, Section E)
-- #1944 -> Payout owner: Dropplier (supplier)
UPDATE orders
SET payout_owner = 'supplier', supplier_id = 'sup-1796283895941', payout_model = 'full_cod', rto_policy = 'refund_to_bank'
WHERE shopify_order_id = '#1944';

-- #1942, #1943 -> Direct to me (customer paid by UPI); reset stale 'Settled' to 'Pending' (Receivable) so admin can record via Record Remittance
UPDATE orders
SET payout_owner = 'direct_to_me', remittance_status = 'Pending'
WHERE shopify_order_id IN ('#1942', '#1943');

-- #1950 + #1951 -> Linked WhatsApp order group, single ₹49 advance recorded once on #1950
UPDATE orders
SET order_source = 'WhatsApp', advance_paid = 49, is_cod_partial = 1, advance_method = 'UPI to bank'
WHERE shopify_order_id = '#1950';

UPDATE orders
SET order_source = 'WhatsApp', advance_paid = 0, is_cod_partial = 0
WHERE shopify_order_id = '#1951';

-- #1952 (SR Gadgets COD order) -> Snapshot SR Gadgets payout profile
UPDATE orders
SET supplier_id = 'sup-sr-gadgets', payout_owner = 'supplier', payout_model = 'cod_minus_quote', rto_policy = 'none', extra_cost = 100
WHERE shopify_order_id = '#1952';

-- 7. Expenses Cleanup (Item #2: rename 'Product cost' -> 'Supplier payment', Shiprocket wallet recharges -> 'Transfer')
UPDATE expenses
SET category = 'Supplier payment'
WHERE category = 'Product cost';

UPDATE expenses
SET category = 'Transfer (wallet / ad-account top-up)'
WHERE category = 'Shiprocket/shipping'
  AND id IN ('exp-1794832053515', 'exp-1796467494280');

-- 8. Products & Store Categories Cleanup (Item #14 & Section E)
UPDATE products
SET supplier_id = 'sup-sr-gadgets', supplier_name = 'SR Gadgets', cost_price = 1176
WHERE id = 'prod-1794686069962'; -- 3 in 1 Magnetic Wireless Charger Cube

UPDATE products
SET category = 'Home Essentials',
    categories = REPLACE(categories, '"Home & Living"', '"Home Essentials"')
WHERE category = 'Home & Living' OR categories LIKE '%"Home & Living"%';

-- Realign store_categories IDs to match their display names (preserving custom R2 icon URLs)
UPDATE integrations_config
SET config_data = '[
  {"id":"all","name":"All Categories","slug":"all","icon":"LayoutGrid","bgColor":"bg-[#EEF2FF]","iconColor":"text-[#3B82F6]","showInNavbar":false,"showInPills":true,"showInCollections":false,"order":0,"active":true,"iconShape":"square","iconSize":100,"subcategories":[],"subcategoryIcons":{},"customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886325098-zupestore-category-icon-all-ca-j1anmw.webp"},
  {"id":"gift-ideas","name":"Gift Ideas","slug":"Gift Ideas","icon":"Gift","bgColor":"bg-[#FCE7F3]","iconColor":"text-[#DB2777]","showInNavbar":true,"showInPills":true,"showInCollections":true,"order":1,"active":true,"subcategories":[],"subcategoryIcons":{},"iconShape":"square","customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886251968-zupestore-category-icon-gift-i-vezn73.webp","iconSize":100},
  {"id":"deals-offers","name":"Deals & Offers","slug":"Deals & Offers","icon":"Tag","bgColor":"bg-[#FFE4E6]","iconColor":"text-[#E11D48]","showInNavbar":true,"showInPills":true,"showInCollections":true,"order":2,"active":true,"subcategories":["Flash Deals","Curated Offers"],"subcategoryIcons":{"Flash Deals":"Zap","Curated Offers":"Tag"},"iconShape":"square","customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886334782-zupestore-category-icon-deals--udkt65.webp","iconSize":100},
  {"id":"tech-gadgets","name":"Tech & Gadgets","slug":"Tech & Gadgets","icon":"Headphones","bgColor":"bg-[#E0F2FE]","iconColor":"text-[#0284C7]","showInNavbar":true,"showInPills":true,"showInCollections":true,"order":3,"active":true,"subcategories":["Mobile & Charging","Smart Tech & Audio","Gaming","Computer & Accessories"],"subcategoryIcons":{"Mobile & Charging":"Smartphone","Smart Tech & Audio":"Headphones","Gaming":"Gamepad2","Computer & Accessories":"Laptop"},"iconShape":"square","customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886344526-zupestore-category-icon-tech-g-8sxjyu.webp","iconSize":100},
  {"id":"home-essentials","name":"Home Essentials","slug":"Home Essentials","icon":"Armchair","bgColor":"bg-[#FEEBEA]","iconColor":"text-[#E0533C]","showInNavbar":true,"showInPills":true,"showInCollections":true,"order":4,"active":true,"subcategories":["Kitchen & Dining","Cleaning & Organization","Home Comfort & Utility"],"subcategoryIcons":{"Kitchen & Dining":"UtensilsCrossed","Cleaning & Organization":"Sparkles","Home Comfort & Utility":"Armchair"},"iconShape":"square","customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886354332-zupestore-category-icon-home-e-htkv4t.webp","iconSize":100},
  {"id":"kids-fun","name":"Kids & Fun","slug":"Kids & Fun","icon":"Gamepad2","bgColor":"bg-[#FCE7F3]","iconColor":"text-[#DB2777]","showInNavbar":true,"showInPills":true,"showInCollections":true,"order":5,"active":true,"subcategories":["Toys & Games","Fun & Entertainment"],"subcategoryIcons":{"Toys & Games":"Gamepad2","Fun & Entertainment":"PartyPopper"},"iconShape":"square","customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886364127-zupestore-category-icon-kids-f-4myos2.webp","iconSize":100},
  {"id":"personal-care","name":"Personal Care","slug":"Personal Care","icon":"Sparkles","bgColor":"bg-[#F3E8FF]","iconColor":"text-[#9333EA]","showInNavbar":true,"showInPills":true,"showInCollections":true,"order":6,"active":true,"subcategories":["Grooming & Care","Massage & Wellness","Women''s Care"],"subcategoryIcons":{"Grooming & Care":"Scissors","Massage & Wellness":"HeartPulse","Women''s Care":"Sparkles"},"iconShape":"square","customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886373788-zupestore-category-icon-person-pdp2gw.webp","iconSize":100},
  {"id":"fitness-wellness","name":"Fitness & Wellness","slug":"Fitness & Wellness","icon":"Leaf","bgColor":"bg-[#DCFCE7]","iconColor":"text-[#16A34A]","showInNavbar":true,"showInPills":true,"showInCollections":true,"order":7,"active":true,"subcategories":["Fitness Accessories","Recovery & Wellness"],"subcategoryIcons":{"Fitness Accessories":"Dumbbell","Recovery & Wellness":"HeartPulse"},"iconShape":"square","customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886383428-zupestore-category-icon-fitnes-tp4umx.webp","iconSize":100},
  {"id":"auto-essentials","name":"Auto Essentials","slug":"Auto Essentials","icon":"Car","customIcon":"https://pub-abec22fbfdb8446490341e69eabe6a1c.r2.dev/images/1795886393046-zupestore-category-icon-auto-e-cnnlxt.webp","iconSize":100,"iconShape":"square","bgColor":"bg-[#FEF3C7]","iconColor":"text-[#D97706]","showInNavbar":true,"showInPills":true,"showInCollections":true,"order":8,"active":true,"subcategories":["Car Care","Car Accessories"],"subcategoryIcons":{"Car Care":"Car","Car Accessories":"Compass"}}
]'
WHERE provider = 'store_categories';
