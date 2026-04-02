# nexart-n8n

Certify any n8n workflow result as a tamper-evident NexArt record using only n8n's built-in HTTP Request node — no custom nodes or plugins required.

---

## Who this is for

Automation teams and developers who want a verifiable, auditable record of what an n8n workflow decided or produced — especially for AI-assisted decisions, approvals, classifications, or any workflow step whose output matters after the fact.

---

## What this demonstrates

NexArt produces **Certified Execution Records** — cryptographically-sealed, locally-verifiable audit records for AI operations. Each CER contains a hash of the model, input, output, and parameters, sealed into a `certificateHash`. Any modification after creation is detectable.

This repo shows how to certify an n8n workflow output by pointing n8n's built-in HTTP Request node at a small local certifier service.

---

## How it works

```
n8n workflow
  │
  │  Manual Trigger → Set Workflow Output
  │
  ▼  POST { provider, model, input, output, workflowId }
NexArt certifier service  (src/server.ts, runs locally)
  │
  │  certifyDecision() — synchronous, no external network call
  ▼
CerAiExecutionBundle
  ├── bundleType: "cer.ai.execution.v1"
  ├── certificateHash: "sha256:..."   ← tamper-evident fingerprint
  ├── createdAt: "..."
  └── snapshot
      ├── executionId
      ├── provider / model
      ├── input / inputHash
      ├── output / outputHash
      └── workflowId
  │
  ▼  returned to n8n as JSON
n8n can store, forward, or display the certificateHash
```

---

## Repo structure

```
nexart-n8n/
  README.md
  package.json
  .env.example
  tsconfig.json
  src/
    server.ts            — Express certifier service (two endpoints)
    certify-direct.ts    — Standalone script: certify without the server
  workflows/
    certify-ai-output.json  — n8n workflow to import
```

---

## Prerequisites

- Node.js 18+
- npm or pnpm
- n8n (cloud or self-hosted) — only needed to run the workflow; the certifier service and direct example work without it

---

## Install

```bash
git clone https://github.com/nexart-io/nexart-n8n
cd nexart-n8n
npm install
```

---

## Environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

```env
# Port the certifier service listens on (default: 3001)
PORT=3001

# Optional — only needed if you want NexArt node attestation
# Get your key at: https://nexart.io/dashboard/api
# NEXART_NODE_URL=https://node.nexart.io
# NEXART_API_KEY=nxa_...
```

The certifier service does not need an API key to create and verify CERs locally.

---

## Option A — Run the certifier service and import the n8n workflow

### Step 1: Start the certifier service

```bash
npm start
# or
npx tsx src/server.ts
```

**Expected output:**

```
NexArt certifier listening on http://localhost:3001
  POST /certify — create a CER for a workflow result
  POST /verify  — verify an existing CER bundle
```

### Step 2: Import the workflow into n8n

1. Open n8n.
2. Go to **Workflows → Import from file**.
3. Select `workflows/certify-ai-output.json`.

> **URL note — read before running**
>
> Both HTTP Request nodes in the imported workflow call `http://localhost:3001` by default.
> This works when n8n and the certifier service run on the same machine.
>
> - **n8n in Docker:** change the hostname to `host.docker.internal`, e.g. `http://host.docker.internal:3001`
> - **n8n on a remote server:** deploy the certifier service to a reachable host and update both HTTP Request node URLs to point to it
>
> To update the URL, open each HTTP Request node and edit the **URL** field.

4. Click **Execute workflow**.

The workflow runs four nodes in sequence:

| Node | Type | What it does |
|------|------|-------------|
| Start | Manual Trigger | Starts the workflow |
| Set Workflow Output | Set | Provides the AI result to certify (edit these values) |
| Certify with NexArt | HTTP Request | `POST /certify` → returns `{ certificateHash, bundle }` |
| Verify the CER | HTTP Request | `POST /verify` → returns `{ ok, code, errors }` |

### Step 3: Check the output

After the workflow runs, select the **Certify with NexArt** node to see its output:

```json
{
  "certificateHash": "sha256:a3f1e7b2...",
  "bundle": {
    "bundleType": "cer.ai.execution.v1",
    "certificateHash": "sha256:a3f1e7b2...",
    "createdAt": "2026-03-25T12:00:00.000Z",
    "version": "0.1",
    "snapshot": {
      "executionId": "3f1c7a2b-...",
      "provider": "openai",
      "model": "gpt-4o-mini",
      "input": "Should this expense report for $1,200 be approved?",
      "output": "APPROVED — within quarterly budget, all receipts attached.",
      "workflowId": "expense-approval-v1",
      ...
    }
  }
}
```

Select the **Verify the CER** node to see verification:

```json
{
  "ok": true,
  "code": "OK",
  "errors": []
}
```

### Customise the workflow

Open the **Set Workflow Output** node and change the field values to match your actual workflow:

| Field | Description |
|-------|-------------|
| `provider` | AI provider or system that produced the result (e.g. `openai`, `anthropic`, `n8n`) |
| `model` | Model or classifier name (e.g. `gpt-4o-mini`, `expense-classifier-v2`) |
| `input` | The question, prompt, or data the step received |
| `output` | The result, decision, or classification the step produced |
| `workflowId` | An identifier for your workflow (e.g. `expense-approval-v1`) |

---

## Option B — Certify directly from a script (no n8n needed)

If you want to certify a workflow result from code rather than from n8n, use the standalone script:

```bash
npm run example:direct
# or
npx tsx src/certify-direct.ts
```

**Expected output:**

```
=== NexArt CER created ===
Certificate hash: sha256:a3f1e7b2...
Execution ID:     3f1c7a2b-...
Workflow ID:      expense-approval-v1
Bundle type:      cer.ai.execution.v1
Created at:       2026-03-25T12:00:00.000Z
Verified locally: true

Bundle saved to: cer.json

Verify via CLI:
  npx @nexart/cli ai verify cer.json
  npx @nexart/cli ai verify cer.json --json
```

---

## Certifier service API reference

### `POST /certify`

Creates a CER from a workflow step result.

**Request body:**

```json
{
  "provider": "openai",
  "model": "gpt-4o-mini",
  "input": "Should this expense report be approved?",
  "output": "APPROVED — receipts verified.",
  "workflowId": "expense-approval-v1",
  "appId": "my-app"
}
```

`provider`, `model`, `input`, and `output` are required. All other fields are optional.

**Response:**

```json
{
  "certificateHash": "sha256:...",
  "bundle": { ... }
}
```

### `POST /verify`

Verifies an existing CER bundle. Send the `bundle` object from a `/certify` response as the request body.

**Response (verified):**

```json
{ "ok": true, "code": "OK", "errors": [] }
```

**Response (failed):**

```json
{ "ok": false, "code": "CERTIFICATE_HASH_MISMATCH", "errors": ["..."] }
```

---

## How to inspect or verify a CER

### Via the NexArt CLI

```bash
# Human-readable
npx @nexart/cli ai verify cer.json

# Machine-readable JSON
npx @nexart/cli ai verify cer.json --json
```

### In code

```ts
import { verifyCer } from '@nexart/ai-execution';
import { readFileSync } from 'fs';

const bundle = JSON.parse(readFileSync('cer.json', 'utf-8'));
const result = verifyCer(bundle);

console.log(result.ok);    // true = not tampered
console.log(result.code);  // "OK"
```

### Online

Visit **[verify.nexart.io](https://verify.nexart.io)** and paste the `certificateHash` to look up an attested bundle on the NexArt node.

---

## Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `@nexart/ai-execution` | `^0.12.0` | CER creation and verification |
| `express` | `^4.18.0` | Certifier service HTTP server |
| `dotenv` | `^16.0.0` | `.env` file loading |

---

## Links

- NexArt: [nexart.io](https://nexart.io)
- Verify a CER: [verify.nexart.io](https://verify.nexart.io)
- Docs: [docs.nexart.io](https://docs.nexart.io)
- n8n: [n8n.io](https://n8n.io)

---

## License

MIT
