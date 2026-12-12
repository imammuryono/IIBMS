-- DOMAIN 4: ACCOUNTING (4 Tables)
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS accounting_periods (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  period_code VARCHAR(10) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status ENUM('OPEN','LOCKED') NOT NULL DEFAULT 'OPEN',
  locked_by BIGINT UNSIGNED NULL,
  locked_at TIMESTAMP NULL,
  UNIQUE KEY uq_acc_period (company_id, period_code),
  CONSTRAINT fk_ap_comp FOREIGN KEY (company_id) REFERENCES companies(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS accounting_mappings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  event_code VARCHAR(60) NOT NULL,
  debit_coa_id BIGINT UNSIGNED NOT NULL,
  credit_coa_id BIGINT UNSIGNED NOT NULL,
  description VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_acc_map (company_id, event_code),
  CONSTRAINT fk_am_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_am_debit FOREIGN KEY (debit_coa_id) REFERENCES chart_of_accounts(id),
  CONSTRAINT fk_am_credit FOREIGN KEY (credit_coa_id) REFERENCES chart_of_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS journals (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  journal_number VARCHAR(50) NOT NULL,
  period_id BIGINT UNSIGNED NOT NULL,
  journal_date DATE NOT NULL,
  source_module VARCHAR(30) NOT NULL DEFAULT 'MANUAL',
  source_ref_id BIGINT UNSIGNED NULL,
  description VARCHAR(255) NOT NULL,
  total_debit DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_credit DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status ENUM('DRAFT','APPROVED','POSTED','REVERSED') NOT NULL DEFAULT 'DRAFT',
  reversed_journal_id BIGINT UNSIGNED NULL,
  posted_by BIGINT UNSIGNED NULL,
  posted_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_jrn_num (company_id, journal_number),
  INDEX idx_jrn_date (company_id, journal_date, status),
  CONSTRAINT fk_jrn_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_jrn_period FOREIGN KEY (period_id) REFERENCES accounting_periods(id),
  CONSTRAINT fk_jrn_rev FOREIGN KEY (reversed_journal_id) REFERENCES journals(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS journal_lines (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  journal_id BIGINT UNSIGNED NOT NULL,
  coa_id BIGINT UNSIGNED NOT NULL,
  line_description VARCHAR(255) NULL,
  debit DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  credit DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  INDEX idx_jl_coa (coa_id),
  CONSTRAINT fk_jl_jrn FOREIGN KEY (journal_id) REFERENCES journals(id),
  CONSTRAINT fk_jl_coa FOREIGN KEY (coa_id) REFERENCES chart_of_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
