# AGENTS.md

Rules for any coding agent (Claude Code, Codex, Cursor, Copilot, sub-agents) working in `Budget-Managing`. Project layout and commands: `CLAUDE.md`. A sub-repo may have its own `AGENTS.md` or `CLAUDE.md`; read it when you work there. If the rules conflict, the sub-repo wins for code style and commands, and this file wins for tasks, worktrees, docs and delivery.

## Before you start
1. Read your task in `Tasks/` (its folder is its status) and read `Tasks/_inbox/<your-task>/`.
2. Claim the task and work only in its worktree. Follow "Working in parallel" in `Tasks/README.md`.
3. Pick the task's **tier yourself** with the auto picker in `Tasks/PIPELINE.md` and write it into the task file. Never ask the developer to choose. The tier decides which checks run before the task moves on.
4. New feature or unclear scope? Plan first with the `task-planner` skill. It turns the design and requirements into scoped task files in `Tasks/2-todo/`.

Skills live in `.claude/skills/<name>/SKILL.md`. If your tool does not load skills, open the file and follow it.

## Tasks and worktrees

`Tasks/` holds one file per task, and its folder is its status: `1-backlog`, `2-todo`, `3-in-progress`, `4-testing`, `5-done`, `6-deploy`.

- One task = one worktree (`.worktrees/<short-name>/`) = one branch. The repo's main checkout is the final one and is never deleted.
- Task files are named `<Prefix>-<short-name>.md`, with these prefixes: `Backend`, `Frontend`. To start a task, copy `Tasks/_TEMPLATE.md`, set the owner, create the worktree and move the file to `3-in-progress/`. Check `git worktree list` for overlap first.
- Merged to `develop`: add an entry to the root `CHANGELOG.md` tagged `[Backend]`/`[Frontend]` (owner, task, branch or PR, what changed). Then remove the worktree and branch, and move the task to `5-done/`. Ask before removing a worktree that has uncommitted changes.

**Parallel agents:** one agent = one task file. Claim it (`Claimed by:`) before editing. Stay inside that task's worktree and `Touches`, never touch another task's worktree, and never use `git add -A`, `stash` or `reset --hard` in shared places. To reach another task, write a note in `Tasks/_inbox/<to-task>/`, and read your own inbox when you start. Full rules: `Tasks/README.md`.

## Delivering a task (pipeline)

Every task has a tier from T0 to T3, and the tier decides the gates it passes (see `Tasks/PIPELINE.md`). Do not run gates the tier does not ask for, and do not skip gates it does. Skipping or adding a gate needs one line of reason in the task file. The user can override a tier; the agent does not ask for one.

**Commits:** conventional commits, one short subject line only (no body), and never a `Co-Authored-By` or other attribution trailer. Details in `Tasks/PIPELINE.md` (G8).
