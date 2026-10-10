const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

/**
 * Portable test runner script for TestRank V2 frontend.
 *
 * Recursively discovers all `*.test.ts` files under `tests/` using standard Node.js
 * filesystem APIs without relying on shell globbing (bash globstar) or platform-specific
 * path expansions.
 */

function findTestFiles(dir) {
  let results = [];
  if (!fs.existsSync(dir)) {
    return results;
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(findTestFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".test.ts")) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

const testsDir = path.resolve(__dirname, "../tests");
const testFiles = findTestFiles(testsDir);

if (testFiles.length === 0) {
  console.error(`[ERROR] No test files matching *.test.ts found in ${testsDir}`);
  process.exit(1);
}

console.log(`[TEST RUNNER] Discovered ${testFiles.length} test files:`);
for (const file of testFiles) {
  console.log(`  - ${path.relative(path.resolve(__dirname, ".."), file)}`);
}

const registerScript = path.resolve(__dirname, "../tests/register.js");

const args = [
  "-r",
  registerScript,
  "-r",
  "sucrase/register",
  "--test",
  ...testFiles,
];

const result = spawnSync(process.execPath, args, {
  stdio: "inherit",
  cwd: path.resolve(__dirname, ".."),
  env: process.env,
});

if (result.error) {
  console.error("[TEST RUNNER ERROR] Failed to spawn test process:", result.error);
  process.exit(1);
}

if (result.signal) {
  console.error(`[TEST RUNNER ERROR] Test process terminated by signal: ${result.signal}`);
  process.exit(1);
}

process.exit(result.status !== null ? result.status : 1);
