# Contributing

Thanks for helping improve TerpsDining. This guide covers the workflow; the [README](../README.md#quick-start) covers local setup, and [AGENTS.md](../AGENTS.md) lists commands and conventions in more detail.

## Setup

Follow the [README quick start](../README.md#quick-start). The scraper is optional; see [scraper.md](scraper.md) for its setup.

## Workflow

1. Fork the repository and create a branch from `main`.
2. Make a focused change. Keep unrelated cleanup out of the same pull request.
3. Open a pull request against `main`. Describe what changed and why, and how you checked it.

## Required checks

Run these before opening a pull request:

```sh
bun run lint
bun run typecheck
bun run test
bun run build
```

If you changed the scraper, also run these from `scraper/`:

```sh
uv run --frozen ruff check
uv run --frozen pytest
```

CI runs the same commands on every push and pull request.

## Guidelines

- **UI changes** follow [design.md](design.md). Reuse the existing primitives and recipes instead of adding new styles. Attach screenshots at 390px wide and at desktop width, and include dark mode when the change affects color.
- **Database changes** are new timestamped files in `supabase/migrations/`. Never edit a migration that has already been applied. Regenerate the types with `bun run db:types`.
- **Scraper changes** need tests that use saved fixtures in `scraper/tests/fixtures/`. Tests must not call the live UMD sites or Supabase.
- **Secrets** never belong in source, in commits, or in `VITE_` variables. Keep `.env*` files local.
- **Documentation** that describes behavior, commands, or configuration is updated in the same pull request.

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). Pull request titles use the same header format, because a squash merge turns the title into the commit header.

```text
type(scope): description

- Optional body bullet
- Another bullet, wrapped at 72 characters with continuation lines
  indented two spaces
```

**Header**

- The whole header is at most 72 characters.
- The description is imperative ("add", not "added" or "adds"), starts lowercase, and has no trailing period or `;`. Proper nouns, acronyms, and code names keep their case (UMD, Supabase, README, `DatePager`).
- A header names one primary change. List any other parts in the body.

**Types**

| Type | Use for |
|---|---|
| `feat` | New or changed user-visible behavior, content, or UI, including visual redesigns and removing UI |
| `fix` | Correcting broken or wrong behavior |
| `perf` | Speed, payload, or request-count improvements |
| `refactor` | Restructuring code with no behavior change |
| `docs` | README, `docs/`, `AGENTS.md`, and comment-only changes |
| `test` | Adding or changing tests only |
| `build` | Dependencies, lockfiles, and build or package configuration |
| `ci` | `.github/workflows/` |
| `chore` | Repository housekeeping such as `.gitignore` |
| `revert` | Reverting an earlier commit |

Do not use `style`, because it is easily confused with CSS. Visual changes are `feat` or `fix`.

**Scopes** are optional. Use at most one, from this list, and omit the scope when a change spans several areas.

| Scope | Area |
|---|---|
| `home` | Home page |
| `hall` | Hall pages, hall maps, and the meal switcher |
| `item` | Item pages, nutrition, ingredients, recipes, and item history |
| `search` | Search page and the A–Z directory |
| `hours` | Hours page and hours display |
| `account` | Sign-in, the account page, and favorites |
| `plate` | Plate nutrition calculator |
| `ui` | Shared shell, theme, nav, footer, primitives, and icons |
| `seo` | Titles, meta descriptions, canonicals, sitemap, and structured data |
| `scraper` | `scraper/` |
| `db` | `supabase/` migrations and configuration |
| `api` | Vercel functions in `api/` |
| `deps` | Dependency updates, used with `build` |

**Body** is optional. Add it after one blank line as `- ` bullets that start with a capital letter and have no trailing period. Explain what changed and why. Small single-purpose changes need no body.

**Reverts** use `revert: <header of the reverted commit>` with the body `This reverts commit <full SHA>.`, which `git revert` produces once you edit the header.

Dependabot commits keep the messages Dependabot generates.

## Questions

Open a GitHub issue for questions about the code, the design, or the project. For security problems, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
