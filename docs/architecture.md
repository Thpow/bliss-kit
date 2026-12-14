# Bliss Kit architecture

Bliss Kit separates durable memory from assistant runtime state.

1. Writers append canonical memory entries through `src/sealed.mjs`.
2. Every entry carries provenance, source references, optional parent revisions, the previous chain hash, and its own canonical sha256 id/hash.
3. Verification replays the full JSONL chain and rejects alteration, deletion, reordering, malformed entries, duplicate ids, and unknown parents.
4. Recall ranks entries lexically, selects diverse evidence, clips excerpts to a token budget, and emits stable citations.
5. The cockpit and MCP server are views/interfaces over the same corpus; neither owns a separate memory database.
6. Steering directives are files first, so they survive process restarts. Processing seals them as human-provenance entries and archives the handled directive.

The kit intentionally has no trading logic, private data, external credentials, or hosted-service assumptions.
