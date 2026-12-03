#!/usr/bin/env node
// Stop hook: when the session and the user are debating approaches, blocks the
// stop once and has the session put the question to an independent subagent
// with a brief that does not lean. A hook cannot launch the subagent itself;
// its reason is the instruction to. What counts as a debate is in
// ../lib/debate.mjs.
//
// Unlike its siblings it refuses no text, so it is not in ../rules/index.mjs:
// the reply it stops is not hidden, and the recommendation follows it.
//
// hooks.json runs this under `env -u NODE_USE_SYSTEM_CA`: Claude Code sets it for
// hooks, and it makes every Node start load the system certificates, ten times
// the cost of a script that never touches the network.

import { readFileSync } from 'node:fs'
import { BLOCKED, REASON, WINDOW, debate, recentTurns } from '../lib/debate.mjs'
import { readTranscript } from '../lib/final-report.mjs'

/**
 * Whether this hook blocked within the last `window` typed prompts. Once per
 * debate: a debate spans prompts, and the stop after the recommendation, and
 * the next few, would otherwise fire again. It also ends the loop under
 * stop_hook_active, since the block it would repeat is inside the window.
 */
const blockedRecently = (lines, window) => {
  let prompts = 0
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue
    let entry
    try {
      entry = JSON.parse(lines[i])
    } catch {
      continue
    }
    // Only hook records count: a message quoting the reason carries it too.
    if (entry.type === 'system' && entry.subtype === 'stop_hook_summary' && (entry.hookErrors ?? []).some(e => String(e).includes(BLOCKED)))
      return true
    if (entry.type !== 'user' || entry.isMeta || entry.isSidechain) continue
    const content = entry.message?.content
    const typed =
      typeof content === 'string' ||
      (Array.isArray(content) && content.some(b => b.type === 'text') && !content.some(b => b.type === 'tool_result'))
    if (typed && ++prompts > window) return false
  }
  return false
}

let input
try {
  input = JSON.parse(readFileSync(0, 'utf8'))
} catch {
  process.exit(0)
}
const lines = readTranscript(input.transcript_path)
if (blockedRecently(lines, WINDOW)) process.exit(0)

const stopping = typeof input.last_assistant_message === 'string' ? input.last_assistant_message : undefined
if (!debate(recentTurns(lines), stopping)) process.exit(0)

console.error(REASON.join('\n'))
process.exit(2)
