#!/usr/bin/env bash
# =============================================================================
# install-hooks.sh - the office status line (payroll / electricity / memory
#                    meters) in ~/.claude/settings.json
#                    ($CLAUDE_CONFIG_DIR/settings.json when that is set)
#
# The hooks themselves are installed by scripts/claude-hooks.mjs (npm run
# install-hooks), which runs this script for the status line on macOS and
# Linux. status-line.sh needs bash, python3 and curl, and so does this.
#
# --status-line-only registers status-line.sh as statusLine and
# subagentStatusLine. A status line you already had is chained: its command is
# saved in $AGENT_OFFICE_HOME (statusline-prev, subagent-statusline-prev) and
# its output is still what you see. An entry is ours when it runs a path
# ending in hooks/status-line.sh: one from a checkout that moved is repointed,
# and a command that merely contains the name is someone else's. With
# --uninstall the chained command goes back, or the entry is removed.
#
# A settings file that is not valid JSON is refused (line and column of the
# error, nothing changed); otherwise it is backed up first.
#
# Usage:
#   bash hooks/install-hooks.sh [--uninstall] --status-line-only
#   bash hooks/install-hooks.sh [--uninstall] --tool <id>   (another AI tool)
# =============================================================================

set -euo pipefail

# --tool <id> (npm run install-hooks -- --tool codex): another AI tool, not
# Claude Code. That installer is Node (scripts/install-tool-hooks.mjs, next to
# this checkout's hooks/); this script hands the whole command line over.
for arg in "$@"; do
    case "$arg" in
        --tool|--tool=*)
            exec node "$(CDPATH= cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/../scripts/install-tool-hooks.mjs" "$@" ;;
    esac
done
STATUS_LINE_ONLY=0
UNINSTALL=0
USAGE="Usage: bash hooks/install-hooks.sh [--uninstall] --status-line-only"
for arg in "$@"; do
    case "$arg" in
        --status-line-only) STATUS_LINE_ONLY=1 ;;
        --uninstall) UNINSTALL=1 ;;
        -h|--help)
            echo "$USAGE"
            exit 0
            ;;
        *)
            echo "Unknown option: $arg" >&2
            echo "$USAGE" >&2
            exit 1
            ;;
    esac
done
if [ "$STATUS_LINE_ONLY" = "0" ]; then
    echo "This script only sets up the status line. For the hooks run: npm run install-hooks (or uninstall-hooks)" >&2
    echo "$USAGE" >&2
    exit 1
fi

# Claude Code reads $CLAUDE_CONFIG_DIR/settings.json when that is set (the
# server and npm run doctor follow it too), ~/.claude/settings.json otherwise
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
SETTINGS_FILE="$CLAUDE_DIR/settings.json"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATUS_SCRIPT="$SCRIPT_DIR/status-line.sh"
OFFICE_HOME="${AGENT_OFFICE_HOME:-$HOME/.oficina-nvidia}"

# Colours
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
RESET='\033[0m'

echo ""
echo -e "${CYAN}╔═══════════════════════════════════════════╗${RESET}"
if [ "$UNINSTALL" = "1" ]; then
echo -e "${CYAN}║    Agent Office — Status line uninstaller ║${RESET}"
else
echo -e "${CYAN}║    Agent Office — Status line installer   ║${RESET}"
fi
echo -e "${CYAN}╚═══════════════════════════════════════════╝${RESET}"
echo ""

# ---------------------------------------------------------------------------
# A settings file that is not valid JSON is refused, never replaced: one stray
# comma in a hand-edited file would otherwise cost every permission rule, env
# var, model choice and plugin in it. The parse error is printed with its line
# and column and nothing is written — no backup either, since this runs first.
# A file holding only whitespace counts as {} (there is nothing in it to
# lose). Every Python step below that parses the file refuses the same way.
# ---------------------------------------------------------------------------
check_settings_json() {
    local why
    [ -f "$SETTINGS_FILE" ] || return 0
    if ! why=$(python3 - "$SETTINGS_FILE" 2>&1 <<'PYEOF'
import json, sys
try:
    with open(sys.argv[1], 'r') as f:
        text = f.read()
    if text.strip():
        json.loads(text)
except json.JSONDecodeError as e:
    print(f'line {e.lineno}, column {e.colno}: {e.msg}')
    sys.exit(1)
except (OSError, ValueError) as e:
    print(e)
    sys.exit(1)
PYEOF
    ); then
        echo -e "${RED}[error]${RESET} $SETTINGS_FILE is not valid JSON ($why)" >&2
        echo "        Nothing was changed. Fix it (Claude Code cannot read it either) and run this again." >&2
        exit 1
    fi
}

# A backup name no other file has: settings.json.backup.<time>, then .1, .2, …
# for further runs in the same second (a dotfiles bootstrap, `install &&
# install --no-status-line`), so the copy of the original is never overwritten
backup_name() {
    local base name n=0
    base="${SETTINGS_FILE}.backup.$(date +%Y%m%d_%H%M%S)"
    name="$base"
    while [ -e "$name" ]; do
        n=$((n + 1))
        name="$base.$n"
    done
    printf '%s\n' "$name"
}

# ---------------------------------------------------------------------------
# --uninstall: put back the status line the installer chained (padding and
# refreshInterval stay), or remove the key when there was none; the saved files
# are deleted. Anything that is not ours is left as it is, and the file is only
# written, and backed up, when there is something to remove.
# ---------------------------------------------------------------------------
if [ "$UNINSTALL" = "1" ]; then
    if [ ! -f "$SETTINGS_FILE" ]; then
        echo -e "${YELLOW}[info]${RESET} $SETTINGS_FILE does not exist — nothing to remove"
        exit 0
    fi
    check_settings_json
    BACKUP_FILE="$(backup_name)"
    echo -e "${CYAN}[...]${RESET} Removing the office status line from $SETTINGS_FILE..."

    rc=0
    python3 - "$SETTINGS_FILE" "$BACKUP_FILE" "$(basename "$STATUS_SCRIPT")" "$OFFICE_HOME" <<'PYEOF' || rc=$?
import json, os, shlex, shutil, sys

settings_path, backup_path, status_name, office_home = sys.argv[1:5]
NOTHING_TO_REMOVE = 3
REFUSED = 4  # nothing written, the reason printed

def kind(value):
    return 'null' if value is None else type(value).__name__

def script_path(command, name):
    # The path to `name` a command runs — a shell word ending in hooks/<name>,
    # the layout of every checkout and of the plugin — or None when the
    # command is not ours: containing the name (my-status-line.sh,
    # ~/.claude/status-line.sh, claude-agent-tracker.sh.py) is not enough
    if not isinstance(command, str) or name not in command:
        return None
    try:
        words = shlex.split(command)
    except ValueError:
        words = command.split()
    return next((w for w in words if os.path.basename(w) == name and os.path.basename(os.path.dirname(w)) == 'hooks'), None)

with open(settings_path, 'r') as f:
    text = f.read()
try:
    settings = json.loads(text) if text.strip() else {}
except json.JSONDecodeError as e:
    # check_settings_json refused this already; the file changed under us
    print(f'  [error] the settings file is not valid JSON (line {e.lineno}, column {e.colno}: {e.msg})', file=sys.stderr)
    sys.exit(REFUSED)
if not isinstance(settings, dict):
    print(f'  [skip] the settings file holds a JSON {kind(settings)}, not an object; left as it is')
    sys.exit(NOTHING_TO_REMOVE)

changed = False

# -- status line: put the chained command back, or remove the key -----------
for key, prev_name in (('statusLine', 'statusline-prev'), ('subagentStatusLine', 'subagent-statusline-prev')):
    prev_file = os.path.join(office_home, prev_name)
    current = settings.get(key)
    old_path = script_path(current.get('command'), status_name) if isinstance(current, dict) else None
    if old_path is None:
        if key in settings:
            print(f'  [skip] {key} is not the office\'s; left as it is')
        if os.path.isfile(prev_file):
            print(f'  [note] {prev_file} kept: only the office status line reads it, and that is not registered')
        continue
    previous = ''
    if os.path.isfile(prev_file):
        with open(prev_file, 'r') as f:
            previous = f.read().strip()
    if previous:
        # The command the installer chained goes back in place; padding / refreshInterval stay as they are
        current['command'] = previous
        print(f'  [restore] {key}: {previous}')
    else:
        del settings[key]
        print(f'  [remove] {key} (was {old_path})')
    if os.path.exists(prev_file):
        os.remove(prev_file)
        print(f'  [delete] {prev_file}')
    changed = True

if not changed:
    print(f'  nothing to remove: no office status line in {settings_path}')
    sys.exit(NOTHING_TO_REMOVE)

output = json.dumps(settings, indent=2) + '\n'
try:
    # 'x': a backup that appeared under this name since bash picked it is never overwritten
    with open(settings_path, 'rb') as src, open(backup_path, 'xb') as dst:
        shutil.copyfileobj(src, dst)
except FileExistsError:
    print(f'  [error] {backup_path} already exists; run this again', file=sys.stderr)
    sys.exit(REFUSED)
print(f'  [ok] backup saved: {backup_path}')
with open(settings_path, 'w') as f:
    f.write(output)
PYEOF

    case "$rc" in
        0)
            echo -e "${GREEN}[ok]${RESET} Office status line removed from $SETTINGS_FILE"
            echo ""
            echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
            echo -e "${GREEN}Uninstall complete.${RESET}"
            echo ""
            echo "  Your pre-uninstall settings are in:"
            echo "    $BACKUP_FILE"
            echo "  To put it back: npm run install-status-line"
            echo ""
            ;;
        3)
            echo -e "${GREEN}[ok]${RESET} Nothing to remove — $SETTINGS_FILE has no office status line and was not changed"
            echo ""
            ;;
        4)
            # The Python step refused (and said why) before writing anything
            echo -e "${RED}[error]${RESET} $SETTINGS_FILE was not changed" >&2
            exit 1
            ;;
        *)
            echo -e "${RED}[error]${RESET} Could not update $SETTINGS_FILE" >&2
            [ -f "$BACKUP_FILE" ] && echo "        Your previous settings are in $BACKUP_FILE" >&2
            exit 1
            ;;
    esac
    exit 0
fi

if [ ! -f "$STATUS_SCRIPT" ]; then
    echo -e "${RED}[error]${RESET} Status line script not found: $STATUS_SCRIPT"
    exit 1
fi

# ---------------------------------------------------------------------------
# A settings file that is not valid JSON stops here, before the backup
# ---------------------------------------------------------------------------
check_settings_json

# ---------------------------------------------------------------------------
# Ensure the config directory (~/.claude or $CLAUDE_CONFIG_DIR) exists
# ---------------------------------------------------------------------------
mkdir -p "$(dirname "$SETTINGS_FILE")"

# ---------------------------------------------------------------------------
# Create settings file if it does not exist
# ---------------------------------------------------------------------------
if [ ! -f "$SETTINGS_FILE" ]; then
    echo -e "${YELLOW}[info]${RESET} Creating $SETTINGS_FILE"
    echo '{}' > "$SETTINGS_FILE"
fi

# ---------------------------------------------------------------------------
# Backup existing settings, under a name no earlier backup has (noclobber:
# a file that appears under it meanwhile is not overwritten either)
# ---------------------------------------------------------------------------
BACKUP_FILE="$(backup_name)"
if ! (set -o noclobber; cat "$SETTINGS_FILE" > "$BACKUP_FILE") 2>/dev/null; then
    echo -e "${RED}[error]${RESET} Could not write the backup $BACKUP_FILE — nothing was changed" >&2
    exit 1
fi
echo -e "${GREEN}[ok]${RESET} Backup saved: $BACKUP_FILE"

# A merge step that fails leaves the backup as the way back
merge_failed() {
    echo -e "${RED}[error]${RESET} Could not update $SETTINGS_FILE — your previous settings are in $BACKUP_FILE" >&2
    exit 1
}

# ---------------------------------------------------------------------------
# Status line — the payroll / electricity / memory meters (statusLine +
# subagentStatusLine, both served by status-line.sh). A status line you
# already had is chained: its command is saved next to the auth token and
# status-line.sh prints its output, so nothing you see changes. An entry that
# is already ours but points at another checkout is repointed in place, so
# the command you chained (and its padding / refreshInterval) stay as they are.
# ---------------------------------------------------------------------------
chmod +x "$STATUS_SCRIPT"
mkdir -p "$OFFICE_HOME"
echo -e "${CYAN}[...]${RESET} Registering the status line (payroll / electricity / memory meters)..."

python3 - "$SETTINGS_FILE" "bash \"$STATUS_SCRIPT\"" "$OFFICE_HOME" "$STATUS_SCRIPT" <<'PYEOF' || merge_failed
import json, os, shlex, sys

settings_path, command, office_home, status_script = sys.argv[1:5]
SCRIPT_NAME = os.path.basename(status_script)

with open(settings_path, 'r') as f:
    text = f.read()
try:
    settings = json.loads(text) if text.strip() else {}
except json.JSONDecodeError as e:
    # check_settings_json refused this already; the file changed under us
    print(f'  [error] {settings_path} is not valid JSON (line {e.lineno}, column {e.colno}: {e.msg}); not written', file=sys.stderr)
    sys.exit(1)
if not isinstance(settings, dict):
    print(f'  [warn] settings file holds a JSON {"null" if settings is None else type(settings).__name__}, not an object; starting from {{}} (the backup keeps the old value)')
    settings = {}

def script_path(command):
    # The status-line.sh path a command runs — a shell word ending in
    # hooks/status-line.sh — or None when the status line is not ours: your
    # own my-status-line.sh or ~/.claude/status-line.sh is chained, not replaced
    if not isinstance(command, str) or SCRIPT_NAME not in command:
        return None
    try:
        words = shlex.split(command)
    except ValueError:
        words = command.split()
    return next((w for w in words if os.path.basename(w) == SCRIPT_NAME and os.path.basename(os.path.dirname(w)) == 'hooks'), None)

def is_current(path):
    return os.path.realpath(os.path.expanduser(path)) == os.path.realpath(status_script)

counts = {'added': 0, 'repointed at this checkout': 0, 'wrapped': 0, 'unchanged': 0}

def register(key, command, prev_file, padding):
    current = settings.get(key)
    old_path = script_path(current.get('command')) if isinstance(current, dict) else None
    if old_path is not None:
        # Ours already: repoint it when the checkout has moved, keep the rest of the entry as is
        if is_current(old_path):
            print(f'  [skip] {key} already registered')
            counts['unchanged'] += 1
            return
        current['command'] = command
        print(f'  [update] {key} (was {old_path})')
        counts['repointed at this checkout'] += 1
        return
    entry = {'type': 'command', 'command': command}
    if isinstance(current, dict) and current.get('command'):
        if current.get('type', 'command') != 'command':
            print(f'  [skip] {key}: existing entry of type {current.get("type")!r} left alone')
            counts['unchanged'] += 1
            return
        previous = str(current['command'])
        with open(prev_file, 'w') as f:
            f.write(previous + '\n')
        os.chmod(prev_file, 0o600)
        for opt in ('padding', 'refreshInterval'):
            if opt in current:
                entry[opt] = current[opt]
        settings[key] = entry
        print(f'  [wrap] {key}: your existing command is kept and chained, its output is what you will see:')
        print(f'         {previous}')
        print(f'         (saved in {prev_file})')
        counts['wrapped'] += 1
        return
    if padding is not None:
        entry['padding'] = padding
    settings[key] = entry
    print(f'  [add]  {key}')
    counts['added'] += 1

register('statusLine', command, os.path.join(office_home, 'statusline-prev'), 0)
register('subagentStatusLine', command + ' --subagents', os.path.join(office_home, 'subagent-statusline-prev'), None)

print('  status line: ' + ', '.join(f'{n} {what}' for what, n in counts.items()))

with open(settings_path, 'w') as f:
    json.dump(settings, f, indent=2)
    f.write('\n')
PYEOF

echo -e "${GREEN}[ok]${RESET} Status line up to date in $SETTINGS_FILE"
echo "  The wall panel above the chat shows the meters as soon as Claude Code sends its first status line."
