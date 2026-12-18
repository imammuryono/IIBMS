ALTER TABLE policy_endorsements
  ADD COLUMN endorsement_type VARCHAR(30) NOT NULL DEFAULT 'NON_FINANCIAL',
  ADD COLUMN financial_type VARCHAR(30) NULL;
