-- PHASE 4 SEED: OPERATIONAL USERS, ROLE PERMISSIONS, PILOT MASTER DATA & [TEST DATA]
SET NAMES utf8mb4;

-- 1. Operational Users (Default Password: Admin@IIBMS2026!)
INSERT INTO users (id, company_id, username, email, full_name, password_hash, failed_login_attempts, locked_until, is_active) VALUES
(1, 1, 'ceo', 'ceo@iibms.local', 'CEO / Project Owner', '$2b$12$9w.YOLZpNTh3zWG9t9Z49.ZBh6F2.bVCV6g0dH4/oCSduUtaxjzwW', 0, NULL, 1),
(2, 1, 'admin', 'admin@iibms.local', 'System Administrator', '$2b$12$9w.YOLZpNTh3zWG9t9Z49.ZBh6F2.bVCV6g0dH4/oCSduUtaxjzwW', 0, NULL, 1),
(3, 1, 'uw_staff', 'uw.staff@iibms.local', 'Budi Santoso (UW Staff - Maker)', '$2b$12$9w.YOLZpNTh3zWG9t9Z49.ZBh6F2.bVCV6g0dH4/oCSduUtaxjzwW', 0, NULL, 1),
(4, 1, 'uw_head', 'uw.head@iibms.local', 'Siti Rahmawati (UW Head - Approver)', '$2b$12$9w.YOLZpNTh3zWG9t9Z49.ZBh6F2.bVCV6g0dH4/oCSduUtaxjzwW', 0, NULL, 1)
ON DUPLICATE KEY UPDATE
  password_hash = VALUES(password_hash),
  failed_login_attempts = 0,
  locked_until = NULL,
  is_active = 1;

-- 2. Map Users to Roles
INSERT IGNORE INTO user_roles (user_id, role_id)
SELECT 1, id FROM roles WHERE company_id = 1 AND code = 'CEO';
INSERT IGNORE INTO user_roles (user_id, role_id)
SELECT 2, id FROM roles WHERE company_id = 1 AND code = 'SYS_ADMIN';
INSERT IGNORE INTO user_roles (user_id, role_id)
SELECT 3, id FROM roles WHERE company_id = 1 AND code = 'UW_STAFF';
INSERT IGNORE INTO user_roles (user_id, role_id)
SELECT 4, id FROM roles WHERE company_id = 1 AND code = 'UW_HEAD';

-- 3. Map Roles to Permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.company_id = 1 AND r.code IN ('CEO', 'SYS_ADMIN');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN ('master.view', 'master.manage', 'uw.create')
WHERE r.company_id = 1 AND r.code = 'UW_STAFF';

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.code IN ('master.view', 'master.manage', 'uw.create', 'uw.approve', 'audit.view')
WHERE r.company_id = 1 AND r.code = 'UW_HEAD';

-- 4. Master Data Pilot: Coverages (Motor & Property)
INSERT IGNORE INTO coverages (company_id, lob_id, code, name, is_extension, is_active)
SELECT 1, id, 'COMP', 'Comprehensive (All Risk)', 0, 1 FROM lines_of_business WHERE company_id = 1 AND code = 'MOTOR';
INSERT IGNORE INTO coverages (company_id, lob_id, code, name, is_extension, is_active)
SELECT 1, id, 'TLO', 'Total Loss Only (TLO)', 0, 1 FROM lines_of_business WHERE company_id = 1 AND code = 'MOTOR';
INSERT IGNORE INTO coverages (company_id, lob_id, code, name, is_extension, is_active)
SELECT 1, id, 'RSMDCC', 'Riot, Strike, Malicious Damage & Civil Commotion', 1, 1 FROM lines_of_business WHERE company_id = 1 AND code = 'MOTOR';
INSERT IGNORE INTO coverages (company_id, lob_id, code, name, is_extension, is_active)
SELECT 1, id, 'FLOOD', 'Typhoon, Storm, Flood & Water Damage', 1, 1 FROM lines_of_business WHERE company_id = 1 AND code = 'MOTOR';
INSERT IGNORE INTO coverages (company_id, lob_id, code, name, is_extension, is_active)
SELECT 1, id, 'TPL', 'Third Party Liability (Tanggung Jawab Hukum Pihak Ketiga)', 1, 1 FROM lines_of_business WHERE company_id = 1 AND code = 'MOTOR';
INSERT IGNORE INTO coverages (company_id, lob_id, code, name, is_extension, is_active)
SELECT 1, id, 'PAR', 'Property All Risks (PAR)', 0, 1 FROM lines_of_business WHERE company_id = 1 AND code = 'PROPERTY';
INSERT IGNORE INTO coverages (company_id, lob_id, code, name, is_extension, is_active)
SELECT 1, id, 'FLEXAS', 'Fire, Lightning, Explosion, Aircraft Impact & Smoke', 0, 1 FROM lines_of_business WHERE company_id = 1 AND code = 'PROPERTY';

-- 5. Master Data Pilot: Vehicle Brands, Vehicle Types, Property Types, Construction Classes, Occupations, Document Types
INSERT IGNORE INTO vehicle_brands (company_id, name, is_active) VALUES
(1, 'Toyota', 1), (1, 'Honda', 1), (1, 'Mitsubishi', 1), (1, 'Daihatsu', 1), (1, 'Suzuki', 1), (1, 'Hino', 1);

INSERT IGNORE INTO vehicle_types (company_id, code, name, is_active) VALUES
(1, 'SEDAN', 'Sedan', 1),
(1, 'MPV', 'Multi Purpose Vehicle (MPV)', 1),
(1, 'SUV', 'Sport Utility Vehicle (SUV)', 1),
(1, 'PICKUP', 'Pick Up / Box', 1),
(1, 'TRUCK', 'Truck / Commercial Heavy', 1);

INSERT IGNORE INTO property_types (company_id, code, name, is_active) VALUES
(1, 'OFFICE', 'Gedung Perkantoran', 1),
(1, 'WAREHOUSE', 'Gudang Penyimpanan', 1),
(1, 'FACTORY', 'Pabrik / Kawasan Industri', 1),
(1, 'SHOPHOUSE', 'Rumah Toko (Ruko)', 1),
(1, 'RESIDENCE', 'Rumah Tinggal', 1);

INSERT IGNORE INTO construction_classes (company_id, code, name, description, is_active) VALUES
(1, 'CLASS_1', 'Kelas Konstruksi I', 'Dinding, lantai, dan rangka atap seluruhnya dari bahan tidak mudah terbakar', 1),
(1, 'CLASS_2', 'Kelas Konstruksi II', 'Dinding tidak mudah terbakar dengan penutup atap bahan tertentu sesuai standar OJK', 1),
(1, 'CLASS_3', 'Kelas Konstruksi III', 'Konstruksi selain Kelas I dan II', 1);

INSERT IGNORE INTO occupations (company_id, code, name, is_active) VALUES
(1, '2976', 'Perkantoran / Administrasi Umum', 1),
(1, '2934', 'Gudang Penyimpanan Barang Tidak Berbahaya', 1),
(1, '2911', 'Pertokoan / Ruko Ritel', 1),
(1, '2901', 'Rumah Tinggal / Residensial', 1);

INSERT IGNORE INTO document_types (company_id, code, name, module, is_active) VALUES
(1, 'QUOT', 'Quotation Slip / Penawaran', 'UNDERWRITING', 1),
(1, 'SLIP', 'Placing Slip', 'UNDERWRITING', 1),
(1, 'CNOTE', 'Cover Note', 'UNDERWRITING', 1),
(1, 'POLICY', 'Policy Schedule / Polis Resmi', 'UNDERWRITING', 1),
(1, 'ENDORSE', 'Endorsement Slip', 'UNDERWRITING', 1),
(1, 'INSPECT', 'Laporan Inspeksi Kendaraan / Survei Risiko', 'UNDERWRITING', 1);

-- 6. [TEST DATA] Sample Insurance Companies & Customers for Live Testing
INSERT IGNORE INTO insurance_companies (company_id, insurer_code, name, ojk_code, npwp, email, phone, address, is_active) VALUES
(1, 'INS-001', '[TEST DATA] PT Asuransi Umum Nusantara', 'OJK-INS-001', '01.234.567.8-001.000', 'uw@nusantara-ins.test', '021-5550101', 'Jl. Jend. Sudirman Kav. 10, Jakarta', 1),
(1, 'INS-002', '[TEST DATA] PT Asuransi Mitra Proteksi', 'OJK-INS-002', '01.234.567.8-002.000', 'uw@mitraproteksi.test', '021-5550102', 'Jl. HR Rasuna Said Kav. 22, Jakarta', 1),
(1, 'INS-003', '[TEST DATA] PT Asuransi Sentra Utama', 'OJK-INS-003', '01.234.567.8-003.000', 'uw@sentrautama.test', '021-5550103', 'Jl. MH Thamrin No. 45, Jakarta', 1);

INSERT IGNORE INTO customers (company_id, customer_code, customer_type, name, id_number, npwp, email, phone, address, kyc_status, is_active, created_by) VALUES
(1, 'CUS-202612-0001', 'CORPORATE', '[TEST DATA] PT Logistik Maju Sejahtera', 'AHU-0012345.AH.01.01', '02.345.678.9-011.000', 'risk@logistikmaju.test', '021-7890123', 'Kawasan Industri Jababeka Blok C-12, Bekasi', 'VERIFIED', 1, 3),
(1, 'CUS-202612-0002', 'INDIVIDUAL', '[TEST DATA] Hendra Wijaya', '3174011205850001', '45.678.901.2-012.000', 'hendra.w@email.test', '081298765432', 'Jl. Melawai Raya No. 88, Jakarta Selatan', 'VERIFIED', 1, 3);
