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


PA_ROW = {'name': 'PREDICTIVE ANALYTICS IN FINANCE', 'type': 'Practical + Theory', 'att': 6, 'cond': 8}


def test_6bba_predictive_analytics_is_one_subject_in_both_slots(page):
    open_board(page, [profile(cue=True, ttMode='auto')])
    live(page, {'attendance': {'at': 2, 'rows': [PA_ROW]}, 'cueClass': '6BBA B BYC'})
    q = page.evaluate("()=>JSON.parse(localStorage.getItem('cue-board')).profiles[0]")
    pa = [s for s in q['subjects'] if 'PREDICTIVE' in s['rname']]
    assert len(pa) == 1 and (pa[0]['att'], pa[0]['cond']) == (6, 8)
    assert sorted((e['d'], e['t']) for e in q['tt'] if e['s'] == pa[0]['id']) == [(2, '10:00'), (5, '13:00')]
    assert 'no classes in the timetable' not in page.inner_text('#main')


def test_separate_theory_and_practical_get_merged(page):
    subs = [dict(subj('PAT', 3, 4), rname='PREDICTIVE ANALYTICS IN FINANCE', type='THEORY', short='Pred. Analytics (T)'),
            dict(subj('PAP', 3, 4), rname='PREDICTIVE ANALYTICS IN FINANCE', type='PRACTICAL', short='Pred. Analytics (P)')]
    tt = [{'d': 2, 't': '10:00', 's': 'PAT'}, {'d': 5, 't': '13:00', 's': 'PAP'}]
    open_board(page, [profile(cue=True, subjects=subs, tt=tt, skips=['2026-12-11|13:00|PAP'])])
    live(page, {'attendance': {'at': 2, 'rows': [PA_ROW]}})
    q = page.evaluate("()=>JSON.parse(localStorage.getItem('cue-board')).profiles[0]")
    assert [(s['id'], s['short'], s['att'], s['cond']) for s in q['subjects']] == [('PAT', 'Pred. Analytics', 6, 8)]
    assert sorted((e['d'], e['s']) for e in q['tt']) == [(2, 'PAT'), (5, 'PAT')]
    assert q['skips'] == ['2026-12-11|13:00|PAT']
    assert 'no longer counted' not in page.inner_text('#toast')


def test_6bba_single_predictive_analytics_row_not_doubled(page):
    open_board(page, [profile(cue=True, ttMode='auto')])
    rows = [{'name': 'PREDICTIVE ANALYTICS IN FINANCE', 'type': 'Theory', 'att': 8, 'cond': 9}]
    live(page, {'attendance': {'at': 2, 'rows': rows}, 'cueClass': '6BBA B BYC'})
    q = page.evaluate("()=>JSON.parse(localStorage.getItem('cue-board')).profiles[0]")
    keys = [(e['d'], e['t'], e['s']) for e in q['tt']]
    assert len(keys) == len(set(keys))



def _medical_board(page, att, cond, medical):
    tt = [{'d': d, 't': '10:00', 's': 'A'} for d in range(1, 6)]
    open_board(page, [profile(cue=True, subjects=[subj('A', att, cond)], tt=tt, end='2026-12-31', target=80)])
    live(page, {'overall': {'present': att, 'held': cond, 'pct': att / cond * 100, 'medical': medical}})


def test_medical_leave_lifts_overall_inside_the_band(page):
    _medical_board(page, 80, 100, 6)
    main = page.inner_text('#main')
    assert '6 h of medical leave' in main and 'counting 6 h medical leave' in main
    O = page.evaluate("()=>{const O=stats(['A'],new Set());return [O.a,O.c,O.N,medBudget(O,0.8,6),medBudget(O,0.8,0)]}")
    a, c, n, with_med, without = O
    assert with_med == min(n, int(a + n + 6 - 0.8 * (c + n) + 1e-9), int(a + n - 0.745 * (c + n) + 1e-9))
    assert with_med > without


def test_medical_rule_edges(page):
    open_board(page, [profile()])
    assert page.evaluate("()=>withMed(74,100,10)") == 0.74          # below 74.5%: no help
    assert abs(page.evaluate("()=>withMed(75,100,5)") - 0.80) < 1e-9  # inside: added
    assert page.evaluate("()=>withMed(80,100,10)") == 0.85          # capped at 85%
    assert page.evaluate("()=>withMed(85,100,5)") == 0.85           # from 84.5%: not applied


def test_medical_panel_shows_the_working(page):
    tt = [{'d': d, 't': '10:00', 's': 'A'} for d in range(1, 6)]
    open_board(page, [profile(cue=True, subjects=[subj('A', 99, 131)], tt=tt, end='2026-12-31')])
    main = page.inner_text('#main')
    assert 'Medical leave' in main and '99 / 131' in main and '75.57%' in main
    page.fill('#medx', '4')
    page.dispatch_event('#medx', 'change')
    main = page.inner_text('#main')
    assert '4 h' in main and '78.63%' in main          # (99 + 4) / 131
    assert page.evaluate("()=>JSON.parse(localStorage.getItem('cue-board')).profiles[0].medx") == 4
