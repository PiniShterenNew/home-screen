import json,time,sys,os,urllib.request as U
from playwright.sync_api import sync_playwright
import tempfile
HERE=os.path.dirname(os.path.abspath(__file__))+'/';TMP=tempfile.gettempdir().replace('\\','/')
S=HERE+'shots/';os.makedirs(S,exist_ok=True)
box=lambda p,b=None:U.urlopen(U.Request('http://127.0.0.1:5721/'+p,data=json.dumps(b).encode() if b is not None else None)).read().decode()
col=['#B3261E','#17663A','#7A1016','#0E6F6A','#2D3E8C','#5A3A8A','#24506E','#7A5A1E']
names=['YouTube','Spotify','Netflix','Partner TV','מאקו','כאן 11','AirScreen','הגדרות']
def img(n,c): 
    import urllib.parse as q
    return 'data:image/svg+xml,'+q.quote(f'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="{c}"/><text x="160" y="105" font-family="Heebo,Arial" font-size="44" font-weight="700" fill="#fff" text-anchor="middle">{n}</text></svg>')
apps=[dict(id='a.b'+str(i),label=n,banner=True,image=img(n,col[i])) for i,n in enumerate(names)]
native='''const X=(p)=>{const r=new XMLHttpRequest();r.open("GET","/box/"+p,false);r.send();return r.responseText};
window.opened=[];window.Native={apps:()=>JSON.stringify(%s),open:(i)=>opened.push(i),photo:(i)=>{const r=X("photo/"+i);return r.startsWith("data:")?r:null},pair:()=>X("pair"),state:()=>{const s=X("state");return s==="null"?null:s},ready:()=>{let l="";setInterval(async()=>{const s=await(await fetch("/box/state")).text();if(s!==l&&s!=="null"){l=s;screenApi.state(JSON.parse(s))}},150)}};'''%json.dumps(apps)
BASE=os.environ.get('BASE','http://127.0.0.1:5720')
ok=lambda c,m:print(('PASS ' if c else 'FAIL ')+m)
px=os.environ.get('HTTPS_PROXY')
def scan(p,tv,code):
    import subprocess
    tv.screenshot(path=TMP+'/qr.png');subprocess.run('ffmpeg -loglevel error -y -loop 1 -i "'+TMP+'/qr.png" -t 1 -r 10 -vf "crop=1080:1080:0:0,scale=720:720,rotate=0.08,pad=1280:720:280:0" -pix_fmt yuv420p "'+TMP+'/qr.y4m"',shell=True,check=True)
    b=p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+TMP+'/qr.y4m'],proxy={'server':px,'bypass':'127.0.0.1,localhost'} if px else None)
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2);g=c.new_page();g.on('pageerror',lambda e:print('PAGEERR scan',e));g.goto(BASE+'/');g.get_by_text('סריקת הקוד').click()
    try: g.wait_for_selector('.compose',timeout=9000);ok(True,'scanning the qr pairs the phone')
    except Exception: g.screenshot(path=S+'ph-scan.png');ok(False,'scanning the qr pairs the phone')
    b.close()
with sync_playwright() as p:
    b=p.chromium.launch(proxy={'server':px,'bypass':'127.0.0.1,localhost'} if px else None)
    tvc=b.new_context(viewport={'width':1920,'height':1080});tvc.add_init_script(native);tv=tvc.new_page()
    phc=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,locale='he-IL',timezone_id='Asia/Jerusalem');ph=phc.new_page()
    for n,g in(('tv',tv),('ph',ph)):
        g.on('pageerror',lambda e,n=n:print('PAGEERR',n,e));g.on('console',lambda m,n=n:m.type in('error','warning') and print('CONSOLE',n,m.text[:200]))
    import datetime as D
    d0=D.datetime.now(D.timezone(D.timedelta(hours=2)));base=d0.replace(hour=0,minute=0,second=0,microsecond=0,tzinfo=None);H=[base+D.timedelta(hours=i) for i in range(144)]
    import math
    W=dict(current=dict(time=d0.strftime('%Y-%m-%dT%H:%M'),temperature_2m=16.4,weather_code=1,wind_speed_10m=9,is_day=1),hourly=dict(time=[h.strftime('%Y-%m-%dT%H:%M') for h in H],temperature_2m=[14+5*math.sin((h.hour-8)/24*6.28) for h in H],weather_code=[[0,1,3,61][h.hour//6] for h in H],is_day=[int(6<h.hour<17) for h in H]),daily=dict(time=[(base+D.timedelta(days=i)).strftime('%Y-%m-%d') for i in range(6)],weather_code=[1,61,2,0,0,3],temperature_2m_max=[19,16,18,19,20,18],temperature_2m_min=[11,11,10,9,10,11],sunrise=['2026-12-23T06:36']*6,sunset=['2026-12-23T16:41']*6))
    def fwd(r):
        q=r.request;r.fulfill(body=U.urlopen(U.Request('http://127.0.0.1:5721/'+q.url.split('/box/')[1],data=q.post_data_buffer)).read())
    tvc.route('**/box/**',fwd)
    for x in(tvc,phc):x.route('**/api.open-meteo.com/**',lambda r:r.fulfill(json=W,headers={'access-control-allow-origin':'*'}))
    tv.goto(BASE+'/tv/');tv.wait_for_timeout(2500)
    tv.screenshot(path=S+'tv-pair.png');code=tv.locator('#pair strong').inner_text().replace(' ','');ok(len(code)==6 and tv.locator('#pair').is_visible(),'tv shows a code')
    box('status',dict(on=True,app='',back=True,volume=6,max=15,remote='ready',apps=apps))
    ph.goto(BASE+'/');ph.wait_for_selector('.code');ph.wait_for_timeout(500);ph.screenshot(path=S+'ph-pair.png');ok(tv.locator('#qr svg').count()==1,'tv shows a qr code');scan(p,tv,code)
    ph.locator('.code input').fill('111111');ph.wait_for_timeout(2500);ok('לא נכון' in ph.inner_text('.wrong'),'wrong code explained')
    ph.locator('.code input').fill(code);ph.wait_for_selector('.compose',timeout=8000);tv.wait_for_timeout(2500);ok(not tv.locator('#pair').is_visible(),'pairing closes on tv')
    ph.wait_for_timeout(1500);ph.screenshot(path=S+'ph-empty.png')
    ph.fill('.compose textarea','חוזר ב־19:00, יש מרק במקרר');t=time.time();ph.get_by_role('button',name='להציג על המסך').click();[(ph.wait_for_timeout(110),ph.screenshot(path=S+f'fly{i}.png')) for i in range(4)]
    tv.wait_for_selector('.note',timeout=5000);ok('חוזר' in tv.inner_text('.note'),f'note reached tv in {time.time()-t:.2f}s')
    for n in('לאסוף את החבילה מהדואר','<b>בדיקה</b> & "מרכאות"'):ph.fill('.compose textarea',n);ph.get_by_role('button',name='להציג על המסך').click();ph.wait_for_timeout(700)
    ph.locator('.note',has_text='חוזר').click();ph.locator('.actions.open').get_by_text('הצמדה למעלה').click();ph.wait_for_timeout(600);ok('חוזר' in ph.locator('.note').first.inner_text(),'pinned note first')
    ph.locator('.note',has_text='בדיקה').click();ph.screenshot(path=S+'ph-note-open.png');ph.locator('.actions.open').get_by_text('מחיקה').click();ph.wait_for_timeout(1500);ok(ph.locator('.note',has_text='בדיקה').count()==0,'delete');ph.locator('.toast button').click();ph.wait_for_timeout(1200);ok(ph.locator('.note',has_text='בדיקה').count()==1,'undo restores')
    ph.locator('.note',has_text='בדיקה').click();ph.wait_for_timeout(400);ph.locator('.actions.open').get_by_text('מחיקה').click();ph.wait_for_timeout(5600);ph.screenshot(path=S+'ph-home.png')
    # remote
    presses=lambda:json.loads(box('presses'))
    art=apps[1]['image'];play=dict(app='a.b0',on=True,title='עומר אדם, פלאזה אתנה',by='עומר אדם',art=art,at=61000,length=215000,can=['seek','next','previous'])
    ph.locator('.tabs button',has_text='שלט').click();apps[0]['id']='com.google.android.youtube.tv';play['app']=apps[0]['id'];st=dict(on=True,app=apps[0]['id'],back=True,volume=6,max=15,remote='ready',apps=apps,playing=play);box('status',st);ph.wait_for_timeout(1500)
    ok('attend' in presses(),'remote tab wakes the key line');ph.screenshot(path=S+'ph-remote.png')
    ph.click('.play');ph.click('.dpad .u');ph.click('.ok');ph.wait_for_timeout(700);pr=presses();ok(pr==['playPause','k 19','k 23'] or pr==['playPause','key k 19','key k 23'],f'keys reach the box {pr}')
    d=ph.locator('.dpad .r').bounding_box();ph.mouse.move(d['x']+d['width']-20,d['y']+d['height']/2);ph.mouse.down();ph.wait_for_timeout(1000);ph.mouse.up();ph.wait_for_timeout(500);n=len(presses());ph.wait_for_timeout(500);ok(3<=n<=7 and not presses(),f'held arrow repeats {n} times and stops')
    o=ph.locator('.ok').bounding_box();ph.mouse.move(o['x']+30,o['y']+30);ph.mouse.down();ph.wait_for_timeout(700);ph.mouse.up();ph.wait_for_timeout(500);pr=presses();ok(pr==['key h 23'],f'long OK {pr}')
    v=ph.locator('.volume').bounding_box();x,y=v['x']+40,v['y']+60;ph.mouse.move(x,y);ph.mouse.down();ph.mouse.move(x,y+3);ph.mouse.up();ph.wait_for_timeout(500);pr=presses();ok(pr==['volume 7'],f'a touch near the top is one step up {pr}')
    ph.mouse.move(x,y+100);ph.mouse.down();ph.mouse.move(x,y+20,steps=10);box('status',dict(volume=7));ph.wait_for_timeout(400);shown=ph.locator('.volume').get_attribute('aria-valuenow');ph.mouse.up();pr=presses();steps=[int(q.split()[1]) for q in pr];ok(steps==sorted(steps) and steps[0]==8 and str(steps[-1])==shown,f'drag goes step by step, late reports ignored {steps} shown {shown}')
    box('status',dict(volume=steps[-1]));ph.wait_for_timeout(700)
    ph.get_by_role('button',name='חיפוש').click();ph.wait_for_timeout(400);ph.fill('.typing input','עומר אדם');ph.screenshot(path=S+'ph-typing.png');ph.locator('.typing .pill').click();ph.wait_for_timeout(600);pr=presses();ok(pr and pr[0].startswith('link com.google.android.youtube.tv https://www.youtube.com/results?search_query=%D7%A2'),f'search link')
    box('status',dict(remote='ask'));ph.wait_for_timeout(700);ph.screenshot(path=S+'ph-ask.png');box('status',dict(remote='ready',note=True))
    ph.locator('.tabs button').first.click();ph.wait_for_timeout(700);ph.screenshot(path=S+'ph-note-up.png');ph.get_by_role('button',name='סגירה').click();ph.wait_for_timeout(500);ok('dismiss' in presses(),'note is closed from the phone');box('status',dict(note=False));ph.wait_for_timeout(500);ph.screenshot(path=S+'ph-home-playing.png')
    # screen
    ph.locator('.tabs button',has_text='מסך').last.click();ph.wait_for_timeout(1500)
    ph.get_by_label('ספירה לאחור על המסך').click();ph.wait_for_selector('dialog');ph.fill('.field input','יום ההולדת');ph.click('[aria-label="החודש הבא"]');ph.locator('.days button',has_text='15').click();ph.wait_for_timeout(400);ph.screenshot(path=S+'ph-countdown.png');ph.get_by_text('שמירה').click();ph.wait_for_timeout(600)
    ok('23 ימים' in ph.inner_text('.widgets'),'countdown days');ph.wait_for_timeout(800);ph.screenshot(path=S+'ph-widgets.png')
    ph.get_by_role('tab',name='אפליקציות').click();ph.wait_for_timeout(1000)
    order=lambda:ph.evaluate("[...document.querySelectorAll('.drag-row')].map(e=>[e.querySelector('.name').innerText,e.getBoundingClientRect().top]).sort((a,b)=>a[1]-b[1]).map(x=>x[0])")
    o0=order();cdp=phc.new_cdp_session(ph)
    def touch(kind,x,y):cdp.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[] if kind=='touchEnd' else [dict(x=x,y=y)]))
    r=ph.locator('.drag-row',has=ph.get_by_text(o0[2],exact=True));h=r.locator('.handle').bounding_box();x,y=h['x']+20,h['y']+20
    touch('touchStart',x,y);[(touch('touchMove',x,y-d),ph.wait_for_timeout(20)) for d in range(0,120,12)];ph.wait_for_timeout(200);ph.screenshot(path=S+'ph-drag.png');touch('touchEnd',x,y);ph.wait_for_timeout(800)
    o1=order();ok(o1[0]==o0[2],f'touch drag by handle {o0[:3]} -> {o1[:3]}')
    r=ph.locator('.drag-row',has=ph.get_by_text(o1[0],exact=True)).bounding_box();x,y=r['x']+200,r['y']+20
    touch('touchStart',x,y);ph.wait_for_timeout(400);[(touch('touchMove',x,y+d),ph.wait_for_timeout(20)) for d in range(0,65,8)];touch('touchEnd',x,y);ph.wait_for_timeout(800);o2=order();ok(o2[1]==o1[0],'hold and drag by row');ok(ph.evaluate('scrollY')==0,'page did not scroll during drag')
    tv.wait_for_timeout(1500);ok(tv.evaluate("[...document.querySelectorAll('#apps button')].map(b=>b.getAttribute('aria-label'))[0]")==o2[0],'tv shows the new order')
    ph.get_by_label('הסתרת הגדרות').click();ph.wait_for_timeout(1500);ok(tv.evaluate("document.querySelectorAll('#apps button').length")==8,'hidden app leaves tv')
    # tv with everything
    tv.wait_for_timeout(1500);tv.screenshot(path=S+'tv-home.png')
    tv.keyboard.press('ArrowLeft');tv.keyboard.press('Enter');ok(len(tv.evaluate('opened'))==1,'remote arrows and enter open an app')
    # photo
    ph.get_by_role('tab',name='רקע').click();ph.set_input_files('.photos input',HERE+'pic.jpg');ph.wait_for_selector('.fit',timeout=9000);ph.wait_for_timeout(1500);ph.screenshot(path=S+'ph-fit.png')
    f=ph.locator('.fit').bounding_box();ph.locator('.zoom input').fill('0.5');ph.mouse.move(f['x']+150,f['y']+90);ph.mouse.down();ph.mouse.move(f['x']+230,f['y']+120,steps=5);ph.mouse.up();ph.wait_for_timeout(200);ph.screenshot(path=S+'ph-fit2.png')
    ph.get_by_text('שמירה').click();ph.wait_for_timeout(1500);ph.screenshot(path=S+'ph-background.png');tv.wait_for_timeout(2500);ok(tv.evaluate("document.body.classList.contains('photos')"),'photo reaches tv');tv.screenshot(path=S+'tv-photo-zoom.png')
    fr=list(json.loads(box('state'))['settings']['frames'].values())[0];ok(fr['zoom']>1.2 and fr['x']<.75,f'frame saved {fr}')
    ph.locator('.photos .photo').click();ph.wait_for_timeout(800);ph.get_by_text('תמונה שלמה').click();ph.get_by_text('שמירה').click();tv.wait_for_timeout(4500);tv.screenshot(path=S+'tv-photo-whole.png');ph.locator('.photos .photo').click();ph.wait_for_timeout(800);ph.get_by_text('מילוי המסך').click();ph.get_by_text('שמירה').click();ph.wait_for_timeout(800)
    # list widgets
    ph.get_by_role('tab',name='ווידג׳טים').click();ph.get_by_label('ספירה לאחור על המסך').click();ph.get_by_label('זמני שבת על המסך').click();ph.get_by_label('חדשות על המסך').click();ph.wait_for_timeout(1200);tv.wait_for_timeout(4000);tv.screenshot(path=S+'tv-photo-news.png')
    ph.get_by_label('חדשות על המסך').click();ph.get_by_label('שערים על המסך').click();tv.wait_for_timeout(4000);tv.screenshot(path=S+'tv-markets.png')
    ph.click('[aria-label="הגדרות"]');ph.wait_for_timeout(500);ph.screenshot(path=S+'ph-settings.png');ph.get_by_text('סגירה').click()
    # offline note
    ph.locator('.tabs button').first.click();phc.set_offline(True);ph.wait_for_timeout(2500);ph.fill('.compose textarea','נכתב בלי רשת');ph.get_by_role('button',name='להציג על המסך').click();ph.wait_for_timeout(1500);ph.screenshot(path=S+'ph-offline.png')
    n=len(json.loads(box('state'))['notes']);phc.set_offline(False);ph.wait_for_timeout(9000);ok(len(json.loads(box('state'))['notes'])==n+1,'offline note is delivered later')
    # rest
    tv.evaluate("(()=>{const d=Date.now;Date.now=()=>d()+36e5})()");tv.wait_for_timeout(1500);tv.screenshot(path=S+'tv-rest.png');ok(tv.evaluate("document.body.classList.contains('rest')"),'rest mode')
    # off
    box('status',dict(on=False));ph.wait_for_timeout(1500);ph.screenshot(path=S+'ph-tv-off.png')
    print('box events',box('events'))
