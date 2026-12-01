<p align="center">
  <img src="icon.png" alt="Env Blocks logo" width="128">
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=DavidMoll.env-blocks"><img src="https://vsmarketplacebadges.dev/version-short/DavidMoll.env-blocks.svg?label=marketplace" alt="Marketplace version"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=DavidMoll.env-blocks"><img src="https://vsmarketplacebadges.dev/installs-short/DavidMoll.env-blocks.svg" alt="Installs"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=DavidMoll.env-blocks&ssr=false#review-details"><img src="https://vsmarketplacebadges.dev/rating-short/DavidMoll.env-blocks.svg" alt="Rating"></a>
  <a href="https://github.com/Akashic101/env-blocks/blob/master/LICENSE"><img src="https://img.shields.io/github/license/Akashic101/env-blocks" alt="License"></a>
  <a href="https://github.com/Akashic101/env-blocks/commits/master"><img src="https://img.shields.io/github/last-commit/Akashic101/env-blocks" alt="Last commit"></a>
  <a href="https://github.com/Akashic101/env-blocks/issues"><img src="https://img.shields.io/github/issues/Akashic101/env-blocks" alt="Open issues"></a>
</p>

# Env Blocks

Switch between blocks in `.env` files (databases, API endpoints, environments, …) by commenting them in and out.

<table align="left">
<tr><th>Your <code>.env</code></th></tr>
<tr>
<td>

```bash
# @block database:local
# DB_HOST="localhost"
# DB_PORT=5432
# DB_USER="dev"
# DB_PASSWORD="dev"
# @end

# @block database:staging
DB_HOST="db.staging.example.com"
DB_PORT=5432
DB_USER="app"
DB_PASSWORD="staging-secret"
# @end

# @block api:sandbox
API_URL="https://sandbox.api.example.com"
API_KEY="sk_test_123"
# @end

# @block api:production
# API_URL="https://api.example.com"
# API_KEY="sk_live_456"
# @end

# @block debug
# LOG_LEVEL="debug"
# VERBOSE=true
# @end
```

</td>
</tr>
</table>

<img src="images/example.png" align="left" width="386" alt="The example .env in VS Code with Use / Disable buttons above each block">

<br clear="left">

- `# @block group:name` … `# @end` marks a block. A block without its `# @end` is ignored and shows a warning. Blocks in the same group act like radio buttons — enabling `database:local` disables `database:staging`.
- A block without a group (`# @block debug`) is a plain on/off toggle.
- Only `KEY=value` lines are toggled (including multi-line quoted values); ordinary comments stay untouched.
- Add `@danger` to mark a block as dangerous, e.g. `@block database:production @danger`. Switching to it asks for confirmation, it shows a ❗ in the switcher and above the block, and the status bar turns red while it is active.

**Switching:** the status bar item per group, the buttons above each `# @block` line, or the command "Env Blocks: Switch Block".

**Settings:** `envBlocks.file` (default `.env`) and `envBlocks.autoSave` (default `true`).
