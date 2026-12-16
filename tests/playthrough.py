# Full automated playthrough in Chromium. Needs: pip install playwright && playwright install chromium
# Serve the project first:  python3 -m http.server 8765   (from the project root), then:  python3 tests/playthrough.py
# Passes when it prints "FINISHED screen reached" with 41 gifts / 42 turns / 3 virtual / 11 pages and no errors.
import asyncio, sys, json
from playwright.async_api import async_playwright
START = sys.argv[1] if len(sys.argv)>1 else None
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width':1280,'height':720}, reduced_motion='reduce')
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
        await pg.goto('http://localhost:8765/christmas_2026_gifts.html?dev=1')
        seen=[]; steps=0; stuck=0; last=None
        len_=await pg.evaluate('window.__rw.C.SEQUENCE.length')
        while steps<4000:
            steps+=1
            st = await pg.evaluate("""()=>{const q=s=>document.querySelector(s);const vis=e=>e&&e.offsetParent!==null||e&&getComputedStyle(e).position==='fixed';
              const r=window.__rw; const i=r?r.store.state.idx:-1;
              return {idx:i, sub:r?r.store.state.sub:null,
                chap:q('#chap.on')?1:0, dlg:q('#dlg.on')?1:0, ready:q('#dlg.ready')?1:0, stop:q('#stopbtn.on')?1:0,
                cta:q('.actbar')?1:0, dbtn:q('#dlgBtn .btn')?1:0, cards:[...document.querySelectorAll('#rw .card .btn')].map(b=>b.textContent),
                med:q('#media.on')?1:0, game:q('#game.on')?1:0, fin:(q('.card h2')||{}).textContent||''}}""")
            if st['idx']>=0 and st['idx']!=last: last=st['idx']; stuck=0
            else: stuck+=1
            if stuck>200: print('STUCK',st); break
            if st['idx']>=len_ and st['cards'] and 'See my pages' in st['cards']: print('FINISHED screen reached after',steps,'steps'); break
            try:
                if st['game']: await pg.click('#game .leave >> text=DEV'); 
                elif st['cards']:
                    t=st['cards']; btn=None
                    for pref in ('Keep riding',):
                        if pref in t: btn=pref
                    btn = btn or t[0]
                    await pg.click('#rw .card .btn >> text="%s"'%btn, timeout=3000)
                elif st['med']:
                    await pg.click('#media .btn.gold', timeout=4000)
                elif st['cta']: await pg.click('.actbar .btn')
                elif st['stop']: await pg.click('#stopbtn')
                elif st['chap']: await pg.click('#chap')
                elif st['dbtn']: await pg.click('#dlgBtn .btn')
                elif st['dlg']: await pg.click('#dlg')
            except Exception as e:
                pass
            await pg.wait_for_timeout(120)
        res = await pg.evaluate("""()=>{const r=window.__rw;return {stats:r.store.stats(),unl:Object.keys(r.store.unlocks),idx:r.store.state.idx}}""")
        print(json.dumps(res)); print('errors:',errs[:10])
        await pg.screenshot(path='/home/claude/shots/99_end.png')
        await b.close()
asyncio.run(main())
