#!/usr/bin/env node
/**
 * LatticeLab Project Check Script
 * Verifies: syntax, zero external URLs, .nojekyll 0 bytes,
 * zero absolute user paths, zero em/en dashes in docs.
 * Exit code 0 = all checks pass, 1 = failures found.
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const SELF = fileURLToPath(import.meta.url);

// Construct search patterns without literal self-matching
const RANDOM_PAT = 'Math' + '.random';
const USER_PAT = '/Users' + '/';

let passed = 0;
let failed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (e) {
    failed++;
    failures.push({ name, error: e.message });
    console.log(`  FAIL  ${name}: ${e.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function findFiles(dir, ext) {
  const results = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === 'node_modules' || entry === '.git') continue;
      results.push(...findFiles(full, ext));
    } else if (entry.endsWith(ext)) {
      results.push(full);
    }
  }
  return results;
}

console.log('\nLatticeLab Project Checks\n');

// ---------------------------------------------------------------------------
// 1. Syntax check on all JS files
// ---------------------------------------------------------------------------

console.log('1. Syntax Check (node --check)');
const jsFiles = [
  join(rootDir, 'sw.js'),
  ...findFiles(join(rootDir, 'src'), '.js'),
  ...findFiles(join(rootDir, 'js'), '.js'),
  ...findFiles(join(rootDir, 'scripts'), '.js'),
  ...findFiles(join(rootDir, 'tests'), '.js'),
];
for (const file of jsFiles) {
  const rel = relative(rootDir, file);
  check(`syntax: ${rel}`, () => {
    execSync(`node --check "${file}"`, { stdio: 'pipe' });
  });
}

// ---------------------------------------------------------------------------
// 2. Zero external runtime URLs
// ---------------------------------------------------------------------------

console.log('\n2. Zero External Runtime URLs');
const runtimeFiles = [
  join(rootDir, 'index.html'),
  join(rootDir, 'styles.css'),
  join(rootDir, 'js', 'app.js'),
  ...findFiles(join(rootDir, 'src', 'engine'), '.js'),
];

const externalPatterns = [
  { pattern: /https?:\/\/(?!www\.w3\.org\/2000\/svg)/gi, name: 'http(s) URL (excluding SVG namespace)' },
  { pattern: /\/\/cdn\./gi, name: 'CDN reference' },
  { pattern: /\/\/unpkg\./gi, name: 'unpkg reference' },
  { pattern: /\/\/cdnjs\./gi, name: 'cdnjs reference' },
  { pattern: /fonts\.googleapis\./gi, name: 'Google Fonts' },
  { pattern: /fonts\.gstatic\./gi, name: 'Google Fonts static' },
  { pattern: /@import\s+url/gi, name: 'CSS import url' },
  { pattern: /fetch\s*\(/gi, name: 'fetch call' },
  { pattern: /XMLHttpRequest/gi, name: 'XMLHttpRequest' },
];

for (const file of runtimeFiles) {
  if (!existsSync(file)) continue;
  const rel = relative(rootDir, file);
  const content = readFileSync(file, 'utf-8');
  for (const { pattern, name } of externalPatterns) {
    check(`${rel}: no ${name}`, () => {
      const matches = content.match(pattern);
      assert(!matches, `Found ${name}: ${matches ? matches[0] : ''}`);
    });
  }
}

check('styles.css: no url() references', () => {
  const content = readFileSync(join(rootDir, 'styles.css'), 'utf-8');
  assert(!content.includes('url('), 'Found url() in styles.css');
});

check('sw.js: no external URLs', () => {
  const content = readFileSync(join(rootDir, 'sw.js'), 'utf-8');
  assert(!/https?:\/\//i.test(content), 'Found external http(s) URL in sw.js');
});

// ---------------------------------------------------------------------------
// 3. Zero randomness (skip self)
// ---------------------------------------------------------------------------

console.log('\n3. Zero Randomness');
const allJsFiles = [
  join(rootDir, 'sw.js'),
  ...findFiles(join(rootDir, 'src'), '.js'),
  ...findFiles(join(rootDir, 'js'), '.js'),
  ...findFiles(join(rootDir, 'scripts'), '.js'),
  ...findFiles(join(rootDir, 'tests'), '.js'),
];
for (const file of allJsFiles) {
  if (file === SELF) continue;
  const rel = relative(rootDir, file);
  check(`${rel}: no random calls`, () => {
    const content = readFileSync(file, 'utf-8');
    assert(!content.includes(RANDOM_PAT), 'Found random call');
  });
}

// ---------------------------------------------------------------------------
// 4. .nojekyll is 0 bytes
// ---------------------------------------------------------------------------

console.log('\n4. .nojekyll Check');
check('.nojekyll exists', () => {
  assert(existsSync(join(rootDir, '.nojekyll')), '.nojekyll not found');
});
check('.nojekyll is 0 bytes', () => {
  const stat = statSync(join(rootDir, '.nojekyll'));
  assert(stat.size === 0, `.nojekyll is ${stat.size} bytes, expected 0`);
});

// ---------------------------------------------------------------------------
// 5. Zero absolute user paths (skip self)
// ---------------------------------------------------------------------------

console.log('\n5. Zero Absolute User Paths');
const textFiles = [
  join(rootDir, 'sw.js'),
  ...findFiles(join(rootDir, 'src'), '.js'),
  ...findFiles(join(rootDir, 'js'), '.js'),
  ...findFiles(join(rootDir, 'scripts'), '.js'),
  ...findFiles(join(rootDir, 'tests'), '.js'),
  join(rootDir, 'index.html'),
  join(rootDir, 'styles.css'),
  join(rootDir, 'package.json'),
  join(rootDir, 'README.md'),
  join(rootDir, 'DEVPOST_SUBMISSION_PACK.md'),
].filter(f => existsSync(f));

for (const file of textFiles) {
  if (file === SELF) continue;
  const rel = relative(rootDir, file);
  check(`${rel}: no absolute user path`, () => {
    const content = readFileSync(file, 'utf-8');
    assert(!content.includes(USER_PAT), 'Found absolute user path');
  });
}

// ---------------------------------------------------------------------------
// 6. Zero em/en dashes in README and DEVPOST pack
// ---------------------------------------------------------------------------

console.log('\n6. Zero Em/En Dashes in Docs');
const docFiles = ['README.md', 'DEVPOST_SUBMISSION_PACK.md'];
for (const doc of docFiles) {
  const path = join(rootDir, doc);
  if (!existsSync(path)) {
    check(`${doc}: exists`, () => { throw new Error('File not found'); });
    continue;
  }
  check(`${doc}: no em dash`, () => {
    const content = readFileSync(path, 'utf-8');
    assert(!content.includes('—'), 'Found em dash');
  });
  check(`${doc}: no en dash`, () => {
    const content = readFileSync(path, 'utf-8');
    assert(!content.includes('–'), 'Found en dash');
  });
}

// ---------------------------------------------------------------------------
// 7. AI disclosure present
// ---------------------------------------------------------------------------

console.log('\n7. AI Disclosure');
for (const doc of docFiles) {
  const path = join(rootDir, doc);
  if (!existsSync(path)) continue;
  check(`${doc}: contains AI disclosure`, () => {
    const content = readFileSync(path, 'utf-8').toLowerCase();
    const hasAI = content.includes('ai') || content.includes('artificial intelligence');
    const hasDisclosure = content.includes('assist') || content.includes('generat') || content.includes('disclos') || content.includes('written by');
    assert(hasAI && hasDisclosure, 'AI disclosure not found');
  });
}

// ---------------------------------------------------------------------------
// 8. Required files exist
// ---------------------------------------------------------------------------

console.log('\n8. Required Files');
const requiredFiles = [
  'package.json', 'index.html', 'styles.css', 'sw.js', 'js/app.js',
  'src/engine/ashby.js', 'src/engine/lattice.js', 'src/engine/composite.js',
  'src/engine/stress.js', 'src/engine/presets.js', 'src/engine/export.js',
  'src/engine/takeaway.js',
  'scripts/check.js', 'README.md', 'DEVPOST_SUBMISSION_PACK.md', '.nojekyll',
  'LICENSE',
];
for (const f of requiredFiles) {
  check(`${f} exists`, () => {
    assert(existsSync(join(rootDir, f)), 'File not found');
  });
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

console.log(`\n${'='.repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log('='.repeat(50));

if (failed > 0) {
  console.log('\nFailures:');
  for (const f of failures) {
    console.log(`  - ${f.name}: ${f.error}`);
  }
  process.exit(1);
} else {
  console.log('\nAll checks passed.');
  process.exit(0);
}
