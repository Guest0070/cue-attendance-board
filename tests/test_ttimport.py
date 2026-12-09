from helpers import *


def times(page, v):
    return page.evaluate("v=>{const r=TTImport.parseGrid([['Day',v],['Monday','Law']]);return r.error||r.items.map(i=>i.t)}", v)


def test_range_with_one_ampm(page):
    open_board(page, [profile()])
    assert times(page, '9-10 AM') == ['09:00']
    assert times(page, '1-2 PM') == ['13:00']
    assert times(page, '11-12 PM') == ['11:00']


def test_period_labels_are_not_times(page):
    open_board(page, [profile()])
    assert times(page, 'Period 1 (9:00-10:00)') == ['09:00']
    assert 'no row of times' in times(page, 'Period 1')


def test_seven_am_and_dotted_ampm(page):
    open_board(page, [profile()])
    assert times(page, '7:30') == ['07:30']
    assert times(page, '2 p.m.') == ['14:00']
    assert times(page, '10.30-11.30') == ['10:30']


def test_tsv_with_commas(page):
    open_board(page, [profile()])
    r = page.evaluate("TTImport.parseCSV('Day\\t10:00\\nMonday\\tLaw, Governance and Ethics\\n')")
    assert r[1] == ['Monday', 'Law, Governance and Ethics']


def test_merged_excel_cells(page, tmp_path):
    import openpyxl
    wb = openpyxl.Workbook(); ws = wb.active
    ws.append(['Day', '9:00-10:00', '10:00-11:00']); ws.append(['Monday', 'Lab', None])
    ws.merge_cells('B2:C2'); f = tmp_path / 't.xlsx'; wb.save(f)
    open_board(page, [profile(subjects=[subj('A', 0, 0)])])
    page.click('[data-tab=tt]')
    page.set_input_files('#ttfile', str(f))
    page.wait_for_selector('[data-act=ttapply]')
    assert '2 classes a week' in page.inner_text('#main')


def test_slot_label_with_range(page):
    open_board(page, [profile()])
    assert times(page, 'Slot 9-10') == ['09:00']


def test_period_range_is_a_label(page):
    open_board(page, [profile()])
    assert 'no row of times' in times(page, 'Period 1-2')
