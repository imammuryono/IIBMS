-- MIGRATION 009: SYNC CUSTOMER SEQUENCE & COMPOSITE IDENTITY UNIQUE CONSTRAINT
SET NAMES utf8mb4;

-- 1. Synchronize CUSTOMER sequence with existing CUS-YYYYMM-XXXX rows so next number never collides
INSERT INTO document_sequences (company_id, doc_code, period_key, prefix, last_number, padding_length)
SELECT
  1 AS company_id,
  'CUSTOMER' AS doc_code,
  DATE_FORMAT(NOW(), '%Y%m') AS period_key,
  'CUS' AS prefix,
  COALESCE(
    (SELECT MAX(CAST(SUBSTRING_INDEX(customer_code, '-', -1) AS UNSIGNED))
     FROM customers
     WHERE company_id = 1 AND customer_code LIKE CONCAT('CUS-', DATE_FORMAT(NOW(), '%Y%m'), '-%')),
    0
  ) AS last_number,
  4 AS padding_length
ON DUPLICATE KEY UPDATE
  last_number = GREATEST(last_number, VALUES(last_number));

-- 2. Synchronize INSURER sequence with existing INS-YYYYMM-XXXX rows
INSERT INTO document_sequences (company_id, doc_code, period_key, prefix, last_number, padding_length)
SELECT
  1 AS company_id,
  'INSURER' AS doc_code,
  DATE_FORMAT(NOW(), '%Y%m') AS period_key,
  'INS' AS prefix,
  COALESCE(
    (SELECT MAX(CAST(SUBSTRING_INDEX(insurer_code, '-', -1) AS UNSIGNED))
     FROM insurance_companies
     WHERE company_id = 1 AND insurer_code LIKE CONCAT('INS-', DATE_FORMAT(NOW(), '%Y%m'), '-%')),
    0
  ) AS last_number,
  4 AS padding_length
ON DUPLICATE KEY UPDATE
  last_number = GREATEST(last_number, VALUES(last_number));

-- 3. Replace uq_customers_npwp with composite unique key (company_id, identity_type, identity_no)
ALTER TABLE customers
  DROP INDEX uq_customers_npwp,
  ADD UNIQUE KEY uq_customers_identity (company_id, identity_type, identity_no);
