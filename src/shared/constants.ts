/** Domain vocabulary shared by API and browser. */

export const ROLES = ['admin', 'walidata', 'produsen'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  walidata: 'Walidata (verifikator)',
  produsen: 'Produsen Data',
};

/**
 * Dataset review workflow (inspired by data-governance practice; not an official procedure):
 *   draft ──submit──▶ diajukan ──approve──▶ terbit
 *                        └──request revision──▶ revisi ──submit──▶ diajukan
 * A published dataset stays public on its last approved version while a newer version is under review.
 */
export const DATASET_STATUSES = ['draft', 'diajukan', 'revisi', 'terbit'] as const;
export type DatasetStatus = (typeof DATASET_STATUSES)[number];
export const DATASET_STATUS_LABELS: Record<DatasetStatus, string> = {
  draft: 'Draf',
  diajukan: 'Menunggu verifikasi',
  revisi: 'Perlu revisi',
  terbit: 'Terbit',
};

export const VERSION_STATUSES = ['pending', 'published', 'superseded', 'rejected'] as const;
export type VersionStatus = (typeof VERSION_STATUSES)[number];

export const FREQUENCIES = ['tahunan', 'semesteran', 'triwulanan', 'bulanan', 'sekali'] as const;
export const FREQUENCY_LABELS: Record<(typeof FREQUENCIES)[number], string> = {
  tahunan: 'Tahunan',
  semesteran: 'Semesteran',
  triwulanan: 'Triwulanan',
  bulanan: 'Bulanan',
  sekali: 'Sekali / tidak berkala',
};

export const LICENSES = ['CC-BY-4.0', 'CC0-1.0', 'ODbL-1.0'] as const;
export const LICENSE_LABELS: Record<(typeof LICENSES)[number], string> = {
  'CC-BY-4.0': 'Creative Commons Attribution 4.0',
  'CC0-1.0': 'CC0 1.0 (domain publik)',
  'ODbL-1.0': 'Open Database License 1.0',
};

/** Upload limits (shared by browser pre-check, API and the Python data-check tool). */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 5000;
export const MAX_COLUMNS = 40;
export const MAX_CELL_CHARS = 500;
/** Rows are stored in JSON chunks of this size (fewer database round trips through the broker). */
export const CHUNK_ROWS = 200;

export const PAGE_SIZE = 12;
export const PREVIEW_PAGE_SIZE = 50;
