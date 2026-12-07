import { z } from "zod";

export const maxImportBytes = 1024 * 1024;

const text = (max: number) => z.string().trim().min(1).max(max)
  .refine((value) => !/[\x00-\x1f\x7f]/u.test(value), "Control characters are not allowed");
const slug = z.string().trim().toLowerCase().max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const entity = z.strictObject({ slug, name: text(120) });
const claim = z.strictObject({
  protocol: slug,
  feature: slug,
  setupMethod: slug.nullable().default(null),
  status: z.enum(["supported", "unsupported", "unknown"]),
  evidence: z.enum(["manufacturer", "community", "hardware_test"]),
  checkedOn: z.iso.date(),
  notes: text(1000).nullable().default(null),
});
const sourceUrl = z.string().trim().max(2048).transform((value, context) => {
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    context.addIssue({ code: "custom", message: "Expected an HTTPS reference without credentials, query or fragment" });
    return z.NEVER;
  }
  return url.href;
});

export const importBatchSchema = z.strictObject({
  version: z.literal(1),
  source: z.strictObject({ url: sourceUrl, title: text(160) }),
  records: z.array(z.strictObject({
    manufacturer: entity,
    model: entity,
    aliases: z.array(text(120)).max(25).default([]),
    revision: text(80).nullable().default(null),
    region: text(80).nullable().default(null),
    firmware: z.strictObject({ family: text(120), version: text(80) }).nullable().default(null),
    claims: z.array(claim).max(25).default([]),
  }).superRefine((entry, context) => {
    if (!entry.firmware && entry.claims.length) {
      context.addIssue({ code: "custom", path: ["claims"], message: "Claims require a firmware release" });
    }
  })).min(1).max(200),
});

export type ImportBatch = z.infer<typeof importBatchSchema>;
