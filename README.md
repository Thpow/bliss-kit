# Bliss Kit

Bliss Kit is a standalone, local-first sealed mind-corpus kit. It packages the reusable memory substrate without private vaults, broker credentials, trading parameters, or proprietary data.

It provides:

- append-only hash-chained memory entries with provenance, source references, parent revisions, and deterministic sha256 verification;
- budget-aware lexical recall that returns compact excerpts with stable `[entry:sha256]` citations;
- an MCP stdio server exposing `remember`, `search`, `read`, `cite`, and `list_recent`;
- a mailbox steering harness that seals operator directives into the corpus and archives handled directives;
- a local visual cockpit for graph inspection, recall, and steering;
- a synthetic public-safe sample corpus.

## Requirements

- Node.js 20 or newer
- npm

## Fresh-machine quickstart

```bash
npm ci
npm test
npm start
```

Open <http://127.0.0.1:4319>. The default corpus is `sample/corpus` and contains only synthetic sample text.

Windows PowerShell uses the same commands after installing Node.js; no Python, Docker, database, or external model provider is required.

## Prove a clean-workspace install

```bash
npm run verify:fresh
```

This copies the public-safe repository into a temporary clean workspace (excluding `.git`, `node_modules`, and runtime state), runs `npm ci`, runs the test suite, verifies the sample corpus, scans the distributed files for forbidden private asset paths and common secret-material patterns, and writes schema `bliss-kit.m5-2-fresh-install/v1` evidence. A pass must complete within the 15-minute fresh-install budget. This machine-local proof is strong regression evidence, but final master-plan acceptance still means following the same README on a separate fresh machine.

## Verify the sample corpus

```bash
npm run verify
# or:
node src/verify-cli.mjs --corpus=sample/corpus
```

A valid result looks like:

```json
{"ok":true,"count":12,"head":"..."}
```

## Use the cockpit

```bash
node src/server.mjs --corpus=sample/corpus --mailbox=runtime/mailbox --port=4319
```

- `GET /api/entries` returns public entry data and chain-verification status.
- `GET /api/recall?q=memory&budgetTokens=800` returns budgeted cited excerpts.
- `POST /api/entries` appends a memory entry.
- `POST /api/steer` writes a steering directive, seals it into the corpus, and archives it.

All mutations require the non-simple header `x-bliss-kit-ui: same-origin`; browser forms on other sites cannot set it, which blocks cross-site writes even in the default loopback/no-token mode. Loopback also only accepts `localhost`/loopback `Host` values to reduce DNS-rebinding exposure.

The server binds to loopback by default. If `BIND_HOST` is not loopback, `BLISS_KIT_TOKEN` is required. API clients may send `Authorization: Bearer <token>`; browser users can sign in at `/login`, which sets an HttpOnly SameSite=Strict cookie. Remote login failures are throttled per client. Non-loopback serving additionally requires TLS (`BLISS_KIT_TLS_KEY`/`BLISS_KIT_TLS_CERT`), documented TLS termination (`BLISS_KIT_TLS_TERMINATED=true`), or an explicit insecure `BLISS_KIT_ALLOW_CLEARTEXT=true` override. `BLISS_KIT_ALLOWED_HOSTS` may pin accepted hostnames for remote deployment.

## Use MCP

```bash
node src/mcp-server.mjs --corpus=sample/corpus --writable
```

Without `--writable`, the MCP server is read-only. It verifies the corpus before serving tools.

## Regenerate the sample corpus

```bash
node sample/build-sample.mjs
```

This deletes and recreates only `sample/corpus`.

## Architecture

```text
src/sealed.mjs       canonical JSON, append lock, hash chain, verification
src/recall.mjs       tokenization, ranking, excerpt packing, citation budget
src/mcp-server.mjs   assistant-facing stdio memory tools
src/steering.mjs     mailbox inbox → atomic claim → sealed corpus → handled archive
src/server.mjs       local API + visual constellation cockpit
src/proof.mjs        merkle proof helpers
src/living.mjs       generated-note rendering helpers
```

## Security boundaries

- No secrets are required for local sample operation.
- Do not commit tokens or private memory data.
- Non-loopback serving requires `BLISS_KIT_TOKEN` plus TLS/TLS termination or explicit cleartext acknowledgement.
- MCP writes are disabled unless explicitly enabled.
- The sample corpus is synthetic and contains no private assets.

## License

This repository is all rights reserved. A public license is an explicit operator decision.

## Author

Maintained by [Thomas Powell](https://thomaspowell.dev/) — artificial intelligence engineer at SAS. [Thomas Powell — Artificial Intelligence Engineer on LinkedIn](https://www.linkedin.com/in/twpow/) · [Writing](https://thomaspowell.dev/writing/) · [Project appendix](https://thomaspowell.dev/projects/#bliss-kit)
