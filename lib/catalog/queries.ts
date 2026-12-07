export const pageSize = 10;

export const searchRouters = `
  SELECT m.id::text, m.name AS model, vendor.name AS manufacturer
  FROM router_models m
  JOIN manufacturers vendor ON vendor.id = m.manufacturer_id
  WHERE strpos(lower(vendor.name || ' ' || m.name), lower($1)) > 0
     OR EXISTS (
       SELECT 1 FROM router_aliases a
       WHERE a.model_id = m.id
         AND strpos(lower(vendor.name || ' ' || a.alias), lower($1)) > 0
     )
  ORDER BY lower(vendor.name), lower(m.name), m.id
  LIMIT $2 OFFSET $3
`;

export const routerDetails = `
  SELECT m.id::text, m.name AS model, vendor.name AS manufacturer,
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', v.id::text,
        'revision', v.revision,
        'region', v.region,
        'firmwares', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', r.id::text, 'family', f.name, 'version', r.version,
            'claims', COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'protocol', c.protocol, 'feature', c.feature, 'setupMethod', c.setup_method,
                'status', c.status, 'evidence', c.evidence, 'checkedOn', c.checked_on,
                'sourceTitle', s.title, 'sourceUrl', s.url
              ) ORDER BY c.checked_on DESC, c.id)
              FROM vpn_capability_claims c
              JOIN catalog_sources s ON s.id = c.source_id
              WHERE c.variant_id = v.id AND c.release_id = r.id
            ), '[]'::jsonb)
          ) ORDER BY f.name, r.version, r.id)
          FROM router_firmware rf
          JOIN firmware_releases r ON r.id = rf.release_id
          JOIN firmware_families f ON f.id = r.family_id
          WHERE rf.variant_id = v.id
        ), '[]'::jsonb)
      ) ORDER BY v.revision, v.region, v.id)
      FROM router_variants v WHERE v.model_id = m.id
    ), '[]'::jsonb) AS variants
  FROM router_models m
  JOIN manufacturers vendor ON vendor.id = m.manufacturer_id
  WHERE m.id = $1::bigint
`;
