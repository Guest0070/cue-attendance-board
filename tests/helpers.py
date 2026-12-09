"""Shared helpers for the browser tests: runs the website copy (docs/index.html) in headless Chrome.

board.js keeps its state in block scope, but its function declarations are
visible on window (sloppy-mode block functions), so tests seed localStorage,
reload, then call render()/stats() or read the page.
"""
import json, pathlib, pytest, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def _serve():
    h = functools.partial(_Quiet, directory=str(ROOT / 'docs'))
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{srv.server_address[1]}/index.html'


# served over http: postMessage to a file:// origin is silently dropped
DOCS = _serve()


def subj(id, att, cond, rname=None, type='THEORY', counted=True, short=None):
    return {'id': id, 'rname': rname or id, 'type': type, 'short': short or id,
            'att': att, 'cond': cond, 'counted': counted}


def profile(**kw):
    p = {'id': 'p1', 'name': 'Test', 'asOf': '2026-12-09T23:59', 'end': '2026-12-31',
         'target': 75, 'thirdSat': True, 'source': 'test', 'subjects': [], 'tt': [],
         'holidays': [], 'extras': [], 'cancels': [], 'skips': [], 'cue': False,
         'liveAt': 0, 'ttMode': 'manual'}
    p.update(kw)
    return p


def open_board(page, profiles=None, board=None, now='2026-12-09T15:00:00+05:30'):
    """Open the board with a fixed clock and the given profiles."""
    page.clock.install(time=now)
    page.goto(DOCS)
    if board is None:
        board = {'v': 2, 'savedAt': 1, 'active': profiles[0]['id'], 'profiles': profiles}
    page.evaluate("b=>{localStorage.setItem('cue-board',JSON.stringify(b))}", board)
    page.reload()
    page.wait_for_selector('#meta')
    return page


def live(page, data):
    """Feed live CUE numbers the way the extension's bridge does."""
    page.evaluate("d=>{document.documentElement.dataset.cueExt='1';window.postMessage({__cueLive:1,data:d},location.origin)}", data)
    page.wait_for_timeout(100)


def saved(page):
    return page.evaluate("JSON.parse(localStorage.getItem('cue-board'))")


def stats(page, ids, skip=(), upto=None):
    return page.evaluate("([i,s,u])=>stats(i,new Set(s),u||undefined)", [list(ids), list(skip), upto])
