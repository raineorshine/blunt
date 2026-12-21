// Questions the user typed back into an AskUserQuestion answer — the "Other"
// text or a note — instead of picking an option. A supernova session read "Why
// would we need to wait for all the lower checks?" as a decision, built the
// opposite of its own recommendation, and its final message never answered.
// 121 of 1,985 asks in a sweep came back with a question like that.
//
// Only typed text is read. An option label is the agent's words, and so is a
// payload: an oraphin judgment round answers with `{"round":[{case, answer}]}`,
// whose cases are the agent's own lines, questions included — read whole, it
// once told an agent to answer "Which card were you on when it froze?", a case
// the user had only judged (oraphin chat de0a9fc70cb1b5b7, 2026-12-21). From a
// round, only what follows each answer's label is the user's.
//
// No Node imports: the Stop hooks and the PostToolUse hook both read it.

/** The sentences of an answer that end in a question mark; quoted lines are the agent's own words. */
const questionsIn = text =>
  String(text)
    .split('\n')
    .filter(line => !/^\s*>/.test(line))
    .flatMap(line => line.match(/[^.?!]*\?+/g) ?? [])
    .map(q => q.trim())
    .filter(q => /\w/.test(q))

const RECOMMENDED = /\s*\(recommended\)\s*$/i

/** An option label without its "(recommended)" mark, which a round moves from case to case. */
const bare = label => String(label).replace(RECOMMENDED, '').trim()

/** The text after any picked labels: a multi-select joins them with ", ", a round puts a note after one. */
const typedPart = (text, labels) => {
  let rest = String(text).trim()
  for (;;) {
    const label = labels.find(l => {
      if (!rest.toLowerCase().startsWith(l.toLowerCase())) return false
      const after = rest.slice(l.length).replace(/^\s*\(recommended\)/i, '')
      return after === '' || /^\s*,/.test(after)
    })
    if (!label) return rest
    rest = rest.slice(label.length).replace(/^\s*\(recommended\)/i, '').replace(/^\s*,\s*/, '').trim()
  }
}

/** A judgment round's answers, or undefined when the answer is not a round. Any other JSON is a payload. */
const parsePayload = text => {
  const s = String(text).trim()
  if (!/^[[{]/.test(s)) return undefined
  try {
    const value = JSON.parse(s)
    return Array.isArray(value?.round) ? value.round.map(c => c?.answer ?? '') : []
  } catch {
    return undefined
  }
}

/** What the user typed into one answer. */
const typedIn = (answer, labels) => {
  const round = parsePayload(answer)
  const parts = round ?? [answer]
  return parts.map(a => typedPart(a, labels)).filter(Boolean)
}

/** Questions in an AskUserQuestion result: `{ questions, answers, annotations }`, as the tool returns it. */
export const askedBack = result => {
  if (!result || typeof result !== 'object') return []
  const questions = Array.isArray(result.questions) ? result.questions : []
  const allLabels = questions.flatMap(q => q?.options ?? []).map(o => o?.label)
  const labelsFor = key => {
    const q = questions.find(q => q?.question === key)
    return (q ? (q.options ?? []).map(o => o?.label) : allLabels)
      .filter(l => typeof l === 'string' && l.trim())
      .map(bare)
      .sort((a, b) => b.length - a.length)
  }
  const answers = Object.entries(result.answers ?? {}).flatMap(([key, a]) => typedIn(a, labelsFor(key)))
  const notes = Object.entries(result.annotations ?? {}).flatMap(([key, a]) => typedIn(a?.notes ?? "", labelsFor(key)))
  return [...answers, ...notes].flatMap(questionsIn)
}
