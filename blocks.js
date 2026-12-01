// Pure parsing / transformation logic (no vscode dependency, testable with node).
const BLOCK_RE = /^\s*#\s*@block\s+(\S+)(.*)$/;
const DANGER_RE = /(^|\s)@danger(\s|$)/;
const END_RE = /^\s*#\s*@end\b/;
const ACTIVE_VAR_RE = /^\s*(export\s+)?[A-Za-z_][A-Za-z0-9_.-]*\s*=/;
const DISABLED_VAR_RE = /^(\s*)#\s*((export\s+)?[A-Za-z_][A-Za-z0-9_.-]*\s*=.*)$/;
const COMMENTED_RE = /^(\s*)# ?(.*)$/;

/** Does `text` contain a closing `q` (honouring backslash escapes inside double quotes)? */
function hasClosingQuote(text, q, start = 0) {
  for (let i = start; i < text.length; i++) {
    if (q === '"' && text[i] === '\\') { i++; continue; }
    if (text[i] === q) return true;
  }
  return false;
}

/** For an (uncommented) `KEY=value` line: the quote char if the value opens a quote it doesn't close. */
function openQuote(assignment) {
  const value = assignment.slice(assignment.indexOf('=') + 1).trimStart();
  const q = value[0];
  if (q !== '"' && q !== "'" && q !== '`') return null;
  return hasClosingQuote(value, q, 1) ? null : q;
}

/**
 * Parse "# @block group:name [@danger]" ... "# @end" blocks.
 * Each var is { line, lines: [first..last], enabled } — multi-line quoted values span several lines.
 * A block that is not closed by "# @end" (EOF or another "# @block" comes first) gets
 * state 'unclosed' and no vars, so it can never be toggled.
 */
function parse(lines) {
  const blocks = [];
  let cur = null;
  const close = closed => {
    if (!cur) return;
    if (!closed) { cur.unclosed = true; cur.vars = []; }
    blocks.push(cur);
    cur = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    const m = text.match(BLOCK_RE);
    if (m) {
      close(false);
      const id = m[1];
      const idx = id.indexOf(':');
      cur = {
        id,
        group: idx > 0 ? id.slice(0, idx) : null,
        name: idx > 0 ? id.slice(idx + 1) : id,
        line: i,
        danger: DANGER_RE.test(m[2]),
        vars: [],
      };
      continue;
    }
    if (END_RE.test(text)) { close(true); continue; }
    if (!cur) continue;

    let enabled, assignment;
    if (ACTIVE_VAR_RE.test(text)) { enabled = true; assignment = text; }
    else {
      const d = text.match(DISABLED_VAR_RE);
      if (!d) continue; // other comments / blank lines are left alone
      enabled = false; assignment = d[2];
    }

    const v = { line: i, lines: [i], enabled };
    const q = openQuote(assignment);
    if (q) {
      // Swallow continuation lines up to the closing quote (never past a block marker).
      for (let j = i + 1; j < lines.length; j++) {
        const t = lines[j];
        if (BLOCK_RE.test(t) || END_RE.test(t)) break;
        let content = t;
        if (!enabled) {
          const c = t.match(COMMENTED_RE);
          if (!c) break;
          content = c[2];
        }
        v.lines.push(j);
        i = j;
        if (hasClosingQuote(content, q)) break;
      }
    }
    cur.vars.push(v);
  }
  close(false);

  for (const b of blocks) {
    const on = b.vars.filter(v => v.enabled).length;
    b.state = b.unclosed ? 'unclosed'
      : b.vars.length === 0 ? 'empty'
      : on === b.vars.length ? 'on' : on === 0 ? 'off' : 'partial';
  }
  return blocks;
}

function enableLine(text, first) {
  const m = text.match(first ? DISABLED_VAR_RE : COMMENTED_RE);
  return m ? m[1] + m[2] : text;
}
function disableLine(text) {
  return text.replace(/^(\s*)/, '$1# ');
}

/**
 * Compute line changes to set block `id` to `enable`.
 * Enabling a grouped block disables all other blocks in its group.
 * Returns [{line, text}] for lines that change.
 */
function computeChanges(lines, blocks, id, enable) {
  const target = blocks.find(b => b.id === id);
  if (!target || target.unclosed) return [];
  const plan = [[target, enable]];
  if (enable && target.group) {
    for (const b of blocks) if (b !== target && b.group === target.group) plan.push([b, false]);
  }
  const changes = [];
  for (const [b, on] of plan) {
    for (const v of b.vars) {
      if (v.enabled === on) continue;
      v.lines.forEach((ln, k) => {
        const old = lines[ln];
        const next = on ? enableLine(old, k === 0) : disableLine(old);
        if (next !== old) changes.push({ line: ln, text: next });
      });
    }
  }
  return changes;
}

module.exports = { parse, computeChanges };
