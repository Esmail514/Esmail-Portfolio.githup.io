#!/usr/bin/env node
/**
 * Create (or verify) the analytics tables in ProjectOS.
 *
 * Usage:
 *   PROJECTOS_URL=... PROJECTOS_PROJECT_ID=... PROJECTOS_SECRET_KEY=... node scripts/projectos/create-tables.mjs
 *   node scripts/projectos/create-tables.mjs --dry-run
 */

import { createClient } from './client.mjs';
import { TABLES } from './schema.mjs';

const dryRun = process.argv.includes('--dry-run');

function env(name, fallback) {
  const value = process.env[name] || fallback;
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

const client = createClient({
  baseUrl: env('PROJECTOS_URL'),
  projectId: env('PROJECTOS_PROJECT_ID'),
  secretKey: env('PROJECTOS_SECRET_KEY'),
});

async function main() {
  const existing = await client.listTables();
  const byName = new Map(existing.map((table) => [table.name, table]));
  let created = 0;
  let skipped = 0;
  let drifted = 0;

  for (const definition of TABLES) {
    const current = byName.get(definition.name);
    if (current) {
      skipped += 1;
      const currentColumns = new Set((current.columns || []).map((column) => column.name));
      const missing = definition.columns.filter((column) => !currentColumns.has(column.name));
      if (missing.length) {
        drifted += 1;
        console.warn(
          `~ ${definition.name}: exists but is missing columns: ${missing.map((column) => column.name).join(', ')}`,
        );
      } else {
        console.log(`= ${definition.name}: already exists (${currentColumns.size} columns)`);
      }
      continue;
    }
    if (dryRun) {
      console.log(`+ ${definition.name}: would create (${definition.columns.length} columns)`);
      continue;
    }
    await client.createTable({
      name: definition.name,
      displayName: definition.displayName,
      description: definition.description,
      publicRead: false,
      columns: definition.columns,
    });
    created += 1;
    console.log(`+ ${definition.name}: created (${definition.columns.length} columns)`);
  }

  console.log(
    `\nSummary: ${created} created, ${skipped} already present${drifted ? `, ${drifted} with missing columns` : ''}.`,
  );
  if (drifted) process.exitCode = 2;
}

main().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});
