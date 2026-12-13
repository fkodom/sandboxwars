import { spawnSync } from 'node:child_process';

// prepare runs after npm install/npm ci. Archives without Git and CI builds do
// not need a local hook. Never silently replace an existing hook manager.
if (!process.env.CI) {
  const probe = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { encoding: 'utf8' });
  if (probe.status === 0 && probe.stdout.trim() === 'true') {
    const current = spawnSync('git', ['config', '--get', 'core.hooksPath'], { encoding: 'utf8' });
    const path = current.stdout.trim();
    if (path && path !== '.githooks') {
      console.error(`Existing hooksPath (${path}) retained. Add .githooks/pre-commit to your hook chain.`);
      process.exitCode = 1;
    } else {
      const installed = spawnSync('git', ['config', '--local', 'core.hooksPath', '.githooks'], { stdio: 'inherit' });
      process.exitCode = installed.status ?? 1;
    }
  }
}
