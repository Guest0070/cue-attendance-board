"""2.5.2: even-semester calendar (term ends 5 Mar 2027) and working Saturdays."""
from helpers import *

OLD_BBA = [{'from': '2026-12-23', 'to': '2027-01-03', 'label': 'Christmas vacation (reopens Mon 4 Jan)'},
           {'from': '2027-01-14', 'to': '2027-01-14', 'label': 'Makara Sankranti'}]


def board_profile(page):
    return page.evaluate("()=>JSON.parse(localStorage.getItem('cue-board')).profiles[0]")


def test_old_6bba_calendar_moves_to_march(page):
    open_board(page, [profile(end='2027-01-25', holidays=OLD_BBA, calFrom='6bba-b')])
    page.evaluate("()=>save()")
    p = board_profile(page)
    assert p['end'] == '2027-03-05'
    assert ['2027-01-26', '2027-01-26'] in [[h['from'], h['to']] for h in p['holidays']]
    assert p['workdays'][0]['date'] == '2026-12-19'
    assert not page.errors


def test_hand_set_term_end_is_kept(page):
    open_board(page, [profile(end='2027-02-10', holidays=OLD_BBA, calFrom='6bba-b')])
    page.evaluate("()=>save()")
    assert board_profile(page)['end'] == '2027-02-10'


def test_working_saturday_counts_its_classes(page):
    sat = [{'d': 6, 't': '09:00', 's': 'A'}]
    p = profile(subjects=[subj('A', 5, 10)], tt=sat, end='2026-12-20',
                workdays=[{'date': '2026-12-19', 'label': 'Working day'}])
    open_board(page, [p])
    assert page.evaluate("()=>holiday(new Date(2026,11,19),'2026-12-19')") is None
    assert page.evaluate("()=>holiday(new Date(2027,0,16),'2027-01-16')") == 'Third Saturday'
    # Sat 12 Dec plus the working Sat 19 Dec
    assert '· 2 classes left' in page.inner_text('#meta')
    p['workdays'] = []
    open_board(page, [p])
    assert '· 1 classes left' in page.inner_text('#meta')


def test_add_and_remove_working_day(page):
    open_board(page, [profile()])
    page.click('[data-tab=tt]')
    page.fill('#wd', '2027-02-20')
    page.click('[data-act=wadd]')
    assert board_profile(page)['workdays'][0]['date'] == '2027-02-20'
    page.click('[data-act=wdel]')
    assert board_profile(page)['workdays'] == []
