-- MIGRATION 016: EXTEND CURRENCIES MASTER FOR CURRENCY MANAGEMENT GOVERNANCE
SET NAMES utf8mb4;

ALTER TABLE currencies
  ADD COLUMN iso_alpha_3 VARCHAR(10) NULL AFTER code,
  ADD COLUMN country_name VARCHAR(100) NULL AFTER iso_alpha_3,
  ADD COLUMN currency_code VARCHAR(20) NULL AFTER country_name,
  ADD COLUMN note TEXT NULL AFTER symbol,
  ADD COLUMN version_no INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_active,
  ADD COLUMN deleted_at TIMESTAMP NULL AFTER version_no,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

UPDATE currencies
SET iso_alpha_3 = CASE code WHEN 'IDR' THEN 'IDR' WHEN 'USD' THEN 'USD' WHEN 'SGD' THEN 'SGD' ELSE code END,
    country_name = CASE code WHEN 'IDR' THEN 'Indonesia' WHEN 'USD' THEN 'United States' WHEN 'SGD' THEN 'Singapore' ELSE country_name END,
    currency_code = code,
    note = CASE code
      WHEN 'IDR' THEN 'Mata uang dasar pelaporan & transaksi domestik Indonesia'
      WHEN 'USD' THEN 'Mata uang asing utama untuk pertanggungan korporasi / energi'
      WHEN 'SGD' THEN 'Mata uang asing regional Asia Tenggara'
      ELSE note
    END
WHERE iso_alpha_3 IS NULL;
