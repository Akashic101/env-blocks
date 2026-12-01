# Env Blocks

Switch between blocks in `.env` files (databases, environments, …) by commenting them in and out.

```bash
# @block supabase:dev-01
# SUPABASE_URL="https://sb.01.example"
# @end

# @block supabase:dev-02
SUPABASE_URL="https://sb.02.example"
# @end
```

- `# @block group:name` … `# @end` marks a block. Blocks in the same group act like radio buttons.
- A block without a group (`# @block debug`) is a plain on/off toggle.
- Only `KEY=value` lines are toggled; ordinary comments stay untouched.

**Switching:** the status bar item per group, the buttons above each `# @block` line, or the command "Env Blocks: Switch Block".

**Settings:** `envBlocks.file` (default `.env`) and `envBlocks.autoSave` (default `true`).
