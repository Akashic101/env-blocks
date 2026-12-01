<p align="center">
  <img src="icon.png" alt="Env Blocks logo" width="128">
</p>

# Env Blocks

Switch between blocks in `.env` files (databases, API endpoints, environments, …) by commenting them in and out.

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

- `# @block group:name` … `# @end` marks a block. A block without its `# @end` is ignored and shows a warning. Blocks in the same group act like radio buttons — enabling `database:local` disables `database:staging`.
- A block without a group (`# @block debug`) is a plain on/off toggle.
- Only `KEY=value` lines are toggled (including multi-line quoted values); ordinary comments stay untouched.

**Switching:** the status bar item per group, the buttons above each `# @block` line, or the command "Env Blocks: Switch Block".

**Settings:** `envBlocks.file` (default `.env`) and `envBlocks.autoSave` (default `true`).
