/**
 * NexArt certifier service for n8n
 *
 * A minimal Express server that n8n calls via its HTTP Request node.
 * Exposes two endpoints:
 *
 *   POST /certify  — receive a workflow step result, return a CER bundle
 *   POST /verify   — verify an existing CER bundle, return { ok, code }
 *
 * Start:  npm start
 *         npx tsx src/server.ts
 */

import 'dotenv/config';
import express, { Request, Response } from 'express';
import { certifyDecision, verifyCer } from '@nexart/ai-execution';
import type { AiExecutionParameters } from '@nexart/ai-execution';

const DEFAULT_PARAMETERS: AiExecutionParameters = {
  temperature: 0,
  maxTokens: 0,
  topP: null,
  seed: null,
};

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT ?? 3001);

// ── POST /certify ─────────────────────────────────────────────────────────────
//
// Body (JSON):
//   provider    string  — AI provider or system label (e.g. "openai", "n8n")
//   model       string  — model or node name (e.g. "gpt-4o-mini", "expense-classifier")
//   input       string | object  — the step's input data
//   output      string | object  — the step's result to certify
//   prompt      string  — optional; defaults to input if omitted
//   workflowId  string  — optional workflow identifier
//   appId       string  — optional application identifier
//
// Response (JSON):
//   { certificateHash: string, bundle: CerAiExecutionBundle }

app.post('/certify', (req: Request, res: Response) => {
  const { provider, model, input, output, prompt, workflowId, appId, parameters } = req.body;

  if (!provider || !model || input == null || output == null) {
    res.status(400).json({
      error: 'Missing required fields: provider, model, input, output',
    });
    return;
  }

  try {
    const bundle = certifyDecision({
      provider,
      model,
      prompt: prompt ?? (typeof input === 'string' ? input : JSON.stringify(input)),
      input,
      output,
      parameters: { ...DEFAULT_PARAMETERS, ...parameters },
      workflowId: workflowId ?? null,
      appId: appId ?? null,
    });

    res.json({ certificateHash: bundle.certificateHash, bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ error: message });
  }
});

// ── POST /verify ──────────────────────────────────────────────────────────────
//
// Body (JSON): a full CerAiExecutionBundle (the `bundle` field from /certify)
//
// Response (JSON):
//   200  { ok: true,  code: "OK",   errors: [] }
//   422  { ok: false, code: string, errors: string[] }

app.post('/verify', (req: Request, res: Response) => {
  try {
    const result = verifyCer(req.body);
    res.status(result.ok ? 200 : 422).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(400).json({ ok: false, code: 'UNKNOWN_ERROR', errors: [message] });
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`NexArt certifier listening on http://localhost:${PORT}`);
  console.log(`  POST /certify — create a CER for a workflow result`);
  console.log(`  POST /verify  — verify an existing CER bundle`);
});
