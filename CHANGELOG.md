# Changelog

## 1.3.0
- New: `# @block group:name @danger` marks a block as dangerous (e.g. production). Enabling it asks for confirmation; it shows a ❗ in the switcher, the CodeLens and the status bar, and the status bar item turns red while it is active.

## 1.2.2
- README: show a screenshot of the example next to the code (stacks below it on narrow screens).

## 1.2.1
- README: add Marketplace and GitHub badges (version, installs, rating, license, last commit, issues).

## 1.2.0
- Fix: a block without `# @end` is now ignored (shown with a warning) instead of swallowing every variable below it.
- Fix: multi-line quoted values (e.g. private keys) are commented in/out as a whole.
- Fix: `#  KEY=value` with more than one space after `#` is recognised.
- `.envrc` is no longer treated as an env file; `*.env` files now also update the status bar on external changes.
- Status bar updates are debounced and no longer flicker while typing.

## 0.1.1
- README: add logo and a more general, multi-line example.

## 0.1.0
- Initial release: `# @block group:name` … `# @end` blocks, grouped radio switching, status bar, CodeLens buttons.
