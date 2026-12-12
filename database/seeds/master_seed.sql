-- MASTER REFERENCE SEED (NON-TEST DATA)
INSERT IGNORE INTO companies (id, code, name, legal_name, is_active)
VALUES (1, 'IIBMS-HQ', 'IIBMS Brokerage', 'PT Pialang Asuransi (Placeholder Legal Name)', 1);

INSERT IGNORE INTO currencies (code, name, symbol, is_active) VALUES
('IDR', 'Indonesian Rupiah', 'Rp', 1),
('USD', 'US Dollar', '$', 1);

INSERT IGNORE INTO lines_of_business (company_id, code, name, is_pilot, is_active) VALUES
(1, 'MOTOR', 'Motor Vehicle Insurance', 1, 1),
(1, 'PROPERTY', 'Property Insurance', 1, 1);

INSERT IGNORE INTO roles (company_id, code, name, description) VALUES
(1, 'CEO', 'CEO / Management', 'Executive access and high-value approval'),
(1, 'SYS_ADMIN', 'System Administrator', 'Master data, user, and RBAC administration'),
(1, 'UW_STAFF', 'Underwriting Staff (Maker)', 'Risk registration, quotation, policy draft'),
(1, 'UW_HEAD', 'Underwriting Head (Approver)', 'Quotation and placement approval'),
(1, 'FIN_STAFF', 'Finance Staff (Maker)', 'Collection, expense, remittance draft'),
(1, 'FIN_MGR', 'Finance Manager (Approver)', 'Remittance and reconciliation approval'),
(1, 'ACC_MGR', 'Accounting Manager', 'Journal posting, reversal, period lock'),
(1, 'CLM_OFF', 'Claims Officer', 'Claim registration and settlement tracking');

INSERT IGNORE INTO permissions (code, module, resource, action, description) VALUES
('master.view', 'master', 'all', 'view', 'View master data'),
('master.manage', 'master', 'all', 'manage', 'Create/update/toggle master data'),
('uw.create', 'underwriting', 'all', 'create', 'Create risks, quotations, policies'),
('uw.approve', 'underwriting', 'placement', 'approve', 'Approve quotations and placements'),
('finance.create', 'finance', 'all', 'create', 'Create DN/CN, collections, remittance drafts'),
('finance.approve', 'finance', 'remittance', 'approve', 'Approve remittances and adjustments'),
('accounting.post', 'accounting', 'journal', 'post', 'Post and reverse accounting journals'),
('accounting.lock', 'accounting', 'period', 'lock', 'Lock accounting periods'),
('claims.manage', 'claims', 'all', 'manage', 'Register and process claims'),
('audit.view', 'audit', 'logs', 'view', 'View immutable audit trail');

INSERT IGNORE INTO system_settings (company_id, setting_key, setting_value, is_placeholder, description) VALUES
(1, 'DOC_NUMBERING_FORMAT', '{PREFIX}-{YYYY}{MM}-{SEQ}', 1, '[PLACEHOLDER-01] Format penomoran dokumen'),
(1, 'REMITTANCE_MODE', 'NET_REMITTANCE', 1, '[PLACEHOLDER-04] GROSS_REMITTANCE atau NET_REMITTANCE'),
(1, 'COMMISSION_VAT_RATE', '0.11', 1, '[PLACEHOLDER-04] Tarif PPN Komisi sesuai regulasi'),
(1, 'COMMISSION_WHT_RATE', '0.02', 1, '[PLACEHOLDER-04] Tarif PPh 23 Komisi sesuai regulasi');
