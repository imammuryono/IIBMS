-- MIGRATION 007: EXTEND CUSTOMERS FOR PARTNERS & CUSTOMERS GOVERNANCE
SET NAMES utf8mb4;

ALTER TABLE customers
  MODIFY COLUMN customer_type VARCHAR(30) NOT NULL DEFAULT 'CORPORATE',
  ADD COLUMN category VARCHAR(30) NOT NULL DEFAULT 'client' AFTER customer_type,
  ADD COLUMN identity_type VARCHAR(20) NULL AFTER name,
  ADD COLUMN identity_no VARCHAR(60) NULL AFTER identity_type,
  ADD COLUMN city VARCHAR(100) NULL AFTER address,
  ADD COLUMN province VARCHAR(100) NULL AFTER city,
  ADD COLUMN postal_code VARCHAR(20) NULL AFTER province,
  ADD COLUMN pic VARCHAR(120) NULL AFTER email,
  ADD COLUMN bank_name VARCHAR(100) NULL AFTER pic,
  ADD COLUMN bank_account VARCHAR(60) NULL AFTER bank_name,
  ADD COLUMN anniversary DATE NULL AFTER bank_account,
  ADD COLUMN note TEXT NULL AFTER anniversary,
  ADD COLUMN version_no INT UNSIGNED NOT NULL DEFAULT 1 AFTER kyc_status,
  ADD COLUMN deleted_at TIMESTAMP NULL AFTER is_active,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

-- Backfill existing seeded records so Identity & City fields display cleanly
UPDATE customers
SET identity_type = CASE WHEN npwp IS NOT NULL AND npwp <> '' THEN 'NPWP' ELSE 'KTP' END,
    identity_no = COALESCE(NULLIF(npwp, ''), id_number),
    city = CASE WHEN address LIKE '%Bekasi%' THEN 'Bekasi' WHEN address LIKE '%Jakarta%' THEN 'Jakarta Selatan' ELSE city END
WHERE identity_no IS NULL;
