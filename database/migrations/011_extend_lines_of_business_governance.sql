-- MIGRATION 011: EXTEND LINES_OF_BUSINESS FOR LINE OF BUSINESS / COB GOVERNANCE
SET NAMES utf8mb4;

ALTER TABLE lines_of_business
  ADD COLUMN insurance_type ENUM('GI','LI') NOT NULL DEFAULT 'GI' AFTER company_id,
  ADD COLUMN description VARCHAR(255) NULL AFTER name,
  ADD COLUMN version_no INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_active,
  ADD COLUMN deleted_at TIMESTAMP NULL AFTER version_no,
  ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at;

UPDATE lines_of_business
SET insurance_type = 'GI',
    description = CASE
      WHEN code = 'MOTOR' THEN 'General Insurance - Asuransi Kendaraan Bermotor (Pilot MVP)'
      WHEN code = 'PROPERTY' THEN 'General Insurance - Asuransi Harta Benda / Properti (Pilot MVP)'
      ELSE CONCAT('General Insurance - ', name)
    END
WHERE description IS NULL;
