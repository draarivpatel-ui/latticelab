import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

// Build search strings without literal self-matching
const RANDOM_PATTERN = 'Math' + '.random';
const USER_PATH = '/Users' + '/';

// ---------------------------------------------------------------------------
// Helper: recursively find all files
// ---------------------------------------------------------------------------

function findFiles(dir, ext) {
  const results = [];
  const entries = readdirSync(dir);
  for (const entry of entries) {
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

// ---------------------------------------------------------------------------
// No randomness anywhere in source
// ---------------------------------------------------------------------------

test('no random calls in any JS source file', () => {
  const jsFiles = [
    ...findFiles(join(rootDir, 'src'), '.js'),
    ...findFiles(join(rootDir, 'js'), '.js'),
    ...findFiles(join(rootDir, 'scripts'), '.js'),
  ];
  for (const file of jsFiles) {
    const content = readFileSync(file, 'utf-8');
    assert.ok(!content.includes(RANDOM_PATTERN), `Random call found in ${file}`);
  }
});

test('no random calls in any test file', () => {
  const testFiles = findFiles(join(rootDir, 'tests'), '.js');
  for (const file of testFiles) {
    const content = readFileSync(file, 'utf-8');
    // Skip this file itself since it contains the search pattern
    if (file.endsWith('project.test.js')) continue;
    assert.ok(!content.includes(RANDOM_PATTERN), `Random call found in ${file}`);
  }
});

// ---------------------------------------------------------------------------
// No external URLs in runtime files
// ---------------------------------------------------------------------------

test('no external URLs in index.html', () => {
  const content = readFileSync(join(rootDir, 'index.html'), 'utf-8');
  const urlPatterns = [
    /https?:\/\/(?!www\.w3\.org)/gi,
    /\/\/cdn\./gi,
    /\/\/unpkg\./gi,
    /\/\/cdnjs\./gi,
    /fonts\.googleapis\./gi,
    /fonts\.gstatic\./gi,
  ];
  for (const pattern of urlPatterns) {
    const matches = content.match(pattern);
    assert.ok(!matches, `External URL found in index.html: ${matches}`);
  }
});

test('no external URLs in styles.css', () => {
  const content = readFileSync(join(rootDir, 'styles.css'), 'utf-8');
  assert.ok(!content.includes('http://'), 'http:// found in styles.css');
  assert.ok(!content.includes('https://'), 'https:// found in styles.css');
  assert.ok(!content.includes('@import'), '@import found in styles.css');
  assert.ok(!content.includes('url('), 'url() found in styles.css');
});

test('no external URLs in app.js', () => {
  const content = readFileSync(join(rootDir, 'js', 'app.js'), 'utf-8');
  const withoutNs = content.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
  assert.ok(!withoutNs.includes('http://'), 'http:// found in app.js');
  assert.ok(!withoutNs.includes('https://'), 'https:// found in app.js');
  assert.ok(!withoutNs.includes('fetch('), 'fetch() found in app.js');
  assert.ok(!withoutNs.includes('XMLHttpRequest'), 'XMLHttpRequest found in app.js');
});

test('no external URLs in engine files', () => {
  const engineFiles = findFiles(join(rootDir, 'src', 'engine'), '.js');
  for (const file of engineFiles) {
    const content = readFileSync(file, 'utf-8');
    assert.ok(!content.includes('http://'), `http:// found in ${file}`);
    assert.ok(!content.includes('https://'), `https:// found in ${file}`);
    assert.ok(!content.includes('fetch('), `fetch() found in ${file}`);
    assert.ok(!content.includes('import('), `dynamic import() found in ${file}`);
  }
});

// ---------------------------------------------------------------------------
// No absolute user paths in tracked files
// ---------------------------------------------------------------------------

test('no absolute user paths in any source file', () => {
  const allFiles = [
    ...findFiles(join(rootDir, 'src'), '.js'),
    ...findFiles(join(rootDir, 'js'), '.js'),
    ...findFiles(join(rootDir, 'scripts'), '.js'),
    ...findFiles(join(rootDir, 'tests'), '.js'),
  ];
  const textFiles = ['index.html', 'styles.css', 'package.json', 'README.md', 'DEVPOST_SUBMISSION_PACK.md'];
  for (const f of textFiles) {
    try {
      allFiles.push(join(rootDir, f));
    } catch { /* file may not exist yet */ }
  }

  for (const file of allFiles) {
    let content;
    try {
      content = readFileSync(file, 'utf-8');
    } catch {
      continue;
    }
    // Skip this file itself since it contains the search pattern
    if (file.endsWith('project.test.js')) continue;
    assert.ok(!content.includes(USER_PATH), `Absolute path found in ${file}`);
  }
});

// ---------------------------------------------------------------------------
// .nojekyll is 0 bytes
// ---------------------------------------------------------------------------

test('.nojekyll exists and is 0 bytes', () => {
  const path = join(rootDir, '.nojekyll');
  const stat = statSync(path);
  assert.equal(stat.size, 0, '.nojekyll is not 0 bytes');
});

// ---------------------------------------------------------------------------
// No em dashes or en dashes in README and DEVPOST pack
// ---------------------------------------------------------------------------

test('no em dashes or en dashes in README.md', () => {
  let content;
  try {
    content = readFileSync(join(rootDir, 'README.md'), 'utf-8');
  } catch {
    return;
  }
  assert.ok(!content.includes('—'), 'Em dash found in README.md');
  assert.ok(!content.includes('–'), 'En dash found in README.md');
});

test('no em dashes or en dashes in DEVPOST_SUBMISSION_PACK.md', () => {
  let content;
  try {
    content = readFileSync(join(rootDir, 'DEVPOST_SUBMISSION_PACK.md'), 'utf-8');
  } catch {
    return;
  }
  assert.ok(!content.includes('—'), 'Em dash found in DEVPOST_SUBMISSION_PACK.md');
  assert.ok(!content.includes('–'), 'En dash found in DEVPOST_SUBMISSION_PACK.md');
});

// ---------------------------------------------------------------------------
// AI disclosure present
// ---------------------------------------------------------------------------

test('README.md contains AI disclosure', () => {
  let content;
  try {
    content = readFileSync(join(rootDir, 'README.md'), 'utf-8');
  } catch {
    return;
  }
  const lower = content.toLowerCase();
  assert.ok(
    lower.includes('ai') && (lower.includes('assist') || lower.includes('generat') || lower.includes('disclos')),
    'AI disclosure not found in README.md'
  );
});

test('DEVPOST_SUBMISSION_PACK.md contains AI disclosure', () => {
  let content;
  try {
    content = readFileSync(join(rootDir, 'DEVPOST_SUBMISSION_PACK.md'), 'utf-8');
  } catch {
    return;
  }
  const lower = content.toLowerCase();
  assert.ok(
    lower.includes('ai') && (lower.includes('assist') || lower.includes('generat') || lower.includes('disclos')),
    'AI disclosure not found in DEVPOST_SUBMISSION_PACK.md'
  );
});

// ---------------------------------------------------------------------------
// All engine modules pass node --check (syntax)
// ---------------------------------------------------------------------------

test('all engine JS files have valid syntax', async () => {
  const { execSync } = await import('node:child_process');
  const engineFiles = findFiles(join(rootDir, 'src', 'engine'), '.js');
  for (const file of engineFiles) {
    try {
      execSync(`node --check "${file}"`, { stdio: 'pipe' });
    } catch (e) {
      assert.fail(`Syntax error in ${file}: ${e.stderr}`);
    }
  }
});

test('app.js has valid syntax', async () => {
  const { execSync } = await import('node:child_process');
  const file = join(rootDir, 'js', 'app.js');
  try {
    execSync(`node --check "${file}"`, { stdio: 'pipe' });
  } catch (e) {
    assert.fail(`Syntax error in app.js: ${e.stderr}`);
  }
});

// ---------------------------------------------------------------------------
// Project structure tests
// ---------------------------------------------------------------------------

test('package.json exists and is valid JSON', () => {
  const content = readFileSync(join(rootDir, 'package.json'), 'utf-8');
  const pkg = JSON.parse(content);
  assert.ok(pkg.name);
  assert.ok(pkg.scripts);
  assert.ok(pkg.scripts.test);
  assert.ok(pkg.scripts.check);
});

test('index.html exists', () => {
  const stat = statSync(join(rootDir, 'index.html'));
  assert.ok(stat.isFile());
});

test('styles.css exists', () => {
  const stat = statSync(join(rootDir, 'styles.css'));
  assert.ok(stat.isFile());
});

test('js/app.js exists', () => {
  const stat = statSync(join(rootDir, 'js', 'app.js'));
  assert.ok(stat.isFile());
});

test('sw.js exists and has valid syntax without external URLs', async () => {
  const { execSync } = await import('node:child_process');
  const file = join(rootDir, 'sw.js');
  const stat = statSync(file);
  assert.ok(stat.isFile());
  execSync(`node --check "${file}"`, { stdio: 'pipe' });
  const content = readFileSync(file, 'utf-8');
  assert.ok(content.includes("CACHE_NAME = 'latticelab-v3'"));
  assert.ok(content.includes("'./src/engine/takeaway.js'"), 'takeaway.js missing from SW precache list');
  assert.ok(content.includes("key.startsWith('latticelab-')"), 'SW cache cleanup must stay scoped to latticelab-* prefixes');
  assert.ok(!/https?:\/\//i.test(content));
});

test('all 7 engine modules exist', () => {
  const modules = ['ashby.js', 'lattice.js', 'composite.js', 'stress.js', 'presets.js', 'export.js', 'takeaway.js'];
  for (const mod of modules) {
    const stat = statSync(join(rootDir, 'src', 'engine', mod));
    assert.ok(stat.isFile(), `Missing engine module: ${mod}`);
  }
});

test('scripts/check.js exists', () => {
  const stat = statSync(join(rootDir, 'scripts', 'check.js'));
  assert.ok(stat.isFile());
});
