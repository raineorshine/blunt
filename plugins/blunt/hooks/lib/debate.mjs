// Recognizes a debate between approaches in the last few turns of a session:
// the session took a position, the user pushed back with another, and the
// message now stopping still argues between them. Used by
// ../Stop/debates-get-a-second-opinion.mjs, which has the session hand the
// question to an independent subagent instead of settling it from its own
// anchor.
//
// Deterministic on purpose. A model call (`claude -p` on Haiku) would read
// intent better, but it costs seconds on every stop it runs, starts a nested
// agent session (which a supernova session refuses), and cannot be tested by a
// fixture. A false positive here costs one subagent run, once per debate, so
// the heuristic is tuned to need all three signals rather than to catch every
// debate. The terms, and the sweep behind them, are in
// docs/stop-hook-terms.md#debates-get-a-second-opinion.

/** Typed prompts the classifier looks back over. */
export const WINDOW = 3

/** The session took a position, or still holds one. */
const POSITION = [
  /\bI(?:'d| would) (?:still |rather |probably )?(?:go with|recommend|pick|choose|stick with|lean (?:toward|towards)?|keep|favou?r)\b/i,
  /\bI (?:still )?(?:recommend|prefer|favou?r|lean)\b/i,
  /\bmy (?:recommendation|preference|pick|vote)\b/i,
  /\(recommended\)/i,
  /\bI(?:'m| am) not (?:convinced|sure that)\b/i,
]

/** Approaches set side by side. */
const COMPARE = [
  /\b(?:option|approach|design|alternative|variant|proposal)s?\s+(?:[A-D1-4]|one|two)\b/i,
  /\b(?:your|my|the other|either|both|two|second|first) (?:approach|design|option|proposal|plan|idea|alternative)(?:es|s)?\b/i,
  /\btrade-?offs?\b/i,
  /\bversus\b|\bvs\.?\s/i,
  /\bpros and cons\b/i,
  /\bon the other hand\b/i,
]

/** A user prompt countering the session's position with another. */
const PUSHBACK = [
  /\b(?:what|how) about\b/i,
  /\bwhy not\b/i,
  /\bwhy (?:do|would|should) (?:we|you|it)\b/i,
  /\bwouldn't it be\b/i,
  /\bisn't (?:it|that|this) (?:better|simpler|cleaner|easier)\b/i,
  /\b(?:couldn't|can't|could|shouldn't) we (?:just|instead)\b/i,
  /\bI(?:'d| would) rather\b/i,
  /\bI (?:prefer|disagree|don't (?:agree|like|think))\b/i,
  /\bI think (?:we|it) should\b/i,
  /\bnot convinced\b/i,
  /\binstead of\b/i,
  /\bwhat if (?:we|it|you)\b/i,
  /\balternatively\b/i,
  /\bsimpler (?:to|would be|approach|way|design)\b/i,
]

/** The stopping message still argues, rather than reporting work done. */
const ARGUES = [
  ...POSITION,
  /\bstill (?:think|recommend|prefer|lean|favou?r)\b/i,
  /\bthe (?:downside|catch|problem|risk|trouble|cost) (?:with|of)\b/i,
  /\bthat said\b/i,
  /\bboth (?:work|approaches|designs|options|would)\b/i,
  /\bwhereas\b/i,
]

const FENCE = /^\s*(```|~~~)/

/** Prose a reader sees: no code fences, quoted lines or inline code. */
const prose = text => {
  const out = []
  let fenced = false
  for (const line of text.split('\n')) {
    if (FENCE.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced || /^\s*>/.test(line)) continue
    out.push(line.replace(/`[^`]*`/g, ''))
  }
  return out.join('\n')
}

const hits = (patterns, text) => patterns.some(re => re.test(text))

/** True for a prompt the user typed, as opposed to a tool result, hook feedback or an injected notice. */
const typedText = entry => {
  if (entry.type !== 'user' || entry.isMeta || entry.isSidechain) return null
  const content = entry.message?.content
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content) && !content.some(b => b.type === 'tool_result')
        ? content
            .filter(b => b.type === 'text')
            .map(b => b.text)
            .join('\n')
        : null
  if (text == null) return null
  // Command output, task notifications and system reminders arrive as user
  // entries opening on a tag; none of them is the user arguing.
  return /^\s*</.test(text) ? '' : text
}

/** An ask's questions and options, as the prose the user read. */
const askText = input =>
  (input?.questions ?? [])
    .flatMap(q => [q.question, ...(q.options ?? []).map(o => `- ${o.label} — ${o.description ?? ''}`)])
    .join('\n')

/** What the user typed into an ask's answer: free text and notes, not a picked label. */
const askAnswer = entry => {
  const result = entry.toolUseResult
  if (entry.type !== 'user' || !result || typeof result !== 'object' || !result.answers) return ''
  const labels = new Set((result.questions ?? []).flatMap(q => (q.options ?? []).map(o => o.label)))
  const typed = Object.values(result.answers).filter(a => typeof a === 'string' && !labels.has(a))
  const notes = Object.values(result.annotations ?? {}).map(a => a?.notes ?? '')
  return [...typed, ...notes].filter(t => String(t).trim()).join('\n')
}

/**
 * The last turns as [{ role: 'user' | 'assistant', text }], back to the
 * `window`th typed prompt. A user turn's text is '' for an injected notice,
 * which still counts as a turn boundary. Agent tool calls are noted on the
 * assistant turn as `consulted`.
 */
export const recentTurns = (lines, window = WINDOW) => {
  const turns = []
  let prompts = 0
  for (let i = lines.length - 1; i >= 0 && prompts < window; i--) {
    if (!lines[i].trim()) continue
    let entry
    try {
      entry = JSON.parse(lines[i])
    } catch {
      continue
    }
    if (entry.isSidechain) continue
    // An answer typed into an ask is the user talking too: where the
    // guidelines send every decision through the ask tool, a counter to the
    // recommended option comes back as its "Other" text or a note.
    const answer = askAnswer(entry)
    if (answer) {
      turns.unshift({ role: 'user', text: answer })
      prompts++
      continue
    }
    const typed = typedText(entry)
    if (typed != null) {
      turns.unshift({ role: 'user', text: typed })
      if (typed) prompts++
      continue
    }
    if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content)) continue
    if (turns[0]?.role !== 'assistant') turns.unshift({ role: 'assistant', text: '', consulted: false })
    for (const block of entry.message.content.toReversed()) {
      if (block.type === 'text') turns[0].text = `${block.text}\n${turns[0].text}`
      if (block.type === 'tool_use' && block.name === 'Agent') turns[0].consulted = true
      if (block.type === 'tool_use' && block.name === 'AskUserQuestion') turns[0].text = `${askText(block.input)}\n${turns[0].text}`
    }
  }
  return turns
}

/**
 * Whether the turns, ending on the message now stopping, are a debate. Returns
 * the user's pushback line when they are, so a sweep can show why; null when
 * not.
 */
export const debate = (turns, stopping) => {
  if (turns.length === 0) return null
  const final = prose(stopping ?? turns.at(-1).text)
  // The turn already asked another agent: maybe the second opinion itself.
  if (turns.at(-1).role === 'assistant' && turns.at(-1).consulted) return null
  if (!hits(ARGUES, final)) return null

  const users = turns.map((t, i) => [t, i]).filter(([t]) => t.role === 'user' && t.text)
  // The counter must be live: in one of the last two typed prompts.
  for (const [user, i] of users.slice(-2)) {
    const before = turns
      .slice(0, i)
      .filter(t => t.role === 'assistant')
      .at(-1)
    if (!before) continue
    const said = prose(before.text)
    if (!hits(POSITION, said) && !hits(COMPARE, said)) continue
    if (!hits(COMPARE, said) && !hits(COMPARE, final)) continue
    const asked = prose(user.text)
    const line = asked.split('\n').find(l => hits(PUSHBACK, l))
    if (line) return line.trim()
  }
  return null
}

export const BLOCKED = 'Blocked: this turn is a debate between approaches; get an independent recommendation.'

export const REASON = [
  BLOCKED,
  '',
  'You took a position, the user countered with another, and your reply still',
  'argues between them. Your side of it anchors you. Before you reply, launch',
  'one subagent with the Agent tool (general-purpose, not in the background)',
  'and a brief that does not lean:',
  '',
  '- The goal and the constraints, stated as facts.',
  '- Every approach on the table under a neutral label (Option 1, Option 2…),',
  '  in an order that does not follow who proposed it, each in the same shape',
  '  and at similar length: what it does, what it changes, what it costs, its',
  '  risks. Give each its strongest case, the user’s included.',
  '- The facts established so far, and the questions still open.',
  '- The files or code it should read to check the claims for itself.',
  '- Leave out who proposed which, which one you favor, and the wording either',
  '  side argued in.',
  '- Ask for a recommendation, its reasoning, and what would change it.',
  '',
  'Then reply with its recommendation first, and say where it differs from',
  'yours. Do not argue it down; where you still disagree, put both cases',
  'side by side. This fires once per debate.',
]
