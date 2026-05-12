# Sentinel — 90-second demo script

**Goal:** show three scams caught in under 90 seconds, each via a distinct QVAC capability, with zero outbound network traffic during the run.

**Setup before recording:**
- App has been launched once already so models are cached on disk (so the loader is instant in the demo). Verify by toggling off network and re-launching — models should load offline.
- Fixtures in [demo/samples/](demo/samples/):
  - `fake-airdrop-url.txt` — one line, e.g. `https://claim-phantom-rewards.app/airdrop` (a domain matching our seed corpus pattern)
  - `support-impersonation.png` — screenshot of a fake "Tether support" DM asking for a recovery phrase
  - `drainer-tx.b64` — base64 of a serialized Solana transaction whose only instruction is `SPL Token Approve` with `u64::MAX` to a non-allowlisted address
- A small "network monitor" widget visible somewhere on screen (e.g. `bmon`, `nload`, or macOS Activity Monitor → Network) so viewers can see the outbound bytes line stay at zero during the analyses.
- Window sized 1100×780 (the default). Dark mode (default).

---

## Storyboard

### 0:00 – 0:10 — Cold open
- **Visual:** Sentinel window opens. Three tabs visible at the top: Link Check, Screenshot Check, Transaction Check. Network monitor visible.
- **Voiceover:** "This is Sentinel. It catches Solana wallet scams *before* you sign. Everything you're about to see runs on this laptop — no cloud, no API key, no telemetry."

### 0:10 – 0:30 — Link Check (capabilities: RAG + LLM)
- **Action:** Paste `https://claim-phantom-rewards.app/airdrop` into the Link Check input. Click *Check link*.
- **Visual:** Verdict banner turns **red — Dangerous**. Two RAG hits show in "Matched known scams" with scores around 0.70–0.80 (the `claim-` and `-rewards` drainer-domain patterns from our seed corpus). Three reasons listed. Footer badges glow: `rag • llm`.
- **Voiceover:** "Sentinel embedded the URL on-device, retrieved similar known drainer domains from a local vector store, and the local LLM confirmed the verdict."

### 0:30 – 0:55 — Screenshot Check (capabilities: OCR + RAG + LLM)
- **Action:** Drag `support-impersonation.png` onto the Screenshot Check drop zone. Click *Check screenshot*.
- **Visual:** Loader briefly shows OCR running. Verdict comes back **yellow — Suspicious** (or red if the message contains "recovery phrase"). Summary calls out impersonation. RAG hits include `@tether_official_help` and `lure-005` (the seed-phrase request lure). Footer badges: `ocr • rag • llm`.
- **Voiceover:** "A screenshot of a DM — the kind nobody should paste into a cloud chatbot. Sentinel ran OCR locally, matched the language to known impersonation lures, and flagged it."

### 0:55 – 1:20 — Transaction Check (capabilities: tx-decode + LLM)
- **Action:** Open `drainer-tx.b64`, copy contents, paste into the Transaction Check textarea. Click *Check transaction*.
- **Visual:** Verdict instantly **red — Dangerous** (the static decoder flags the unlimited approval before the LLM is even invoked). Reasons list: "Grant UNLIMITED spend permission to …", "Unlimited token approval to a non-allowlisted address. Drainer signature pattern." Footer badges: `tx-decode • llm`.
- **Voiceover:** "And the actual signing payload. Sentinel decoded an SPL Token Approve for u64::MAX to a non-allowlisted address — the exact byte pattern a token drainer uses. The user never had to read base64."

### 1:20 – 1:30 — Close
- **Visual:** Cut to the network monitor: outbound traffic line is flat at zero for the entire run. Then back to the app, scroll over the three completed verdicts.
- **Voiceover:** "Five QVAC capabilities — LLM, OCR, embeddings, RAG, plus transcription and translation on the roadmap — all on-device. The data never left this machine, because it can't."

---

## What to say if anything goes wrong on the take

- **Model loading is visible at start:** that's fine — narrate it. "First-launch is downloading three models; subsequent launches are fully offline." Then cut to a pre-warmed session for the take.
- **LLM gives a borderline-suspicious verdict on the link:** the RAG hits alone carry the demo. The score is the truth.
- **OCR misses a word:** zoom into the verdict reasons — they're driven by RAG and the LLM's image understanding, not just OCR text.

## What we are NOT showing (and why)

- **Speech transcription / translation** — wired into the SDK build but not surfaced in v1 UI. Mention as roadmap on the closing slide.
- **A real wallet connection** — out of scope per [CLAUDE.md §3](../CLAUDE.md). The textarea-paste flow is the demo.
- **Browser extension** — stretch goal.

## Recording checklist

- [ ] Network monitor visible the whole time
- [ ] Models pre-cached (verify by airplane-mode launch)
- [ ] Three fixtures in `demo/samples/`
- [ ] Dark mode on, system notifications off, screen recorder set to 1080p+
- [ ] Two practice runs before the real take — the voiceover timing is tight at 90s
