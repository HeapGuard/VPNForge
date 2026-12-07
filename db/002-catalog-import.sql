BEGIN;

CREATE TABLE catalog_import_records (
  fingerprint text PRIMARY KEY CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  source_id bigint NOT NULL REFERENCES catalog_sources,
  variant_id bigint NOT NULL REFERENCES router_variants,
  release_id bigint REFERENCES firmware_releases,
  record jsonb NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
