# CLAUDE.md — Sentinel

> Agent brief for building **Sentinel**, a Colosseum Frontier + Tether QVAC side-track submission.
> Read this file top-to-bottom before writing any code. Re-read the **Scope guardrails** section every time you are tempted to add a feature.

---

## 1. What we are building (one paragraph)

Sentinel is an **on-device scam and phishing shield for Solana wallet users**, built on Tether's QVAC SDK. The user pastes a suspicious link, drops in a screenshot of a DM, uploads a voice-call recording, or pipes a Solana transaction payload through Sentinel before signing. Every analysis step — OCR, semantic similarity to known scams, transaction decoding, LLM reasoning, speech transcription, translation — runs **locally via `@qvac/sdk`**. Nothing about the user's wallet activity, private messages, or seed-adjacent material ever touches a cloud API. The deliverable is an Electron desktop app (primary) plus a thin browser-extension shim (stretch).

---

## 2. Why this wins (and what you must protect in every PR)

The Tether side track is judged on four weighted criteria. **Every change you make must defend the rubric line it touches.** If a refactor would weaken any of these, stop and ask.

| Weight | Criterion | How Sentinel defends it |
|---|---|---|
| 40% | Technical depth of QVAC integration | We use **five** QVAC capabilities — LLM (multimodal), OCR, embeddings/RAG, transcription with diarization, translation — each wired to a distinct attack vector. No capability is decorative. |
| 30% | Product value | Drainers + social-engineering scams are the #1 cause of retail crypto loss on Solana. Every wallet user is a target. Existing tools (Blowfish, Pocket Universe) only inspect tx payloads; we cover the social layer they miss. |
| 20% | Innovation | A *local, multimodal* defense is novel. Cloud AI cannot serve this — users will not (and should not) paste seed phrases, private DMs, or voice-call audio into a hosted API. The on-device constraint is the whole reason the product can exist. |
| 10% | Demo quality | The video must show three scams caught in <90 seconds, each via a different QVAC capability. Plan the demo first; build to the demo. |

**Hard rule:** if a feature does not directly serve one of these four boxes, it does not ship for v1.

---

## 3. Scope guardrails (read this every session)

Deadline is hours, not weeks. Cut ruthlessly.

**In scope for v1 (ship this):**
1. Electron desktop app, single window, three tabs: **Link Check**, **Screenshot Check**, **Transaction Check**.
2. QVAC capabilities wired end-to-end: **LLM (multimodal) + OCR + embeddings/RAG**.
3. One Solana hook: paste-a-transaction-payload → decode SPL Token / System Program instructions → plain-English explanation from the local LLM.
4. A seed scam-corpus (~50 entries: known drainer domains, impersonation handles, lure phrases) ingested into a RAG workspace at first launch.
5. README with architecture diagram, threat model, "why on-device" paragraph, and reproducible run instructions.
6. 90-second demo video.

**Out of scope for v1 (cut on sight):**
- Mobile app (Expo). Mention in roadmap. Do **not** start.
- Real wallet integration via wallet-adapter. Use a paste-the-payload textarea.
- Speech-to-text and translation as fully wired features. Ship a **stub command** for each that loads the model and runs one canned input, proving the integration compiles. Show it on a roadmap slide.
- User accounts, settings persistence beyond a single JSON file, telemetry, auto-update.
- Multi-language UI. English only.
- Anything blockchain-write. Sentinel is read-only / advisory.

**If you finish v1 with time left**, in this order: (a) wire speech transcription end-to-end with a real voice-scam sample, (b) wire translation, (c) browser-extension shim that posts the active tab URL+screenshot to the Electron app via localhost, (d) WDK integration. Do not skip ahead.

---

## 4. Repo layout

```
sentinel/
├── CLAUDE.md                  ← this file
├── README.md                  ← user-facing, written LAST
├── package.json
├── qvac.config.json           ← QVAC SDK config (cache dir, plugins)
├── electron/
│   ├── main.ts                ← Electron main process, owns the QVAC SDK
│   ├── preload.ts             ← contextBridge: exposes ipc handlers to renderer
│   └── ipc.ts                 ← typed ipc channel definitions
├── src/
│   ├── renderer/              ← React UI
│   │   ├── App.tsx
│   │   ├── tabs/
│   │   │   ├── LinkCheck.tsx
│   │   │   ├── ScreenshotCheck.tsx
│   │   │   └── TxCheck.tsx
│   │   └── components/        ← Verdict.tsx, RiskBadge.tsx, etc.
│   ├── core/                  ← all QVAC logic, no UI imports
│   │   ├── models.ts          ← loadAllModels(), unloadAll()
│   │   ├── ocr.ts             ← runOcr(image) → text blocks
│   │   ├── llm.ts             ← analyze(prompt, image?) → Verdict
│   │   ├── rag.ts             ← bootstrapCorpus(), searchCorpus(text)
│   │   ├── tx-decode.ts       ← decode Solana tx → human-readable steps
│   │   └── pipeline.ts        ← orchestrates a full check across capabilities
│   ├── corpus/
│   │   └── seed-scams.json    ← starter scam corpus
│   └── types.ts               ← Verdict, RiskLevel, ScamEntry, etc.
├── demo/
│   ├── samples/               ← fixtures used in the demo video
│   │   ├── fake-airdrop.png
│   │   ├── drainer-tx.json
│   │   └── support-impersonation.png
│   └── script.md              ← exact lines spoken in the demo video
└── docs/
    ├── architecture.svg
    └── threat-model.md
```

---

## 5. QVAC SDK — the only API reference you need

We use the unified `@qvac/sdk` package. **Do not invent functions.** If a capability is not on this list, it does not exist; check `node_modules/@qvac/sdk/dist/*.d.ts` before guessing.

### 5.1 Install

```bash
npm i @qvac/sdk
# Node ≥ 22.17, npm ≥ 10.9 are required. Verify before running.
```

`package.json` must contain `"type": "module"`. The SDK is ESM-only.

### 5.2 Model lifecycle

```ts
import { loadModel, unloadModel, LLAMA_3_2_1B_INST_Q4_0 } from "@qvac/sdk";

const llmId = await loadModel({
  modelSrc: LLAMA_3_2_1B_INST_Q4_0,
  modelType: "llm",
  modelConfig: { ctx_size: 4096 },
  onProgress: (p) => console.log("llm load", p),
});

// ... use llmId ...

await unloadModel({ modelId: llmId });
```

- Model constants are exported from `@qvac/sdk` (e.g. `LLAMA_3_2_1B_INST_Q4_0`). For non-LLM models we need to look up the right exported constant or use `modelRegistrySearch({...})`.
- Always pass `onProgress` for first-run downloads — the app must show a loading state, not freeze.
- Unload models in `app.on("before-quit")`. Leaked models hold GPU memory across restarts.

### 5.3 LLM completion (text + image)

```ts
import { completion } from "@qvac/sdk";

const run = completion({
  modelId: llmId,
  history: [
    { role: "system", content: SENTINEL_SYSTEM_PROMPT },
    { role: "user", content: "Analyze this message for scam indicators: ..." },
    // For multimodal, attach image via the message format the SDK expects;
    // verify in node_modules/@qvac/sdk/dist before coding — do not guess.
  ],
  stream: true,
});

for await (const event of run.events) {
  if (event.type === "contentDelta") process.stdout.write(event.text);
}
const final = await run.final;
```

The system prompt must force JSON output (see §6.2). Parse `final.content` (or aggregate `contentDelta`s) and validate against a zod schema before showing anything to the UI.

### 5.4 OCR

```ts
import { ocr } from "@qvac/sdk";

const { blocks } = ocr({ modelId: ocrId, image: "/path/to/screenshot.png" });
const allBlocks = await blocks;
const extractedText = allBlocks.map(b => b.text).join("\n");
```

`image` accepts a path or a Buffer. We pass Buffers from the Electron renderer via IPC.

### 5.5 Embeddings + RAG

The two flows in the SDK:

**Full-pipeline ingest** (we use this for the seed corpus on first launch):
```ts
import { ragIngest } from "@qvac/sdk";

await ragIngest({
  modelId: embedId,
  documents: scamEntries.map(s => `${s.kind}: ${s.text} (source: ${s.source})`),
  workspace: "sentinel-scams",
});
```

**Search** (we use this on every Link Check and Screenshot Check):
```ts
import { ragSearch } from "@qvac/sdk";

const hits = await ragSearch({
  modelId: embedId,
  query: suspiciousText,
  topK: 5,
  workspace: "sentinel-scams",
});
// hits → array with score + chunk text. Threshold at score >= 0.78 for "match".
```

The workspace is implicitly opened by `ragIngest` and `ragSearch`. Call `ragCloseWorkspace({ workspace: "sentinel-scams" })` on app quit.

### 5.6 Transcription (stub for v1, real for v1.5)

```ts
import { transcribe } from "@qvac/sdk";

const text = await transcribe({ modelId: whisperId, audio: "/path/to/call.wav" });
```

For diarization we need the Parakeet model with the Sortformer artifacts (see error code `PARAKEET_ARTIFACTS_REQUIRED`). v1 ships a stub command that loads Parakeet and runs one fixture; full UI wiring is v1.5.

### 5.7 Translation (stub for v1)

```ts
import { translate } from "@qvac/sdk";

const result = translate({
  modelId: nmtId,
  text: foreignText,
  from: "auto",
  to: "en",
  modelType: "nmt",
});
const englishText = await result.text;
```

### 5.8 What the SDK does NOT do

- It does not fetch URLs. We fetch the HTML/screenshot ourselves (in the Electron main process, via `net` or `playwright-core` if we add it).
- It does not parse Solana transactions. We use `@solana/web3.js` + the SPL Token program layout for `tx-decode.ts`.
- It does not enforce JSON output from the LLM. We must prompt for JSON and validate with zod.

---

## 6. The core pipeline

### 6.1 The `Verdict` contract — the single shape the UI consumes

Define this in `src/types.ts` and never deviate:

```ts
export type RiskLevel = "safe" | "suspicious" | "dangerous";

export interface Verdict {
  risk: RiskLevel;
  confidence: number;        // 0..1
  summary: string;           // 1 sentence, plain English, no jargon
  reasons: string[];         // 2–5 bullet-style strings
  matchedCorpus: Array<{     // populated by ragSearch
    text: string;
    score: number;
    source: string;
  }>;
  capabilitiesUsed: Array<"ocr" | "llm" | "rag" | "tx-decode" | "translate" | "stt">;
}
```

Every check (link, screenshot, tx) returns a `Verdict`. Every UI tab renders a `Verdict` the same way. This makes the demo video feel coherent.

### 6.2 The LLM system prompt

Pin this in `src/core/llm.ts` as a constant. Do not let it drift. The trailing JSON-schema clause is non-negotiable — without it the model returns prose and our zod parse fails.

```
You are Sentinel, an on-device security analyst for Solana wallet users.
You analyze messages, screenshots, URLs, and transaction summaries for scam
and phishing indicators. You are conservative: when in doubt, flag as
"suspicious", not "safe". You are not a financial advisor and you never
recommend any token or action other than "do not proceed" or "verify with
the official source".

You always reply with a single JSON object matching this schema, no prose
before or after, no markdown fences:

{
  "risk": "safe" | "suspicious" | "dangerous",
  "confidence": <number 0..1>,
  "summary": <string, one sentence>,
  "reasons": [<string>, ...]   // 2 to 5 entries
}
```

### 6.3 Orchestration in `pipeline.ts`

Each tab calls one function. Each function returns a `Verdict`.

```
checkLink(url) →
  fetch page text/screenshot in main process
  → ocr if screenshot only → text
  → ragSearch(text)
  → llm.analyze(text, image?, ragHits)
  → assemble Verdict, capabilitiesUsed = ["ocr","rag","llm"]

checkScreenshot(imageBuffer) →
  ocr(image)
  → ragSearch(ocrText)
  → llm.analyze(ocrText, image, ragHits)
  → Verdict, capabilitiesUsed = ["ocr","rag","llm"]

checkTransaction(payloadBase64) →
  tx-decode → human-readable instruction list
  → llm.analyze(decodedSteps)
  → Verdict, capabilitiesUsed = ["tx-decode","llm"]
```

RAG hits are passed into the LLM prompt as context ("Similar known scams: ..."). This is why we count RAG as a meaningful integration, not a sidecar.

---

## 7. Architecture decisions, with reasons

**Electron, not pure web.** QVAC ships as an npm package that loads native models; it cannot run in a browser sandbox. Electron lets us own a Node process with the SDK while still using React for the UI.

**SDK lives in the main process, never the renderer.** The renderer cannot import `@qvac/sdk` directly (no Node native modules). All QVAC calls go through `ipcMain.handle` channels defined in `electron/ipc.ts`. The preload script exposes typed wrappers to the renderer via `contextBridge`.

**One LLM, one OCR model, one embedding model.** Switching models mid-session is allowed but burns time and GPU memory. Pick the smallest models that pass our demo fixtures. Larger models do not score more points if they make the demo laggy.

**Cache on disk.** First launch downloads models (slow, needs network). Subsequent launches must be offline-capable — that is literally the QVAC pitch. Verify offline launch works before recording the demo.

**No telemetry, no analytics, no error reporting to a third party.** Sentinel's entire credibility rests on "your data does not leave the device." Do not add Sentry, PostHog, or anything similar. A local log file is fine.

---

## 8. Solana transaction decoding

`src/core/tx-decode.ts` accepts a base64-encoded serialized transaction (what Phantom shows in its sign popup) and returns an array of human-readable steps.

**v1 coverage (must work):**
- System Program: `Transfer` (SOL transfers)
- SPL Token Program: `Transfer`, `TransferChecked`, `Approve`, `SetAuthority`
- Detect unlimited `Approve` to non-allowlisted programs → flag as `dangerous` before the LLM even sees it.

**Out of scope for v1:** Jupiter swaps, Raydium LP ops, NFT marketplace ix decoding. Mention as roadmap.

Use `@solana/web3.js` `VersionedTransaction.deserialize` and walk `message.compiledInstructions`. Resolve account keys against `staticAccountKeys`.

---

## 9. Seed scam corpus

`src/corpus/seed-scams.json` — about 50 entries to start. Each entry:

```json
{
  "id": "drainer-001",
  "kind": "drainer-domain" | "lure-phrase" | "impersonation-handle" | "fake-popup",
  "text": "claim your free USDT airdrop, connect wallet to verify",
  "source": "manually curated, May 2026",
  "severity": "dangerous"
}
```

Sources to seed from (collect entries by hand — do not scrape live during the hackathon):
- Public Solana scam reports from @realDrakeSec, @SolanaFloor, @PhantomSec
- ChainPatrol, Scam Sniffer public lists
- Known drainer domain patterns: `claim-`, `-airdrop`, `-rewards`, `-verify`, lookalikes of `phantom.app`, `solana.com`, `tether.to`

Ingested into the `sentinel-scams` RAG workspace on first launch (idempotent: check `ragListWorkspaces` first; only ingest if absent).

---

## 10. UI rules

- Three tabs. No more. No settings page in v1.
- One **big paste/drop zone** per tab. No multi-step wizards.
- The `Verdict` renders as: a colored banner (green/yellow/red), the summary sentence, an expandable "Why" with the reasons, and a "Matched known scams" panel that shows RAG hits with their scores. The capability badges (`ocr • rag • llm`) sit in the footer of the verdict — judges should see at a glance that multiple QVAC capabilities ran.
- Loading states must show **which model is loading**: "Downloading OCR model (45%)..." not a generic spinner. This is part of the demo.
- Dark mode default. Crypto users live in dark mode.

---

## 11. README — what it must contain

Written last, but plan it now so the build serves it.

1. **One-line pitch** ("Sentinel is an on-device scam shield for Solana wallets, powered by Tether QVAC.")
2. **The problem** — drainers, social engineering, why on-chain tx simulators are not enough. 2 paragraphs.
3. **Why this only works on-device** — the privacy argument, with concrete examples (seed phrases in DMs, voice-call audio, screenshots of private chats). 1 paragraph. This is the innovation rubric in narrative form; do not skip.
4. **Architecture diagram** — single SVG showing user → Electron → QVAC SDK (OCR, LLM, RAG embed) → Verdict. No cloud arrows anywhere.
5. **QVAC capabilities used** — bulleted table mapping each capability to the attack vector it covers. This is the 40% rubric in tabular form.
6. **Quickstart** — `npm install`, `npm run dev`. First-launch download size and time, expected.
7. **Demo video** — embed link.
8. **Threat model** — what Sentinel catches, what it does not catch (zero-day drainer contracts, e.g.), and explicit honesty about false-positive rate.
9. **Roadmap** — speech-to-text scam-call detection, translation for non-English scams, WDK-based reference wallet, mobile via Expo.
10. **Credits / license** — Apache 2.0 (matches QVAC), link to QVAC docs and the Superteam listing.

---

## 12. Demo video — 90 seconds, plan before building

Storyboard (write to `demo/script.md`):

1. **0–10s** Open Sentinel. Three tabs visible. One sentence voiceover: what it is, that it runs locally.
2. **10–30s Link Check.** Paste a fake-airdrop URL. Verdict: `dangerous`, two RAG hits shown with scores, three LLM reasons. Capability badges show `ocr • rag • llm`.
3. **30–55s Screenshot Check.** Drag in a screenshot of a "Tether support" DM. OCR extracts the text live (visible progress). Verdict: `suspicious`, summary calls out impersonation. Capability badges glow as each capability runs.
4. **55–80s Transaction Check.** Paste a serialized tx that grants unlimited USDC approval. Sentinel decodes it ("This transaction grants address X unlimited spend permission on your USDC") before the LLM speaks. Verdict: `dangerous`.
5. **80–90s** Voiceover: "All five QVAC capabilities, all on-device, zero cloud calls." Cut to a `htop`-style view or a network monitor showing zero outbound traffic during the run.

Record the demo with **fixtures**, not live data. The fixtures live in `demo/samples/`. Determinism > drama.

---

## 13. Build / run / submit

```bash
npm install
npm run dev        # Electron in dev, hot reload renderer
npm run build      # production bundle
npm run package    # electron-builder → dmg / exe / AppImage
```

**Submission checklist** (work this list, do not freestyle):

- [ ] Public GitHub repo, Apache 2.0 license
- [ ] README sections 1–10 from §11 above all present
- [ ] `npm install && npm run dev` works on a clean clone with only Node 22 installed
- [ ] First launch downloads models with visible progress
- [ ] Second launch works fully offline (verify by disabling network)
- [ ] All three tabs return a valid `Verdict` for the demo fixtures
- [ ] Demo video uploaded, link in README
- [ ] Architecture diagram committed as SVG (not PNG screenshot)
- [ ] Submitted to the Superteam Earn listing before the deadline
- [ ] Submitted to the Colosseum Frontier main hackathon as well (required for eligibility)

---

## 14. Working norms for the agent

- **Read this file at the start of every session.** Goals drift; this file does not.
- **Verify before guessing.** Before calling any QVAC function, open `node_modules/@qvac/sdk/dist/*.d.ts` and confirm the signature. The listing on the hackathon page is marketing; the `.d.ts` is truth.
- **One feature at a time, end-to-end.** Land Link Check fully (UI + IPC + core + fixture + passing) before starting Screenshot Check. Do not parallelize three half-finished tabs.
- **Commit message format:** `area: change` — e.g. `core/llm: pin system prompt`, `renderer: add verdict badge`.
- **When stuck on the SDK, check the order:** (1) `.d.ts` files, (2) https://docs.qvac.tether.io/sdk/api/, (3) Tether Discord. Do not invent a workaround that bypasses the SDK.
- **Time check every 90 minutes.** If you are behind the cut list in §3, drop the next-lowest-priority item without negotiating.

---

## 15. Anti-goals (things that will cost us the prize if you do them)

- Wrapping a cloud API "for now, we'll swap later." Tether will see it in the repo. Auto-disqualify.
- Adding QVAC capabilities that don't surface in the UI. The judges grade the integration on what the demo shows.
- "Polishing" the UI at the expense of a working third capability. 40% > 10%.
- Forgetting to submit the main Colosseum entry. The side track requires it.
- Recording a demo over a flaky model download. Pre-cache, then record.

End of brief. Build.