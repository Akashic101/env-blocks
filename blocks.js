// Pure parsing / transformation logic (no vscode dependency, testable with node).
const BLOCK_RE = /^\s*#\s*@block\s+(\S+)/;
const END_RE = /^\s*#\s*@end\b/;
const ACTIVE_VAR_RE = /^\s*(export\s+)?[A-Za-z_][A-Za-z0-9_.-]*\s*=/;
const DISABLED_VAR_RE = /^(\s*)#\s?((export\s+)?[A-Za-z_][A-Za-z0-9_.-]*\s*=.*)$/;

/** Parse "# @block group:name" ... "# @end" blocks. */
function parse(lines) {
  const blocks = [];
  let cur = null;
  const close = () => { if (cur) { blocks.push(cur); cur = null; } };
  lines.forEach((text, i) => {
    const m = text.match(BLOCK_RE);
    if (m) {
      close();
      const id = m[1];
      const idx = id.indexOf(':');
      cur = {
        id,
        group: idx > 0 ? id.slice(0, idx) : null,
        name: idx > 0 ? id.slice(idx + 1) : id,
        line: i,
        vars: [],
      };
      return;
    }
    if (END_RE.test(text)) { close(); return; }
    if (!cur) return;
    if (ACTIVE_VAR_RE.test(text)) cur.vars.push({ line: i, enabled: true });
    else if (DISABLED_VAR_RE.test(text)) cur.vars.push({ line: i, enabled: false });
    // other comments / blank lines are left alone
  });
  close();
  for (const b of blocks) {
    const on = b.vars.filter(v => v.enabled).length;
    b.state = b.vars.length === 0 ? 'empty' : on === b.vars.length ? 'on' : on === 0 ? 'off' : 'partial';
  }
  return blocks;
}

function enableLine(text) {
  const m = text.match(DISABLED_VAR_RE);
  return m ? m[1] + m[2] : text;
}
function disableLine(text) {
  return ACTIVE_VAR_RE.test(text) ? text.replace(/^(\s*)/, '$1# ') : text;
}

/**
 * Compute line changes to set block `id` to `enable`.
 * Enabling a grouped block disables all other blocks in its group.
 * Returns [{line, text}] for lines that change.
 */
function computeChanges(lines, blocks, id, enable) {
  const target = blocks.find(b => b.id === id);
  if (!target) return [];
  const plan = [[target, enable]];
  if (enable && target.group) {
    for (const b of blocks) if (b !== target && b.group === target.group) plan.push([b, false]);
  }
  const changes = [];
  for (const [b, on] of plan) {
    for (const v of b.vars) {
      const old = lines[v.line];
      const next = on ? enableLine(old) : disableLine(old);
      if (next !== old) changes.push({ line: v.line, text: next });
    }
  }
  return changes;
}

module.exports = { parse, computeChanges };
