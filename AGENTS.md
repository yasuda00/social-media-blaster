## shadcn/ui MCP — components are registry-driven

The `shadcn` MCP server is installed for this project (`npx -y shadcn@latest mcp`). Use it instead of guessing component APIs or hand-writing primitives.

- `mcp__shadcn__search_items_in_registries` / `list_items_in_registries` — find a component or block by name.
- `mcp__shadcn__view_items_in_registries` — full source, dependencies and file targets for an item.
- `mcp__shadcn__get_add_command_for_items` — the exact `npx shadcn@latest add …` command to run.

Setup already done: `components.json` exists (`style: base-nova`, base color `neutral`, CSS variables, `@/` alias, Tailwind v4 via `app/globals.css`), `lib/utils.ts` re-exports `cn`, and `components/ui/button.tsx` is the installed example. Add new primitives with the CLI so `components.json` stays authoritative; never hand-copy registry source.

Note `@/lib/utils` exports `cn` from the `cn` package in this scaffold — import `cn` from `@/lib/utils` as usual.

## Supabase MCP — project `bosokktvctxfdcclsajc`

Supabase is connected via the `supabase` connector (account `supabase_mosker-versta`). Treat the database as the source of truth for schema — inspect it before writing queries or types.

- `connectors__supabase__RUN_READ_ONLY_QUERY` — read-only SQL; every entity must be schema-qualified (`public.posts`, not `posts`).
- `connectors__supabase__GET_TABLE_SCHEMAS` — columns, types and keys for a set of tables.
- `connectors__supabase__APPLY_A_MIGRATION` — DDL/DML against the project; pass a descriptive migration name plus rollback SQL.
- `connectors__supabase__SELECT_FROM_TABLE` / `GET_DATABASE_OPENAPI` — PostgREST access and the current REST surface.

The OAuth token cannot list projects (`LIST_ALL_PROJECTS` returns 403 and needs a Personal Access Token); address the project by ref `bosokktvctxfdcclsajc` directly. Project URL is `https://bosokktvctxfdcclsajc.supabase.co`.

## Drizzle ORM — the app's database access layer

Schema changes and queries go through Drizzle, not raw SQL strings. The connector above stays the read-only inspection path.

- `lib/db/index.ts` — `db` client (`drizzle-orm/postgres-js` + `postgres`, `prepare: false`), reads `DATABASE_URL`.
- `lib/db/schema.ts` — single schema file; `drizzle.config.ts` points here and outputs SQL to `./drizzle`.
- `DATABASE_URL` lives in the gitignored `.env` (shape in `.env.example`). Use the **session pooler** URL (`...pooler.supabase.com:5432`, user `postgres.bosokktvctxfdcclsajc`) for both runtime and migrations; the direct `db.<ref>.supabase.co` host is IPv6-only.
- `npm run db:check` — round-trips `select 1` through the real client. `db:generate` / `db:push` / `db:studio` wrap drizzle-kit. Pushing DDL to the hosted project needs approval first.
- Supabase API keys (`sb_publishable_*`, `sb_secret_*`, anon/service_role JWTs) are PostgREST credentials, **not** the Postgres password — they fail at Postgres auth.

## Next.js DevTools MCP — query the running app, not your memory

The `next-devtools` MCP server is connected. Next.js 16 exposes an MCP endpoint at `/_next/mcp` automatically when `npm run dev` runs, so these tools only do something while a dev server is up.

- `mcp__next_devtools__nextjs_docs` — returns the bundled docs path for the **installed** version (`node_modules/next/dist/docs/`). Call it before answering Next.js questions; do not use training-data Next.js knowledge.
- `mcp__next_devtools__nextjs_index` — lists running dev servers and their live tools. Auto-discovery can fail on Windows; if it returns none, call it again with `port: 3000`.
- `mcp__next_devtools__nextjs_call(port, toolName, args?)` — invokes a server tool. Verified working: `get_project_metadata`, `get_routes`, `get_errors`, `get_logs`, `get_page_metadata`, `get_compilation_issues`, `compile_route`, `get_request_insights`, `get_server_action_by_id`. Omit `args` for no-arg tools.
- `mcp__next_devtools__browser_eval` — points at the `agent-browser` CLI for real browser checks.

Gotcha: `get_errors` and `get_page_metadata` return "No browser sessions connected" until a browser has loaded the app — that is a missing session, not a clean bill of health. `get_routes` and `get_compilation_issues` work without one.

## Context7 MCP — use it before writing library code

This project has the Context7 MCP server connected. Never answer from memory about a library, SDK, framework, API, or CLI when Context7 can provide the current version-accurate docs.

Workflow:

1. `mcp__context7__resolve_library_id` — turn a name into a Context7 library ID (`/org/project`). Skip if the ID is already known.
2. `mcp__context7__query_docs` — fetch the docs/snippets for that ID, passing the concrete question as `query`.
3. Cite what you used, and prefer the fetched API over stale training-data assumptions.

Also available: `mcp__context7__list_resources` / `mcp__context7__read_resource` for deep links, `mcp__context7__list_prompts` / `mcp__context7__get_prompt` for canned doc prompts.

Next.js in this repo is not the Next.js in training data — pair this with `node_modules/next/dist/docs/` (and `mcp__next_devtools__nextjs_docs`) before writing any Next.js code.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
