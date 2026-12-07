BEGIN;

CREATE TABLE manufacturers (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (btrim(name) <> ''),
  slug text NOT NULL UNIQUE CHECK (btrim(slug) <> '')
);

CREATE TABLE router_models (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  manufacturer_id bigint NOT NULL REFERENCES manufacturers,
  name text NOT NULL CHECK (btrim(name) <> ''),
  slug text NOT NULL CHECK (btrim(slug) <> ''),
  UNIQUE (manufacturer_id, slug)
);

CREATE TABLE router_aliases (
  model_id bigint NOT NULL REFERENCES router_models ON DELETE CASCADE,
  alias text NOT NULL CHECK (btrim(alias) <> ''),
  PRIMARY KEY (model_id, alias)
);

CREATE TABLE router_variants (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  model_id bigint NOT NULL REFERENCES router_models ON DELETE CASCADE,
  revision text CHECK (btrim(revision) <> ''),
  region text CHECK (btrim(region) <> ''),
  UNIQUE NULLS NOT DISTINCT (model_id, revision, region)
);

CREATE TABLE firmware_families (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (btrim(name) <> '')
);

CREATE TABLE firmware_releases (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  family_id bigint NOT NULL REFERENCES firmware_families,
  version text NOT NULL CHECK (btrim(version) <> ''),
  UNIQUE (family_id, version)
);

CREATE TABLE router_firmware (
  variant_id bigint NOT NULL REFERENCES router_variants ON DELETE CASCADE,
  release_id bigint NOT NULL REFERENCES firmware_releases,
  PRIMARY KEY (variant_id, release_id)
);

CREATE TABLE catalog_sources (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  url text NOT NULL UNIQUE CHECK (url ~ '^https?://'),
  title text NOT NULL CHECK (btrim(title) <> '')
);

CREATE TABLE vpn_capability_claims (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  variant_id bigint NOT NULL,
  release_id bigint NOT NULL,
  source_id bigint NOT NULL REFERENCES catalog_sources,
  protocol text NOT NULL CHECK (btrim(protocol) <> ''),
  feature text NOT NULL CHECK (btrim(feature) <> ''),
  setup_method text CHECK (btrim(setup_method) <> ''),
  status text NOT NULL CHECK (status IN ('supported', 'unsupported', 'unknown')),
  evidence text NOT NULL CHECK (evidence IN ('manufacturer', 'community', 'hardware_test')),
  checked_on date NOT NULL,
  notes text,
  FOREIGN KEY (variant_id, release_id) REFERENCES router_firmware ON DELETE CASCADE
);

COMMIT;
