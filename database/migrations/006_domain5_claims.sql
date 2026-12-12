-- DOMAIN 5: CLAIMS (7 Tables)
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS claims (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  claim_number VARCHAR(50) NOT NULL,
  policy_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  lob_id BIGINT UNSIGNED NOT NULL,
  date_of_loss DATE NOT NULL,
  notification_date DATE NOT NULL,
  policy_coverage_flag ENUM('IN_PERIOD','OUT_OF_PERIOD_WARN') NOT NULL,
  loss_description TEXT NOT NULL,
  estimated_loss DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  settled_amount DECIMAL(18,2) NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'NOTIFIED',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_claim_num (company_id, claim_number),
  INDEX idx_claim_pol (company_id, policy_id, status),
  CONSTRAINT fk_clm_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_clm_pol FOREIGN KEY (policy_id) REFERENCES policies(id),
  CONSTRAINT fk_clm_cust FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_clm_lob FOREIGN KEY (lob_id) REFERENCES lines_of_business(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS claim_motor_details (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  claim_id BIGINT UNSIGNED NOT NULL,
  accident_location TEXT NOT NULL,
  police_report_no VARCHAR(80) NULL,
  workshop_name VARCHAR(150) NULL,
  damage_summary TEXT NULL,
  survey_report_notes TEXT NULL,
  UNIQUE KEY uq_cmd_claim (claim_id),
  CONSTRAINT fk_cmd_claim FOREIGN KEY (claim_id) REFERENCES claims(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS claim_property_details (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  claim_id BIGINT UNSIGNED NOT NULL,
  property_location TEXT NOT NULL,
  cause_of_loss VARCHAR(150) NOT NULL,
  damage_summary TEXT NULL,
  loss_adjuster_name VARCHAR(150) NULL,
  survey_report_notes TEXT NULL,
  UNIQUE KEY uq_cpd_claim (claim_id),
  CONSTRAINT fk_cpd_claim FOREIGN KEY (claim_id) REFERENCES claims(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS claim_status_histories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  claim_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(30) NULL,
  to_status VARCHAR(30) NOT NULL,
  notes TEXT NULL,
  changed_by BIGINT UNSIGNED NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_csh_claim FOREIGN KEY (claim_id) REFERENCES claims(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS claim_reserve_histories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  claim_id BIGINT UNSIGNED NOT NULL,
  previous_estimate DECIMAL(18,2) NOT NULL,
  new_estimate DECIMAL(18,2) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  changed_by BIGINT UNSIGNED NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_crh_claim FOREIGN KEY (claim_id) REFERENCES claims(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS claim_documents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  claim_id BIGINT UNSIGNED NOT NULL,
  document_type_id BIGINT UNSIGNED NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  stored_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  uploaded_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cdoc_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_cdoc_claim FOREIGN KEY (claim_id) REFERENCES claims(id),
  CONSTRAINT fk_cdoc_type FOREIGN KEY (document_type_id) REFERENCES document_types(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS claim_settlements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  claim_id BIGINT UNSIGNED NOT NULL,
  insurer_id BIGINT UNSIGNED NOT NULL,
  approved_amount DECIMAL(18,2) NOT NULL,
  deductible_applied DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  net_settlement DECIMAL(18,2) NOT NULL,
  settlement_date DATE NULL,
  payment_reference VARCHAR(80) NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  CONSTRAINT fk_cset_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_cset_claim FOREIGN KEY (claim_id) REFERENCES claims(id),
  CONSTRAINT fk_cset_insurer FOREIGN KEY (insurer_id) REFERENCES insurance_companies(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
