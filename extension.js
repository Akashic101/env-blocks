const vscode = require('vscode');
const path = require('path');
const { parse, computeChanges } = require('./blocks');

// `.env`, `.env.local`, `.env.production`, `prod.env`, … — but not `.envrc` (direnv shell script).
const ENV_GLOB = '**/{.env,.env.*,*.env}';
const isEnvDoc = doc => {
  const base = path.basename(doc.uri.fsPath);
  return base === '.env' || base.startsWith('.env.') || base.endsWith('.env');
};
const docLines = doc => Array.from({ length: doc.lineCount }, (_, i) => doc.lineAt(i).text);

/** The env file the status bar / switch command targets. */
async function resolveEnvDoc() {
  const ed = vscode.window.activeTextEditor;
  if (ed && isEnvDoc(ed.document)) return ed.document;
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return undefined;
  const rel = vscode.workspace.getConfiguration('envBlocks').get('file', '.env');
  const uri = vscode.Uri.joinPath(folder.uri, rel);
  try { return await vscode.workspace.openTextDocument(uri); } catch { return undefined; }
}

async function setBlock(uri, id, enable) {
  const doc = await vscode.workspace.openTextDocument(uri);
  const lines = docLines(doc);
  const changes = computeChanges(lines, parse(lines), id, enable);
  if (!changes.length) return;
  const edit = new vscode.WorkspaceEdit();
  for (const c of changes) edit.replace(uri, doc.lineAt(c.line).range, c.text);
  await vscode.workspace.applyEdit(edit);
  if (vscode.workspace.getConfiguration('envBlocks').get('autoSave', true)) await doc.save();
}

const DANGER = '❗';
const dangerActive = b => b.danger && (b.state === 'on' || b.state === 'partial');

/** Ask before enabling a block marked with @danger. Returns true to go ahead. */
async function confirmDanger(b) {
  const ok = 'Switch';
  const answer = await vscode.window.showWarningMessage(
    `Switch to "${b.id}"?`,
    { modal: true, detail: 'This block is marked as dangerous. Are you sure you want to switch to it?' },
    ok
  );
  return answer === ok;
}

const icon = s => (s === 'on' ? '$(pass-filled)' : s === 'partial' ? '$(circle-large-outline)' : '$(circle-outline)');

function activate(context) {
  const changed = new vscode.EventEmitter();

  // ---- CodeLens above every "# @block" line ----
  const lensProvider = {
    onDidChangeCodeLenses: changed.event,
    provideCodeLenses(doc) {
      if (!isEnvDoc(doc)) return [];
      return parse(docLines(doc)).flatMap(b => {
        const range = new vscode.Range(b.line, 0, b.line, 0);
        if (b.state === 'unclosed') {
          return [new vscode.CodeLens(range, { title: '$(warning) missing "# @end" — block ignored', command: '' })];
        }
        const label = { on: 'active', off: 'inactive', partial: 'partially active', empty: 'no variables' }[b.state];
        const enable = b.state !== 'on';
        const warn = b.danger ? `${DANGER} ` : '';
        return [
          new vscode.CodeLens(range, { title: `${warn}${icon(b.state)} ${label}${b.danger ? ' — dangerous' : ''}`, command: '' }),
          new vscode.CodeLens(range, {
            title: warn + (enable ? (b.group ? `Use this ${b.group}` : 'Enable') : 'Disable'),
            command: 'envBlocks.set',
            arguments: [doc.uri, b.id, enable],
          }),
        ];
      });
    },
  };
  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider({ pattern: ENV_GLOB }, lensProvider)
  );

  // ---- Status bar: one item per group (+ one for ungrouped blocks) ----
  // Items are kept per group and updated in place (no flicker); refreshes are debounced.
  const items = new Map();
  let refreshing = Promise.resolve();
  const doRefresh = () => (refreshing = refreshing.then(async () => {
    const doc = await resolveEnvDoc();
    const blocks = doc ? parse(docLines(doc)).filter(b => b.state !== 'unclosed') : [];
    const groups = new Map();
    for (const b of blocks) {
      const g = b.group || '';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(b);
    }
    for (const [g, item] of items) {
      if (!groups.has(g)) { item.dispose(); items.delete(g); }
    }
    for (const [g, bs] of groups) {
      let item = items.get(g);
      if (!item) {
        item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
        items.set(g, item);
      }
      const danger = bs.filter(dangerActive);
      const warn = danger.length ? `${DANGER} ` : '';
      if (g) {
        const active = bs.filter(b => b.state === 'on').map(b => b.name);
        item.text = `${warn}$(database) ${g}: ${active.length ? active.join('+') : 'none'}`;
      } else {
        item.text = `${warn}$(symbol-variable) env: ${bs.filter(b => b.state === 'on').length}/${bs.length}`;
      }
      item.backgroundColor = danger.length ? new vscode.ThemeColor('statusBarItem.errorBackground') : undefined;
      item.tooltip = (danger.length ? `DANGER: ${danger.map(b => b.id).join(', ')} active\n` : '')
        + `${path.basename(doc.uri.fsPath)} — click to switch`;
      item.command = { command: 'envBlocks.switch', title: 'Switch', arguments: [g] };
      item.show();
    }
  }).catch(err => console.error('[env-blocks]', err)));

  let timer;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(doRefresh, 200);
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('envBlocks.set', async (uri, id, enable) => {
      if (enable) {
        const doc = await vscode.workspace.openTextDocument(uri);
        const b = parse(docLines(doc)).find(x => x.id === id);
        if (b && b.danger && b.state !== 'on' && !(await confirmDanger(b))) return false;
      }
      // The resulting text change / save events update CodeLens and status bar.
      await setBlock(uri, id, enable);
      return true;
    }),

    vscode.commands.registerCommand('envBlocks.switch', async group => {
      const doc = await resolveEnvDoc();
      if (!doc) return vscode.window.showWarningMessage('Env Blocks: no .env file found.');
      let blocks = parse(docLines(doc)).filter(b => b.state !== 'unclosed');
      if (typeof group === 'string') blocks = blocks.filter(b => (b.group || '') === group);
      if (!blocks.length) return vscode.window.showInformationMessage('Env Blocks: no "# @block" markers found.');
      const pick = await vscode.window.showQuickPick(
        blocks.map(b => ({
          label: `${b.danger ? DANGER + ' ' : ''}${icon(b.state)} ${b.name}`,
          description: b.group ? `[${b.group}]` : undefined,
          detail: (b.state === 'on' ? 'active — select to disable' : 'select to enable')
            + (b.danger ? ' · dangerous' : ''),
          block: b,
        })),
        { placeHolder: `Switch block in ${path.basename(doc.uri.fsPath)}` }
      );
      if (!pick) return;
      const b = pick.block;
      // Grouped & already on: nothing to do (radio). Ungrouped: toggle.
      const enable = b.group ? true : b.state !== 'on';
      const done = await vscode.commands.executeCommand('envBlocks.set', doc.uri, b.id, enable);
      if (!done) return;
      vscode.window.setStatusBarMessage(`Env Blocks: ${b.id} ${enable ? 'enabled' : 'disabled'}`, 3000);
    }),

    vscode.workspace.onDidChangeTextDocument(e => { if (isEnvDoc(e.document)) { changed.fire(); refresh(); } }),
    vscode.workspace.onDidSaveTextDocument(d => { if (isEnvDoc(d)) refresh(); }),
    vscode.window.onDidChangeActiveTextEditor(() => refresh()),
    vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('envBlocks')) refresh(); }),
    { dispose: () => { clearTimeout(timer); items.forEach(i => i.dispose()); items.clear(); } }
  );

  const watcher = vscode.workspace.createFileSystemWatcher(ENV_GLOB);
  watcher.onDidChange(refresh); watcher.onDidCreate(refresh); watcher.onDidDelete(refresh);
  context.subscriptions.push(watcher);

  doRefresh();
}

function deactivate() {}
module.exports = { activate, deactivate };
