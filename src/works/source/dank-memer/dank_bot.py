from collections import Counter
import glob
import http.server
import json
import os
import random
import re
import subprocess
import sys
import threading
import time
import webbrowser
from playwright.sync_api import sync_playwright

BRAVE = r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"

# Per-account config: run one instance of this script per account, e.g.
#   python dank_bot.py main
# Running with NO argument launches all accounts at once (the normal way).
# Each instance uses its own Brave profile (its own Discord login), its own CDP port,
# and stats/history files. Empty for now — add the new accounts here.
ACCOUNTS = {}

ACCOUNT = None  # set by run_account(); the launcher parent doesn't run an account

# Accounts created via the "New" preset persist here and are farmed by presets 1/2/3.
CREATED_ACCOUNTS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "created_accounts.json")


def load_created_accounts() -> list:
    """Accounts created via preset 3: [{name, discord_url, channel_id, profile}]."""
    try:
        with open(CREATED_ACCOUNTS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_created_accounts(accounts: list):
    try:
        with open(CREATED_ACCOUNTS_FILE, "w", encoding="utf-8") as f:
            json.dump(accounts, f, indent=2)
    except Exception:
        pass


def _next_created_profile_path() -> str:
    """Fresh profile dir for the next created account (NewProfile1, NewProfile2, ...)."""
    base = os.path.dirname(os.path.abspath(__file__))
    existing = {a.get("profile", "") for a in load_created_accounts()}
    i = 1
    while os.path.join(base, f"NewProfile{i}") in existing:
        i += 1
    return os.path.join(base, f"NewProfile{i}")


def _next_cdp_port() -> int:
    """CDP port for the next created account, avoiding ones already assigned."""
    used = {a.get("cdp_port") for a in load_created_accounts() if a.get("cdp_port")}
    used |= {cfg.get("cdp_port") for cfg in ACCOUNTS.values() if cfg.get("cdp_port")}
    port = 9222
    while port in used:
        port += 111
    return port


def all_farming_accounts() -> dict:
    """Every account that workflows 1/2/3 farm: entries in ACCOUNTS plus all created ones.
    Created accounts keep the CDP port their browser was launched with (stored at
    creation time); anything without one gets it assigned at launch."""
    combined = dict(ACCOUNTS)
    for acc in load_created_accounts():
        name = acc.get("name")
        if name and name not in combined:
            combined[name] = {
                "profile": acc.get("profile", ""),
                "discord_url": acc.get("discord_url", ""),
                "channel_id": acc.get("channel_id", ""),
                "cdp_port": acc.get("cdp_port"),
                "file_suffix": name,
                "created": True,
            }
    return combined

# Live-state file each account child writes; the launcher parent aggregates them all
LIVE_GLOB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "live_*.json")

# The single dashboard port (the launcher serves it; children don't serve HTTP)
DASHBOARD_SINGLE_PORT = 8765
DASHBOARD_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dashboard.html")
DASHBOARD_PORT = DASHBOARD_SINGLE_PORT


def _account_paths(account_cfg: dict):
    base = os.path.dirname(os.path.abspath(__file__))
    suffix = account_cfg["file_suffix"]
    return {
        "stats": os.path.join(base, f"session_stats_{suffix}.json"),
        "history": os.path.join(base, f"session_history_{suffix}.json"),
        "live": os.path.join(base, f"live_{suffix}.json"),
    }

STARTUP_DELAY = 3.0
SNAPSHOT_WAIT_TIMEOUT = 10.0
BUTTON_WAIT_TIMEOUT = 4.0
CLICK_SETTLE_DELAY = 0.3
PROMPT_POLL_INTERVAL = 0.1
CHECK_INTERVAL = 0.2
INVENTORY_INTERVAL = 120  # re-run /inventory every 120 seconds to measure item value change
USE_COMMAND_GAP = 3.0  # seconds between boost commands when they fire close together

# Plain-text "pls" commands (typed and sent as-is, no slash autocomplete involved):
# boost items that need no user input. Sent at session start and on their intervals.
PLS_COMMANDS = {
    "pls use 248": {"interval": 1201, "last_sent": 0.0, "sent_count": 0},         # 20m (joke book)
    "pls use 157": {"interval": 961, "last_sent": 0.0, "sent_count": 0},          # 16m (lucky horseshoe)
}

# Which "pls" boosts each preset uses. A preset NOT listed here (or listed
# as an empty list) runs no pls boosts at all.
WORKFLOW_PLS = {
    "Postmeme": [
        "pls use 157",   # lucky horseshoe — every 16 min
        "pls use 248",   # joke book — every 20 min
    ],
}

# Gap between pls commands when they fire close together
PLS_COMMAND_GAP = 3.0

INTERACTIVE_COMMANDS = {"/search", "/crime", "/postmemes", "/trivia"}

# Presets: named slash-command sets the user picks at startup (1, 2, ...).
# Add new entries here — they show up in the CLI prompt automatically.
PRESETS = {
    "Postmeme": {
        "/postmemes": {"interval": 2, "last_sent": 0.0, "sent_count": 0},
    },
    "Trivia": {
        "/trivia": {"interval": 2, "last_sent": 0.0, "sent_count": 0},
    },
    "Open": {},      # opens selected accounts' browsers at the Dank Memer chat, no farming
    "Pause": {},     # pause/resume a specific running account's script
    "New": {},       # account-creation helper: opens login browser, no farming
    "Edit": {},      # edit any account's Dank Memer chat URL
    "Exit": {},      # disengage: stop everything and close the app
}

commands = PRESETS["Postmeme"]  # replaced by the selected preset in run_account()

# Tidy always selects "hand" (never broom or vacuum)
PREFERRED_TIDY = ["hand"]
PREFERRED_SEARCH_SPOTS = [
    "coffee shop",
    "bathroom",
    "toxic waste plant",
    "who asked",
    "bushes",
    "pantry",
    "book",
    "vacuum",
    "van",
    "purse",
]
PREFERRED_HIGHLOW = ["higher", "lower", "jackpot!"]
PREFERRED_CRIMES = [
    "disagree with gov",
    "hack a bank",
    "steal from a store",
    "rob a bank",
    "gaslighting",
    "eating a hot dog sideways",
]

COIN_PATTERNS = [
    # reward amounts: "© 141,668" / "⏣ 5,000" symbols, or "won/got/received N coins"
    re.compile(r"[⏣🪙©]\s*([\d,]+)", re.IGNORECASE),
    re.compile(r"\b(?:won|got|received|earned|found|collected)\s+([\d,]+)\s*(?:coins?|credits?)\b", re.IGNORECASE),
]

# Balance statements describe the account's TOTAL, not session earnings — never count
BALANCE_LINE_PATTERN = re.compile(
    r"\b(?:you\s+(?:now\s+)?have|balance|pocket|total|worth|value)\b[^.\n]{0,60}[\d,]+\s*(?:coins?|credits?)",
    re.IGNORECASE,
)

# Running-total phrasings ("...have earned N coins total") are also not single rewards
TOTAL_LINE_PATTERN = re.compile(
    r"\b(?:total|overall|all\s+time|so\s+far)\b[^.\n]{0,60}[\d,]+|\b(?:earned|made)\s+[\d,]+\s*(?:coins?|credits?)\s*(?:total|so\s+far|overall)\b",
    re.IGNORECASE,
)

# Sanity cap: no single Dank Memer reward exceeds this, so anything larger is a
# misread (balance/total leak-through or embed scrape) and gets discarded
MAX_SINGLE_REWARD = 1_000_000

DROP_PHRASE_PATTERN = re.compile(
    r"(?:brought back|dug up|found|got|received|stole|won)\s+(\d+)\s+(.*?)(?=\s+and\s+\d|\s+and\s+[⏣🪙]|\s*[!.\n]|$)",
    re.IGNORECASE,
)

MULT_ITEM_PATTERN = re.compile(
    r"\b(\d+)\s*[x×]\s*([A-Za-z][A-Za-z0-9 '&-]{1,40}?)(?=\s+(?:and|or)\b|[!.,?\n]|$)",
    re.IGNORECASE,
)

# postmemes-style reward block: "You Received:" followed by bullet lines like
# "• 1 🧾 Bank Note" (qty, emoji, name) or plain "• 📦 Plastic Box" (qty defaults to 1).
RECEIVED_BULLET_PATTERN = re.compile(r"^[•\-]\s*(?:(\d+)\s*)?(?:[x×]\s*)?(.*)$")

# Junk that the loose drop-phrase matcher can scrape from meme flavor text —
# real item names are short and noun-like, these are mid-sentence fragments.
JUNK_ITEM_PATTERN = re.compile(
    r"\b(?:the|your|a|an|of|for|to|on|in|with|that|is|are|was|book:|:)\b"
    r"|^[a-z].*\s+(?:job|old|cost|requirement)\b"
    r"|\.{2,}",
    re.IGNORECASE,
)

# Real items are 1-4 words with no sentence filler words; used as a sanity gate
# for any parsed name so flavor text never lands in the items list.
VALID_ITEM_NAME = re.compile(r"^[A-Z0-9'&][A-Za-z0-9 '&-]{1,40}$")

# Entries that are boosts/XP/bonuses rather than collectible items
NON_ITEM_EXACT = {
    "xp",
    "xp multiplier",
    "command xp",
    "rewards",
    "reward",
    "multiplier",
    "coin",
    "coins",
    "credit",
    "credits",
    "luck",
    "boost",
    "bonus",
}

NON_ITEM_PATTERN = re.compile(
    r"\b(?:xp\s*multiplier|command\s*xp|rewards?|multiplier|xp)\b",
    re.IGNORECASE,
)

# /inventory parser (total market value snapshot)
INVENTORY_VALUE_PATTERN = re.compile(
    r"total\s+market\s+value\b[^\d]{0,40}?([\d,]+)",
    re.IGNORECASE,
)


# ---------------------------------------------------------------------------
# Session history (past sessions are archived, never overwritten)
# ---------------------------------------------------------------------------

SESSION_HISTORY = []


def load_session_history() -> list:
    try:
        with open(HISTORY_FILE, "r", encoding="utf-8") as f:
            history = json.load(f)
        return history if isinstance(history, list) else []
    except Exception:
        return []


def archive_previous_session():
    """Archives the previous run's session_stats.json into session_history.json
    before this run's live stats overwrite it. Empty sessions are skipped."""
    if not os.path.exists(STATS_FILE):
        return
    try:
        with open(STATS_FILE, "r", encoding="utf-8") as f:
            prev = json.load(f)
    except Exception:
        return
    if not isinstance(prev, dict):
        return

    coins = prev.get("coins_earned") or 0
    total = prev.get("total_earned") or 0
    cmds = prev.get("commands_sent") or 0
    if coins == 0 and total == 0 and cmds == 0:
        return

    record = {
        "ended_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "coins_earned": coins,
        "item_value_gained": prev.get("item_value_gained") or 0,
        "total_earned": total,
        "commands_sent": cmds,
        "uptime_seconds": prev.get("uptime_seconds") or 0,
    }
    SESSION_HISTORY.append(record)
    try:
        with open(HISTORY_FILE, "w", encoding="utf-8") as f:
            json.dump(SESSION_HISTORY, f, indent=2)
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Web dashboard
# ---------------------------------------------------------------------------

RUNTIME = {
    "tracker": None,
    "cmd_map": None,
    "start_time": 0.0,
    "last_action": "Booting...",
    "history": [],       # earnings-over-time points: {min, cash, items, net}
    "last_history_at": 0.0,
    "last_inventory_run": 0.0,
}


QUIET_MODE = True   # CLI stays clean: routine actions are silent; problems and
                    # a periodic all-good heartbeat are the only things printed


def log(msg: str):
    print(f"[{time.strftime('%H:%M:%S')}][{ACCOUNT['file_suffix']}] {msg}", flush=True)


def warn(msg: str):
    """Something is going wrong — always printed, even in quiet mode."""
    print(f"[{time.strftime('%H:%M:%S')}][{ACCOUNT['file_suffix']}] WARNING: {msg}", flush=True)


def heartbeat_ok(msg: str):
    """The periodic 'everything's running' line for an account."""
    print(f"[{time.strftime('%H:%M:%S')}][{ACCOUNT['file_suffix']}] {msg}", flush=True)


def _record_history_point(tracker):
    """Appends a chart point every 10s so the graph survives tab switches and reloads —
    the history rides along in the live JSON instead of living only in the browser."""
    now = time.monotonic()
    if now - RUNTIME["last_history_at"] < 10.0:
        return
    RUNTIME["last_history_at"] = now
    elapsed_min = max(0.0, (now - RUNTIME["start_time"]) / 60.0)
    item_gain = tracker.item_value_gained() or 0
    RUNTIME["history"].append({
        "min": round(elapsed_min, 2),
        "cash": tracker.coins_earned,
        "items": item_gain,
        "net": tracker.coins_earned + item_gain,
    })
    if len(RUNTIME["history"]) > 2000:
        RUNTIME["history"] = RUNTIME["history"][-2000:]


def build_web_state() -> dict:
    tracker = RUNTIME["tracker"]
    cmd_map = RUNTIME["cmd_map"]
    if tracker is None or cmd_map is None:
        return {"status": "starting"}

    now = time.monotonic()
    elapsed = int(now - RUNTIME["start_time"])
    _record_history_point(tracker)
    cmds_list = []
    for cmd, cfg in cmd_map.items():
        next_in = 0.0 if cfg["last_sent"] == 0 else max(0.0, cfg["interval"] - (now - cfg["last_sent"]))
        cmds_list.append({
            "command": cmd,
            "interval": cfg["interval"],
            "sent_count": cfg["sent_count"],
            "next_in": round(next_in, 1),
        })
    for cmd, cfg in _workflow_pls_commands().items():
        next_in = 0.0 if cfg["last_sent"] == 0 else max(0.0, cfg["interval"] - (now - cfg["last_sent"]))
        cmds_list.append({
            "command": cmd,
            "interval": cfg["interval"],
            "sent_count": cfg["sent_count"],
            "next_in": round(next_in, 1),
        })

    rates = tracker.get_rates()
    item_gain = tracker.item_value_gained()
    inv_change = tracker.last_inventory_change

    cur_cmds = sum(cfg["sent_count"] for cfg in cmd_map.values()) + \
        sum(cfg["sent_count"] for cfg in _workflow_pls_commands().values())

    # Seconds until the next /inventory check runs (shown as a countdown in the UI)
    inv_next_in = max(0, int(INVENTORY_INTERVAL - (time.monotonic() - RUNTIME["last_inventory_run"]))) \
        if RUNTIME.get("last_inventory_run") else 0

    return {
        "status": "ok",
        "account": ACCOUNT["file_suffix"],
        "workflow": WORKFLOW_NAME,
        "updated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "uptime_seconds": elapsed,
        "last_action": RUNTIME["last_action"],
        "totals": {
            "commands_sent": cur_cmds,
            "coins_earned": tracker.coins_earned,
            "item_value_gained": item_gain,
            "total_earned": tracker.coins_earned + (item_gain or 0),
        },
        "inventory": {
            "starting": tracker.starting_inventory_value,
            "current": tracker.current_inventory_value,
            "last_change": inv_change,
            "next_check_in": inv_next_in,
        },
        "rates": {
            "cash_per_min": rates["coins_per_min"],
            "cash_per_hr": rates["coins_per_hr"],
            "cash_per_24h": rates["coins_per_24h"],
            "total_per_min": rates["est_per_min"],
            "total_per_hr": rates["est_per_hr"],
            "total_per_24h": rates["est_per_24h"],
        },
        "history": RUNTIME["history"],
        "commands": cmds_list,
        "items_collected": dict(tracker.items_collected),
        "recent_lines": list(tracker.recent_bot_lines),
    }


class _DashboardHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path in ("/", "/index.html"):
            try:
                with open(DASHBOARD_FILE, "rb") as f:
                    body = f.read()
            except Exception:
                body = b"<h1>dashboard.html not found</h1>"
            self._send(200, "text/html; charset=utf-8", body)
        elif self.path == "/stats":
            payload = json.dumps(build_combined_state()).encode("utf-8")
            self._send(200, "application/json", payload)
        else:
            self._send(404, "text/plain", b"not found")

    def _send(self, code, ctype, body):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def _sum_histories(accounts: list) -> list:
    """Merges per-account chart histories into one combined timeline.

    Each account samples every ~10s from its own start; the combined view sums the
    most recent point at or before each sample minute across all accounts, so the
    "All Accounts" line is the true sum at every point in time.
    """
    all_mins = sorted({p["min"] for a in accounts for p in (a.get("history") or [])})
    if not all_mins:
        return []
    out = []
    last_vals = {a["account"]: {"cash": 0, "items": 0, "net": 0} for a in accounts}
    ai = {a["account"]: 0 for a in accounts}
    for m in all_mins:
        for a in accounts:
            pts = a.get("history") or []
            i = ai[a["account"]]
            while i < len(pts) and pts[i]["min"] <= m:
                last_vals[a["account"]] = pts[i]
                i += 1
            ai[a["account"]] = i
        cash = sum(v["cash"] for v in last_vals.values())
        items = sum(v["items"] for v in last_vals.values())
        out.append({"min": m, "cash": cash, "items": items, "net": cash + items})
    return out


def build_combined_state() -> dict:
    """Launcher-side aggregation: reads every live_*.json the account children wrote
    and returns them plus a summed 'All Accounts' view. Scales to any number of accounts.
    Accounts created via the 'New' preset (or static) that aren't running yet are
    included as idle entries so the dashboard shows them immediately."""
    accounts = []
    for path in sorted(glob.glob(LIVE_GLOB)):
        try:
            with open(path, "r", encoding="utf-8") as f:
                state = json.load(f)
            if isinstance(state, dict) and state.get("status") == "ok":
                accounts.append(state)
        except Exception:
            continue

    # include known accounts that aren't reporting yet (newly created, not farming)
    reporting = {a.get("account") for a in accounts}
    for name in all_farming_accounts():
        if name not in reporting:
            accounts.append({
                "status": "ok",
                "account": name,
                "updated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
                "uptime_seconds": 0,
                "last_action": "idle — not running",
                "totals": {"commands_sent": 0, "coins_earned": 0,
                           "item_value_gained": 0, "total_earned": 0},
                "inventory": {"starting": 0, "current": 0, "last_change": 0,
                              "next_check_in": 0},
                "rates": {"cash_per_hr": 0, "total_per_hr": 0, "total_per_min": 0,
                          "cash_per_24h": 0, "total_per_24h": 0},
                "history": [],
                "commands": [],
                "items_collected": {},
                "recent_lines": [],
                "idle": True,
            })

    combined = {
        "status": "ok",
        "updated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        # Max (not sum) so the uptime matches the graph's shared time axis
        "uptime_seconds": max((a.get("uptime_seconds") or 0) for a in accounts) if accounts else 0,
        "last_action": accounts[-1].get("last_action", "") if accounts else "no accounts reporting",
        "totals": {k: sum((a.get("totals") or {}).get(k) or 0 for a in accounts)
                   for k in ("commands_sent", "coins_earned", "item_value_gained", "total_earned")},
        "inventory": {
            "starting": sum((a.get("inventory") or {}).get("starting") or 0 for a in accounts),
            "current": sum((a.get("inventory") or {}).get("current") or 0 for a in accounts),
            "last_change": sum((a.get("inventory") or {}).get("last_change") or 0 for a in accounts),
        },
        "rates": {
            "cash_per_hr": sum((a.get("rates") or {}).get("cash_per_hr") or 0 for a in accounts),
            "total_per_hr": sum((a.get("rates") or {}).get("total_per_hr") or 0 for a in accounts),
            "total_per_min": sum((a.get("rates") or {}).get("total_per_min") or 0 for a in accounts),
            "cash_per_24h": sum((a.get("rates") or {}).get("cash_per_24h") or 0 for a in accounts),
            "total_per_24h": sum((a.get("rates") or {}).get("total_per_24h") or 0 for a in accounts),
        },
        "history": _sum_histories(accounts),
        "commands": accounts[0].get("commands", []) if accounts else [],
        "items_collected": _sum_items_collected(accounts),
        "recent_lines": [],
        "accounts": accounts,
    }
    return combined


def _sum_items_collected(accounts: list) -> dict:
    """Sums per-account items_collected counters into one {name: qty} dict."""
    total = {}
    for a in accounts:
        for name, qty in (a.get("items_collected") or {}).items():
            total[name] = total.get(name, 0) + (qty or 0)
    return total


def write_live_state():
    """Account-child side: dumps this account's web state to live_<account>.json for the
    launcher to aggregate. Throttled by the caller."""
    try:
        state = build_web_state()
        with open(_account_paths(ACCOUNT)["live"], "w", encoding="utf-8") as f:
            json.dump(state, f)
    except Exception:
        pass


def start_dashboard_server() -> http.server.ThreadingHTTPServer:
    port = DASHBOARD_PORT
    server = None
    for _ in range(10):
        try:
            server = http.server.ThreadingHTTPServer(("127.0.0.1", port), _DashboardHandler)
            break
        except OSError:
            port += 1
    if server is None:
        return None
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server


# ---------------------------------------------------------------------------
# Parsing helpers
# ---------------------------------------------------------------------------

def _clean_reward_name(raw_tail: str) -> str:
    s = raw_tail.strip()
    s = re.sub(r"^[^A-Za-z0-9]+", "", s).strip()
    s = re.sub(r"^:[a-z0-9_+-]+:\s*", "", s, flags=re.IGNORECASE).strip()
    s = re.sub(r"\s+", " ", s)
    return s


def _is_non_item(name: str) -> bool:
    low = name.strip().lower()
    if not low or low in NON_ITEM_EXACT:
        return True
    if NON_ITEM_PATTERN.search(low):
        return True
    if JUNK_ITEM_PATTERN.search(low):
        return True
    if not VALID_ITEM_NAME.match(name.strip()):
        return True
    return False


def _parse_int(num_str: str) -> int | None:
    digits = num_str.replace(",", "").strip()
    return int(digits) if digits.isdigit() else None


def _is_snapshot_embed(lower_text: str) -> bool:
    """Detects /inventory responses so they update the inventory value instead of counting as drops."""
    return (
        "total market value" in lower_text
        or ("inventory" in lower_text and "page " in lower_text)
    )


class SessionTracker:
    def __init__(self):
        self.coins_earned = 0
        self.items_collected = Counter()
        self.skins_collected = Counter()
        self.seen_messages = set()
        self.recent_bot_lines = []
        self.starting_inventory_value: int | None = None
        self.current_inventory_value: int | None = None
        self.last_inventory_change: int | None = None
        self.rate_start_time = time.monotonic()

    def _record_bot_line(self, line: str):
        clean = re.sub(r"\s+", " ", line).strip()
        if not clean:
            return
        if not self.recent_bot_lines or self.recent_bot_lines[-1] != clean:
            self.recent_bot_lines.append(clean)
            if len(self.recent_bot_lines) > 6:
                self.recent_bot_lines.pop(0)

    def item_value_gained(self) -> int | None:
        if self.starting_inventory_value is None or self.current_inventory_value is None:
            return None
        return self.current_inventory_value - self.starting_inventory_value

    def get_rates(self) -> dict:
        elapsed_s = max(1.0, time.monotonic() - self.rate_start_time)
        elapsed_min = elapsed_s / 60.0
        item_value = self.item_value_gained() or 0
        total_earned = self.coins_earned + item_value

        coins_per_min = self.coins_earned / elapsed_min
        coins_per_hr = coins_per_min * 60.0
        coins_per_24h = coins_per_hr * 24.0

        est_per_min = total_earned / elapsed_min
        est_per_hr = est_per_min * 60.0
        est_per_24h = est_per_hr * 24.0

        return {
            "elapsed_seconds": elapsed_s,
            "coins_per_min": coins_per_min,
            "coins_per_hr": coins_per_hr,
            "coins_per_24h": coins_per_24h,
            "est_per_min": est_per_min,
            "est_per_hr": est_per_hr,
            "est_per_24h": est_per_24h,
        }

    def parse_inventory_snapshot(self, text: str) -> bool:
        match = INVENTORY_VALUE_PATTERN.search(text)
        if not match:
            return False
        val = _parse_int(match.group(1))
        if val is None:
            return False
        if self.current_inventory_value is not None and val != self.current_inventory_value:
            self.last_inventory_change = val - self.current_inventory_value
        if self.starting_inventory_value is None:
            self.starting_inventory_value = val
        self.current_inventory_value = val
        self.save_json()
        return True

    def parse_message(self, text: str) -> bool:
        if not text or text in self.seen_messages:
            return False
        self.seen_messages.add(text)

        cleaned = re.sub(
            r"(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+\d+\s+[A-Za-z]+\s+\d{4}(?:\s+at\s+\d{1,2}:\d{2})?",
            "",
            text,
        )

        if "Dank Memer" in cleaned:
            for line in cleaned.splitlines():
                line_s = line.strip()
                if not line_s:
                    continue
                if line_s in {"APP", "VERIFIED APP", "—", "Dank Memer"} or re.fullmatch(r"\d{1,2}:\d{2}", line_s):
                    continue
                if line_s.startswith("my-username"):
                    continue
                self._record_bot_line(line_s)

        if _is_snapshot_embed(cleaned.lower()):
            self.parse_inventory_snapshot(cleaned)
            return False

        found_something = False

        # strip balance statements ("You now have X coins") and running totals
        # ("...have earned N coins total") before coin-matching: they're the
        # account's totals, not session earnings
        coin_text = TOTAL_LINE_PATTERN.sub(" ", BALANCE_LINE_PATTERN.sub(" ", cleaned))
        for pattern in COIN_PATTERNS:
            matches = pattern.findall(coin_text)
            matched_any_coin = False
            for match in matches:
                amount = _parse_int(match)
                # sanity cap: real rewards never exceed MAX_SINGLE_REWARD; bigger
                # numbers are misreads and get discarded
                if amount and 0 < amount <= MAX_SINGLE_REWARD:
                    self.coins_earned += amount
                    found_something = True
                    matched_any_coin = True
                elif amount and amount > MAX_SINGLE_REWARD:
                    matched_any_coin = True  # stop pattern fallback, but don't count
            if matched_any_coin:
                break

        for qty_str, tail in DROP_PHRASE_PATTERN.findall(cleaned):
            if not qty_str.isdigit():
                continue
            qty = int(qty_str)
            name = _clean_reward_name(tail)
            if qty > 0 and name and not _is_non_item(name):
                if "skin" in name.lower():
                    self.skins_collected[name] += qty
                else:
                    self.items_collected[name] += qty
                found_something = True

        for qty_str, raw_name in MULT_ITEM_PATTERN.findall(cleaned):
            if not qty_str.isdigit():
                continue
            qty = int(qty_str)
            name = _clean_reward_name(raw_name)
            if qty > 0 and name and not _is_non_item(name):
                if "skin" in name.lower():
                    self.skins_collected[name] += qty
                else:
                    self.items_collected[name] += qty
                found_something = True

        # "You Received:" bullet blocks (postmemes rewards and similar):
        # lines like "• 1 🧾 Bank Note" (qty + emoji + name) or "• 📦 Plastic Box".
        # These are the authoritative item lines — parsed with their own qty so the
        # loose phrase matchers above never have to guess from meme flavor text.
        if "you received" in cleaned.lower():
            for line in cleaned.splitlines():
                m = RECEIVED_BULLET_PATTERN.match(line.strip())
                if not m:
                    continue
                qty = int(m.group(1)) if m.group(1) and m.group(1).isdigit() else 1
                name = _clean_reward_name(m.group(2) or "")
                # Coin lines in a received block are counted by COIN_PATTERNS already —
                # skip any leftover pure-number or coin-symbol entry here
                if not name or _is_non_item(name) or name.replace(",", "").replace(".", "").isdigit():
                    continue
                if "skin" in name.lower():
                    self.skins_collected[name] += qty
                else:
                    self.items_collected[name] += qty
                found_something = True

        if found_something:
            self.save_json()

        return found_something

    def save_json(self):
        rates = self.get_rates()
        item_gain = self.item_value_gained()
        cmd_map = RUNTIME["cmd_map"]
        commands_sent = sum(cfg["sent_count"] for cfg in cmd_map.values()) if cmd_map else 0
        uptime = int(time.monotonic() - RUNTIME["start_time"]) if RUNTIME["start_time"] else 0
        data = {
            "started_at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "uptime_seconds": uptime,
            "commands_sent": commands_sent,
            "starting_inventory_market_value": self.starting_inventory_value,
            "current_inventory_market_value": self.current_inventory_value,
            "last_inventory_change": self.last_inventory_change,
            "item_value_gained": item_gain,
            "coins_earned": self.coins_earned,
            "total_earned": self.coins_earned + (item_gain or 0),
            "rates": {
                "coins_per_minute": round(rates["coins_per_min"], 2),
                "coins_per_hour": round(rates["coins_per_hr"], 2),
                "projected_24h_coins": round(rates["coins_per_24h"], 2),
                "total_est_per_minute": round(rates["est_per_min"], 2),
                "total_est_per_hour": round(rates["est_per_hr"], 2),
                "projected_24h_total_est": round(rates["est_per_24h"], 2),
            },
            "items_collected": dict(self.items_collected),
            "skins_collected": dict(self.skins_collected),
        }
        try:
            with open(STATS_FILE, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception:
            pass


# ---------------------------------------------------------------------------
# Discord automation
# ---------------------------------------------------------------------------

def _workflow_pls_commands() -> dict:
    """The subset of PLS_COMMANDS the active preset uses.
    Presets not listed in WORKFLOW_PLS run NO pls boosts."""
    allowed = WORKFLOW_PLS.get(WORKFLOW_NAME, [])
    return {cmd: cfg for cmd, cfg in PLS_COMMANDS.items() if cmd in allowed}


def get_chat_box(page):
    box = page.get_by_role("textbox").last
    box.wait_for(state="visible", timeout=15_000)
    return box


def send_slash_command(page, command: str) -> bool:
    """Sends a slash command (including option arguments like '/use item:Lucky Horseshoe') cleanly.

    For commands with an argument the full text is typed out as-is (e.g.
    '/help tutorial') and submitted with Enter — the autocomplete is only clicked
    when its top suggestion starts with the command being typed (command pickers),
    never after the argument text, so Discord can't snap option names into the box.
    """
    try:
        chat_box = get_chat_box(page)
        chat_box.click(force=True)
        chat_box.fill("")

        parts = command.strip().split(" ", 1)
        base_cmd = parts[0]
        arg_part = parts[1].strip() if len(parts) > 1 else ""
        opt_val = arg_part.split(":", 1)[1].strip() if arg_part and ":" in arg_part else arg_part

        autocomplete_option = page.locator('[role="listbox"] [role="option"], [id^="autocomplete-"] [role="option"]').first
        if arg_part and ":" not in arg_part:
            # Simple argument (e.g. '/help tutorial'): type the argument only, then
            # press Enter to ACCEPT Discord's top autocomplete suggestion (the full
            # '/help tutorial' command), wait for the selection to register, then
            # press Enter again to send it.
            chat_box.type(f"{base_cmd} {arg_part}", delay=15)
            time.sleep(0.4)
            chat_box.press("Enter")   # 1st Enter: select the suggested command
            time.sleep(0.5)           # let the selection land in the box
            chat_box.press("Enter")   # 2nd Enter: send it
            time.sleep(0.25)
            return True

        if arg_part:
            # 'option:value' form (e.g. '/use item:X'): pick the command, type the value
            chat_box.type(base_cmd, delay=15)
            time.sleep(0.2)
            try:
                if autocomplete_option.is_visible(timeout=300):
                    suggestion = autocomplete_option.inner_text().strip().lower()
                    if suggestion.startswith(base_cmd.lower()):
                        autocomplete_option.click(force=True)
                        time.sleep(0.3)
            except Exception:
                pass
            chat_box.type(" " + opt_val, delay=15)
            time.sleep(0.4)
            chat_box.press("Enter")
            time.sleep(0.25)
            try:
                if chat_box.input_value().strip() != "":
                    chat_box.press("Enter")
            except Exception:
                pass
            return True

        # no argument: double-Enter flow. In the Postmeme preset only '/p' is
        # typed (slash + one letter) and the first Enter auto-selects the
        # suggested /postmemes command, the second Enter sends it.
        typed_cmd = "/p" if (WORKFLOW_NAME == "Postmeme" and base_cmd == "/postmemes") else base_cmd
        chat_box.type(typed_cmd, delay=15)
        time.sleep(0.2)
        chat_box.press("Enter")   # 1st Enter: auto-select the suggested command
        time.sleep(0.5)
        chat_box.press("Enter")   # 2nd Enter: send it
        return True
    except Exception:
        return False


def run_startup_sequence(page, tracker: SessionTracker, cmd_map: dict) -> str:
    """Sends the 'pls' boost items, then captures the /inventory snapshot that
    baselines session earnings."""
    for msg in get_recent_messages(page, limit=15):
        tracker.seen_messages.add(msg)

    # 1. Send all "pls" boosts first (3s gap between each), workflow-filtered
    pls_used = []
    for pls_cmd, cfg in _workflow_pls_commands().items():
        if send_plain_command(page, pls_cmd):
            cfg["last_sent"] = time.monotonic()
            cfg["sent_count"] += 1
            pls_used.append(pls_cmd.split(" ")[-1])
            time.sleep(USE_COMMAND_GAP)

    for msg in get_recent_messages(page, limit=12):
        tracker.seen_messages.add(msg)

    # Run /inventory and capture Total Market Value — only for money-farming
    # workflows; Trivia doesn't need an inventory baseline
    if WORKFLOW_NAME != "Trivia":
        if send_slash_command(page, "/inventory"):
            deadline = time.monotonic() + SNAPSHOT_WAIT_TIMEOUT
            while time.monotonic() < deadline:
                for msg in reversed(get_recent_messages(page, limit=8)):
                    if msg in tracker.seen_messages:
                        continue
                    if tracker.parse_inventory_snapshot(msg):
                        tracker.seen_messages.add(msg)
                        deadline = 0
                        break
                time.sleep(0.4)

        for msg in get_recent_messages(page, limit=12):
            tracker.seen_messages.add(msg)

    tracker.rate_start_time = time.monotonic()
    tracker.save_json()
    inv_str = f"{tracker.starting_inventory_value:,}" if tracker.starting_inventory_value is not None else "N/A"
    boosts_str = ", ".join(pls_used) if pls_used else "none"
    return f"Startup done | Boosts: {boosts_str} | Inv Market Value: {inv_str}"


def run_inventory_snapshot(page, tracker: SessionTracker) -> str | None:
    """Re-runs /inventory and reports the change in Total Market Value since the last snapshot."""
    if not send_slash_command(page, "/inventory"):
        return None

    prev_value = tracker.current_inventory_value
    deadline = time.monotonic() + SNAPSHOT_WAIT_TIMEOUT
    while time.monotonic() < deadline:
        for msg in reversed(get_recent_messages(page, limit=8)):
            if msg in tracker.seen_messages:
                continue
            if tracker.parse_inventory_snapshot(msg):
                tracker.seen_messages.add(msg)
                deadline = 0
                break
        time.sleep(0.4)

    for msg in get_recent_messages(page, limit=12):
        tracker.seen_messages.add(msg)

    cur = tracker.current_inventory_value
    if cur is not None and cur != prev_value:
        change = tracker.last_inventory_change
        change_str = f" ({change:+,})" if change is not None else ""
        return f"Inventory now {cur:,}{change_str} at {time.strftime('%H:%M:%S')}"
    return None


def _scan_prompt_rows(page) -> list:
    """One JS pass over the recent chat rows that contain buttons, with their text and labels.

    Only the last 15 rows are scanned: prompts arrive within a second or two of their
    command, so anything older is either already answered or an unrelated embed widget
    (e.g. /inventory pagination) that must never be clicked.
    """
    try:
        return page.evaluate("""() => {
            const rows = Array.from(document.querySelectorAll('[id^="chat-messages-"]')).slice(-15);
            const out = [];
            for (const row of rows) {
                const btns = row.querySelectorAll('button');
                if (btns.length === 0) continue;
                const buttons = [];
                btns.forEach((b, idx) => {
                    const visible = b.offsetParent !== null;
                    const enabled = visible && !b.disabled && b.getAttribute('aria-disabled') !== 'true';
                    const label = (b.innerText || '').trim();
                    if (label) buttons.push({idx, label, enabled});
                });
                if (buttons.length === 0) continue;
                out.push({
                    id: row.id,
                    text: (row.innerText || '').slice(0, 600).toLowerCase(),
                    buttons: buttons,
                });
            }
            return out;
        }""")
    except Exception:
        return []


def _classify_prompt_row(lower_text: str):
    """Returns (prompt_kind, preferred_labels) for a chat row, or (None, None).

    Only explicitly recognized prompts are ever clicked — there is deliberately NO
    catch-all, so embed widgets with buttons (pagination, stats, etc.) are ignored.
    """
    if "total market value" in lower_text or ("inventory" in lower_text and "page " in lower_text):
        # /inventory snapshot embed: has pagination buttons that must not be clicked
        return None, None
    if "pick what to tidy up with" in lower_text or ("hand" in lower_text and "broom" in lower_text):
        return "tidy", PREFERRED_TIDY
    if "where do you want to search" in lower_text:
        return "search", PREFERRED_SEARCH_SPOTS
    if "high-low" in lower_text or ("higher" in lower_text and "lower" in lower_text):
        return "highlow", PREFERRED_HIGHLOW
    if "what crime do you want to commit" in lower_text or "commit a crime" in lower_text:
        return "crime", PREFERRED_CRIMES
    if "meme" in lower_text and ("platform" in lower_text or "posting session" in lower_text):
        return "postmemes", []
    if "trivia" in lower_text and ("question" in lower_text or "answer" in lower_text or "option" in lower_text):
        return "trivia", []
    return None, None


def _pick_button(buttons: list, prompt_kind: str, preferred: list):
    enabled = [b for b in buttons if b["enabled"]]
    if not enabled:
        return None

    # For tidy, strictly select "hand" only (never broom or vacuum)
    if prompt_kind == "tidy":
        for b in enabled:
            if b["label"].strip().lower() == "hand":
                return b
        return None

    # For postmemes: TikTok-only in the Postmeme preset, random otherwise
    if prompt_kind == "postmemes":
        if WORKFLOW_NAME == "Postmeme":
            for b in enabled:
                if b["label"].strip().lower() == "tiktok":
                    return b
            return None
        return random.choice(enabled)

    # For trivia: any option at random
    if prompt_kind == "trivia":
        return random.choice(enabled)

    for pref in preferred:
        for b in enabled:
            if b["label"].strip().lower() == pref.lower():
                return b

    return enabled[0]


def click_pending_prompts(page, clicked_buttons: set) -> list:
    """Scans the whole chat and clicks every unanswered Dank Memer prompt, oldest first."""
    notes = []
    for row in _scan_prompt_rows(page):
        prompt_kind, preferred = _classify_prompt_row(row["text"])
        if prompt_kind is None:
            continue

        btn = _pick_button(row["buttons"], prompt_kind, preferred)
        if btn is None:
            continue

        action_key = f"{row['id']}:{btn['label'].strip().lower()}"
        if action_key in clicked_buttons:
            continue

        try:
            target = page.locator(f"[id='{row['id']}'] button").nth(btn["idx"])
            target.click(timeout=3000)
            clicked_buttons.add(action_key)
            notes.append(f"Clicked {prompt_kind} '{btn['label']}' at {time.strftime('%H:%M:%S')}")
            # extra 0.2s buffer in the Postmeme preset after the platform click
            settle = CLICK_SETTLE_DELAY + (0.2 if WORKFLOW_NAME == "Postmeme" else 0.0)
            time.sleep(settle)
        except Exception:
            continue

    return notes


def wait_for_and_click_prompt(page, tracker, clicked_buttons: set, timeout_s: float) -> list:
    """Waits up to timeout_s for the prompt from the command just sent, then clicks it
    (plus any other pending prompts)."""
    deadline = time.monotonic() + timeout_s
    all_notes = []
    while time.monotonic() < deadline:
        notes = click_pending_prompts(page, clicked_buttons)
        if notes:
            all_notes.extend(notes)
            for msg in get_recent_messages(page, limit=12):
                tracker.parse_message(msg)
            return all_notes
        time.sleep(PROMPT_POLL_INTERVAL)
    return all_notes


def click_new_message_buttons(page, timeout_s: float = 4.0, settle_s: float = 1.5) -> list:
    """Generic menu handler for tutorial-style commands (/work apply, /shop sell, ...):
    watches for messages that appear AFTER this call and clicks the first available
    button on each (skipping /inventory-style pagination embeds). One click per new
    message, oldest first; if that opens another menu, it clicks that too.

    Returns notes describing what was clicked.
    """
    pre_rows = {row["id"] for row in _scan_prompt_rows(page)}
    pre_msgs = set(get_recent_messages(page, limit=15))
    notes = []
    deadline = time.monotonic() + timeout_s
    seen_keys = set()

    while time.monotonic() < deadline:
        rows = _scan_prompt_rows(page)
        for row in rows:
            if row["id"] in pre_rows:
                continue  # existed before the command — not its menu
            # skip known embeds with pagination buttons
            if "total market value" in row["text"] or ("inventory" in row["text"] and "page " in row["text"]):
                continue
            # skip recognized prompt rows — those go through the strict picker
            kind, _ = _classify_prompt_row(row["text"])
            if kind is not None:
                continue
            enabled = [b for b in row["buttons"] if b["enabled"]]
            if not enabled:
                continue
            btn = enabled[0]
            key = f"{row['id']}:{btn['label'].strip().lower()}"
            if key in seen_keys:
                continue
            try:
                target = page.locator(f"[id='{row['id']}'] button").nth(btn["idx"])
                target.click(timeout=3000)
                seen_keys.add(key)
                notes.append(f"Clicked '{btn['label']}' on new message at {time.strftime('%H:%M:%S')}")
                deadline = max(deadline, time.monotonic() + settle_s + 1.0)  # await follow-up menus
            except Exception:
                continue
        if notes:
            time.sleep(settle_s)  # let the result of the click render
        time.sleep(PROMPT_POLL_INTERVAL)
    return notes


def send_plain_command(page, command: str) -> bool:
    """Types a plain-text command (e.g. 'pls use luck') and sends it as-is —
    no slash autocomplete involved."""
    try:
        chat_box = get_chat_box(page)
        chat_box.click(force=True)
        chat_box.fill("")
        chat_box.type(command, delay=8)
        time.sleep(0.2)
        chat_box.press("Enter")
        return True
    except Exception:
        return False


def get_discord_page(context):
    # This bot's own channel only — never steal a page belonging to another account's channel
    for page in context.pages:
        try:
            if CHANNEL_ID in page.url:
                return page
        except Exception:
            continue
    return context.pages[0] if context.pages else context.new_page()


def get_recent_messages(page, limit=12):
    try:
        items = page.locator('[id^="chat-messages-"]')
        if items.count() == 0:
            items = page.locator('[role="listitem"]')

        count = items.count()
        if count == 0:
            return []

        start = max(0, count - limit)
        messages = []
        for i in range(start, count):
            try:
                text = items.nth(i).evaluate("""el => {
                    function walk(node) {
                        if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
                        if (node.nodeType !== Node.ELEMENT_NODE) return '';
                        if (node.tagName === 'IMG' && node.alt) return ' ' + node.alt + ' ';
                        let out = '';
                        for ( const child of node.childNodes) {
                            out += walk(child);
                        }
                        if (['DIV', 'P', 'LI', 'BR', 'BLOCKQUOTE'].includes(node.tagName)) {
                            out += '\\n';
                        }
                        return out;
                    }
                    return walk(el);
                }""").strip()
                if text:
                    messages.append(text)
            except Exception:
                continue
        return messages
    except Exception:
        return []


def _close_extra_tabs(context, keep_page):
    """Closes every tab except the kept one, so each browser window has a single
    tab (the Dank Memer chat) — even when the browser restored multiple tabs."""
    try:
        for pg in list(context.pages):
            if pg != keep_page:
                try:
                    pg.close(timeout=2000)
                except Exception:
                    pass
    except Exception:
        pass


def ensure_connected_page(p, existing_browser=None):
    """Returns a live (browser, page) pair over CDP, reconnecting if needed."""
    browser = existing_browser
    if browser is None:
        browser = p.chromium.connect_over_cdp(CDP_URL)

    context = browser.contexts[0]
    page = get_discord_page(context)
    if CHANNEL_ID not in page.url:
        page.goto(DISCORD_URL, wait_until="domcontentloaded")
    _close_extra_tabs(context, page)
    get_chat_box(page)
    return browser, page


def _cdp_is_up(port: int) -> bool:
    """True if a browser is already listening on this CDP port."""
    import socket
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=1.0):
            return True
    except OSError:
        return False


def main():
    # For created accounts the preset-3 browser is already running with the right
    # profile and CDP port — relaunching would just open a tab in it, but for static
    # accounts (or a dead browser) we (re)launch.
    if not _cdp_is_up(ACCOUNT["cdp_port"]):
        try:
            subprocess.Popen([
                BRAVE,
                f"--user-data-dir={DEBUG_PROFILE}",
                f"--remote-debugging-port={ACCOUNT['cdp_port']}",
                DISCORD_URL,
            ])
        except Exception:
            pass
    else:
        # Already up: just make sure the right channel page is open in it later
        pass

    # Brief settle after launch: page loads, login restores, channel renders.
    # The bot retries in its loop anyway, so this is a soft head start, not a gate.
    time.sleep(STARTUP_DELAY)

    start_time = time.monotonic()

    # No cross-session history: every run starts completely fresh. The previous
    # run's stats files are simply overwritten when this session saves.
    try:
        os.remove(STATS_FILE)
        os.remove(HISTORY_FILE)
    except OSError:
        pass

    tracker = SessionTracker()
    clicked_buttons = set()
    last_action = "Starting up..."
    startup_done = False
    last_inventory_run = 0.0
    last_live_write = 0.0

    RUNTIME["tracker"] = tracker
    RUNTIME["cmd_map"] = commands
    RUNTIME["start_time"] = start_time
    RUNTIME["last_action"] = last_action
    RUNTIME["last_inventory_run"] = 0.0
    tracker.save_json()

    # Account children don't serve HTTP — they write live state for the launcher's
    # single shared dashboard to aggregate.
    write_live_state()

    prev_action = None
    last_heartbeat = 0.0

    def note_action(msg: str, is_warning=False):
        nonlocal last_action, prev_action
        last_action = msg
        RUNTIME["last_action"] = msg
        if msg != prev_action:
            if is_warning:
                warn(msg)
            elif not QUIET_MODE:
                log(msg)
            prev_action = msg

    def heartbeat_if_due():
        """One line per account every 5 minutes confirming it's alive and earning."""
        nonlocal last_heartbeat
        now_hb = time.monotonic()
        if now_hb - last_heartbeat >= 300.0 and startup_done:
            last_heartbeat = now_hb
            heartbeat_ok(
                f"OK — running ({WORKFLOW_NAME}) | uptime {int(time.monotonic() - start_time) // 60} min | "
                f"net so far {tracker.coins_earned + (tracker.item_value_gained() or 0):,}"
            )

    try:
        with sync_playwright() as p:
            browser = None
            for _ in range(40):
                try:
                    browser = p.chromium.connect_over_cdp(CDP_URL)
                    break
                except Exception:
                    time.sleep(0.5)

            if browser is None:
                note_action("CDP unavailable at startup; retrying in background...", is_warning=True)

            page = None
            if browser is not None:
                try:
                    browser, page = ensure_connected_page(p, browser)
                    note_action("Connected; running startup sequence...")
                except Exception:
                    page = None
                    note_action("Waiting for channel load; will retry...", is_warning=True)

            while True:
                try:
                    if page is None:
                        browser, page = ensure_connected_page(p, browser)

                    if not startup_done:
                        note_action(run_startup_sequence(page, tracker, commands))
                        startup_done = True
                        last_inventory_run = time.monotonic()
                        RUNTIME["last_inventory_run"] = last_inventory_run

                    now = time.monotonic()
                    did_work = False

                    for command, settings in commands.items():
                        if settings["sent_count"] == 0 or (now - settings["last_sent"] >= settings["interval"]):
                            is_interactive = command in INTERACTIVE_COMMANDS

                            ok = send_slash_command(page, command)
                            settings["last_sent"] = time.monotonic() if ok else time.monotonic() - settings["interval"] + 4.0
                            if ok:
                                settings["sent_count"] += 1
                                note_action(f"Sent '{command}' at {time.strftime('%H:%M:%S')}")
                                did_work = True

                                if is_interactive:
                                    # Strict sequencing: resolve THIS command's prompt
                                    # (and any other pending ones) before the next command.
                                    click_notes = wait_for_and_click_prompt(
                                        page,
                                        tracker,
                                        clicked_buttons,
                                        BUTTON_WAIT_TIMEOUT,
                                    )
                                    for cn in click_notes:
                                        note_action(cn)
                            else:
                                note_action(f"Fallback: skipped '{command}' retry for 4s at {time.strftime('%H:%M:%S')}", is_warning=True)

                    # 'pls' boost items on their intervals (sent at startup already)
                    for pls_cmd, p_settings in _workflow_pls_commands().items():
                        if p_settings["sent_count"] == 0:
                            continue  # startup sequence already sent these
                        elapsed = now - p_settings["last_sent"]
                        if elapsed >= p_settings["interval"]:
                            if send_plain_command(page, pls_cmd):
                                p_settings["last_sent"] = time.monotonic()
                                p_settings["sent_count"] += 1
                                note_action(f"Sent '{pls_cmd}' at {time.strftime('%H:%M:%S')}")
                                did_work = True
                                time.sleep(USE_COMMAND_GAP)

                    # Catch any straggler prompt buttons (expired or slow-to-appear prompts)
                    for note in click_pending_prompts(page, clicked_buttons):
                        note_action(note)
                        did_work = True

                    # Re-run /inventory every 120s to measure item value change
                    # (money-farming workflows only — Trivia doesn't need it)
                    if WORKFLOW_NAME != "Trivia" and time.monotonic() - last_inventory_run >= INVENTORY_INTERVAL:
                        inv_note = run_inventory_snapshot(page, tracker)
                        if inv_note:
                            note_action(inv_note)
                            did_work = True
                        last_inventory_run = time.monotonic()
                        RUNTIME["last_inventory_run"] = last_inventory_run

                    updated_any = False
                    for msg in get_recent_messages(page, limit=12):
                        if tracker.parse_message(msg):
                            updated_any = True

                    # Publish live state ~1/s for the launcher's shared dashboard
                    now2 = time.monotonic()
                    if now2 - last_live_write >= 1.0:
                        write_live_state()
                        last_live_write = now2

                    # Quiet CLI: periodic one-liner per account confirming it's up
                    heartbeat_if_due()

                except Exception:
                    # Fallback path: drop stale handles so next tick reconnects cleanly without crashing
                    browser = None
                    page = None
                    note_action(f"Fallback recovery at {time.strftime('%H:%M:%S')} (retrying...)", is_warning=True)
                    time.sleep(2.0)

                time.sleep(CHECK_INTERVAL)
    except KeyboardInterrupt:
        print(f"\n[{ACCOUNT['file_suffix']}] Session terminated by keyboard interrupt.")
    finally:
        try:
            tracker.save_json()
            item_gain = tracker.item_value_gained()
            rates = tracker.get_rates()
            print(
                f"[{ACCOUNT['file_suffix']}] Final Cash: {tracker.coins_earned:,} | "
                f"Item Value Gained: {item_gain:,} | "
                f"Total Earned: {tracker.coins_earned + (item_gain or 0):,} | "
                f"Est. Rate: {rates['est_per_hr']:,.0f}/hr ({rates['est_per_24h']:,.0f}/24h)"
            )
            print(f"[{ACCOUNT['file_suffix']}] Saved to: {STATS_FILE}")
        except Exception:
            pass


WORKFLOW_NAME = "Postmeme"  # replaced by the selected workflow in run_account()


def run_account(name: str, preset: str, account_cfg: dict):
    """Runs a single account instance (the bot loop for one profile/channel)."""
    global ACCOUNT, DEBUG_PROFILE, DISCORD_URL, CHANNEL_ID, CDP_URL
    global STATS_FILE, HISTORY_FILE, commands, WORKFLOW_NAME
    ACCOUNT = account_cfg
    DEBUG_PROFILE = ACCOUNT["profile"]
    DISCORD_URL = ACCOUNT["discord_url"]
    CHANNEL_ID = ACCOUNT["channel_id"]
    CDP_URL = f"http://127.0.0.1:{ACCOUNT['cdp_port']}"
    STATS_FILE = _account_paths(ACCOUNT)["stats"]
    HISTORY_FILE = _account_paths(ACCOUNT)["history"]
    WORKFLOW_NAME = preset
    commands = PRESETS[preset]
    main()


def choose_preset() -> str:
    """CLI prompt: user picks a preset by number (1, 2, ...)."""
    names = list(PRESETS)
    print("\nAvailable presets:")
    for i, name in enumerate(names, start=1):
        if name == "New":
            print(f"  {i}. {name}  (open login browser, create an account)")
        elif name == "Open":
            print(f"  {i}. {name}  (open selected accounts at the Dank Memer chat)")
        elif name == "Pause":
            print(f"  {i}. {name}  (pause/resume a running account)")
        elif name == "Edit":
            print(f"  {i}. {name}  (edit an account's Dank Memer chat URL)")
        elif name == "Exit":
            print(f"  {i}. {name}  (stop everything and close)")
        else:
            cmds = ", ".join(PRESETS[name]) or "(no commands)"
            print(f"  {i}. {name}  ({cmds})")
    while True:
        raw = input(f"Select preset [1-{len(names)}]: ").strip()
        if raw.isdigit() and 1 <= int(raw) <= len(names):
            return names[int(raw) - 1]
        print("Invalid choice, try again.")



def run_new_account_browser() -> dict | None:
    """The 'New' preset: asks for a name, opens a Discord login page, waits for the
    user to log in, then asks for the Dank Memer chat URL and saves the account for
    farming. The login persists in the browser's profile.
    Returns the created account dict (or None if cancelled)."""
    print("\n--- Creating a new account ---")
    while True:
        name = input("Account name (or blank to cancel): ").strip()
        if name == "":
            return None
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,30}", name):
            print("Name can only contain letters, digits, _ and - (max 30 chars). Try again.")
            continue
        if any(a.get("name") == name for a in load_created_accounts()) or name in ACCOUNTS:
            print("That name already exists. Pick another.")
            continue
        break

    profile = _next_created_profile_path()
    cdp_port = _next_cdp_port()
    try:
        subprocess.Popen([
            BRAVE,
            f"--user-data-dir={profile}",
            f"--remote-debugging-port={cdp_port}",
            "--new-window",
            "https://discord.com/login",
        ])
    except Exception as e:
        print(f"[{time.strftime('%H:%M:%S')}] WARNING: could not launch browser: {e}", flush=True)
        return None
    print(f"[{time.strftime('%H:%M:%S')}] Login page opened — log in, then paste the chat URL here.", flush=True)

    # Blocks while the user logs in; accepts both server channels and @me DMs
    while True:
        url = input("Dank Memer chat URL (https://discord.com/channels/@me/... or /channels/server/...): ").strip()
        m = re.fullmatch(r"https?://discord\.com/channels/(?:@me|\d+)/(\d+)/?", url)
        if not m:
            print("Not a valid Discord chat URL. Try again.")
            continue
        break

    account = {
        "name": name,
        "discord_url": url,
        "channel_id": m.group(1),
        "profile": profile,
        "cdp_port": cdp_port,
    }
    accounts = load_created_accounts()
    accounts.append(account)
    save_created_accounts(accounts)
    print(f"[{time.strftime('%H:%M:%S')}] Saved '{name}' (#{len(accounts)} created). Pick another preset.", flush=True)
    return account


def _ask_accounts_to_run(farming: dict) -> list:
    """Asks which accounts to farm. Comma-separated numbers/names (ranges like
    '2-4' work too), 'all', or Enter = all. Example: '2,3,5'."""
    names = list(farming)
    if not names:
        return []
    print("\nAccounts:")
    for i, name in enumerate(names, start=1):
        print(f"  {i}. {name}")
    raw = input("Run on which accounts? (e.g. '2,3,5', '1-3', 'all', or Enter for all): ").strip().lower()
    if raw in ("", "all"):
        return names
    picked = []
    for part in re.split(r"[,\s]+", raw):
        part = part.strip()
        if not part:
            continue
        rng = re.fullmatch(r"(\d+)\s*-\s*(\d+)", part)
        if rng:
            lo, hi = int(rng.group(1)), int(rng.group(2))
            lo, hi = min(lo, hi), max(lo, hi)
            for n in range(lo, hi + 1):
                if 1 <= n <= len(names) and names[n - 1] not in picked:
                    picked.append(names[n - 1])
        elif part.isdigit() and 1 <= int(part) <= len(names):
            if names[int(part) - 1] not in picked:
                picked.append(names[int(part) - 1])
        elif part in names and part not in picked:
            picked.append(part)
    return picked


def run_edit_account_url():
    """The 'Edit' preset: pick an account and change its Dank Memer chat URL.
    Works for both static and created accounts; created ones persist the change
    to created_accounts.json, static ones save an override entry."""
    farming = all_farming_accounts()
    if not farming:
        print("No accounts to edit (create one with the 'New' preset first).")
        return
    selected = _ask_accounts_to_run(farming)
    if not selected:
        return
    for name in selected:
        current = farming[name].get("discord_url", "")
        print(f"\nEditing '{name}' — current URL: {current or '(none)'}")
        while True:
            url = input("New Dank Memer chat URL (blank to keep current): ").strip()
            if url == "":
                print(f"Kept existing URL for '{name}'.")
                break
            m = re.fullmatch(r"https?://discord\.com/channels/(?:@me|\d+)/(\d+)/?", url)
            if not m:
                print("Not a valid Discord chat URL. Try again.")
                continue
            accounts = load_created_accounts()
            entry = next((a for a in accounts if a.get("name") == name), None)
            if entry is None:
                # static account: persist an override entry with the same profile
                entry = {
                    "name": name,
                    "profile": farming[name].get("profile", ""),
                    "cdp_port": farming[name].get("cdp_port"),
                }
                accounts.append(entry)
            entry["discord_url"] = url
            entry["channel_id"] = m.group(1)
            save_created_accounts(accounts)
            print(f"[{time.strftime('%H:%M:%S')}] Updated '{name}' chat URL. Restart the account to use it.", flush=True)
            break


def run_open_accounts():
    """The 'Open' preset: asks which accounts to open, then launches each account's
    browser directly at its Dank Memer chat URL (with the account's CDP port so a
    later farming run can attach). No farming, no children — just open windows."""
    farming = all_farming_accounts()
    if not farming:
        print("No accounts to open (create one with the 'New' preset first).")
        return
    selected = _ask_accounts_to_run(farming)
    if not selected:
        print("No accounts selected.")
        return
    for name in selected:
        cfg = farming[name]
        if cfg.get("cdp_port") is None:
            # assign the next free port for a static entry
            used = {c.get("cdp_port") for c in all_farming_accounts().values() if c.get("cdp_port")}
            port = 9222
            while port in used:
                port += 111
            cfg["cdp_port"] = port
        try:
            subprocess.Popen([
                BRAVE,
                f"--user-data-dir={cfg['profile']}",
                f"--remote-debugging-port={cfg['cdp_port']}",
                cfg["discord_url"],
            ])
            print(f"[{time.strftime('%H:%M:%S')}] Opened {name} (port {cfg['cdp_port']})", flush=True)
        except Exception as e:
            print(f"[{time.strftime('%H:%M:%S')}] WARNING: could not open {name}: {e}", flush=True)
        time.sleep(2.0)
    print(f"[{time.strftime('%H:%M:%S')}] Opened {len(selected)} account(s). Pick another preset.", flush=True)


def _pause_child(child):
    """Freezes a child process in place. Uses psutil's suspend() (works on
    Windows); returns True if paused."""
    try:
        import psutil
        psutil.Process(child.pid).suspend()
        return True
    except ImportError:
        return _pause_child_fallback(child)
    except Exception:
        return False


def _resume_child(child):
    """Wakes a paused child process."""
    try:
        import psutil
        psutil.Process(child.pid).resume()
        return True
    except ImportError:
        return _resume_child_fallback(child)
    except Exception:
        return False


def _pause_child_fallback(child):
    """POSIX fallback: SIGSTOP."""
    import signal
    try:
        child.send_signal(signal.SIGSTOP)
        return True
    except Exception:
        return False


def _resume_child_fallback(child):
    """POSIX fallback: SIGCONT."""
    import signal
    try:
        child.send_signal(signal.SIGCONT)
        return True
    except Exception:
        return False


def run_pause_accounts(running: dict):
    """The 'Pause' preset: pause or resume specific running accounts. A paused
    child is frozen in place — it sends nothing until resumed, keeping all its
    state, stats, and the browser untouched."""
    if not running:
        print("Nothing is running — start an account first.")
        return

    names = list(running)
    print("\nRunning accounts:")
    for i, name in enumerate(names, start=1):
        child, preset = running[name]
        state = "PAUSED" if child.pid in _PAUSED_PROCS else "running"
        print(f"  {i}. {name} — {preset} ({state})")
    raw = input("Pause/resume which accounts? (e.g. '1,2', names, or Enter to cancel): ").strip().lower()
    if raw == "":
        return
    picked = []
    for part in raw.split(","):
        part = part.strip()
        if part.isdigit() and 1 <= int(part) <= len(names):
            if names[int(part) - 1] not in picked:
                picked.append(names[int(part) - 1])
        elif part in names and part not in picked:
            picked.append(part)
    for name in picked:
        child, preset = running[name]
        if child.pid in _PAUSED_PROCS:
            if _resume_child(child):
                _PAUSED_PROCS.discard(child.pid)
                print(f"[{time.strftime('%H:%M:%S')}] Resumed {name} ({preset})", flush=True)
            else:
                print(f"[{time.strftime('%H:%M:%S')}] WARNING: could not resume {name}", flush=True)
        else:
            if _pause_child(child):
                _PAUSED_PROCS.add(child.pid)
                print(f"[{time.strftime('%H:%M:%S')}] Paused {name} ({preset}) — pick Pause again to resume", flush=True)
            else:
                print(f"[{time.strftime('%H:%M:%S')}] WARNING: could not pause {name}", flush=True)


# launcher-side bookkeeping of paused child PIDs
_PAUSED_PROCS = set()


def launch_all():
    """No-argument mode: serves THE single dashboard and runs account children.

    The preset menu STAYS available while runs are active — each pick spawns
    children for the selected accounts with that preset, so different accounts
    can run different presets at the same time. Re-picking an account that's
    already running restarts it with the new preset.
    Ctrl+C stops the launcher and all children.
    """
    global DASHBOARD_PORT
    DASHBOARD_PORT = DASHBOARD_SINGLE_PORT

    server = start_dashboard_server()
    dashboard_url = f"http://127.0.0.1:{server.server_address[1]}" if server else "unavailable"
    print(f"[{time.strftime('%H:%M:%S')}] Dashboard: {dashboard_url}", flush=True)
    # Only auto-open a browser tab when NOT running inside the desktop app
    # (the app renders the dashboard itself; a tab would duplicate it).
    if server and os.environ.get("DANK_APP") != "1":
        try:
            webbrowser.open(dashboard_url)
        except Exception:
            pass

    # account -> (child process, preset) for everything currently running
    running = {}

    def stop_all():
        for child, _ in running.values():
            if child.pid in _PAUSED_PROCS:
                _resume_child(child)  # wake it so terminate works
        for child, _ in running.values():
            child.terminate()
        for child, _ in running.values():
            try:
                child.wait(timeout=5)
            except subprocess.TimeoutExpired:
                child.kill()

    try:
        while True:
            # show what's running, then ask for the next preset
            if running:
                print("\nCurrently running:")
                for name, (_, p) in running.items():
                    print(f"  {name} — {p}")
            preset = choose_preset()

            # The "New" preset doesn't farm: log in an account, then back to the picker
            if preset == "New":
                run_new_account_browser()
                continue

            # The "Open" preset just opens selected accounts' browsers at the chat
            if preset == "Open":
                run_open_accounts()
                continue

            # The "Pause" preset pauses/resumes specific running accounts
            if preset == "Pause":
                run_pause_accounts(running)
                continue

            # The "Edit" preset changes an account's Dank Memer chat URL
            if preset == "Edit":
                run_edit_account_url()
                continue

            # The "Exit" preset disengages everything and closes the app
            if preset == "Exit":
                raise KeyboardInterrupt

            # Farming: static ACCOUNTS + all accounts created via the "New" preset.
            farming = all_farming_accounts()
            selected = _ask_accounts_to_run(farming)
            if not selected:
                print("No accounts selected — back to preset selection.")
                continue
            # Created accounts without a CDP port get one assigned fresh at every launch.
            next_port = 9222
            for name, cfg in farming.items():
                if cfg.get("cdp_port") is None:
                    cfg["cdp_port"] = next_port
                next_port = max(next_port, cfg["cdp_port"]) + 111

            # restart any selected account that's already running (switch preset)
            for name in selected:
                if name in running:
                    child, old = running.pop(name)
                    if child.pid in _PAUSED_PROCS:
                        _resume_child(child)
                        _PAUSED_PROCS.discard(child.pid)
                    child.terminate()
                    try:
                        child.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        child.kill()
                    print(f"[{time.strftime('%H:%M:%S')}] Restarted {name}: {old} -> {preset}", flush=True)

            script = os.path.abspath(__file__)
            for name in selected:
                child = subprocess.Popen([sys.executable, script, name, preset])
                running[name] = (child, preset)
                time.sleep(2.0)  # stagger so the browser launches don't collide
            print(f"[{time.strftime('%H:%M:%S')}] Started {len(selected)} account(s) with '{preset}' preset.", flush=True)
    except KeyboardInterrupt:
        print("\nSession terminated by keyboard interrupt.")
        stop_all()
    finally:
        stop_all()
        if server:
            server.shutdown()


def _entry():
    """Entry point that guarantees Ctrl+C never prints a traceback."""
    try:
        if len(sys.argv) > 1:
            # Child process form: dank_bot.py <account> [preset]. The account may be a
            # static entry or one created via the "New" preset (resolved with a dynamic CDP port).
            all_accounts = all_farming_accounts()
            next_port = 9222
            for cfg in all_accounts.values():
                if cfg.get("cdp_port") is None:
                    cfg["cdp_port"] = next_port
                next_port = max(next_port, cfg["cdp_port"]) + 111
            if sys.argv[1] in all_accounts:
                preset = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] in PRESETS else "Postmeme"
                run_account(sys.argv[1], preset, all_accounts[sys.argv[1]])
            else:
                print(f"Unknown account: {sys.argv[1]}", flush=True)
        else:
            launch_all()
    except KeyboardInterrupt:
        print("\nSession terminated by keyboard interrupt.")


if __name__ == "__main__":
    _entry()
