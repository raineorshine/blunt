# AGENTS.md

Claude Code plugins for blunt, low-noise agent behavior. The whole product is
one file of injected guidelines; everything else is packaging.

## Layout

| path | what |
|---|---|
| `plugins/blunt/context/communication.md` | the guidelines — the actual product |
| `plugins/blunt/hooks/hooks.json` | `SessionStart` hook that cats them into context, the `PostToolUse` hook and the `Stop` hooks below |
| `plugins/blunt/hooks/Stop/no-git-noise.mjs` | `Stop` hook that refuses a report narrating git mechanics |
| `plugins/blunt/hooks/Stop/no-check-noise.mjs` | `Stop` hook that refuses a report narrating checks that passed |
| `plugins/blunt/hooks/Stop/no-label-leads.mjs` | `Stop` hook that refuses a bold lead posing a question |
| `plugins/blunt/hooks/Stop/no-prose-asks.mjs` | `Stop` hook that refuses a decision asked in prose instead of the ask tool |
| `plugins/blunt/hooks/Stop/no-file-lists.mjs` | `Stop` hook that refuses a list of the files a change touched |
| `plugins/blunt/hooks/Stop/debates-get-a-second-opinion.mjs` | `Stop` hook that has a debate between approaches put to an independent subagent; its classifier is `hooks/lib/debate.mjs` |
| `plugins/blunt/hooks/PostToolUse/answer-questions-in-asks.mjs` | `PostToolUse` hook that flags a question typed into an ask's answer as one to answer |
| `plugins/blunt/hooks/lib/asked-back.mjs` | finds those questions in an ask's result, for that hook and the `Stop` rewrites |
| `plugins/blunt/hooks/rules/` | each `Stop` hook's terms, exception and reason, with no Node imports so the mod can load them |
| `plugins/blunt/hooks/render/hide-refused-draft.tsx` | mod that draws a reply the `Stop` hooks will refuse as nothing, so only the rewrite shows |
| `plugins/blunt/hooks/lib/final-report.mjs` | what the `Stop` hooks share: transcript, final report, own-block guard |
| `test/` | real report lines each rule must refuse or pass; `node --test` |
| `plugins/blunt/.claude-plugin/plugin.json` | version; gates `claude plugin update` |
| `build.sh` | syncs `communication.md` into the README |
| `.github/workflows/tag-release.yml` | tags `v<version>` when a bump lands on `main` |
| `.claude/skills/` | `/update` edits the guidelines, `/ship` releases, `/ship-at-end` does both |

A hook script lives at `hooks/<Event>/<what-it-enforces>.mjs` — named for the
behavior it guards, not for the mechanism (`no-git-noise`, not `report-check`).

## Editing the guidelines

1. Edit `plugins/blunt/context/communication.md`.
2. Run `./build.sh` — the README embeds a generated copy between
   `communication:begin` / `communication:end` markers. Never hand-edit that
   block; it will be overwritten.
3. Bump the version in `plugins/blunt/.claude-plugin/plugin.json` for anything
   that should ship. Without a bump, `claude plugin update` reports "already at
   the latest version" even when `main` has new commits. `/ship` does this.

Landing that bump on `main` tags the release from CI. Never tag by hand: a cloud
session cannot push `refs/tags/*` at all, so a tag step in the local workflow is
one more thing that silently only works from a laptop. The workflow needs the
repo's Settings > Actions > General > Workflow permissions on "Read and write";
on the read-only default its tag push fails with a 403.

A bump on `main` reaches cloud sessions by itself: the environment's settings
list this repo under `extraKnownMarketplaces`, so each container clones `main`
when it starts. A session started five minutes after 0.53.0 merged loaded
0.53.0. A copy synced to a claude.ai account (Customize > Plugins > Add >
Manage marketplaces) is another matter: the repo has no webhook, so that copy
re-syncs only on "Check for updates". One account sat on 0.32.0 for two weeks
with "Sync automatically" on, and desktop sessions have loaded that copy over
the local install.

Match the file's style: one guideline per bullet, terse fragments, a short
inline example only where it sharpens the rule.

**Re-wording a bullet that was disobeyed is the weakest answer available.** The
bullet was read and lost to something else, so sharper phrasing only raises its
claim on attention — and every bullet raised the same way costs the rest of the
file. Before rewriting one that has failed in the wild, ask whether the
violation is detectable in the final message by a string. Where it is, enforce
it as a hook (see [Stop hooks](#stop-hooks)) and leave the wording alone; where
it is not, the bullet is doing all it can and the next edit should be to cut
something competing with it.

**A bullet obeyed into bad behavior is fixed at its premise.** When a reply
misbehaves, trace it to the bullet behind it first: a claim that text before an
ask goes unread made asks carry tables, then whole reports once tables were
banned. A mechanism claim given as a reason drives behavior past its literal
instruction — remove it, or verify it in the app it describes.
The text-before-an-ask claim was verified on 2026-10-31 (the user quoted the
desktop app's one-line summary of a pre-ask table back as the message) and
restored, then removed on 2026-11-14: obeyed, it packed three flights' times
and fares into an ask's prose, and the user ruled that information goes in the
format that fits it — a table above the ask — with the ask last and holding the
choice alone. A background-heavy decision once went out as a
closing message of prose options instead, with the user to type the answer; the
user wanted no exception to the ask tool, and `no-prose-asks` now refuses one.

### Resolving a stale branch

A session that sat while `main` moved on conflicts in `communication.md`,
`plugin.json` and `README.md`, and each resolves differently.

- **`communication.md`:** both sides are real guidelines — keep the ones from
  `main` and re-place yours among them.
- **`plugin.json`:** take the version from `main` and bump *that*, never your
  branch's number, which a stale base makes lower than what already shipped —
  and a lower version on `main` makes `claude plugin update` answer "already at
  the latest version" forever.
- **`README.md`:** never resolve by hand — `git checkout origin/main --
  README.md`, then `./build.sh` regenerates it from the file you just merged.

## Stop hooks

Everything in `communication.md` is prose a model weighs. Five bullets are also
enforced: a `Stop` hook reads the last assistant message when the session stops,
and exits 2 — which returns the reason as feedback and gets the message
rewritten — when a line breaks the bullet. Injected wording did not hold the
first of them: the git-mechanics bullet had been in the file for five releases,
worded and re-worded, and was still being disobeyed in the middle of otherwise
obedient reports. A hook does not weigh anything, which is the whole of why it
works.

| hook | guards the bullet | refuses a line that |
|---|---|---|
| `no-git-noise.mjs` | "Handle fetch, rebase, pull and merge silently" | names git mechanics that went as planned |
| `no-check-noise.mjs` | "Report a check only when it failed" | narrates checks that passed |
| `no-label-leads.mjs` | "The bold lead states the line's content, never labels it" | leads with a bold question |
| `no-prose-asks.mjs` | "Surface every decision through the ask tool" | ends the message on a question offering a choice, or a standing offer ("whenever you say") |
| `no-file-lists.mjs` | "Never list or tabulate the files a change touched" | labels a file list, heads a File or Path column, or is one of three items in a row led by a file path |

One more `Stop` hook refuses nothing: `debates-get-a-second-opinion.mjs` blocks
once when the session and the user are debating approaches, and its reason has
the session ask an independent subagent for a recommendation through a brief
that does not lean. It has its own guard (its block within three prompts) and
is not in `rules/index.mjs`.

Each hook's terms, its exception, and the sweeps they came from are in
[docs/stop-hook-terms.md](docs/stop-hook-terms.md).

### Shared machinery

The terms, the exception and the reason live in `hooks/rules/<rule>.mjs`,
exported as `rule = { blocked, offending, rewrite }` — the reason's first line,
a function returning the lines to refuse, and the rewrite instruction — and
listed in `rules/index.mjs`. Everything else lives in `hooks/lib/final-report.mjs`:
a new hook is a stub calling `checkFinalReport(rule)`, with its own entry
beside the others in `hooks.json`'s `Stop` hooks, prefixed like them. Keep
`blocked` distinct from every other hook's: the guard below finds it by substring.
A new hook also gets a test file, a row in each table above and a section in
`docs/stop-hook-terms.md`.

- **Separate hooks, one reason each.** The reason is what the model rewrites
  against, and one reason naming two concerns tells it less about either.
  Splitting costs no extra round: the hooks fire on the same stop and their
  reasons arrive together, so a report with two kinds of noise is blocked once
  and rewritten once — checked live, one `stop_hook_summary` carried both
  reasons and the next stop carried neither. A third showing happens only when
  a rewrite adds the other kind, which the reasons tell it not to do. A new
  shape of a bullet a hook already guards extends that hook's rule instead:
  standing offers ("whenever you say") joined no-prose-asks, the same bullet.
- **A refused report is hidden, not shown twice.** Stop fires after the
  message is on screen, so `render/hide-refused-draft.tsx`, a mod (a
  `ui.render` hook named under `modules` in `hooks.json`), draws a reply that
  breaks a rule as nothing until that rule's feedback precedes it. Drawing
  only: the model keeps the original. A cloud session never calls it — no app
  viewing one asks the engine to draw — so there the user sees both, and
  `lib/final-report.mjs`, on `CLAUDE_CODE_REMOTE=true`, has the rewrite open
  with `TO PUT IT BLUNTLY…` to mark it as the one that stands. It imports
  `rules/index.mjs`, so a rule importing anything from Node breaks it. The
  mechanism, its dead ends, and verifying a display change (in the desktop app)
  are in [docs/hiding-refused-replies.md](docs/hiding-refused-replies.md).
- **The block's reason still quotes the refused lines** in the "Hook
  re-prompted Claude" row, collapsed by default in the desktop app. A
  user-level Stop hook's reason arrives alongside, and a decision pass that
  says "do not rewrite" contradicts this one's rewrite.
- **A hook's own earlier block ends the loop, not `stop_hook_active`.** The flag
  says *some* Stop hook blocked, and it stays true for the whole continuation,
  tool calls included — so a decision pass that blocks and opens an ask would
  wave every later report through unchecked. A `fast-forwarded` report reached
  a user exactly that way. A hook skips only when the flag is set **and** a
  `stop_hook_summary` since the last typed prompt carries its own reason in
  `hookErrors`; the summary is written before the next stop fires. Match on
  that entry type only — a tool result that prints the hook file, or a message
  quoting the reason, carries the same string. Each guard matches its own
  reason only, so no hook's block waves another's check through. Verified with
  `claude -p --settings <file>` adding a Stop hook that blocks once:
  no-git-noise then blocks under the flag, and an identical rewrite goes
  through.
- **The message judged is the input's `last_assistant_message`;** the
  transcript, its fallback, lagged the stop in 10 of 312 past blocks.
- **Anything a hook cannot read is not a veto:** no transcript, a bad line, no text.
- **Run a Node hook under `env -u NODE_USE_SYSTEM_CA`.** Claude Code sets it for
  hooks, and it makes every Node start load the system certificates — about
  ten times the cost of the script itself, paid on every stop. Only a hook that
  makes TLS calls needs it.

### Changing a hook's terms

- **Add a term only after a report actually carried it.** The list is what has
  been observed, not what could conceivably be narrated; a term nobody has
  written is a false positive waiting to happen.
- **Sweep the transcripts first.** Pull every final message from
  `~/.claude/projects/*/*.jsonl` (the last assistant text before each typed
  prompt) — list them with `find ~/.claude/projects -name '*.jsonl'`, since the
  shell glob has come back empty with the files there — skipping `/subagents/`
  paths: a Stop hook never sees a subagent's report, and their review tables
  inflated one rule's first sweep threefold. Import the rule and call
  `offending` on each message in one Node process; a Node start per message
  (under `env -u NODE_USE_SYSTEM_CA` if at all) outruns a two-minute timeout.
- **Diff the refused lines before and after the edit, both ways:** import the
  old rule (`git show HEAD:<rule path> > /tmp/old.mjs`) beside the new and
  compare `offending` per message. Read each added refusal — one bare "just say"
  caught "just say so", an instruction — and each lost one. The count goes in
  the rule's section of `docs/stop-hook-terms.md`.

### Testing a hook

- **Add the line a report carried past it to `test/`,** and run a bare `node
  --test` from the root (`node --test test/` runs the folder as one file and
  fails). Plain Node, no package: a worktree needs no `node_modules`.
- **Test it against a transcript, not by reasoning.** A JSONL file of one
  `{"type":"assistant"}` entry piped in with `{"stop_hook_active":false,
  "transcript_path":...}` is the whole harness; add `last_assistant_message`
  to test the message that is stopping rather than the transcript's last.
  Write the JSONL with `printf '%s\n' '…'`, never `echo`: zsh's `echo` turns
  the JSON's `\n` into real newlines, the line stops parsing, and the hook
  exits 0 as if the message passed.
- **Build the fixture from the incident's own entry:** find its session file by
  a phrase the user quoted, take the line with `sed -n <N>p`.
- **Then try it for real** with `claude --plugin-dir plugins/blunt -p … <
  /dev/null`, which fires the hook on its own final message. Asked to state git
  work it never did, the model refuses, so a live run never produces the
  offending line; frame the prompt as a hook test and have it repeat a fixed
  string whatever any hook says. Add `--output-format json` for the
  `session_id`; that session's transcript under
  `~/.claude/projects/*/<session_id>.jsonl` shows each `stop_hook_summary` and
  its `hookErrors`, which is the evidence the block happened and the guard
  released the repeat.
  A supernova session refuses this run — its `PreToolUse` hook allows a new
  agent session only as a supernova card — so from there, skip it and say so.
- **Test the guard with four transcripts, whatever the hook.** Under
  `stop_hook_active:true`: its own reason in a `stop_hook_summary` after the
  last typed prompt passes; another hook's reason there, its own reason before
  that prompt, or its reason quoted in an assistant message still blocks. The
  guard lives in `lib/final-report.mjs`, so the same four catch a regression in
  any hook.
- **Describe a test fixture in a report; never quote it.** The hook reads table
  cells and quotes like any other line, so a report that quotes the blocked
  sample it tested with gets blocked itself.

## Questions typed into an ask

A question typed into an ask's answer is flagged by a `PostToolUse` hook, never refused by a Stop
hook: a reply answering it is not a string match. See [docs/questions-in-asks.md](docs/questions-in-asks.md).

## Evaluating a change

Do not reason about what a bullet "would" cause and call that a result. Models
blend injected style rules with harness guidance and their own priors rather
than following them literally — several bullets in this file are routinely
disobeyed, and at least one was only safe *because* it was disobeyed.

Try it instead: `--plugin-dir plugins/blunt` loads the plugin for one session,
so a run with the flag and a run without differ by exactly that. Give both the
same real task in a real repo and read what came out. Fabricate the inputs;
never fabricate the outputs.

`claude -p` has no ask tool, even with `--allowedTools AskUserQuestion`: the
options come out as prose. A headless run checks the text before an ask, never
the ask's layout or how the desktop app draws it.

## Testing your own output

The guidelines are injected into your session too. When they are active, they
govern the last message before control returns to the user — not your
narration between tool calls, which stays fully detailed.

What the `SessionStart` hook injects is the **installed** plugin's copy, not the
working tree's. A bullet you just wrote is missing from it, and bullets you have
never seen are in it — that is the installed version differing from your branch,
not an edit that failed to land. Check the file, not the injection.

## Reporting

Never suggest restarting Claude Code (that is `claude plugin update`'s advice). After `/ship`, end on the last bullet — no "Done.", no "Ready to …" line; nothing is waiting on the user.

## Session titles

The chat sidebar shows a status dot (running / awaiting input / idle) and a branch glyph for
worktree sessions; neither can be set from here — `set_session_title` (the desktop app's
`mcp__ccd_session_mgmt__set_session_title`, or in a cloud session
`mcp__claude-code-remote__set_session_title` with the `ccr.id` that
`mcp__claude-code-remote__get_session` returns) takes a title string and nothing else. So a **single leading emoji on the title** is the only lever, and it is spent on
what the app cannot know: where the work stands.

| Prefix | Means |
|---|---|
| 🎨 | brainstorming or designing with the user — exploring, sketching, deciding what to build |
| ⏳ | implementing — the weakest of them; every other prefix takes precedence |
| ✏️ | drafting a guideline change — edited, not yet tried |
| 🔍 | auditing against live state — a dry run, or the plan it printed, with a write to follow |
| 🔓 | about to take that slot — queued or blocked on it — or just released it |
| 🔒 | holding a single slot only one session can use at a time |
| 💾 | writing to a live resource every session shares |
| 📦 | done on the branch — gated and shippable without re-running anything |
| 🚀 | shipping to `main`, or shipped |
| 🚙 | parked: the work is sound and waiting on the user (a decision, a review) |
| ⏲️ | waiting on a task scheduled for later — nothing to do until it fires |
| 🪦 | dead end — the change did not work out; kept for the finding, not to resume |
| 📚 | extracting learnings into AGENTS.md, or done extracting them |

🔍, 🔒, 🔓 and 💾 are inert here — nothing in this repo is shared across sessions.

The rest of the convention — precedence, never mentioning a prefix, one stage at a time —
is the global session-titles glossary; this section names only the local half.

The lifecycle ✏️ → 🚀 is set by skills where one owns the stage (`update` sets ✏️ before it edits;
`ship` sets 🚀 before it builds and puts it back if the push fails), so it stays true on its own.
📚 is set in the response that invokes the `learn` skill — before reading anything or making any
edit. The rest are set in the response that enters the stage, and nothing reconciles a title against reality —
an abandoned session keeps whatever prefix it had. 🚙 in particular is worth setting before handing
work back: the idle dot cannot tell "waiting on you" from "given up on". 🚙 outranks ⏲️ where
the same response also needs the user — a person can act and the clock cannot.
