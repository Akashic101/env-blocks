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

// Helper for isolated cases.
const toggle = (src, id, on) => {
  const l = src.split('\n');
  for (const c of computeChanges(l, parse(l), id, on)) l[c.line] = c.text;
  return l.join('\n');
};

// 1. Unclosed blocks are ignored and never swallow following variables.
{
  const src = '# @block db:a\nDB=1\n\nAPP_SECRET=x\nPORT=3000';
  assert.strictEqual(parse(src.split('\n'))[0].state, 'unclosed');
  assert.strictEqual(toggle(src, 'db:a', false), src);
  const src2 = '# @block db:a\nDB=1\n# @block db:b\n# DB=2\n# @end';
  const bs = parse(src2.split('\n'));
  assert.deepStrictEqual(bs.map(x => x.state), ['unclosed', 'off']);
  assert.strictEqual(toggle(src2, 'db:b', true), '# @block db:a\nDB=1\n# @block db:b\nDB=2\n# @end');
}

// 2. Multi-line quoted values are toggled as a whole and round-trip.
{
  const on = '# @block k:a\nKEY="-----BEGIN KEY-----\nabc\n  indented\n\n-----END KEY-----"\nOTHER=1\n# @end';
  const off = '# @block k:a\n# KEY="-----BEGIN KEY-----\n# abc\n  # indented\n# \n# -----END KEY-----"\n# OTHER=1\n# @end';
  const b0 = parse(on.split('\n'))[0];
  assert.deepStrictEqual(b0.vars.map(v => v.lines), [[1, 2, 3, 4, 5], [6]]);
  assert.strictEqual(toggle(on, 'k:a', false), off);
  assert.strictEqual(parse(off.split('\n'))[0].state, 'off');
  assert.strictEqual(toggle(off, 'k:a', true), on);
  // single-quoted, escaped quote inside double quotes, and quotes closed on the same line
  assert.strictEqual(parse(["# @block x", "A='a", "b'", 'B="x\\"y"', 'C="z"', '# @end'])[0].vars.length, 3);
  // an unterminated quote never runs past "# @end"
  const bad = '# @block x\nA="oops\nB=1\n# @end\nOUTSIDE=1';
  assert.ok(toggle(bad, 'x', false).endsWith('# @end\nOUTSIDE=1'));
}

// 3. Any number of spaces after "#" is recognised as a disabled variable.
assert.strictEqual(toggle('# @block d\n#  DEBUG=1\n#\tTRACE=1\n# @end', 'd', true), '# @block d\nDEBUG=1\nTRACE=1\n# @end');

// @danger flag
{
  const bs = parse(['# @block db:prod @danger', '# DB=1', '# @end', '# @block db:dev', 'DB=2', '# @end', '# @block x  @dangerous', '# @end']);
  assert.deepStrictEqual(bs.map(b => [b.id, b.danger]), [['db:prod', true], ['db:dev', false], ['x', false]]);
}

console.log('ALL TESTS PASSED');
