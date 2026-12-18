// Every rule a Stop hook enforces, for the code that has to know all of them:
// the mod that hides a refused reply checks a reply against each.

import { rule as proseAsks } from './prose-asks.mjs'

export const RULES = [proseAsks]
