---
name: ship
description: Commit and push all changes, update the installed blunt plugin, extract the session's learnings, then archive the session. Use when the user says "ship" or invokes /ship.
---

# Ship

Run the whole sequence unattended. Never stop and ask the user to merge, tag, or update by hand.

1. Set the session title prefix to 🚀 (see Session titles in AGENTS.md). Say nothing about it.
   Read the title with `mcp__ccd_session_mgmt__get_session` (`"self"`) and set it with
   `mcp__ccd_session_mgmt__set_session_title`. In a cloud session, where those do not exist,
   `mcp__claude-code-remote__get_session` with no `session_id` describes this session (`ccr.id`,
   `ccr.title`), and `mcp__claude-code-remote__set_session_title` takes that id. Replace the
   existing prefix rather than stacking. Skip only when neither tool exists.
2. `./build.sh`
3. Bump the minor version in `plugins/blunt/.claude-plugin/plugin.json`.
4. Commit all changes.
5. `git fetch origin && git rebase origin/main` — resolve any conflicts per
   "Resolving a stale branch" in AGENTS.md.
6. `git push` (add `--set-upstream origin <branch>` on the first push of a branch).
7. Land it on `main`. The plugin marketplace serves `main`, so a release left on a
   branch has not shipped.
   - Locally: `git push origin HEAD:main`.
   - From a cloud session that is refused: open a PR for the branch and merge it
     with the GitHub tools. Rebase-merge, to keep `main` linear.

   Then fast-forward the local `main` to what landed, so the next session branches off it and not off a stale `main`:

   ```bash
   git fetch origin main && MAIN=$(git worktree list --porcelain | awk '/^worktree /{w=substr($0,10)} $0=="branch refs/heads/main"{print w}') && if [ -z "$MAIN" ]; then git fetch origin main:main; elif [ -n "$(git -C "$MAIN" status --porcelain --untracked-files=no)" ]; then echo "local main left behind: $MAIN has local changes"; else git -C "$MAIN" merge --ff-only origin/main; fi
   ```

   It finds `main` wherever it is checked out, and moves the ref alone when `main` is checked out nowhere. Untracked files don't block it. When it reports local changes, or the fast-forward refuses because local `main` has commits of its own, leave it and say in one line that the local `main` was left behind. Never reset, stash, commit or `checkout --` in that checkout: the changes may be another session's work.
8. Confirm the tag. `.github/workflows/tag-release.yml` tags `v<version>` when the
   version bump lands on `main`; never tag by hand.
   `git fetch origin --tags --force && git tag -l v<version>` — retry for up to a
   minute while Actions runs.
9. `claude plugin marketplace update blunt && claude plugin update blunt` — without the
   marketplace refresh, the cached listing reports the pre-push version as latest.
10. Invoke the `learn` skill. A shipped release is the moment its lessons are worth
    writing down, and it needs no ask — it is the last stage of shipping. Skip it only
    when `learn` is what invoked this ship (its own procedure ends in one), or the two
    would call each other forever. `learn` puts `📚 ` on the title; put `🚀 ` back when
    it finishes. If it finds nothing worth recording, say so in one line.
11. Print `🚀 Shipped`
12. Archive the session, as described under **Archive the session** below.

If step 9 still reports the old version, the release did not land — say so instead of reporting success.
If step 8 finds no tag, say which version is untagged; do not report a clean ship.

If the push fails, put the prefix back to what it was.

Report the commit subject, the new version, and whether the plugin updated.
Skip narration.

## Archive the session

Last of all, after the report and `🚀 Shipped` are written, archive this session: `mcp__ccd_session_mgmt__archive_session` with `"self"`,
or in a cloud session `mcp__claude-code-remote__archive_session` with this session's `ccr.id`,
and a reason naming the ship. A supernova agent chat has neither: call `mcp__supernova__clear_card`
instead, and an oraphin agent chat `mcp__oraphin__archive_session`; each archives the chat when the turn ends. It is the final tool call of the ship, made in the same response as the report — nothing after the
archive reaches the user. Asking to ship is the agreement to archive; do not ask again.

Skip it when `learn` or `learn-organize` invoked this ship: the session goes on after that ship. A
ship that never landed on `main` is still work in progress and keeps its session.

**The archive refuses while anything of this session is still pending** — a background task, an armed
waiter, a scheduled wakeup left as a fallback. Stop each one first (a pending wakeup is cancelled with
`ScheduleWakeup` and `stop: true`); if it still refuses, the user archives from the sidebar.

Archiving removes the session's worktree, if it has one. The branch outlives it, and the session is
reopened from the Archived list if it is ever needed again.
