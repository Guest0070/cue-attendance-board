"""2.6.0: the website and the extension share one saved board through the bridge."""
from helpers import *


def test_site_takes_newer_board_from_extension(page):
    open_board(page, [profile(name='Old')])
    newer = {'v': 2, 'savedAt': 9999999999999, 'active': 'p9', 'profiles': [profile(id='p9', name='From extension')]}
    page.evaluate("b=>window.postMessage({__cueBoard:1,board:b},location.origin)", newer)
    page.wait_for_timeout(100)
    assert page.evaluate("()=>JSON.parse(localStorage.getItem('cue-board')).profiles[0].name") == 'From extension'
    assert 'From extension' in page.inner_text('#prof')


def test_site_keeps_its_board_over_an_older_one(page):
    open_board(page, [profile(name='Mine')])
    page.evaluate("()=>save()")
    older = {'v': 2, 'savedAt': 5, 'active': 'p9', 'profiles': [profile(id='p9', name='Stale')]}
    page.evaluate("b=>window.postMessage({__cueBoard:1,board:b},location.origin)", older)
    page.wait_for_timeout(100)
    assert 'Stale' not in page.inner_text('#prof')


def test_site_hands_saves_to_the_extension(page):
    open_board(page, [profile(name='Mine')])
    page.evaluate("()=>{document.documentElement.dataset.cueExt='1';window.got=null;addEventListener('message',e=>{if(e.data&&e.data.__cueCmd==='saveBoard')window.got=e.data.board})}")
    page.evaluate("()=>save()")
    page.wait_for_timeout(100)
    assert page.evaluate("()=>window.got&&window.got.profiles[0].name") == 'Mine'
