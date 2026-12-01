const assert = require('assert');
const { parse, computeChanges } = require('./blocks');
const src = `APP_NAME=demo

# @block db:local
# Local docker postgres
DATABASE_URL=postgres://localhost/dev
DB_POOL=5
# @end

# @block db:staging
# DATABASE_URL=postgres://staging/app
#DB_POOL=10
# @end

# @block debug
# export DEBUG=1
# @end`;
let lines = src.split('\n');
const apply = (id, on) => {
  const ch = computeChanges(lines, parse(lines), id, on);
  for (const c of ch) lines[c.line] = c.text;
};
let b = parse(lines);
assert.deepStrictEqual(b.map(x => [x.id, x.state]), [['db:local','on'],['db:staging','off'],['debug','off']]);
apply('db:staging', true);
b = parse(lines);
assert.deepStrictEqual(b.map(x => x.state), ['off','on','off']);
assert.ok(lines.includes('# Local docker postgres'), 'real comments untouched');
assert.ok(lines.includes('# DATABASE_URL=postgres://localhost/dev'));
assert.ok(lines.includes('DB_POOL=10'));
apply('debug', true);
assert.ok(lines.includes('export DEBUG=1'));
apply('debug', false);
assert.ok(lines.includes('# export DEBUG=1'));
assert.strictEqual(lines[0], 'APP_NAME=demo');
console.log(lines.join('\n')); console.log('\nALL TESTS PASSED');
