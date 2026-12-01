#!/usr/bin/env -S npx tsx
/**
 * Gives every question in questionBank without a language `lang: 'en'` (quiz languages,
 * docs/languages-design.md, 2026-11-30). Every question before then is English, and pool
 * queries now ask for a language, so run this before the functions that ask are deployed.
 * Safe to run again: questions that have a language are left alone.
 *
 *   npx tsx scripts/backfill-bank-lang.ts --dry-run                       # emulator, count only
 *   npx tsx scripts/backfill-bank-lang.ts                                 # emulator
 *   npx tsx scripts/backfill-bank-lang.ts --project qualk-a173e --dry-run
 *   npx tsx scripts/backfill-bank-lang.ts --project qualk-a173e
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const { values: args } = parseArgs({
  options: {
    project: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
  },
});

async function useCliLogin(): Promise<void> {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return;
  const require = createRequire(join(root, 'package.json'));
  const auth = require('firebase-tools/lib/auth.js');
  const creds = require('firebase-tools/lib/defaultCredentials.js');
  const account = auth.getGlobalDefaultAccount();
  if (!account) throw new Error('Sign in with `npx firebase login` first.');
  process.env.GOOGLE_APPLICATION_CREDENTIALS = await creds.getCredentialPathAsync(account);
}

async function main() {
  if (args.project) {
    await useCliLogin();
    console.log(`Real project ${args.project}`);
  } else {
    process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
    console.log(`Firestore emulator at ${process.env.FIRESTORE_EMULATOR_HOST}`);
  }
  initializeApp({ projectId: args.project ?? 'demo-qualk' });
  const db = getFirestore();
  const snap = await db.collection('questionBank').select('lang').get();
  const missing = snap.docs.filter((d) => d.get('lang') === undefined);
  const counts: Record<string, number> = {};
  for (const d of snap.docs) {
    const lang = String(d.get('lang') ?? 'none');
    counts[lang] = (counts[lang] ?? 0) + 1;
  }
  console.log(`${snap.size} questions: ${JSON.stringify(counts)}`);
  if (args['dry-run']) {
    console.log(`Dry run: would set lang 'en' on ${missing.length}.`);
    return;
  }
  for (let i = 0; i < missing.length; i += 400) {
    const batch = db.batch();
    for (const d of missing.slice(i, i + 400)) batch.update(d.ref, { lang: 'en' });
    await batch.commit();
  }
  console.log(`Set lang 'en' on ${missing.length}.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? (err.stack ?? err.message) : String(err));
  process.exitCode = 1;
});
