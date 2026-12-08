import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

// Exercise the actual hosted command with CircleCI's Bash error handling.
const root = path.dirname(fileURLToPath(import.meta.url));
const config = fs.readFileSync(path.join(root, '../.circleci/config.yml'), 'utf8');
const command = config.split('command: |')[1].split(/\r?\n {6}- run:/)[0]
  .split(/\r?\n/).map(line => line.replace(/^ {12}/, '')).join('\n');
const formats = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', 'eslint.config.mts', 'eslint.config.cts'];

function runGuard(filename, lintStatus = 0) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'slotwise-lint-guard-'));
  try {
    if (filename) fs.writeFileSync(path.join(cwd, filename), 'export default [];\n');
    return spawnSync('bash', ['-e', '-o', 'pipefail', '-c',
      `yarn() { echo "lint invoked: $*"; return ${lintStatus}; }\n${command}`],
    { cwd, encoding: 'utf8' });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

test.each(formats)('runs lint when only %s exists', filename => {
  const result = runGuard(filename);
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('lint invoked: lint');
});

test('fails closed without a supported config', () => {
  const result = runGuard('.eslintrc.json');
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Missing ESLint flat configuration');
  expect(result.stdout).not.toContain('lint invoked');
});

test('propagates genuine lint failures', () => {
  expect(runGuard('eslint.config.mjs', 7).status).toBe(7);
});
