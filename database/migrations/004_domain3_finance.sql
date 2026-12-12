-- DOMAIN 3: FINANCE (11 Tables)
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS debit_credit_notes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  note_number VARCHAR(50) NOT NULL,
  note_type ENUM('DN','CN') NOT NULL,
  policy_id BIGINT UNSIGNED NOT NULL,
  endorsement_id BIGINT UNSIGNED NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  gross_premium DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  admin_policy_fee DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  commission_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_receivable DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  net_payable_insurer DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  approved_by BIGINT UNSIGNED NULL,
  approved_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_dncn_num (company_id, note_number),
  CONSTRAINT fk_dncn_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_dncn_pol FOREIGN KEY (policy_id) REFERENCES policies(id),
  CONSTRAINT fk_dncn_end FOREIGN KEY (endorsement_id) REFERENCES policy_endorsements(id),
  CONSTRAINT fk_dncn_curr FOREIGN KEY (currency_code) REFERENCES currencies(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS premium_receivables (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  dn_cn_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  due_date DATE NOT NULL,
  billed_amount DECIMAL(18,2) NOT NULL,
  paid_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  outstanding_amount DECIMAL(18,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ar_dncn (dn_cn_id),
  INDEX idx_ar_aging (company_id, due_date, status),
  CONSTRAINT fk_ar_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_ar_dncn FOREIGN KEY (dn_cn_id) REFERENCES debit_credit_notes(id),
  CONSTRAINT fk_ar_cust FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS premium_collections (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  receipt_number VARCHAR(50) NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  bank_account_id BIGINT UNSIGNED NOT NULL,
  collection_date DATE NOT NULL,
  amount_received DECIMAL(18,2) NOT NULL,
  overpayment_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  reference_no VARCHAR(80) NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'POSTED',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_col_num (company_id, receipt_number),
  CONSTRAINT fk_col_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_col_cust FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_col_bank FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS collection_allocations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  collection_id BIGINT UNSIGNED NOT NULL,
  receivable_id BIGINT UNSIGNED NOT NULL,
  allocated_amount DECIMAL(18,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ca_col FOREIGN KEY (collection_id) REFERENCES premium_collections(id),
  CONSTRAINT fk_ca_ar FOREIGN KEY (receivable_id) REFERENCES premium_receivables(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS premium_payables (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  dn_cn_id BIGINT UNSIGNED NOT NULL,
  insurer_id BIGINT UNSIGNED NOT NULL,
  share_percentage DECIMAL(8,4) NOT NULL,
  due_date DATE NOT NULL,
  payable_amount DECIMAL(18,2) NOT NULL,
  remitted_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  outstanding_amount DECIMAL(18,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ap_due (company_id, due_date, status),
  CONSTRAINT fk_ap_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_ap_dncn FOREIGN KEY (dn_cn_id) REFERENCES debit_credit_notes(id),
  CONSTRAINT fk_ap_insurer FOREIGN KEY (insurer_id) REFERENCES insurance_companies(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS insurer_remittances (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  remittance_number VARCHAR(50) NOT NULL,
  insurer_id BIGINT UNSIGNED NOT NULL,
  bank_account_id BIGINT UNSIGNED NOT NULL,
  remittance_date DATE NOT NULL,
  total_amount DECIMAL(18,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  approved_by BIGINT UNSIGNED NULL,
  approved_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_rem_num (company_id, remittance_number),
  CONSTRAINT fk_rem_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_rem_insurer FOREIGN KEY (insurer_id) REFERENCES insurance_companies(id),
  CONSTRAINT fk_rem_bank FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS remittance_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  remittance_id BIGINT UNSIGNED NOT NULL,
  payable_id BIGINT UNSIGNED NOT NULL,
  paid_amount DECIMAL(18,2) NOT NULL,
  CONSTRAINT fk_ri_rem FOREIGN KEY (remittance_id) REFERENCES insurer_remittances(id),
  CONSTRAINT fk_ri_ap FOREIGN KEY (payable_id) REFERENCES premium_payables(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS commissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  dn_cn_id BIGINT UNSIGNED NOT NULL,
  insurer_id BIGINT UNSIGNED NOT NULL,
  commission_type_id BIGINT UNSIGNED NULL,
  gross_commission DECIMAL(18,2) NOT NULL,
  tax_withheld DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  net_commission DECIMAL(18,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'ACCRUED',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comm_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_comm_dncn FOREIGN KEY (dn_cn_id) REFERENCES debit_credit_notes(id),
  CONSTRAINT fk_comm_insurer FOREIGN KEY (insurer_id) REFERENCES insurance_companies(id),
  CONSTRAINT fk_comm_type FOREIGN KEY (commission_type_id) REFERENCES commission_types(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS operational_expenses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  expense_number VARCHAR(50) NOT NULL,
  expense_date DATE NOT NULL,
  coa_id BIGINT UNSIGNED NOT NULL,
  bank_account_id BIGINT UNSIGNED NOT NULL,
  description VARCHAR(255) NOT NULL,
  amount DECIMAL(18,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  approved_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_exp_num (company_id, expense_number),
  CONSTRAINT fk_exp_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_exp_coa FOREIGN KEY (coa_id) REFERENCES chart_of_accounts(id),
  CONSTRAINT fk_exp_bank FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bank_transactions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  bank_account_id BIGINT UNSIGNED NOT NULL,
  tx_date DATE NOT NULL,
  direction ENUM('IN','OUT') NOT NULL,
  amount DECIMAL(18,2) NOT NULL,
  source_module VARCHAR(40) NOT NULL,
  source_ref_id BIGINT UNSIGNED NULL,
  description VARCHAR(255) NULL,
  is_reconciled TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_btx_bank_date (company_id, bank_account_id, tx_date),
  CONSTRAINT fk_btx_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_btx_bank FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bank_reconciliations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  bank_account_id BIGINT UNSIGNED NOT NULL,
  statement_date DATE NOT NULL,
  statement_balance DECIMAL(18,2) NOT NULL,
  book_balance DECIMAL(18,2) NOT NULL,
  variance_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  approved_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT UNSIGNED NOT NULL,
  CONSTRAINT fk_brec_company FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT fk_brec_bank FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
