-- DOMAIN 2: UNDERWRITING (10 Tables)
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS risks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  risk_number VARCHAR(50) NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  lob_id BIGINT UNSIGNED NOT NULL,
  sub_lob_id BIGINT UNSIGNED NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  sum_insured DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  risk_classification_id BIGINT UNSIGNED NULL,
  underwriting_recommendation TEXT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_risks_number (company_id, risk_number),
  INDEX idx_risks_cust (company_id, customer_id, status),
  CONSTRAINT fk_risks_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_risks_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_risks_lob FOREIGN KEY (lob_id) REFERENCES lines_of_business(id),
  CONSTRAINT fk_risks_curr FOREIGN KEY (currency_code) REFERENCES currencies(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS risk_motor_details (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  risk_id BIGINT UNSIGNED NOT NULL,
  plate_number VARCHAR(30) NOT NULL,
  chassis_number VARCHAR(60) NOT NULL,
  engine_number VARCHAR(60) NOT NULL,
  brand_id BIGINT UNSIGNED NOT NULL,
  model_name VARCHAR(100) NOT NULL,
  manufacture_year SMALLINT UNSIGNED NOT NULL,
  vehicle_type_id BIGINT UNSIGNED NOT NULL,
  usage_type ENUM('PRIVATE','COMMERCIAL','OFFICIAL') NOT NULL DEFAULT 'PRIVATE',
  vehicle_value DECIMAL(18,2) NOT NULL,
  coverage_id BIGINT UNSIGNED NOT NULL,
  deductible_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  extensions_json JSON NULL,
  inspection_notes TEXT NULL,
  UNIQUE KEY uq_rmd_risk (risk_id),
  CONSTRAINT fk_rmd_risk FOREIGN KEY (risk_id) REFERENCES risks(id),
  CONSTRAINT fk_rmd_brand FOREIGN KEY (brand_id) REFERENCES vehicle_brands(id),
  CONSTRAINT fk_rmd_vtype FOREIGN KEY (vehicle_type_id) REFERENCES vehicle_types(id),
  CONSTRAINT fk_rmd_cov FOREIGN KEY (coverage_id) REFERENCES coverages(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS risk_property_details (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  risk_id BIGINT UNSIGNED NOT NULL,
  owner_name VARCHAR(180) NOT NULL,
  risk_location TEXT NOT NULL,
  property_type_id BIGINT UNSIGNED NOT NULL,
  occupation_id BIGINT UNSIGNED NOT NULL,
  construction_class_id BIGINT UNSIGNED NOT NULL,
  floor_count SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  building_area_sqm DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  building_value DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  machinery_value DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  contents_value DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  stock_value DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  fire_protection_notes TEXT NULL,
  survey_notes TEXT NULL,
  UNIQUE KEY uq_rpd_risk (risk_id),
  CONSTRAINT fk_rpd_risk FOREIGN KEY (risk_id) REFERENCES risks(id),
  CONSTRAINT fk_rpd_ptype FOREIGN KEY (property_type_id) REFERENCES property_types(id),
  CONSTRAINT fk_rpd_occ FOREIGN KEY (occupation_id) REFERENCES occupations(id),
  CONSTRAINT fk_rpd_cc FOREIGN KEY (construction_class_id) REFERENCES construction_classes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  quotation_number VARCHAR(50) NOT NULL,
  risk_id BIGINT UNSIGNED NOT NULL,
  revision_no INT UNSIGNED NOT NULL DEFAULT 1,
  valid_until DATE NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  approved_by BIGINT UNSIGNED NULL,
  approved_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_quot_num (company_id, quotation_number, revision_no),
  CONSTRAINT fk_quot_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_quot_risk FOREIGN KEY (risk_id) REFERENCES risks(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotation_insurers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quotation_id BIGINT UNSIGNED NOT NULL,
  insurer_id BIGINT UNSIGNED NOT NULL,
  gross_premium DECIMAL(18,2) NOT NULL,
  commission_rate DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  deductible_terms TEXT NULL,
  exclusions TEXT NULL,
  is_selected TINYINT(1) NOT NULL DEFAULT 0,
  CONSTRAINT fk_qi_quot FOREIGN KEY (quotation_id) REFERENCES quotations(id),
  CONSTRAINT fk_qi_insurer FOREIGN KEY (insurer_id) REFERENCES insurance_companies(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS placements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  placement_number VARCHAR(50) NOT NULL,
  quotation_id BIGINT UNSIGNED NOT NULL,
  risk_id BIGINT UNSIGNED NOT NULL,
  total_share_pct DECIMAL(8,4) NOT NULL DEFAULT 100.0000,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  approved_by BIGINT UNSIGNED NULL,
  approved_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_place_num (company_id, placement_number),
  CONSTRAINT fk_place_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_place_quot FOREIGN KEY (quotation_id) REFERENCES quotations(id),
  CONSTRAINT fk_place_risk FOREIGN KEY (risk_id) REFERENCES risks(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS placement_shares (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  placement_id BIGINT UNSIGNED NOT NULL,
  insurer_id BIGINT UNSIGNED NOT NULL,
  is_leader TINYINT(1) NOT NULL DEFAULT 0,
  share_percentage DECIMAL(8,4) NOT NULL,
  commission_rate DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  CONSTRAINT fk_ps_place FOREIGN KEY (placement_id) REFERENCES placements(id),
  CONSTRAINT fk_ps_insurer FOREIGN KEY (insurer_id) REFERENCES insurance_companies(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS policies (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  policy_number VARCHAR(60) NOT NULL,
  placement_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  lob_id BIGINT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  inception_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  sum_insured DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  gross_premium DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_pol_num (company_id, policy_number),
  INDEX idx_pol_status (company_id, status, expiry_date),
  CONSTRAINT fk_pol_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_pol_place FOREIGN KEY (placement_id) REFERENCES placements(id),
  CONSTRAINT fk_pol_cust FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_pol_lob FOREIGN KEY (lob_id) REFERENCES lines_of_business(id),
  CONSTRAINT fk_pol_curr FOREIGN KEY (currency_code) REFERENCES currencies(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS policy_endorsements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  policy_id BIGINT UNSIGNED NOT NULL,
  endorsement_number VARCHAR(60) NOT NULL,
  effective_date DATE NOT NULL,
  description TEXT NOT NULL,
  premium_delta DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_end_num (company_id, endorsement_number),
  CONSTRAINT fk_end_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_end_pol FOREIGN KEY (policy_id) REFERENCES policies(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS underwriting_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  document_type_id BIGINT UNSIGNED NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  version_no INT UNSIGNED NOT NULL DEFAULT 1,
  file_name VARCHAR(255) NOT NULL,
  stored_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  uploaded_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_uwdoc_entity (company_id, entity_type, entity_id),
  CONSTRAINT fk_uwdoc_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_uwdoc_type FOREIGN KEY (document_type_id) REFERENCES document_types(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
