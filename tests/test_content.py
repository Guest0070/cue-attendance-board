"""content.js, run in node with a stand-in chrome.storage."""
import json, subprocess, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent


def feed(ep, body, session=None, pre=None):
    out = subprocess.run(['node', str(ROOT / 'tests' / 'content_harness.js'), str(ROOT / 'content.js'), ep, json.dumps(body), session or ''],
                         capture_output=True, text=True, timeout=20)
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)


def test_last_marked_stamped_and_dates_normalised():
    s = feed('getPerDayAttendanceCount', [{'date': '2026-12-07T00:00:00', 'presentCount': 2}, {'date': [2026, 12, 8], 'absentCount': 1}, {'date': '2026-12-09', 'presentCount': 0}])
    assert s['lastMarked'] == '2026-12-08' and s['lastMarkedAt'] > 0


def test_no_marked_days_clears_last_marked():
    s = feed('getPerDayAttendanceCount', [{'date': '2026-12-09', 'presentCount': 0}])
    assert 'lastMarked' not in s


def test_attendance_carries_who_was_signed_in():
    session = json.dumps({'student': json.dumps({'student': {'student': {'registerNo': 1234567, 'studentName': 'A B'}}})})
    s = feed('getCourseWiseAttendance', [{'courseName': 'X', 'totalHoursAttended': 1, 'totalHoursScheduled': 2}, None], session)
    assert s['attendance']['reg'] == '1234567' and s['attendance']['rows'][0]['att'] == 1


def test_null_rows_do_not_stop_saving():
    s = feed('getCourseWiseAttendance', [None, {'courseName': 'Y', 'courseTypeDetails': [None, {'attendanceType': 'Theory', 'subjectClassesAttended': 3, 'subjectClassesHeld': 4}]}])
    assert s['attendance']['rows'] == [{'name': 'Y', 'code': '', 'type': 'Theory', 'att': 3, 'cond': 4}]
