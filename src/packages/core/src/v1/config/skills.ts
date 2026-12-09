export * as ConfigSkillsV1 from "./skills"

import { Schema } from "effect"

export const Info = Schema.Struct({
  paths: Schema.optional(Schema.Array(Schema.String)).annotate({
    description: "Additional paths to skill folders",
  }),
  urls: Schema.optional(Schema.Array(Schema.String)).annotate({
    description: "URLs to fetch skills from (e.g., https://example.com/.well-known/skills/)",
  }),
  claude_code: Schema.optional(Schema.Boolean).annotate({
    description: "Load Claude Code's global skills from ~/.claude/skills (default false)",
  }),
  agents: Schema.optional(Schema.Boolean).annotate({
    description: "Load Codex and other agents' global skills from ~/.agents/skills (default true)",
  }),
})
export type Info = Schema.Schema.Type<typeof Info>
