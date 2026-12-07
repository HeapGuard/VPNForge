BEGIN;

CREATE ROLE vpnforge_catalog_reader NOLOGIN;
CREATE ROLE vpnforge_catalog_importer NOLOGIN;

GRANT USAGE ON SCHEMA public TO vpnforge_catalog_reader, vpnforge_catalog_importer;

GRANT SELECT (id, name) ON public.manufacturers TO vpnforge_catalog_reader;
GRANT SELECT (id, manufacturer_id, name) ON public.router_models TO vpnforge_catalog_reader;
GRANT SELECT (model_id, alias) ON public.router_aliases TO vpnforge_catalog_reader;
GRANT SELECT (id, model_id, revision, region) ON public.router_variants TO vpnforge_catalog_reader;
GRANT SELECT (id, name) ON public.firmware_families TO vpnforge_catalog_reader;
GRANT SELECT (id, family_id, version) ON public.firmware_releases TO vpnforge_catalog_reader;
GRANT SELECT (variant_id, release_id) ON public.router_firmware TO vpnforge_catalog_reader;
GRANT SELECT (id, url, title) ON public.catalog_sources TO vpnforge_catalog_reader;
GRANT SELECT (id, variant_id, release_id, source_id, protocol, feature, setup_method, status, evidence, checked_on)
  ON public.vpn_capability_claims TO vpnforge_catalog_reader;

GRANT SELECT, INSERT ON public.manufacturers, public.router_models, public.router_aliases,
  public.router_variants, public.firmware_families, public.firmware_releases, public.router_firmware,
  public.catalog_sources, public.vpn_capability_claims, public.catalog_import_records
  TO vpnforge_catalog_importer;

GRANT USAGE ON SEQUENCE public.manufacturers_id_seq, public.router_models_id_seq, public.router_variants_id_seq,
  public.firmware_families_id_seq, public.firmware_releases_id_seq, public.catalog_sources_id_seq,
  public.vpn_capability_claims_id_seq TO vpnforge_catalog_importer;

COMMIT;
