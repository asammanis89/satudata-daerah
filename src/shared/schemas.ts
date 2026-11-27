import { z } from 'zod';
import { DATASET_STATUSES, FREQUENCIES, LICENSES, ROLES } from './constants';

const trimmed = (min: number, max: number) =>
  z.string().trim().min(min, min > 1 ? `Minimal ${min} karakter.` : 'Wajib diisi.').max(max, `Maksimal ${max} karakter.`);
const optionalText = (max: number) =>
  z.string().trim().max(max, `Maksimal ${max} karakter.`).optional().nullable().transform((v) => (v ? v : null));
const bool = z
  .union([z.boolean(), z.literal('true'), z.literal('false'), z.literal('on'), z.literal('1'), z.literal('0'), z.literal('')])
  .optional()
  .transform((v) => v === true || v === 'true' || v === 'on' || v === '1');
const id = z.coerce.number().int().positive('Wajib dipilih.');
const email = z.string().trim().toLowerCase().email('Format email tidak valid.').max(150);
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD.');

const year = z.coerce.number().int().min(1900, 'Tahun tidak wajar.').max(2100, 'Tahun tidak wajar.');

export const loginSchema = z.object({ email, password: z.string().min(1, 'Wajib diisi.').max(200) });

/** Dataset metadata, loosely modelled on DCAT fields (title, description, theme, publisher, keyword, license, temporal, spatial). */
export const datasetSchema = z
  .object({
    title: trimmed(8, 200),
    description: trimmed(30, 3000),
    topic_id: id,
    organization_id: id.optional(), // producers are bound to their own organization server-side
    keywords: z
      .string()
      .trim()
      .max(300)
      .transform((v) => [...new Set(v.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean))].slice(0, 10).join(', '))
      .refine((v) => v.length > 0, 'Isi minimal satu kata kunci.'),
    license: z.enum(LICENSES, { message: 'Pilih lisensi.' }),
    frequency: z.enum(FREQUENCIES, { message: 'Pilih frekuensi pembaruan.' }),
    temporal_start: year,
    temporal_end: year,
    spatial_coverage: trimmed(3, 150),
    unit: optionalText(100),
    source: trimmed(3, 200),
    methodology: optionalText(2000),
  })
  .refine((v) => v.temporal_end >= v.temporal_start, { path: ['temporal_end'], message: 'Tahun akhir sebelum tahun awal.' });

export const reviewSchema = z.object({ note: trimmed(10, 2000) });
export const approveSchema = z.object({ note: optionalText(2000) });

export const catalogFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  topic: z.string().trim().max(60).optional().catch(undefined),
  organization: z.string().trim().max(60).optional().catch(undefined),
  sort: z.enum(['newest', 'popular', 'title']).optional().default('newest').catch('newest'),
  page: z.coerce.number().int().min(1).optional().default(1).catch(1),
  per_page: z.coerce.number().int().min(1).max(100).optional().default(12).catch(12),
});

export const staffFilterSchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  status: z.enum(DATASET_STATUSES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().default(1).catch(1),
});

export const topicSchema = z.object({
  name: trimmed(3, 80),
  description: optionalText(300),
  icon: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, 'Nama ikon Bootstrap Icons, mis. heart-pulse.').default('folder'),
});

export const organizationSchema = z.object({
  name: trimmed(5, 150),
  acronym: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,15}$/, 'Huruf besar/angka, 2–15 karakter.'),
  description: optionalText(500),
});

const passwordRule = z.string().min(8, 'Minimal 8 karakter.').max(100).regex(/[A-Za-z]/, 'Harus mengandung huruf.').regex(/[0-9]/, 'Harus mengandung angka.');

export const userCreateSchema = z.object({
  name: trimmed(3, 100),
  email,
  role: z.enum(ROLES, { message: 'Pilih peran.' }),
  organization_id: z
    .union([z.coerce.number().int().positive(), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v ? Number(v) : null)),
  is_active: bool,
  password: passwordRule,
});
export const userUpdateSchema = userCreateSchema.extend({
  password: z.union([passwordRule, z.literal('')]).optional().transform((v) => (v ? v : null)),
});

export const changePasswordSchema = z
  .object({ current_password: z.string().min(1, 'Wajib diisi.'), password: passwordRule, password_confirmation: z.string() })
  .refine((v) => v.password === v.password_confirmation, { path: ['password_confirmation'], message: 'Konfirmasi tidak sama.' });

export const dataQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).optional().default(100).catch(100),
  offset: z.coerce.number().int().min(0).optional().default(0).catch(0),
});
