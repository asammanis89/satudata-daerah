import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeTable, parseCsv } from '../src/shared/table';

/**
 * The TypeScript validator (used by the portal) and the Python tool (used offline) must agree.
 * Skipped automatically when no Python interpreter is available.
 */
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version']).status === 0);
const samples = readdirSync(join(import.meta.dirname, '..', 'samples')).filter((f) => f.endsWith('.csv'));

describe.skipIf(!python)('TypeScript ↔ Python validator parity', () => {
  for (const file of samples) {
    it(`gives the same verdict for samples/${file}`, () => {
      const path = join(import.meta.dirname, '..', 'samples', file);
      const ts = analyzeTable(parseCsv(readFileSync(path, 'utf8')));
      const run = spawnSync(python!, ['-I', join(import.meta.dirname, '..', 'tools', 'datacheck.py'), path, '--json'], { encoding: 'utf8' });
      const py = JSON.parse(run.stdout);
      expect(py.errors.map((e: any) => e.code)).toEqual(ts.errors.map((e) => e.code));
      expect(py.warnings.map((w: any) => w.code).sort()).toEqual(ts.warnings.map((w) => w.code).sort());
      expect(py.columns.map((c: any) => [c.key, c.type, c.nulls])).toEqual(ts.columns.map((c) => [c.key, c.type, c.nulls]));
      expect(py.stats).toEqual(ts.stats);
      expect(py.quality).toBe(ts.quality);
    });
  }
});
