# CircleCI run policy

Feature branches build only with an open pull request, and newer commits cancel outdated branch workflows (provider settings).

Full checks run for pull requests. The default branch does not repeat the same work after merge; direct pushes require local verification first.

Set the `force_full` pipeline parameter to `true` to request a complete manual run, including on the default branch.

A narrow documentation-only diff runs whitespace and conflict-marker checks, then stops before installing dependencies or running the app suite. Source, configuration, lockfiles, unknown paths, renamed source files, missing baselines and mixed edits run every check. The job still starts briefly to inspect its diff.

The full job installs with `yarn install --frozen-lockfile`, then runs `yarn test` (Vitest), `yarn lint` (ESLint flat config, guarded so a missing `eslint.config.*` fails the job) and `yarn build`.

Regression checks: `yarn test:ci-gate` for the run gate, and `tests/ci-lint-guard.test.js` (part of `yarn test`) for the lint guard.
