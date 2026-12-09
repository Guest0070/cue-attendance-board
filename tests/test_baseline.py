import filecmp, pathlib
from helpers import *

ROOT = pathlib.Path(__file__).resolve().parent.parent


def test_docs_copies_match_root():
    for f in ['board.js', 'ttimport.js', 'xlsx.full.min.js']:
        assert filecmp.cmp(ROOT / f, ROOT / 'docs' / f, shallow=False), f


def test_projection_basic(page):
    # Mon/Wed/Fri at 10:00, 10 Dec (Thu) to 31 Dec
    p = profile(subjects=[subj('A', 6, 10)], tt=[{'d': 1, 't': '10:00', 's': 'A'}, {'d': 3, 't': '10:00', 's': 'A'}, {'d': 5, 't': '10:00', 's': 'A'}])
    open_board(page, [p])
    s = stats(page, ['A'])
    # 11,14,16,18,21,23,25,28,30 = 9 classes (no holidays)
    assert s['N'] == 9
    assert s['need'] == 6            # (0.75*10-6)/0.25
    assert s['reach'] == '2026-12-23'
    assert abs(s['max'] - 15 / 19) < 1e-9
    assert not page.errors


def test_bunk_in_a_row_exact_target(page):
    tt = [{'d': d, 't': '10:00', 's': 'A'} for d in range(1, 7)]
    p = profile(subjects=[subj('A', 15, 20)], tt=tt)
    open_board(page, [p])
    assert stats(page, ['A'])['safeNow'] == 0
    p = profile(subjects=[subj('A', 16, 20)], tt=tt)
    open_board(page, [p])
    assert stats(page, ['A'])['safeNow'] == 1   # 16/21 = 76.2%
