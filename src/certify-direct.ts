/**
 * Direct example: certify a workflow output without running the server
 *
 * Shows how to use @nexart/ai-execution directly in a Node.js script —
 * useful for testing, CI jobs, or one-off certification outside n8n.
 *
 * What this demonstrates:
 *   1. Certify a simulated n8n workflow step result with certifyDecision()
 *   2. Verify the bundle locally with verifyCer()
 *   3. Save the bundle to cer.json for CLI inspection
 *
 * Run: npx tsx src/certify-direct.ts
 */

import 'dotenv/config';
import { writeFileSync } from 'fs';
import { certifyDecision, verifyCer } from '@nexart/ai-execution';

// Simulates the data that would come out of an n8n workflow step.
// In a real workflow, these values would come from upstream node outputs.
const workflowStep = {
  provider: 'openai',
  model: 'gpt-4o-mini',
  input: 'Should this expense report for $1,200 be approved?',
  output: 'APPROVED — within quarterly budget, all receipts attached.',
  workflowId: 'expense-approval-v1',
};

// ── 1. Create a CER — synchronous, no network required ───────────────────────
//
// certifyDecision() hashes the input and output, locks them into a
// certificateHash, and returns a sealed CerAiExecutionBundle.

const bundle = certifyDecision({
  provider: workflowStep.provider,
  model: workflowStep.model,
  prompt: workflowStep.input,
  input: workflowStep.input,
  output: workflowStep.output,
  parameters: { temperature: 0, maxTokens: 0, topP: null, seed: null },
  workflowId: workflowStep.workflowId,
});

// ── 2. Verify the CER locally ────────────────────────────────────────────────
//
// verifyCer() recomputes the certificateHash from the bundle contents.
// A mismatch means the bundle was modified after creation.

const verification = verifyCer(bundle);

if (!verification.ok) {
  console.error('Verification failed:', verification.errors);
  process.exit(1);
}

// ── 3. Print summary ─────────────────────────────────────────────────────────

console.log('=== NexArt CER created ===');
console.log(`Certificate hash: ${bundle.certificateHash}`);
console.log(`Execution ID:     ${bundle.snapshot.executionId}`);
console.log(`Workflow ID:      ${bundle.snapshot.workflowId}`);
console.log(`Bundle type:      ${bundle.bundleType}`);
console.log(`Created at:       ${bundle.createdAt}`);
console.log(`Verified locally: ${verification.ok}`);

// ── 4. Save to disk ──────────────────────────────────────────────────────────

const outPath = 'cer.json';
writeFileSync(outPath, JSON.stringify(bundle, null, 2), 'utf-8');

console.log(`\nBundle saved to: ${outPath}`);
console.log(`\nVerify via CLI:`);
console.log(`  npx @nexart/cli ai verify ${outPath}`);
console.log(`  npx @nexart/cli ai verify ${outPath} --json`);
