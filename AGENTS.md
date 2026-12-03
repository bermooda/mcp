# Agent guide — @bermooda/mcp

## Releases and commit messages

Publishing is automated by
[release-please](https://github.com/googleapis/release-please) on every push to
`master` (see `.github/workflows/publish.yml` and
`release-please-config.json`). **Commit subjects and PR titles must use
[Conventional Commits](https://www.conventionalcommits.org/)** so the correct
semver bump (or no release) is chosen.

### How it works

1. Merge conventional commits to `master`.
2. release-please opens or updates a **Release PR** (version bump +
   `CHANGELOG.md` + `package.json` / `package-lock.json`).
3. Merge that Release PR → GitHub Release/tag is created and the package is
   published to npm (OIDC trusted publishing).

### Format

```
<type>(optional-scope): <short description>

[optional body]

[optional footer(s)]
```

- Imperative mood, lowercase description, no trailing period
- Keep the subject ≤ ~72 characters
- Breaking changes: **not marked before v1.0.** This package is below 1.0.0, so
  do not use `!` (`feat!: …`) or a `BREAKING CHANGE:` footer, even for breaking
  changes. Describe the break in the PR body and the changelog/upgrade notes
  instead. `release-please-config.json` sets `bump-minor-pre-major: true` as a
  safety net, so a stray marker bumps the minor version, never to 1.0.0. 1.0.0
  is a deliberate decision, released with a `Release-As: 1.0.0` footer.

### Types and release impact

These match `release-please-config.json` changelog sections. Prefer the most
accurate type for the change.

| Type       | When to use                                      | Release |
| ---------- | ------------------------------------------------ | ------- |
| `feat`     | New user-facing capability                       | minor   |
| `fix`      | Bug fix                                          | patch   |
| `perf`     | Performance improvement                          | patch   |
| `revert`   | Revert a previous commit                         | patch   |
| `docs`     | Docs only                                        | none    |
| `style`    | Formatting / lint noise (no behavior change)     | none    |
| `chore`    | Maintenance, deps, tooling that is not a release | none    |
| `refactor` | Internal restructure, no behavior change         | none    |
| `test`     | Tests only                                       | none    |
| `build`    | Build system / packaging                         | none    |
| `ci`       | CI / GitHub Actions / release workflow           | none    |

Examples:

```text
feat: add customer search MCP tool
fix(http): honor BERMOODA_MCP_PORT override
ci: switch publishing to release-please
chore: bump oxlint
docs: document conventional commits for agents
```

### PR / squash-merge titles

If the PR is squash-merged, **the squash commit subject is what release-please
sees**. Titles must also be Conventional Commits (`feat: …`, `fix: …`, etc.).
Do not use titles like “Update publish workflow” or “Address review feedback”.

### Do not version manually

- Do **not** run `npm version`, edit `"version"` in `package.json` for releases,
  or push `v*` tags by hand.
- Do **not** put release notes or version bumps in feature commits;
  release-please owns that via the Release PR (and updates
  `.release-please-manifest.json`).

### npm package contents

`package.json` `"files"` is a whitelist: only `src/`, `examples/`, `README.md`,
and `LICENSE` are published (plus `package.json`). Do not add design docs,
tests, workflows, agent rules, or release config to `"files"` unless they are
required at runtime.

### Choosing the type when unsure

1. User-visible new behavior → `feat`
2. User-visible broken behavior fixed → `fix`
3. Only workflows/docs/tests/tooling → `ci` / `docs` / `test` / `chore`
4. Behavior-neutral code move → `refactor`

If a change mixes a feature and chores, prefer **`feat`** (or **`fix`**) so a
release happens; keep the subject focused on the user-facing part.
