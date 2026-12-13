// Check the index so a locally ignored override cannot mask a staged credential.
import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const files = git('ls-files', '-z').split('\0').filter(Boolean);
const blocked =
  /(^|\/)(?:\.env(?:\..*)?|\.dev\.vars(?:\..*)?|\.npmrc|wrangler\..*\.jsonc|wrangler\.toml|wrangler\.json|\.wrangler|\.eval-cache|node_modules|dist)(\/|$)|\.(?:key|pem|sqlite\d*|db|p12)$/i;
for (const file of files) {
  if (['.env.example', '.dev.vars.example', 'scripts/worker-types.env'].includes(file)) {
    for (const line of git('show', ':' + file).split('\n')) {
      if (line.trim() && !/^\s*(#.*|[A-Z_]+=\s*)$/.test(line))
        throw Error('Keep example values empty in ' + file);
    }
  } else if (blocked.test(file)) throw Error('Remove private or generated file from Git: ' + file);
}
const config = JSON.parse(git('show', ':wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''));
if (
  config.routes ||
  config.route ||
  config.name !== 'sandboxwars-local' ||
  config.d1_databases.some((d) => d.database_id !== '00000000-0000-0000-0000-000000000000') ||
  config.vars.ADMIN_ENABLED !== 'false' ||
  config.vars.INTERPRET_ENABLED !== 'false'
) {
  throw Error('Keep production bindings and routes in the ignored release config.');
}
console.log('Checked public file boundaries and local Worker defaults.');
