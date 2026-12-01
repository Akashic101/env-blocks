const vscode = require('vscode');
const path = require('path');
const { parse, computeChanges } = require('./blocks');

const isEnvDoc = doc => {
  const base = path.basename(doc.uri.fsPath);
  return base.startsWith('.env') || base.endsWith('.env');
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
        const label = { on: 'active', off: 'inactive', partial: 'partially active', empty: 'no variables' }[b.state];
        const enable = b.state !== 'on';
        return [
          new vscode.CodeLens(range, { title: `${icon(b.state)} ${label}`, command: '' }),
          new vscode.CodeLens(range, {
            title: enable ? (b.group ? `Use this ${b.group}` : 'Enable') : 'Disable',
            command: 'envBlocks.set',
            arguments: [doc.uri, b.id, enable],
          }),
        ];
      });
    },
  };
  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider([{ pattern: '**/.env*' }, { pattern: '**/*.env' }], lensProvider)
  );

  // ---- Status bar: one item per group (+ one for ungrouped blocks) ----
  let items = [];
  let refreshing = Promise.resolve();
  const refresh = () => (refreshing = refreshing.then(async () => {
    items.forEach(i => i.dispose());
    items = [];
    const doc = await resolveEnvDoc();
    if (!doc) return;
    const blocks = parse(docLines(doc));
    const groups = new Map();
    for (const b of blocks) {
      const g = b.group || '';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(b);
    }
    for (const [g, bs] of groups) {
      const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
      if (g) {
        const active = bs.filter(b => b.state === 'on').map(b => b.name);
        item.text = `$(database) ${g}: ${active.length ? active.join('+') : 'none'}`;
      } else {
        item.text = `$(symbol-variable) env: ${bs.filter(b => b.state === 'on').length}/${bs.length}`;
      }
      item.tooltip = `${path.basename(doc.uri.fsPath)} — click to switch`;
      item.command = { command: 'envBlocks.switch', title: 'Switch', arguments: [g] };
      item.show();
      items.push(item);
    }
  }).catch(err => console.error('[env-blocks]', err)));

  context.subscriptions.push(
    vscode.commands.registerCommand('envBlocks.set', async (uri, id, enable) => {
      await setBlock(uri, id, enable);
      changed.fire();
      refresh();
    }),

    vscode.commands.registerCommand('envBlocks.switch', async group => {
      const doc = await resolveEnvDoc();
      if (!doc) return vscode.window.showWarningMessage('Env Blocks: no .env file found.');
      let blocks = parse(docLines(doc));
      if (typeof group === 'string') blocks = blocks.filter(b => (b.group || '') === group);
      if (!blocks.length) return vscode.window.showInformationMessage('Env Blocks: no "# @block" markers found.');
      const pick = await vscode.window.showQuickPick(
        blocks.map(b => ({
          label: `${icon(b.state)} ${b.name}`,
          description: b.group ? `[${b.group}]` : undefined,
          detail: b.state === 'on' ? 'active — select to disable' : 'select to enable',
          block: b,
        })),
        { placeHolder: `Switch block in ${path.basename(doc.uri.fsPath)}` }
      );
      if (!pick) return;
      const b = pick.block;
      // Grouped & already on: nothing to do (radio). Ungrouped: toggle.
      const enable = b.group ? true : b.state !== 'on';
      await vscode.commands.executeCommand('envBlocks.set', doc.uri, b.id, enable);
      vscode.window.setStatusBarMessage(`Env Blocks: ${b.id} ${enable ? 'enabled' : 'disabled'}`, 3000);
    }),

    vscode.workspace.onDidChangeTextDocument(e => { if (isEnvDoc(e.document)) { changed.fire(); refresh(); } }),
    vscode.workspace.onDidSaveTextDocument(d => { if (isEnvDoc(d)) refresh(); }),
    vscode.window.onDidChangeActiveTextEditor(() => refresh()),
    vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('envBlocks')) refresh(); }),
    { dispose: () => items.forEach(i => i.dispose()) }
  );

  const watcher = vscode.workspace.createFileSystemWatcher('**/.env*');
  watcher.onDidChange(refresh); watcher.onDidCreate(refresh); watcher.onDidDelete(refresh);
  context.subscriptions.push(watcher);

  refresh();
}

function deactivate() {}
module.exports = { activate, deactivate };
