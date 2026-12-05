-- Speed up the receptionist directory lookup without changing its matching rules.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Ignore-case substring search is generated as upper(full_name) LIKE upper(...).
CREATE INDEX ix_patient_profiles_full_name_trgm
    ON patient_profiles USING GIN (upper(full_name) gin_trgm_ops);

-- Phone lookups are canonical prefixes (for example +84912), so keep them indexable.
CREATE INDEX ix_patient_profiles_phone_prefix
    ON patient_profiles (phone_canonical text_pattern_ops);
