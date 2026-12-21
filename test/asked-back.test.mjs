// AskUserQuestion results run through askedBack. An answer that typed a
// question back instead of picking goes in `asked` with the questions it holds.
//
//   node --test

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { askedBack } from '../plugins/blunt/hooks/lib/asked-back.mjs'

const result = (answer, notes) => ({
  questions: [{ question: 'Q' }],
  answers: { Q: answer },
  ...(notes === undefined ? {} : { annotations: { Q: { notes } } }),
})

// A judgment round's picks, as oraphin returned them (chat de0a9fc70cb1b5b7):
// one answer holding a JSON list of cases, each the agent's line and its pick.
const round = JSON.parse(readFileSync(new URL('fixtures/judgment-round-result.json', import.meta.url), 'utf8'))
const roundKey = Object.keys(round.answers)[0]
const roundWith = answers =>
  ({ ...round, answers: { [roundKey]: JSON.stringify({ round: answers.map((answer, i) => ({ case: `Case ${i}: which day was it?`, answer })) }) } })

const asked = [
  // The "Other" text that went unanswered (supernova, v0.58.0)
  [
    result(
      'Wouldn’t a passing top PR mean all PRs below it passed, since the top PR is stacked on everything below? Why would we need to wait for all the lower checks?',
    ),
    [
      'Wouldn’t a passing top PR mean all PRs below it passed, since the top PR is stacked on everything below?',
      'Why would we need to wait for all the lower checks?',
    ],
  ],
  // A pick with a question in its note
  [result('Top’s checks only', 'Curious why you didn’t suggest a database?'), ['Curious why you didn’t suggest a database?']],
  // A quoted line is the agent's own words; the question under it is the user's
  [
    result('> How much coupling is worth buying?\n\nI don’t understand. Simplify it for me. What do you mean?'),
    ['What do you mean?'],
  ],
  // A note typed after a round's pick is the user's; the case it judges is not
  [roundWith(['Rewrite (recommended)', 'Rewrite, Why does the lead go at all?']), ['Why does the lead go at all?']],
]

const passed = [
  // The judgment round whose case texts were reported as the user's questions
  round,
  roundWith(['Leave it', 'Indeterminate', 'Rewrite, The setup line says nothing.']),
  // A label that is itself a question is the agent's words
  {
    questions: [{ question: 'Q', options: [{ label: 'Why not both?' }, { label: 'Neither' }], multiSelect: true }],
    answers: { Q: 'Why not both?, Neither' },
  },
  // A payload that is not a round
  result('{"picked":"Why?"}'),
  result('Wait on their checks (Recommended)'),
  result('Refresh on a new request only.'),
  result('Leave the default', ''),
  undefined,
  'The user answered: "Q"="Why?"',
]

test('finds a question typed back into an ask', () => {
  for (const [r, questions] of asked) assert.deepEqual(askedBack(r), questions)
})

test('passes a pick and anything that is not an ask result', () => {
  for (const r of passed) assert.deepEqual(askedBack(r), [])
})
