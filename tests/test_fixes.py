"""One test per bug fixed in bug hunt 1."""
import json
from helpers import *

MON_TO_SAT = [{'d': d, 't': '10:00', 's': 'FM'} for d in range(1, 7)]
ROW = lambda name, att, cond, type='Theory': {'name': name, 'type': type, 'att': att, 'cond': cond}


def friend_board(page):
    p = profile(cue=True, subjects=[subj('FM', 5, 10, 'FINANCIAL MODELLING')], tt=MON_TO_SAT)
    open_board(page, [p])
    live(page, {'attendance': {'at': 2, 'rows': [ROW('DIGITAL MARKETING', 6, 13), ROW('MANAGEMENT ACCOUNTING', 10, 15)]}})
    return page


def test_uncounted_subjects_are_not_classes_left(page):
    friend_board(page)
    assert '· 0 classes left' in page.inner_text('#meta')


def test_subject_without_slots_says_so_instead_of_cant_reach(page):
    friend_board(page)
    alerts = ' '.join(a.inner_text() for a in page.query_selector_all('.alert'))
    assert 'no classes in the timetable' in alerts
    assert "Digital Marketing can't reach" not in alerts
    assert 'No slots' in page.inner_text('#main')


def test_no_slot_warning_not_shown_after_term_end(page):
    p = profile(subjects=[subj('A', 5, 10)], end='2026-12-01')
    open_board(page, [p])
    assert 'no classes in the timetable' not in page.inner_text('#main')


def test_status_ping_keeps_hand_edited_as_of(page):
    friend_board(page)
    page.click('[data-tab=upd]')
    page.fill('#asof', '2026-12-10T23:59')
    page.dispatch_event('#asof', 'change')
    live(page, {'status': {'state': 'ok', 'at': 3}})
    assert saved(page)['profiles'][0]['asOf'] == '2026-12-10T23:59'


def test_theory_and_practical_rows_stay_apart(page):
    p = profile(cue=True, subjects=[subj('PAT', 5, 10, 'PREDICTIVE ANALYTICS IN FINANCE')])
    open_board(page, [p])
    live(page, {'attendance': {'at': 2, 'rows': [ROW('PREDICTIVE ANALYTICS IN FINANCE', 7, 10), ROW('PREDICTIVE ANALYTICS IN FINANCE', 3, 4, 'Practical')]}})
    subs = sorted((s['type'], s['att'], s['cond']) for s in saved(page)['profiles'][0]['subjects'])
    assert subs == [('PRACTICAL', 3, 4), ('THEORY', 7, 10)]


def test_pasted_report_theory_practical_apart(page):
    p = profile(subjects=[subj('PAT', 0, 0, 'PREDICTIVE ANALYTICS IN FINANCE')])
    open_board(page, [p])
    page.evaluate("parseReport('1 PREDICTIVE ANALYTICS IN FINANCE Theory 10 7 3 70.00 2 PREDICTIVE ANALYTICS IN FINANCE Practical 4 3 1 75.00','')")
    subs = sorted((s['type'], s['att'], s['cond']) for s in saved(page)['profiles'][0]['subjects'])
    assert subs == [('PRACTICAL', 3, 4), ('THEORY', 7, 10)]


def test_incomplete_backup_does_not_break_board(page):
    open_board(page, [profile(subjects=[subj('A', 1, 2)])])
    page.click('[data-tab=prof]')
    page.fill('#bk', json.dumps({'v': 2, 'active': 'x', 'profiles': [{'id': 'x', 'name': 'X'}]}))
    page.click('[data-act=load]'); page.click('[data-act=load]')
    page.reload(); page.wait_for_selector('#meta')
    assert not page.errors
    assert 'Counts as of' in page.inner_text('#meta')


def test_broken_stored_board_loads(page):
    open_board(page, board={'v': 2, 'active': 'x', 'profiles': [{'id': 'x', 'subjects': None, 'tt': 'junk', 'asOf': 5}]})
    assert not page.errors


def test_backup_cannot_inject_markup(page):
    bad = '"><img src=x onerror="window.__x=1">'
    open_board(page, [profile(asOf='2026-12-09T23:59' + bad, end='2026-12-31' + bad, target='75' + bad)])
    for tab in ['ov', 'upd', 'tt']:
        page.click(f'[data-tab={tab}]')
    page.wait_for_timeout(200)
    assert page.evaluate('window.__x') is None
    assert not page.errors


def test_sunday_extra_class_shows_in_planner(page):
    p = profile(subjects=[subj('A', 5, 10)], extras=[{'id': 'e', 'date': '2026-12-13', 't': '10:00', 's': 'A', 'n': 1}])
    open_board(page, [p])
    page.click('[data-tab=plan]')
    assert len(page.query_selector_all('.chip')) == 1


def test_extra_class_hours_capped(page):
    p = profile(subjects=[subj('A', 5, 10)], extras=[{'id': 'e', 'date': '2026-12-14', 't': '10:00', 's': 'A', 'n': 100000}])
    open_board(page, [p])
    assert '· 12 classes left' in page.inner_text('#meta')


def test_undo_only_reverses_the_logged_day(page):
    p = profile(subjects=[subj('A', 5, 10)], tt=[{'d': 3, 't': '10:00', 's': 'A'}], asOf='2026-12-08T23:59')
    open_board(page, [p])
    page.click('[data-tab=upd]')
    page.fill('#logd', '2026-12-09'); page.dispatch_event('#logd', 'change')
    page.click('[data-act=st][data-v=p]')
    page.click('[data-act=apply]')
    assert saved(page)['profiles'][0]['subjects'][0]['att'] == 6
    page.click('[data-tab=tt]')
    page.fill('#hf', '2026-12-20'); page.click('[data-act=hadd]')
    page.click('[data-tab=upd]')
    page.click('[data-act=undo]')
    q = saved(page)['profiles'][0]
    assert (q['subjects'][0]['att'], q['subjects'][0]['cond']) == (5, 10)
    assert q['asOf'] == '2026-12-08T23:59'
    assert len(q['holidays']) == 1     # the holiday added after logging survives


def test_cannot_log_a_future_day(page):
    p = profile(subjects=[subj('A', 5, 10)], tt=[{'d': 5, 't': '10:00', 's': 'A'}])
    open_board(page, [p])
    page.click('[data-tab=upd]')
    page.evaluate("()=>{const e=document.querySelector('#logd');e.removeAttribute('max');e.value='2026-12-11';e.dispatchEvent(new Event('change',{bubbles:true}))}")
    page.click('[data-act=st][data-v=p]')
    page.click('[data-act=apply]')
    assert saved(page)['profiles'][0]['subjects'][0]['att'] == 5


def test_switching_profile_drops_pending_import(page):
    a = profile(id='a', name='A', subjects=[subj('X', 1, 2)], tt=[{'d': 1, 't': '10:00', 's': 'X'}])
    b = profile(id='b', name='B', subjects=[subj('Y', 1, 2)], tt=[{'d': 2, 't': '10:00', 's': 'Y'}])
    open_board(page, [a, b])
    page.click('[data-tab=tt]')
    page.set_input_files('#ttfile', files=[{'name': 't.csv', 'mimeType': 'text/csv', 'buffer': b'Day,10:00-11:00\nMonday,Law\n'}])
    page.wait_for_selector('[data-act=ttapply]')
    page.select_option('#prof', 'b')
    assert page.query_selector('[data-act=ttapply]') is None
    assert saved(page)['profiles'][1]['tt'] == [{'d': 2, 't': '10:00', 's': 'Y'}]


def test_linking_profile_with_counts_asks_first(page):
    a = profile(id='a', name='Me', cue=True, subjects=[subj('X', 1, 2)])
    b = profile(id='b', name='Friend', subjects=[subj('Y', 8, 9)])
    open_board(page, [a, b])
    page.click('[data-tab=prof]')
    page.click('[data-act=linkcue][data-id=b]')
    assert saved(page)['profiles'][0]['cue'] is True
    page.click('[data-act=linkcue][data-id=b]')
    assert saved(page)['profiles'][1]['cue'] is True


def test_same_rows_again_do_not_redraw(page):
    friend_board(page)
    page.click('[data-tab=prof]')
    page.fill('#np', 'typing in progress')
    live(page, {'attendance': {'at': 9, 'rows': [ROW('DIGITAL MARKETING', 6, 13), ROW('MANAGEMENT ACCOUNTING', 10, 15)]}})
    assert page.input_value('#np') == 'typing in progress'


def test_stale_last_marked_ignored(page):
    p = profile(cue=True, subjects=[subj('A', 5, 10, 'A')])
    open_board(page, [p])
    t = page.evaluate("new Date('2026-12-09T14:00:00+05:30').getTime()")
    live(page, {'cueSync': t, 'lastMarked': '2026-11-20', 'lastMarkedAt': t - 86400000 * 5,
                'attendance': {'at': t, 'rows': [ROW('A', 6, 11)]}})
    assert saved(page)['profiles'][0]['asOf'] == '2026-12-09T14:00'


def test_last_marked_today_keeps_rest_of_today(page):
    p = profile(cue=True, subjects=[subj('A', 5, 10, 'A')])
    open_board(page, [p])
    t = page.evaluate("new Date('2026-12-09T12:10:00+05:30').getTime()")
    live(page, {'cueSync': t, 'lastMarked': '2026-12-09', 'lastMarkedAt': t, 'attendance': {'at': t, 'rows': [ROW('A', 6, 11)]}})
    assert saved(page)['profiles'][0]['asOf'] == '2026-12-09T12:10'


def test_last_marked_earlier_day_still_used(page):
    p = profile(cue=True, subjects=[subj('A', 5, 10, 'A')])
    open_board(page, [p])
    t = page.evaluate("new Date('2026-12-09T12:10:00+05:30').getTime()")
    live(page, {'cueSync': t, 'lastMarked': '2026-12-07', 'lastMarkedAt': t, 'attendance': {'at': t, 'rows': [ROW('A', 6, 11)]}})
    assert saved(page)['profiles'][0]['asOf'] == '2026-12-07T23:59'


def test_preset_needs_the_semester(page):
    assert page.evaluate("()=>0") == 0
    open_board(page, [profile()])
    assert page.evaluate("presetFor('6BBA B BYC')?.id") == '6bba-b'
    assert page.evaluate("presetFor('4BBA B BYC')") is None
    assert page.evaluate("presetFor('2BBA B1')") is None


def test_preset_subjects_uncounted_on_cue_profile(page):
    p = profile(cue=True, ttMode='auto', subjects=[], tt=[])
    open_board(page, [p])
    live(page, {'attendance': {'at': 2, 'rows': [ROW('MANAGEMENT ACCOUNTING', 10, 15)]}, 'cueClass': '6BBA B BYC'})
    subs = {s['rname']: s['counted'] for s in saved(page)['profiles'][0]['subjects']}
    assert subs['MANAGEMENT ACCOUNTING'] is True
    assert subs['FINANCIAL MODELLING'] is False


def test_empty_subject_shows_dash_not_already(page):
    open_board(page, [profile(subjects=[subj('A', 0, 0), subj('B', 5, 10)])])
    assert stats(page, ['A'])['reach'] == 'na'


def test_bunk_calculator_starts_today(page):
    p = profile(asOf='2026-12-05T23:59', subjects=[subj('A', 9, 10)], tt=[{'d': d, 't': '10:00', 's': 'A'} for d in range(1, 7)])
    open_board(page, [p])
    page.click('[data-tab=bunk]')
    first = page.eval_on_selector('#cday option', 'o=>o.value')
    assert first == '2026-12-09'


def test_other_tab_save_is_picked_up(page):
    open_board(page, [profile(subjects=[subj('A', 1, 2)])])
    newer = saved(page); newer['savedAt'] = 9e15; newer['profiles'][0]['name'] = 'Renamed elsewhere'
    page.evaluate("b=>dispatchEvent(new StorageEvent('storage',{key:'cue-board',newValue:JSON.stringify(b)}))", newer)
    page.click('[data-tab=prof]')
    assert page.input_value('[data-pn]') == 'Renamed elsewhere'


def test_sunday_timetable_classes_visible(page):
    open_board(page, [profile(subjects=[subj('A', 1, 2)], tt=[{'d': 0, 't': '10:00', 's': 'A'}])])
    page.click('[data-tab=tt]')
    assert 'Sunday' in page.inner_text('#main')


# --- decisions taken in this pass ---

def test_auto_timetable_keeps_hand_holidays(page):
    p = profile(cue=True, ttMode='auto', holidays=[{'from': '2026-12-20', 'to': '2026-12-20', 'label': 'Mine'}], end='2027-02-01')
    open_board(page, [p])
    live(page, {'attendance': {'at': 2, 'rows': [ROW('MANAGEMENT ACCOUNTING', 10, 15)]}, 'cueClass': '6BBA B BYC'})
    q = saved(page)['profiles'][0]
    assert q['tt'] and q['holidays'] == [{'from': '2026-12-20', 'to': '2026-12-20', 'label': 'Mine'}] and q['end'] == '2027-02-01'


def test_auto_timetable_fills_empty_calendar(page):
    p = profile(cue=True, ttMode='auto')
    open_board(page, [p])
    live(page, {'attendance': {'at': 2, 'rows': [ROW('MANAGEMENT ACCOUNTING', 10, 15)]}, 'cueClass': '6BBA B BYC'})
    q = saved(page)['profiles'][0]
    assert q['end'] == '2027-03-05' and len(q['holidays']) == 5 and q['workdays'][0]['date'] == '2026-12-19'


def test_old_profile_with_own_timetable_stays_manual(page):
    p = profile(cue=True, subjects=[subj('MA', 1, 2, 'MANAGEMENT ACCOUNTING')], tt=[{'d': 1, 't': '08:00', 's': 'MA'}])
    del p['ttMode']
    open_board(page, [p])
    live(page, {'attendance': {'at': 2, 'rows': [ROW('MANAGEMENT ACCOUNTING', 10, 15)]}, 'cueClass': '6BBA B BYC'})
    assert saved(page)['profiles'][0]['tt'] == [{'d': 1, 't': '08:00', 's': 'MA'}]


def test_other_cue_account_gets_own_profile(page):
    me = profile(id='me', name='Me', cue=True, cueReg='111', subjects=[subj('FM', 5, 10, 'FINANCIAL MODELLING')])
    open_board(page, [me])
    live(page, {'attendance': {'at': 2, 'reg': '222', 'name': 'FRIEND NAME', 'rows': [ROW('DIGITAL MARKETING', 6, 13)]}})
    b = saved(page)
    mine = next(q for q in b['profiles'] if q['id'] == 'me')
    assert [(s['rname'], s['att'], s['cond'], s['counted']) for s in mine['subjects']] == [('FINANCIAL MODELLING', 5, 10, True)]
    friend = next(q for q in b['profiles'] if q.get('cueReg') == '222')
    assert friend['name'] == 'Friend Name' and friend['cue'] and not mine['cue']
    # signing back in goes back to my profile
    live(page, {'attendance': {'at': 3, 'reg': '111', 'name': 'ME', 'rows': [ROW('FINANCIAL MODELLING', 6, 11)]}})
    b = saved(page)
    mine = next(q for q in b['profiles'] if q['id'] == 'me')
    assert mine['cue'] and mine['subjects'][0]['att'] == 6 and len(b['profiles']) == 2


def test_old_linked_profile_claimed_by_matching_account_only(page):
    me = profile(id='me', name='Me', cue=True, subjects=[subj('FM', 5, 10, 'FINANCIAL MODELLING')])
    open_board(page, [me])
    live(page, {'attendance': {'at': 2, 'reg': '222', 'rows': [ROW('DIGITAL MARKETING', 6, 13)]}})
    assert len(saved(page)['profiles']) == 2
    live(page, {'attendance': {'at': 3, 'reg': '111', 'rows': [ROW('FINANCIAL MODELLING', 6, 11)]}})
    b = saved(page)
    assert len(b['profiles']) == 2 and next(q for q in b['profiles'] if q['id'] == 'me')['cueReg'] == '111'


def test_no_request_leaves_the_device(page):
    hosts = []
    page.on('request', lambda r: hosts.append(r.url.split('/')[2]))
    open_board(page, [profile()])
    assert set(hosts) <= {DOCS.split('/')[2]}
    assert page.evaluate("document.fonts.check('800 20px Archivo')")


def test_reach_date_counts_planned_bunks(page):
    p = profile(subjects=[subj('A', 14, 20)], tt=[{'d': d, 't': '10:00', 's': 'A'} for d in (1, 3, 5)])
    open_board(page, [p])
    plain = stats(page, ['A'])['reach']
    first = '2026-12-11|10:00|A'
    assert stats(page, ['A'], [first])['reach'] > plain


def test_spare_capped_by_classes_left(page):
    open_board(page, [profile(subjects=[subj('A', 20, 22)])])     # no slots left
    s = stats(page, ['A'])
    assert s['budget'] == 0 and s['safeNow'] == 0


def test_impossible_last_marked_ignored(page):
    p = profile(cue=True, subjects=[subj('A', 5, 10, 'A')])
    open_board(page, [p])
    t = page.evaluate("new Date('2026-12-09T14:00:00+05:30').getTime()")
    live(page, {'cueSync': t, 'lastMarked': '2026-02-30', 'attendance': {'at': t, 'rows': [ROW('A', 6, 11)]}})
    assert saved(page)['profiles'][0]['asOf'] == '2026-12-09T14:00'
    assert 'NaN' not in page.inner_text('#sync')


def test_negative_live_counts_clamped(page):
    open_board(page, [profile(cue=True, subjects=[subj('A', 5, 10, 'A')])])
    live(page, {'attendance': {'at': 2, 'rows': [ROW('A', -3, 10)]}})
    assert saved(page)['profiles'][0]['subjects'][0]['att'] == 0


def test_loading_backup_asks_first(page):
    open_board(page, [profile(name='Keep me')])
    page.click('[data-tab=prof]')
    page.fill('#bk', json.dumps({'v': 2, 'active': 'x', 'profiles': [{'id': 'x', 'name': 'New'}]}))
    page.click('[data-act=load]')
    assert saved(page)['profiles'][0]['name'] == 'Keep me'
    page.click('[data-act=load]')               # second tap loads what was pasted
    assert saved(page)['profiles'][0]['name'] == 'New'


def test_day_name_prefix_words_not_days(page):
    open_board(page, [profile()])
    r = page.evaluate("TTImport.parseGrid([['Day','10:00','11:00'],['Monday','Monitoring','Sunil'],['Tue','Law','Ethics']])")
    assert r.get('items') and len(r['items']) == 4


def test_excel_datetime_header(page):
    open_board(page, [profile()])
    r = page.evaluate("TTImport.parseGrid([['Day',46000+14/24],['Monday','Law']])")
    assert [i['t'] for i in r['items']] == ['14:00']


def test_undo_after_cue_refresh_keeps_cue_numbers(page):
    p = profile(cue=True, subjects=[subj('A', 9, 10, 'A')], tt=[{'d': 3, 't': '10:00', 's': 'A'}], asOf='2026-12-08T23:59')
    open_board(page, [p])
    page.click('[data-tab=upd]')
    page.fill('#logd', '2026-12-09'); page.dispatch_event('#logd', 'change')
    page.click('[data-act=st][data-v=p]'); page.click('[data-act=apply]')
    live(page, {'attendance': {'at': 5, 'rows': [ROW('A', 11, 12)]}})
    page.click('[data-act=undo]')
    s = saved(page)['profiles'][0]['subjects'][0]
    assert (s['att'], s['cond']) == (11, 12)


def test_extracurricular_not_flagged_without_slots(page):
    open_board(page, [profile(subjects=[subj('E', 3, 3, type='EXTRA CURRICULAR'), subj('A', 5, 10)], tt=[{'d': 1, 't': '10:00', 's': 'A'}])])
    assert 'no classes in the timetable' not in page.inner_text('#main')


def test_own_profile_shows_its_sign_in_when_friend_is_linked(page):
    me = profile(id='me', name='Me', cue=True, cueReg='111', subjects=[subj('FM', 5, 10, 'FINANCIAL MODELLING')])
    open_board(page, [me])
    live(page, {'attendance': {'at': 2, 'reg': '222', 'name': 'FRIEND', 'rows': [ROW('DIGITAL MARKETING', 6, 13)]}})
    assert 'new profile' in page.inner_text('#toast')
    page.select_option('#prof', 'me')
    assert 'register no. 111' in page.inner_text('#sync')
    page.click('[data-tab=prof]')
    assert page.query_selector('[data-act=linkcue][data-id=me]') is not None   # relinking asks first
    assert 'Own sign-in (111)' in page.inner_text('#main')


# --- fix review ---

def test_seed_board_follows_another_class_calendar(page):
    page.clock.install(time='2026-12-09T15:00:00+05:30'); page.goto(DOCS); page.wait_for_selector('#meta')
    live(page, {'attendance': {'at': 2, 'rows': [ROW('BEHAVIOURAL FINANCE', 10, 15)]}, 'cueClass': 'VI BCOM AFA'})
    q = saved(page)['profiles'][0]
    assert q['end'] == '2027-03-05' and any('Mid-sem' in h['label'] for h in q['holidays'])


def test_new_account_profile_gets_its_own_class_calendar(page):
    me = profile(id='me', name='Me', cue=True, cueReg='111', end='2027-01-25', holidays=[{'from': '2026-12-20', 'to': '2026-12-20', 'label': 'Mine'}])
    open_board(page, [me])
    live(page, {'attendance': {'at': 2, 'reg': '222', 'rows': [ROW('BEHAVIOURAL FINANCE', 10, 15)]}, 'cueClass': 'VI BCOM AFA', 'cueClassReg': '222'})
    f = next(q for q in saved(page)['profiles'] if q.get('cueReg') == '222')
    assert f['end'] == '2027-03-05'


def test_classmate_first_after_update_does_not_take_my_profile(page):
    me = profile(id='me', name='Me', cue=True, liveAt=5, subjects=[subj('LGE', 9, 12, 'LAW, GOVERNANCE AND ETHICS'), subj('MA', 10, 15, 'MANAGEMENT ACCOUNTING')])
    open_board(page, [me])
    # same section, same classes held, different attendance
    live(page, {'attendance': {'at': 9, 'reg': '222', 'rows': [ROW('LAW, GOVERNANCE AND ETHICS', 5, 12), ROW('MANAGEMENT ACCOUNTING', 12, 15)]}})
    b = saved(page)
    mine = next(q for q in b['profiles'] if q['id'] == 'me')
    assert 'cueReg' not in mine and mine['subjects'][0]['att'] == 9
    # my own sign-in continues my numbers and claims my profile
    live(page, {'attendance': {'at': 10, 'reg': '111', 'rows': [ROW('LAW, GOVERNANCE AND ETHICS', 10, 13), ROW('MANAGEMENT ACCOUNTING', 10, 15)]}})
    mine = next(q for q in saved(page)['profiles'] if q['id'] == 'me')
    assert mine['cueReg'] == '111' and mine['subjects'][0]['att'] == 10


def test_deleted_account_profile_stays_deleted(page):
    me = profile(id='me', name='Me', cue=True, cueReg='111')
    open_board(page, [me])
    live(page, {'attendance': {'at': 2, 'reg': '222', 'name': 'FRIEND', 'rows': [ROW('DIGITAL MARKETING', 6, 13)]}})
    fid = next(q['id'] for q in saved(page)['profiles'] if q.get('cueReg') == '222')
    page.click('[data-tab=prof]')
    page.click(f'[data-act=pdel][data-id={fid}]'); page.click(f'[data-act=pdel][data-id={fid}]')
    live(page, {'status': {'state': 'ok', 'at': 3}})
    page.reload(); page.wait_for_selector('#meta')
    live(page, {'attendance': {'at': 2, 'reg': '222', 'name': 'FRIEND', 'rows': [ROW('DIGITAL MARKETING', 6, 13)]}})
    assert len(saved(page)['profiles']) == 1
    live(page, {'attendance': {'at': 4, 'reg': '222', 'name': 'FRIEND', 'rows': [ROW('DIGITAL MARKETING', 7, 14)]}})
    assert len(saved(page)['profiles']) == 2      # a new sign-in later makes it again


def test_cannot_relink_profile_of_another_register(page):
    me = profile(id='me', name='Me', cueReg='111')
    fr = profile(id='fr', name='Friend', cue=True, cueReg='222')
    open_board(page, [me, fr])
    live(page, {'attendance': {'at': 2, 'reg': '222', 'rows': [ROW('DIGITAL MARKETING', 6, 13)]}})
    page.evaluate("document.body.insertAdjacentHTML('beforeend','<button id=lk data-act=linkcue data-id=me></button>')")
    page.click('#lk')
    regs = {q['id']: q.get('cueReg') for q in saved(page)['profiles']}
    assert regs == {'me': '111', 'fr': '222'}       # one tap only asks
    page.click('[data-tab=prof]'); page.click('[data-act=linkcue][data-id=me]'); page.click('[data-act=linkcue][data-id=me]')
    regs = {q['id']: q.get('cueReg') for q in saved(page)['profiles']}
    assert regs['me'] == '222' and regs['fr'] is None


def test_duplicate_register_numbers_removed(page):
    open_board(page, [profile(id='a', cueReg='1'), profile(id='b', name='B', cueReg='1')])
    page.evaluate("render()")
    page.click('[data-tab=prof]'); page.fill('[data-pn=a]', 'A2'); page.dispatch_event('[data-pn=a]', 'change')
    regs = [q.get('cueReg') for q in saved(page)['profiles']]
    assert regs.count('1') == 1


def test_other_accounts_class_not_applied(page):
    me = profile(id='me', name='Me', cue=True, cueReg='111', ttMode='auto')
    open_board(page, [me])
    live(page, {'cueClass': '6BBA B BYC', 'cueClassReg': '111', 'attendance': {'at': 2, 'reg': '222', 'name': 'F', 'rows': [ROW('BEHAVIOURAL FINANCE', 10, 15)]}})
    f = next(q for q in saved(page)['profiles'] if q.get('cueReg') == '222')
    assert f['tt'] == [] and not f.get('preset')


def test_first_load_after_update_keeps_hand_as_of(page):
    t = 1796808600000
    p = profile(cue=True, liveAt=t, asOf='2026-12-10T23:59', subjects=[subj('A', 5, 10, 'A')])
    open_board(page, [p])
    live(page, {'lastMarked': '2026-12-08', 'lastMarkedAt': t, 'cueSync': t, 'attendance': {'at': t, 'rows': [ROW('A', 5, 10)]}})
    assert saved(page)['profiles'][0]['asOf'] == '2026-12-10T23:59'


def test_new_account_without_class_keeps_a_calendar(page):
    me = profile(id='me', name='Me', cue=True, cueReg='111', holidays=[{'from': '2026-12-23', 'to': '2027-01-03', 'label': 'Xmas'}])
    open_board(page, [me])
    live(page, {'attendance': {'at': 2, 'reg': '222', 'rows': [ROW('X', 1, 2)]}})
    f = next(q for q in saved(page)['profiles'] if q.get('cueReg') == '222')
    assert f['holidays'][0]['label'] == 'Xmas'


def test_own_fetch_with_late_leave_still_claims_profile(page):
    me = profile(id='me', name='Me', cue=True, liveAt=5, subjects=[subj('A', 9, 12, 'A'), subj('B', 10, 15, 'B'), subj('C', 4, 5, 'C'), subj('D', 7, 9, 'D')])
    open_board(page, [me])
    # medical leave approved later in A: attended up by 2 with no new class
    live(page, {'attendance': {'at': 9, 'reg': '111', 'rows': [ROW('A', 11, 12), ROW('B', 11, 16), ROW('C', 4, 5), ROW('D', 7, 9)]}})
    b = saved(page)
    assert len(b['profiles']) == 1 and b['profiles'][0]['cueReg'] == '111'


def test_backup_text_survives_a_redraw_between_taps(page):
    open_board(page, [profile(name='Keep me')])
    page.click('[data-tab=prof]')
    page.fill('#bk', json.dumps({'v': 2, 'active': 'x', 'profiles': [{'id': 'x', 'name': 'New'}]}))
    page.click('[data-act=load]')
    page.evaluate("render()")
    page.click('[data-act=load]')
    assert saved(page)['profiles'][0]['name'] == 'New'


def test_duplicate_register_kept_on_linked_profile(page):
    open_board(page, [profile(id='a', cueReg='1'), profile(id='b', name='B', cue=True, cueReg='1')])
    page.click('[data-tab=prof]'); page.fill('[data-pn=a]', 'A2'); page.dispatch_event('[data-pn=a]', 'change')
    regs = {q['id']: q.get('cueReg') for q in saved(page)['profiles']}
    assert regs == {'a': None, 'b': '1'}
