# Stop hook terms

What each `Stop` hook refuses, its exception, and the sweep of real final
messages behind them. How the hooks share machinery, and how to change or test
them, is in [AGENTS.md](../AGENTS.md#stop-hooks).

#### no-prose-asks

- **It replaced an exception, not a wording.** The ask-tool bullet let a
  decision needing more background go in a closing message of prose options;
  a supernova session took it for a three-way build choice, and the user wanted
  no exception. The bullet now says how to fit background into the ask.
- **Only the ending counts.** The last prose line must be a question, with
  nothing after it but list items, so options listed under the question are
  caught too. Fences, quoted lines and inline code are skipped.
- **A question alone is not a decision.** It must also offer a choice: a list
  item marked `(recommended)`, a "which … should / do you / would you"
  question, or a "should I / want me to / would you prefer … or …" question. A
  clarifying question and a one-option offer pass.
- **At the first cut it refused about 1.3% of 12,300 reports,** nearly all
  "Want me to X, or Y?" endings — choices the user would rather click.
- **A standing offer is a decision too.** A last prose line handing the
  go-ahead back — "say the word", "just say which|when", "ready when you are",
  "whenever you say|are|'re ready", "when you're ready … I'll" — is refused
  whether or not it is a question. A supernova session ended a handoff on "I can
  start step 4 whenever you say." with step 4 needing two apps quit first. Only
  the last line counts. "Just say so" is an instruction, not an offer, and
  "whenever you like" was only seen telling the user to do something. "Let me
  know when" never ended a report, so it is not a term. The rewrite drops an
  offer of work nobody asked for instead of asking it.
- **The standing offers added 14 refusals across 2,566 reports,** every one an
  offer.

#### debates-get-a-second-opinion

- **It refuses no text; it adds a step.** When the session and the user are
  debating approaches, it blocks the stop once with a reason telling the
  session to put the question to an independent subagent (the Agent tool), in
  a brief that does not lean, and to lead its reply with that recommendation.
  A hook cannot launch the subagent itself. It is not in `rules/index.mjs`, so
  the reply it stops is not hidden. A supernova session argued its own fix
  design against the user's for several turns, until the user had it hand the
  discussion to a subagent; this makes that step automatic.
- **A debate needs three signals, in `lib/debate.mjs`.** An assistant turn
  took a position or set approaches side by side ("I'd go with", "option A",
  "trade-off", an ask's options); one of the last two user turns countered it
  ("why not", "what about", "I'd rather", "instead of", "not convinced");
  and the message now stopping still argues ("I still think", "the downside
  of", "whereas"). A single options table has no counter, and a reply that
  concedes and builds no longer argues, so both pass. A counter typed into an
  ask's answer counts: here every decision goes through the ask tool.
- **Deterministic, not a model call.** A Haiku classifier through `claude -p`
  would read intent better, but it costs seconds per stop, starts a nested
  agent session (a supernova session refuses one), and cannot be pinned by a
  fixture. A false positive costs one subagent run.
- **Once per debate.** It skips when its own block is in a
  `stop_hook_summary` within the last three typed prompts, which also ends the
  loop under `stop_hook_active`, and when the turn already called the Agent
  tool.
- **At the first cut it fired on 0 of 1,909 past stops.** The corpus holds few
  debates: the three stops with a position and a counter all ended on a
  concession or on other work, and rightly passed. Its recall rests on the
  fixtures in `test/debate.test.mjs` until real debates show up; add each one
  it misses there.
