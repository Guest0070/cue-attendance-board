"""site-bridge.js with a stand-in chrome.storage: board goes both ways, newest wins."""
import pathlib
from helpers import *

BRIDGE = (pathlib.Path(__file__).resolve().parent.parent / 'site-bridge.js').read_text()
STUB = """window.__store={board:{v:2,savedAt:50,profiles:[{id:'x'}]},attendance:{at:1}};window.__ls=[];
window.chrome={runtime:{sendMessage(){} ,lastError:null},storage:{
 local:{get(k,cb){const o={};for(const x of [].concat(k))if(x in __store)o[x]=__store[x];setTimeout(()=>cb(o))},
        set(o,cb){Object.assign(__store,o);__ls.forEach(f=>f(Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{newValue:v}])),'local'));cb&&cb()}},
 onChanged:{addListener(f){__ls.push(f)}}}};
window.__got=[];addEventListener('message',e=>{if(e.data&&e.data.__cueBoard)__got.push(e.data.board.savedAt)});"""


def run(page):
    page.goto(DOCS.replace('index.html', 'icon.png'))
    page.evaluate(STUB)
    page.evaluate(BRIDGE)
    page.wait_for_timeout(50)


def test_bridge_sends_stored_board(page):
    run(page)
    assert page.evaluate("()=>__got") == [50]


def test_bridge_saves_only_newer_board(page):
    run(page)
    page.evaluate("()=>window.postMessage({__cueCmd:'saveBoard',board:{v:2,savedAt:10,profiles:[]}},location.origin)")
    page.wait_for_timeout(50)
    assert page.evaluate("()=>__store.board.savedAt") == 50
    page.evaluate("()=>window.postMessage({__cueCmd:'saveBoard',board:{v:2,savedAt:90,profiles:[]}},location.origin)")
    page.wait_for_timeout(50)
    assert page.evaluate("()=>__store.board.savedAt") == 90
