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


def test_spare_bunks_to_85(page):
    # 18/20 now, 10 Mon-Sat classes left to 20 Dec (Sat 19 Dec is a third Saturday)
    tt = [{'d': d, 't': '10:00', 's': 'A'} for d in range(1, 7)]
    open_board(page, [profile(subjects=[subj('A', 18, 20)], tt=tt, end='2026-12-20')])
    stats = page.evaluate("()=>stats(['A'],new Set())")
    n = stats['N']
    assert stats['budget85'] == min(n, int(18 + n - 0.85 * (20 + n) + 1e-9))
    main = page.inner_text('#main')
    assert 'Spare to 85%' in main and 'to finish at 85%' in main


def test_no_85_column_when_target_is_85_or_more(page):
    open_board(page, [profile(subjects=[subj('A', 18, 20)], target=85)])
    assert 'Spare to 85%' not in page.inner_text('#main')


def test_6bba_predictive_analytics_theory_and_practical_share_slots(page):
    # CUE marks both rows for every class, so both subjects sit in both slots
    open_board(page, [profile(cue=True, ttMode='auto')])
    rows = [{'name': 'PREDICTIVE ANALYTICS IN FINANCE', 'type': 'Theory', 'att': 8, 'cond': 9},
            {'name': 'PREDICTIVE ANALYTICS IN FINANCE', 'type': 'Practical', 'att': 8, 'cond': 9}]
    live(page, {'attendance': {'at': 2, 'rows': rows}, 'cueClass': '6BBA B BYC'})
    q = page.evaluate("()=>JSON.parse(localStorage.getItem('cue-board')).profiles[0]")
    ty = {s['id']: s['type'] for s in q['subjects']}
    pa = sorted((e['d'], e['t'], ty[e['s']]) for e in q['tt'] if 'PREDICTIVE' in next(s['rname'] for s in q['subjects'] if s['id'] == e['s']))
    assert pa == [(2, '10:00', 'PRACTICAL'), (2, '10:00', 'THEORY'), (5, '13:00', 'PRACTICAL'), (5, '13:00', 'THEORY')]
    assert 'no classes in the timetable' not in page.inner_text('#main')


def test_6bba_single_predictive_analytics_row_not_doubled(page):
    open_board(page, [profile(cue=True, ttMode='auto')])
    rows = [{'name': 'PREDICTIVE ANALYTICS IN FINANCE', 'type': 'Theory', 'att': 8, 'cond': 9}]
    live(page, {'attendance': {'at': 2, 'rows': rows}, 'cueClass': '6BBA B BYC'})
    q = page.evaluate("()=>JSON.parse(localStorage.getItem('cue-board')).profiles[0]")
    keys = [(e['d'], e['t'], e['s']) for e in q['tt']]
    assert len(keys) == len(set(keys))
