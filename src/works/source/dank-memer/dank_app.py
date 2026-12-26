"""Dank Memer App — desktop window combining the dashboard and the terminal.

Launches dank_bot.py's launcher mode (which starts the dashboard HTTP server
and runs the preset menu in a background thread), then opens a single native
window showing the dashboard UI on top and the live launcher terminal output
plus an input box underneath. Typing in the input feeds the launcher's stdin,
so presets work inside the app.

Run:  python dank_app.py
Requires: pip install pywebview
"""

import json
import queue
import subprocess
import sys
import threading
import time
import os

import webview

HERE = os.path.dirname(os.path.abspath(__file__))
BOT = os.path.join(HERE, "dank_bot.py")
DASH_PORT = 8765
DASH_URL = f"http://127.0.0.1:{DASH_PORT}"

# ---------------------------------------------------------------- launcher --
proc = None
out_q = queue.Queue()          # terminal lines waiting for the UI
full_log = []                  # everything ever printed (for re-render)


def _pump_stdout():
    """Read launcher output character-by-character into the queue so partial
    prompt lines (input() prompts that don't end with a newline — like
    'Select preset [1-6]: ') appear in the terminal immediately."""
    buf = ""
    while True:
        ch = proc.stdout.read(1)
        if ch == "":
            break
        if ch == "\n":
            out_q.put(("line", buf))
            buf = ""
        elif ch == "\r":
            continue
        else:
            buf += ch
            # A prompt sitting waiting for input has no trailing newline; when
            # output stalls mid-line for a moment, flush it as a partial so the
            # UI shows the prompt instead of appearing frozen.
            if buf.endswith(": "):
                out_q.put(("partial", buf))
                buf = ""
    if buf:
        out_q.put(("line", buf))


def start_launcher():
    global proc
    env = dict(os.environ, PYTHONUNBUFFERED="1", TERM="dumb", DANK_APP="1")
    proc = subprocess.Popen(
        [sys.executable, "-u", BOT],
        cwd=HERE,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
    )
    threading.Thread(target=_pump_stdout, daemon=True).start()


def send_input(text):
    """Forward a line of user input to the launcher's stdin."""
    if proc and proc.stdin:
        try:
            proc.stdin.write(text + "\n")
            proc.stdin.flush()
        except Exception:
            pass


# ------------------------------------------------------------------- HTML --
HTML = r"""
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: #000;
    color: #f5f7f7;
    font: 400 13px/1.55 "Montserrat", "Segoe UI", sans-serif;
    display: flex; flex-direction: column; height: 100vh; overflow: hidden;
  }
  #dash {
    flex: 1 1 auto;
    border: none;
    width: 100%;
    min-height: 0;
  }
  /* ===== simple two-page navigation =====
     Visual page: one "Terminal" button (fixed, bottom-right).
     Terminal page: one "← Visual" button inside the winbar. */
  .page-btn {
    position: fixed; right: 26px; bottom: 26px; z-index: 90;
    display: inline-flex; align-items: center; gap: 9px;
    background: rgba(10, 12, 10, 0.88);
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 999px;
    color: #f5f7f7;
    font: 500 14px Montserrat, "Helvetica Neue", Arial, sans-serif;
    letter-spacing: -.01em;
    padding: 12px 22px;
    cursor: pointer;
    -webkit-backdrop-filter: blur(10px);
    backdrop-filter: blur(10px);
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), inset 0 1px rgba(255, 255, 255, 0.08);
    transition: border-color .25s ease, color .25s ease, box-shadow .3s ease, transform .3s cubic-bezier(.16,1,.3,1);
  }
  .page-btn span { color: #00ffee; font-weight: 700; }
  .page-btn:hover {
    border-color: rgba(0, 255, 238, 0.45);
    color: #fff;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 22px rgba(0, 255, 238, 0.12);
    transform: translateY(-2px);
  }
  .back-btn {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 3px;
    color: #d0d0d0;
    font: 500 12px Montserrat, sans-serif;
    padding: 6px 14px;
    margin-left: 8px;
    cursor: pointer;
    transition: background .2s ease, color .2s ease, border-color .2s ease;
  }
  .back-btn:hover {
    background: rgba(0, 255, 238, 0.08);
    border-color: rgba(0, 255, 238, 0.4);
    color: #fff;
  }
  /* the old floating switcher is gone */
  .mg-mode { display: none; }
  .t-modes { display: none; }
  .mg-mode-indicator { display: none; }
  .mg-mode, .mg-mode button { background: none; border: 0; border-radius: 0; }
  .mg-mode button {
    color: #f7f8f9; cursor: pointer;
    font: 500 16px/1.2 Montserrat, "Helvetica Neue", Arial, sans-serif;
    letter-spacing: -.025em; min-height: 44px; padding: 2px 0;
    text-shadow: 0 0 0 #0000;
    transition: color .25s ease, text-shadow .3s ease;
  }
  .mg-mode button[aria-pressed="false"] { color: #f4f6f88c; }
  .mg-mode button:focus-visible, .mg-mode button:hover {
    color: #0fe; text-shadow: 0 0 8px #00ffeeb3, 0 0 18px #00ffee52; outline: none;
  }
  .mg-mode button:focus-visible { border-radius: 2px; outline: 2px solid currentColor; outline-offset: 6px; }
  .mg-mode-indicator {
    background: #0fe; bottom: 4px; height: 1px; left: 0; opacity: .85;
    pointer-events: none; position: absolute;
    transition: transform .25s cubic-bezier(.4,0,.2,1), width .25s cubic-bezier(.4,0,.2,1);
  }

  /* resize handle on the terminal's top edge */
  .t-resize {
    position: absolute; top: -3px; left: 0; right: 0; height: 7px;
    cursor: ns-resize; z-index: 30;
  }

  /* Terminal mode: the window floats fullscreen above the hidden dashboard,
     exactly like doaor.com's terminal mode. */
  body.mode-terminal #term-wrap {
    position: fixed; inset: 0; z-index: 50;
    flex-basis: auto !important;
    height: 100vh;
  }
  body.mode-terminal #term-wrap.collapsed {
    top: auto; bottom: 0; height: 34px;
  }

  /* Visual mode: the terminal is completely hidden — not even a sliver.
     Hidden via opacity/transform/visibility so the mode switch animates. */
  body:not(.mode-terminal) #term-wrap {
    opacity: 0;
    transform: scale(.985) translateY(10px);
    visibility: hidden;
    transition: opacity .32s ease, transform .38s cubic-bezier(.16,1,.3,1), visibility 0s linear .38s;
  }
  body.mode-terminal #term-wrap {
    transition: opacity .32s ease, transform .38s cubic-bezier(.16,1,.3,1);
  }
  #term-wrap.is-leaving {
    opacity: 0 !important;
    transform: scale(.985) translateY(10px) !important;
    transition: opacity .28s ease, transform .3s cubic-bezier(.16,1,.3,1);
  }
  #dash { transition: opacity .3s ease; }
  body.mode-terminal #dash { opacity: 0; }
  body.mode-terminal #term-backdrop { display: block !important; }
  #term-wrap.resizing { transition: none; user-select: none; }

  /* control glyphs: proper Windows-style minimize/maximize */
  .t-control.is-maximize:after {
    content: ""; position: absolute; inset: 0; margin: auto;
    width: 9px; height: 9px; border-right: 1px solid; border-top: 1px solid;
    transform: translate(-2px, 2px);
  }

  /* ===== terminal - faithful clone of doaor.com .mg-terminal (windows theme) ===== */
  #term-wrap {
    flex: 0 0 240px;
    display: flex; flex-direction: column;
    transition: flex-basis .3s cubic-bezier(.16,1,.3,1);
    position: relative;
  }
  #term-wrap.collapsed { flex-basis: 34px; }
  #term-wrap.collapsed .t-tabstrip, #term-wrap.collapsed #term-log,
  #term-wrap.collapsed #term-prompt-line { display: none; }
  #term-wrap.collapsed #term-head { height: 32px; }

  /* the terminal window chrome */
  #term-head {
    align-items: center; background: #1f1f1f;
    display: flex; flex: 0 0 auto; height: 30px;
  }
  .t-tabstrip {
    align-items: flex-end; display: flex; flex: 1 1 auto; height: 100%;
    min-width: 0; overflow-x: auto; position: relative; scrollbar-width: none;
  }
  .t-tabstrip::-webkit-scrollbar { display: none; }
  .t-tab-indicator {
    background: #ffffff8c; bottom: 0; height: 2px; left: 0;
    pointer-events: none; position: absolute; z-index: 2;
    transition: transform .2s cubic-bezier(.4,0,.2,1), width .2s cubic-bezier(.4,0,.2,1);
  }
  .t-tab {
    align-items: center; background: #2b2b2b; color: #a8a8a8;
    display: flex; flex: 0 0 auto; height: 30px;
    margin-right: 1px; max-width: 240px; min-width: 0;
    overflow: hidden; position: relative;
    border-radius: 4px 4px 0 0;
  }
  .t-tab.is-active { background: #0c0c0c; color: #f2f2f2; }
  .t-tab-button {
    align-items: center; background: none; border: 0; color: inherit;
    cursor: pointer; display: inline-flex; gap: 6px; height: 30px;
    max-width: 210px; padding: 0 4px 0 10px;
    font: 400 12px/1 "Segoe UI", Montserrat, sans-serif;
  }
  .t-tab-icon {
    align-items: center; background: #313131; border-radius: 2px; color: #e6e6e6;
    display: inline-flex; flex: 0 0 13px; font: 700 7px/1 Consolas, monospace;
    height: 12px; justify-content: center; width: 13px;
  }
  .t-tab.is-active .t-tab-icon { background: #1a1a1a; }
  .t-tab-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .t-controls { margin-left: auto; align-items: center; display: flex; height: 100%; }
  .t-control {
    background: none; border: 0; color: #d0d0d0; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    height: 100%; padding: 0; position: relative; width: 40px;
    transition: background-color .12s ease, color .12s ease;
    font: 400 10px/1 "Segoe UI", sans-serif;
  }
  .t-control:hover { background: #2b2b2b; color: #fff; }
  .t-control.is-close:hover { background: #c42b1c; color: #fff; }
  .t-control.is-min:before {
    content: ""; position: absolute; bottom: 8px; left: 50%; margin-left: -5px;
    width: 10px; height: 1px; background: currentColor;
  }
  .t-control.is-maximize:before {
    border: 1px solid; content: ""; height: 9px; width: 9px;
  }

  /* output scrollback */
  #term-log {
    flex: 1 1 auto; min-height: 0;
    overflow-x: hidden; overflow-y: auto;
    padding: 10px 14px 14px;
    background: #0c0c0cd6; color: #ccc;
    font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
    font-size: 14px; line-height: 1.35;
    scrollbar-color: #3a3a3a transparent; scrollbar-width: thin;
    cursor: text;
    white-space: pre-wrap; word-break: break-word;
  }
  #term-log::-webkit-scrollbar { height: 8px; width: 8px; }
  #term-log::-webkit-scrollbar-track { background: transparent; }
  #term-log > div { margin: 0; min-height: 1.35em; overflow-wrap: anywhere; animation: terminalLineIn .18s ease-out backwards; }
  #term-log .t-line.is-cmd { color: inherit; }
  #term-log .t-line.is-muted { color: #8b8b8b; }
  #term-log .t-line.is-hint { color: #00ffee; }
  #term-log .t-line.is-error { color: #ff9b9b; }
  #term-log .t-time { color: #8b8b8b; }
  #term-log .t-prompt { white-space: pre-wrap; color: #ccc; }

  /* ===== FIX #1: the input line IS the launcher prompt (no fake shell) ===== */
  #term-in {
    display: flex; align-items: center;
    background: #0c0c0cd6; color: #ccc;
    border-top: 1px solid #2a2a2a;
    padding: 8px 14px 10px;
    font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
    font-size: 15px; line-height: 1.35;
    flex: 0 0 auto; gap: 8px;
  }
  #term-in:focus-within { background: #101010e0; }
  .t-in-prompt { color: #ccc; white-space: pre; flex: none; }
  #term-input {
    flex: 1 1 auto; min-width: 0;
    background: transparent; border: 0; outline: none;
    color: #f2f2f2; font: inherit; caret-color: #00ffee;
    padding: 0;
  }
  #term-input::placeholder { color: #6a6a6a; }
  #term-in .t-caret {
    display: inline-block; height: 1em; position: relative; width: 0; vertical-align: initial;
    flex: none;
  }
  #term-in .t-caret:after {
    animation: tCaretBlink 1.06s step-end infinite;
    background: currentColor; content: ""; height: 1.2em; left: 0;
    position: absolute; top: -.12em; width: .6ch;
  }
  @keyframes tCaretBlink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
  @keyframes terminalLineIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

  /* ===== FIX #7: bigger terminal text ===== */
  #term-log { font-size: 15px; }

  /* ===== FIX #4: live status table above the menu ===== */
  #status-table {
    flex: 0 0 auto;
    max-height: 172px; overflow-y: auto;
    background: #0a0a0acc;
    border-bottom: 1px solid #222;
    font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
    font-size: 12.5px; line-height: 1.5;
    scrollbar-color: #3a3a3a transparent; scrollbar-width: thin;
  }
  #status-table table { width: 100%; border-collapse: collapse; }
  #status-table th {
    position: sticky; top: 0; background: #131313;
    color: #8b8b8b; text-align: left; font-weight: 400;
    padding: 5px 14px 4px; border-bottom: 1px solid #222;
    text-transform: uppercase; letter-spacing: .08em; font-size: 10.5px;
  }
  #status-table td { padding: 3px 14px; color: #c9c9c9; white-space: nowrap; }
  #status-table td.st-name { color: #f2f2f2; min-width: 90px; }
  #status-table .st-run   { color: #3ddc84; }  /* green: running */
  #status-table .st-pause { color: #ffd77a; }  /* yellow: paused */
  #status-table .st-error { color: #ff9b9b; }  /* red: error     */
  #status-table .st-idle  { color: #8b8b8b; }  /* neutral: idle  */
  #status-table td.st-time { color: #8b8b8b; }
  #status-table .st-empty { color: #6a6a6a; padding: 10px 14px; }

  /* ===== FIX #7: clickable dashboard URL ===== */
  #term-linkbar {
    flex: 0 0 auto;
    background: #0a0a0acc;
    border-bottom: 1px solid #1c1c1c;
    padding: 6px 14px;
    font-family: "Cascadia Mono", Consolas, monospace;
    font-size: 12px; color: #8b8b8b;
  }
  #term-linkbar a { color: #78a8e7; text-decoration: none; }
  #term-linkbar a:hover { text-decoration: underline; color: #a8c8f0; }

  /* ===== FIX #3: grouped menu rows ===== */
  #term-log .t-group {
    color: #00ffee; font-weight: 700; letter-spacing: .06em;
    margin-top: 10px;
  }
  #term-log .t-exit-row { color: #ff9b9b; }
  #term-log .t-confirm { color: #3ddc84; font-weight: 700; }

  /* mode toggle lives in the fixed .mg-mode nav above (visible in both modes) */
  /* ===== FIX #7: clickable dashboard URL ===== */
  #term-linkbar a { color: #78a8e7; }
</style>
</head>
<body>
  <script>document.body.classList.add("mode-terminal");</script>
  <button type="button" id="btn-to-terminal" class="page-btn" onclick="showTerminal()">
    <span aria-hidden="true">›_</span> Terminal
  </button>
  <iframe id="dash" src="DASH_URL_PLACEHOLDER"></iframe>
  <div id="term-wrap">
    <div class="t-resize" id="term-resize" aria-hidden="true"></div>
    <div id="term-head">
      <div class="t-modes" role="group" aria-label="View mode">
        <button type="button" id="mode-visual" aria-pressed="false" onclick="showVisual()">Visual</button>
        <button type="button" id="mode-terminal" aria-pressed="true" onclick="showTerminal()">Terminal</button>
        <span class="t-mode-indicator" id="mode-indicator" aria-hidden="true"></span>
      </div>
      <div class="t-tabstrip" role="tablist" aria-label="Terminal tabs">
        <div class="t-tab is-active">
          <button type="button" role="tab" aria-selected="true" class="t-tab-button">
            <span class="t-tab-icon" aria-hidden="true">C:</span>
            <span class="t-tab-title">Console</span>
          </button>
        </div>
      </div>
      <button type="button" id="btn-to-visual" class="back-btn" onclick="showVisual()">← Visual</button>
      <div class="t-controls">
        <button type="button" class="t-control is-min" id="term-toggle" aria-label="Minimise window" onclick="toggleTerm()"></button>
        <button type="button" class="t-control is-maximize" aria-label="Maximise window" onclick="maximizeTerm()"></button>
        <button type="button" class="t-control is-close" aria-label="Close terminal" onclick="minimizeTerm()">✕</button>
      </div>
    </div>
    <div id="term-linkbar"><span>Dashboard:</span> <a id="dash-link" href="DASH_URL_PLACEHOLDER" target="_blank">DASH_URL_PLACEHOLDER</a></div>
    <div id="status-table" aria-label="Account status">
      <table>
        <thead><tr><th>Account</th><th>State</th><th>Command</th><th>Last action</th></tr></thead>
        <tbody id="status-rows">
          <tr><td class="st-empty" colspan="4">waiting for account data…</td></tr>
        </tbody>
      </table>
    </div>
    <div id="term-log"></div>
    <div id="term-in">
      <span class="t-in-prompt" id="prompt-text">Select preset [1-7]:</span>
      <input id="term-input" type="text" autocomplete="off" spellcheck="false" aria-label="Terminal input">
      <span class="t-caret" id="term-caret" aria-hidden="true"></span>
    </div>
  </div>
  </div>
<script>
  const log = document.getElementById("term-log");
  const input = document.getElementById("term-input");
  const wrap = document.getElementById("term-wrap");
  const toggleBtn = document.getElementById("term-toggle");

  let partialEl = null;            // live "Select preset [1-7]:" prompt line
  let currentPrompt = "Select preset [1-7]:";
  const promptText = document.getElementById("prompt-text");
  const typedText = null;          // typing goes straight into the visible input

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function nowStamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return "[" + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()) + "]";
  }
  function fmtLine(s) {
    // dim timestamps, highlight preset names
    return esc(s)
      .replace(/^(\[\d{2}:\d{2}:\d{2}\])/m, '<span class="t-time">$1</span>')
      .replace(/(Postmeme|Trivia|Open|Pause|New|Edit|Exit)(?![a-z])/g, '<span class="t-hi">$1</span>');
  }
  function scrollBottom(force) {
    // follow output only when the user is already near the bottom
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    if (force || nearBottom) log.scrollTop = log.scrollHeight;
  }
  function addLine(text) {
    partialEl = null;
    const div = document.createElement("div");
    div.innerHTML = fmtLine(text);
    log.appendChild(div);
    while (log.childElementCount > 600) log.removeChild(log.firstChild);
    scrollBottom(true);
  }
  function addPartial(text) {
    // the launcher's waiting prompt feeds the input line, not the log
    if (partialEl) { partialEl.remove(); partialEl = null; }
    currentPrompt = text.trim();
    if (promptText) promptText.textContent = currentPrompt;
    // the menu ends with the waiting prompt — draw the grouped menu now
    if (menuSeen && /^\s*Select preset \[1-\d+\]:/.test(currentPrompt)) {
      redrawMenu();
      menuSeen = false;
    }
    scrollBottom(false);
  }
  function commitPartial() {
    partialEl = null;
    scrollBottom(true);
  }

  /* ===== FIX #4: live status table =====
     Rows are built ONLY from facts the launcher prints (account list lines,
     "main — Postmeme" running lines, "[time][account] action" lines). Facts we
     don't have are shown as a dash, never invented. */
  const accountState = {};  // name -> row refs and last-known facts
  function upsertStatus(name, state, command, lastTime) {
    const tbody = document.getElementById("status-rows");
    if (!tbody || !name) return;
    let row = accountState[name];
    if (!row) {
      row = accountState[name] = {};
      tbody.querySelectorAll(".st-empty").forEach((el) => el.parentElement.remove());
      const tr = document.createElement("tr");
      row.tdName = document.createElement("td"); row.tdName.className = "st-name";
      row.tdState = document.createElement("td"); row.tdState.className = "st-state";
      row.tdCmd = document.createElement("td"); row.tdCmd.className = "st-cmd";
      row.tdTime = document.createElement("td"); row.tdTime.className = "st-time";
      tr.append(row.tdName, row.tdState, row.tdCmd, row.tdTime);
      row.tr = tr;
      tbody.appendChild(tr);
    }
    row.tdName.textContent = name;
    if (state !== undefined) {
      row.state = state;
      const cls = state === "running" ? "st-run" : state === "paused" ? "st-pause"
                : state === "error" ? "st-error" : "st-idle";
      row.tdState.innerHTML = '<span class="' + cls + '">\u25cf ' + esc(state) + '</span>';
    }
    if (command !== undefined) row.tdCmd.textContent = command || "\u2014";
    if (lastTime !== undefined) row.tdTime.textContent = lastTime || "\u2014";
  }

  /* Parser for launcher lines. */
  const RE_RUNNING = /^(\S+)\s+\u2014\s+(\S+)\s*$/;                  // "main — Postmeme"
  const RE_ACCT_LIST = /^\s*\d+\.\s+(\S+)\s*$/;                       // "  1. main"
  const RE_LAST_ACTION = /^\[(\d{2}:\d{2}:\d{2})\]\[([^\]]+)\]\s+(.*)$/;
  let partialCtx = null; // account name from the most recent context line
  function parseStatusLine(raw) {
    const line = raw.trim();
    let m = RE_RUNNING.exec(line);
    if (m) { partialCtx = m[1]; upsertStatus(m[1], "running", m[2]); return; }
    m = RE_LAST_ACTION.exec(line);
    if (m) { upsertStatus(m[2], "running", undefined, m[1] + " " + m[3].slice(0, 46)); return; }
    m = RE_ACCT_LIST.exec(line);
    if (m) { upsertStatus(m[1], "idle"); return; }
    const low = line.toLowerCase();
    if (low.indexOf("paused") !== -1) {
      const name = line.split(/\s+/)[0];
      if (name) upsertStatus(name, "paused");
    } else if (low.indexOf("error") !== -1 && partialCtx) {
      upsertStatus(partialCtx, "error", line.slice(0, 40));
    }
  }

  /* ===== FIX #3: grouped menu redraw + FIX #6: confirmation ===== */
  function redrawMenu() {
    log.innerHTML = "";
    const mk = (cls, text) => {
      const d = document.createElement("div");
      d.className = cls;
      d.textContent = text;
      log.appendChild(d);
    };
    mk("t-group", "RUN");
    mk("t-line", "  1. Postmeme  (/postmemes)");
    mk("t-line", "  2. Trivia  (/trivia)");
    mk("t-group", "ACCOUNTS");
    mk("t-line", "  3. Open  (open selected accounts at the Dank Memer chat)");
    mk("t-line", "  4. Pause  (pause/resume a running account)");
    mk("t-line", "  5. New  (open login browser, create an account)");
    mk("t-line", "  6. Edit  (edit an account's Dank Memer chat URL)");
    mk("t-group t-exit-row", "7. Exit  (stop everything and close)");
    mk("t-line", "");
    scrollBottom(true);
  }
  // The launcher prints "Available presets:" ... numbered lines ... prompt.
  // When the menu is complete we discard the raw text and redraw it grouped.
  let menuSeen = false;
  function maybeMenuLine(line) {
    if (line.indexOf("Available presets:") !== -1) { menuSeen = true; return true; }
    if (menuSeen) {
      if (/^\s*Select preset \[1-\d+\]:\s*$/.test(line)) {
        redrawMenu();
        menuSeen = false;
        return true;
      }
      // numbered rows feed the status table but are suppressed from raw output
      if (/^\s*\d+\.\s/.test(line)) { parseStatusLine(line); return true; }
      return true;
    }
    return false;
  }

  /* ===== FIX #6: preset confirmation ===== */
  function presetConfirmation(preset) {
    const n = Object.keys(accountState).length;
    let msg;
    if (preset === "Exit") msg = "Exiting \u2014 stopping everything and closing";
    else if (preset === "New" || preset === "Edit") msg = preset + " \u2014 pick an account below";
    else if (preset === "Pause" || preset === "Open") msg = preset + " \u2014 pick which accounts";
    else msg = "Started " + preset + (n ? " on " + n + " account" + (n === 1 ? "" : "s") : "");
    const div = document.createElement("div");
    div.className = "t-line t-confirm";
    div.innerHTML = '<span class="t-time">' + nowStamp() + "</span> " + esc(msg);
    log.appendChild(div);
    scrollBottom(true);
  }

  function toggleTerm() {
    wrap.classList.toggle("collapsed");
  }
  function minimizeTerm() {
    wrap.classList.add("collapsed");
  }
  function maximizeTerm() {
    wrap.classList.remove("collapsed");
    document.getElementById("term-input").focus({ preventScroll: true });
  }

  const PRESET_NAMES = ["Postmeme", "Trivia", "Open", "Pause", "New", "Edit", "Exit"];
  function send() {
    const v = input.value.trim();
    if (!v) return;
    const echo = document.createElement("div");
    echo.className = "t-line is-cmd";
    echo.innerHTML = '<span class="t-prompt">' + esc(currentPrompt) + '</span>' + esc(v);
    log.appendChild(echo);
    scrollBottom(true);
    pywebview.api.send_input(v);
    input.value = "";
    const idx = parseInt(v, 10);
    if (!isNaN(idx) && idx >= 1 && idx <= PRESET_NAMES.length) presetConfirmation(PRESET_NAMES[idx - 1]);
    commitPartial();
  }
  const sendBtn = document.getElementById("term-send");
  if (sendBtn) sendBtn.addEventListener("click", send);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });

  const dashFrame = document.getElementById("dash");
  const backdrop = document.getElementById("term-backdrop");
  const termWrap = document.getElementById("term-wrap");
  let modeTransitioning = false;
  function showVisual() {
    if (modeTransitioning) return;
    modeTransitioning = true;
    // fade the terminal window out first, then reveal the dashboard
    termWrap.classList.add("is-leaving");
    setTimeout(() => {
      document.body.classList.remove("mode-terminal");
      if (backdrop) backdrop.style.display = "none";
      if (dashFrame) dashFrame.style.zIndex = "";
      termWrap.classList.remove("collapsed", "is-leaving");
      termWrap.style.flexBasis = "";
      termWrap.style.height = "";
      applyZoom();  // re-apply zoom after mode switch (dash transform needs refresh)
      modeTransitioning = false;
    }, 280);
  }
  window.showVisual = showVisual;
  window.showTerminal = showTerminal;
  function showTerminal() {
    if (modeTransitioning) return;
    modeTransitioning = true;
    // fade the dashboard out, then bring the terminal window in
    setTimeout(() => {
      document.body.classList.add("mode-terminal");
      if (backdrop) backdrop.style.display = "";
      if (dashFrame) dashFrame.style.zIndex = "-1";
      termWrap.classList.remove("collapsed");
      if (input) input.focus({ preventScroll: true });
      applyZoom();
      modeTransitioning = false;
    }, 280);
  }


  // ===== Ctrl +/-/0 zoom: pywebview does not forward these to the page,
  // so scale the whole UI ourselves (works in both modes).
  let uiZoom = 1.0;
  function applyZoom() {
    document.body.style.zoom = uiZoom.toFixed(3);

  }
  window.addEventListener("keydown", (e) => {
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && (k === "+" || k === "=")) {
      e.preventDefault();
      uiZoom = Math.min(2, uiZoom + 0.1);
      applyZoom();
    } else if ((e.ctrlKey || e.metaKey) && k === "-") {
      e.preventDefault();
      uiZoom = Math.max(0.5, uiZoom - 0.1);
      applyZoom();
    } else if ((e.ctrlKey || e.metaKey) && k === "0") {
      e.preventDefault();
      uiZoom = 1.0;
      applyZoom();
    }
  });

  // resize: drag the terminal's top edge to grow/shrink the panel
  (function () {
    const handle = document.getElementById("term-resize");
    if (!handle || !termWrap) return;
    let startY = 0, startH = 0, dragging = false;
    handle.addEventListener("pointerdown", (e) => {
      dragging = true;
      startY = e.clientY;
      startH = termWrap.getBoundingClientRect().height;
      termWrap.classList.add("resizing");
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    handle.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY;
      const h = Math.min(window.innerHeight - 120, Math.max(36, startH + dy));
      termWrap.style.flexBasis = h + "px";
    });
    const stop = (e) => {
      if (!dragging) return;
      dragging = false;
      termWrap.classList.remove("resizing");
      try { handle.releasePointerCapture(e.pointerId); } catch (err) {}
    };
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  })();

  // clicking anywhere on the scrollback focuses the hidden input
  log.addEventListener("click", () => input.focus({ preventScroll: true }));

  function poll() {
    pywebview.api.pull_output().then((items) => {
      if (items && items.length) {
        for (const [kind, text] of items) {
          if (kind === "partial") { addPartial(text); continue; }
          if (!text) continue;
          parseStatusLine(text);           // FIX #4: status facts
          if (maybeMenuLine(text)) continue; // FIX #3: grouped menu redraw
          addLine(nowStamp() + " " + text);  // FIX #5: timestamped output
        }
      }
    });
    setTimeout(poll, 200);
  }
  // start polling as soon as the bridge is ready; DOMContentLoaded may have
  // already fired by the time this script runs inside webview
  function startPoll() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => setTimeout(poll, 400));
    } else {
      setTimeout(poll, 400);
    }
  }
  startPoll();
  window.addEventListener("load", () => setTimeout(poll, 400));
</script>
</body>
</html>
"""


class Api:
    """Bridge exposed to the web UI."""

    def send_input(self, text):
        send_input(str(text))
        return ""

    def pull_output(self):
        items = []
        try:
            while True:
                kind, text = out_q.get_nowait()
                items.append([kind, text])
        except queue.Empty:
            pass
        return items


def main():
    start_launcher()
    # give the launcher a moment to boot the dashboard server
    for _ in range(40):
        import urllib.request
        try:
            urllib.request.urlopen(DASH_URL, timeout=0.5)
            break
        except Exception:
            time.sleep(0.25)
    html = HTML.replace("DASH_URL_PLACEHOLDER", DASH_URL)
    webview.create_window(
        "Dank Memer Dashboard",
        html=html,
        js_api=Api(),
        width=1600,
        height=1000,
        min_size=(900, 620),
        background_color="#000000",
    )
    try:
        webview.start()
    finally:
        if proc:
            try:
                proc.terminate()
                proc.wait(timeout=5)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass


if __name__ == "__main__":
    main()
