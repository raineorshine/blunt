// Sessions run through the debate classifier and the Stop hook that asks for a
// second opinion. A debate is a position, a counter from the user, and a reply
// still arguing; anything short of all three passes.
//
//   node --test

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { BLOCKED, debate, recentTurns } from '../plugins/blunt/hooks/lib/debate.mjs'

const HOOK = new URL('../plugins/blunt/hooks/Stop/debates-get-a-second-opinion.mjs', import.meta.url).pathname

const user = text => ({ type: 'user', message: { role: 'user', content: text } })
const assistant = (text, ...tools) => ({
  type: 'assistant',
  message: { role: 'assistant', content: [...(text ? [{ type: 'text', text }] : []), ...tools] },
})
const ask = (question, options) => ({
  type: 'tool_use',
  id: 'ask1',
  name: 'AskUserQuestion',
  input: { questions: [{ question, options: options.map(label => ({ label, description: '' })) }] },
})
const answered = (question, options, answer) => ({
  type: 'user',
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'ask1', content: '…' }] },
  toolUseResult: { questions: [{ question, options: options.map(label => ({ label })) }], answers: { [question]: answer } },
})
const blockedSummary = reason => ({ type: 'system', subtype: 'stop_hook_summary', hookErrors: [reason] })

const classify = entries => debate(recentTurns(entries.map(e => JSON.stringify(e))))

// The supernova incident's shape: design A proposed, design B countered, A defended.
const DEBATE = [
  user('The deck flickers when a card clears. Fix it.'),
  assistant(
    'Two designs. Option A keeps the cleared card mounted until its exit animation ends. Option B snapshots the deck and diffs it. I would go with option A: it touches one component.',
  ),
  user('Why not snapshot it? Option A leaves a dead card in the DOM, and the next clear races it.'),
  assistant(
    'I still think A is the better fix. The downside of the snapshot is a second source of truth for the deck, and the race only shows when two clears land within 200 ms.',
  ),
]

const QUESTION = 'Which capture design should I build?'
const OPTIONS = ['Polling (Recommended)', 'A hook']

const debates = [
  ['a counter to the recommendation, and the reply defending it', DEBATE],
  [
    'a counter typed into an ask, and the reply still weighing both',
    [
      user('Capture every report the session writes.'),
      assistant('', ask(QUESTION, OPTIONS)),
      answered(QUESTION, OPTIONS, "What about a hook instead? Polling misses the reports written between ticks."),
      assistant(
        'A hook catches every report, whereas polling can miss one between ticks. I still lean toward polling: the trade-off is a hook only sees sessions started after it is installed.',
      ),
    ],
  ],
]

const calm = [
  [
    'a single options table, no counter',
    [
      user('How should the cache expire?'),
      assistant('| Option | Cost |\n|---|---|\n| A: on write | one hook |\n| B: TTL | stale reads |\n\nI recommend option A.'),
    ],
  ],
  [
    'a counter the reply concedes and builds',
    [
      ...DEBATE.slice(0, 3),
      assistant('Switched to the snapshot. The deck no longer flickers when a card clears.'),
    ],
  ],
  [
    'a directive with "instead", and a report of the work',
    [
      user('Use info@ instead of hello@ on the contact page.'),
      assistant('The contact page now links info@.'),
    ],
  ],
  [
    'a turn that already consulted an agent',
    [
      ...DEBATE.slice(0, 3),
      assistant(
        'I still recommend option A; the independent review agreed.',
        { type: 'tool_use', id: 'a1', name: 'Agent', input: { prompt: 'Recommend one option.' } },
      ),
    ],
  ],
  [
    'a debate quoted in a code fence',
    [
      user('Show me what the hook catches.'),
      assistant('Fixture:\n```\nI would go with option A.\nWhy not option B?\n```'),
      user('Thanks. Why not ship it now?'),
      assistant('I still recommend waiting for the review.'),
    ],
  ],
]

test('a debate between approaches is recognized', () => {
  for (const [name, entries] of debates) assert.ok(classify(entries), name)
})

test('anything short of a debate passes', () => {
  for (const [name, entries] of calm) assert.equal(classify(entries), null, name)
})

/** Run the hook on a transcript; its exit status and reason. */
const runHook = (entries, input = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'debate-'))
  const path = join(dir, 't.jsonl')
  writeFileSync(path, entries.map(e => JSON.stringify(e)).join('\n') + '\n')
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({ stop_hook_active: false, transcript_path: path, ...input }),
    encoding: 'utf8',
  })
  return { status: r.status, reason: r.stderr }
}

test('the hook blocks a debate with a neutral brief', () => {
  const { status, reason } = runHook(DEBATE)
  assert.equal(status, 2)
  assert.ok(reason.startsWith(BLOCKED))
  assert.match(reason, /Agent tool/)
  assert.match(reason, /Leave out who proposed which, which one you favor/)
})

test('the hook passes a non-debate', () => {
  assert.equal(runHook(calm[0][1]).status, 0)
})

test('the hook judges last_assistant_message when the transcript lags', () => {
  const lagging = DEBATE.slice(0, 3)
  assert.equal(runHook(lagging, { last_assistant_message: DEBATE[3].message.content[0].text }).status, 2)
  assert.equal(runHook(lagging, { last_assistant_message: 'Switched to the snapshot.' }).status, 0)
})

test('the hook fires once per debate', () => {
  const reason = `${BLOCKED}\n\n…`
  // Its own block this turn: the rewrite after the subagent goes through.
  assert.equal(runHook([...DEBATE, blockedSummary(reason), DEBATE[3]], { stop_hook_active: true }).status, 0)
  // Its own block a prompt earlier, the debate still going: no second run.
  const later = [...DEBATE, blockedSummary(reason), user('Why not snapshot it anyway? I am not convinced.'), DEBATE[3]]
  assert.equal(runHook(later).status, 0)
  // Another hook's block this turn is not its own.
  assert.equal(runHook([...DEBATE, blockedSummary('Blocked: the report narrates git mechanics.')], { stop_hook_active: true }).status, 2)
  // Its reason quoted in a message is not a block.
  assert.equal(runHook([...DEBATE.slice(0, 3), assistant(`${BLOCKED} ${DEBATE[3].message.content[0].text}`)]).status, 2)
  // Its own block more than three prompts back: a new debate can fire.
  const stale = [blockedSummary(reason), user('a'), assistant('ok'), user('b'), assistant('ok'), user('c'), assistant('ok'), ...DEBATE]
  assert.equal(runHook(stale).status, 2)
})
