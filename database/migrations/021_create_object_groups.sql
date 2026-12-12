-- MIGRATION 021: CREATE OBJECT_GROUPS MASTER TABLE & SEED INITIAL RECORDS
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS object_groups (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  object_group_code VARCHAR(30) NOT NULL,
  insurance_type VARCHAR(10) NOT NULL DEFAULT 'GI',
  lob_id BIGINT UNSIGNED NULL,
  sub_lob_id BIGINT UNSIGNED NULL,
  name VARCHAR(200) NOT NULL,
  name_en VARCHAR(200) NULL,
  note TEXT NULL,
  version_no INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at TIMESTAMP NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_objgrp_company_code (company_id, object_group_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO object_groups (company_id, object_group_code, insurance_type, lob_id, sub_lob_id, name, name_en, note, version_no, is_active)
SELECT 1, 'OBJ-001', 'GI', l.id,
       (SELECT s.id FROM sub_lines_of_business s WHERE s.lob_id = l.id LIMIT 1),
       'Bangunan & Konstruksi Utama', 'Building & Main Structure', 'Objek pertanggungan bangunan gedung & pabrik', 1, 1
FROM lines_of_business l WHERE l.company_id = 1 LIMIT 1
ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = 1;

INSERT INTO object_groups (company_id, object_group_code, insurance_type, lob_id, sub_lob_id, name, name_en, note, version_no, is_active)
SELECT 1, 'OBJ-002', 'GI', l.id,
       (SELECT s.id FROM sub_lines_of_business s WHERE s.lob_id = l.id LIMIT 1),
       'Mesin & Peralatan Produksi', 'Machinery & Production Equipment', 'Objek pertanggungan mesin industri & instalasi', 1, 1
FROM lines_of_business l WHERE l.company_id = 1 LIMIT 1
ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = 1;

INSERT INTO object_groups (company_id, object_group_code, insurance_type, lob_id, sub_lob_id, name, name_en, note, version_no, is_active)
SELECT 1, 'OBJ-003', 'GI', l.id,
       (SELECT s.id FROM sub_lines_of_business s WHERE s.lob_id = l.id LIMIT 1),
       'Persediaan Barang / Stok', 'Inventory & Stock', 'Objek pertanggungan stok bahan baku & barang jadi', 1, 1
FROM lines_of_business l WHERE l.company_id = 1 LIMIT 1
ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = 1;
