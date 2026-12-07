CREATE INDEX vpn_capability_claims_target_idx
  ON vpn_capability_claims (variant_id, release_id, protocol, feature);
