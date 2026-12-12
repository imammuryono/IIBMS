-- MIGRATION 014: VEHICLE BRANDS, MODELS, TYPES & SERIES (MODEL RISK MANAGEMENT)
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS vehicle_models (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  model_code VARCHAR(40) NOT NULL,
  brand_id BIGINT UNSIGNED NULL,
  brand_name VARCHAR(100) NOT NULL,
  model_name VARCHAR(120) NOT NULL,
  vehicle_type_id BIGINT UNSIGNED NULL,
  type_name VARCHAR(100) NOT NULL,
  series_name VARCHAR(100) NULL,
  sub_series_name VARCHAR(100) NULL,
  version_no INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at TIMESTAMP NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vehicle_models_code (company_id, model_code),
  KEY idx_vehicle_models_brand (company_id, brand_name),
  CONSTRAINT fk_vmodels_company FOREIGN KEY (company_id) REFERENCES companies(id)
) ENGINE=InnoDB;

-- Seed initial Indonesian vehicle models linked to existing seeded vehicle_brands & vehicle_types
INSERT INTO vehicle_models (company_id, model_code, brand_id, brand_name, model_name, vehicle_type_id, type_name, series_name, sub_series_name, version_no, is_active)
SELECT 1, 'MOD-0001', vb.id, 'Toyota', 'Kijang Innova Zenix', vt.id, 'Sedan / MPV / SUV', '2.0 V Hybrid', 'Modelista CVT', 1, 1
FROM vehicle_brands vb
LEFT JOIN vehicle_types vt ON vt.company_id = 1 AND vt.code = 'SEDAN_MPV'
WHERE vb.company_id = 1 AND vb.name = 'Toyota' LIMIT 1
ON DUPLICATE KEY UPDATE model_name = VALUES(model_name);

INSERT INTO vehicle_models (company_id, model_code, brand_id, brand_name, model_name, vehicle_type_id, type_name, series_name, sub_series_name, version_no, is_active)
SELECT 1, 'MOD-0002', vb.id, 'Honda', 'CR-V', vt.id, 'Sedan / MPV / SUV', '1.5 Turbo', 'Prestige', 1, 1
FROM vehicle_brands vb
LEFT JOIN vehicle_types vt ON vt.company_id = 1 AND vt.code = 'SEDAN_MPV'
WHERE vb.company_id = 1 AND vb.name = 'Honda' LIMIT 1
ON DUPLICATE KEY UPDATE model_name = VALUES(model_name);

INSERT INTO vehicle_models (company_id, model_code, brand_id, brand_name, model_name, vehicle_type_id, type_name, series_name, sub_series_name, version_no, is_active)
SELECT 1, 'MOD-0003', vb.id, 'Mitsubishi', 'Colt Diesel Canter', vt.id, 'Truck / Pick Up / Box', 'FE 74 HD', '125 PS', 1, 1
FROM vehicle_brands vb
LEFT JOIN vehicle_types vt ON vt.company_id = 1 AND vt.code = 'TRUCK_PICKUP'
WHERE vb.company_id = 1 AND vb.name = 'Mitsubishi' LIMIT 1
ON DUPLICATE KEY UPDATE model_name = VALUES(model_name);
