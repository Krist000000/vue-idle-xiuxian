"""9:16 edit. Use the capture's clock, hit ledger and unwarped v10 atlases."""
from pathlib import Path
from functools import lru_cache
import json, runpy, subprocess, math, random, sys, wave, hashlib
import imageio_ffmpeg, av, numpy as np
from PIL import Image,ImageDraw,ImageOps,ImageFont
src=Path('.tools/journey');old=Path('.tools/breakthrough');out=Path('trailer/山门之外');out.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(old/'lib'))
import qrcode
ff=imageio_ffmpeg.get_ffmpeg_exe();movie=out/'修仙问道-山门之外-竖屏60fps.mp4'
# Screen text explains the systems and combat. There is intentionally no narration.
lines=[(1,'从青萝林出发，沿地图探索八方秘境。'),(6,'地图定方向，队伍由你来选。'),
       (11,'五位同门，各有所长。三人组队，彼此照应。'),
       (19,'自动战斗：盾卫护队，剑修近身破敌。'),
       (26,'探索收获：灵石、修为、装备与宝珠。'),
       (30,'点选回锋的珠孔，装入辅助珠。'),
       (34,'霜痕归锋四件套：回锋留痕，穿霜追击。'),
       (43,'灼炎、回响、飞剑与应击，在同一轮交错触发。'),
       (55,'灵力由普攻恢复，职业各有不同。怒气独立积累。'),
       (60,'回锋五式连续出招，连珠追击与套装弱点接续。'),
       (72,'满怒后释放绝技；策略可切换智能、全力、首领或手动。'),
       (77,'进入试玩，亲自搭配队伍与宝珠。')]
W,H=720,1280
gold='#ffe4a4';jade='#adfaea';white='#fff8e7';blue='#a8e7ff';red='#ffb577'
ink=Image.new('RGB',(W,H),'#05141c')
def load(p):return Image.open(p).convert('RGB')
def read(k):return json.loads((src/(k+'.json')).read_text(encoding='utf8'))
stats={r['key']:r for r in read('rounds')}; states={k:read(k) for k in stats}
# The repeated sword echoes have their own display tick. Skip dodge, heal & shield labels.
hits={}
for key in ['fusion0','final0','final1']:
    es=stats[key]['events'];a=states[key];end={'fusion0':970,'final0':553,'final1':285}[key]
    ev=[e for e in es[:{'fusion0':48,'final0':27,'final1':2}[key]] if e[1]]
    ticks=[i for i,s in enumerate(a[:end]) if (s[2] or '').startswith(('−','持续−','暴击−')) and (not i or s[2]!=a[i-1][2])]
    assert len(ticks)==len(ev),(key,len(ticks),len(ev))
    hits[key]=list(zip(ticks,ev))
cuts=[(0,'open',0),(5,'map',0),(10.5,'disciples',0),(18,'first0',0),(22,'first1',0),
      (26,'harvest',0),(29.5,'socket',0),(34,'gear',0),(38,'journey',0),
      (42,'fusion0',3),(58.5,'boss',0),(60,'final0',0),(71.5,'final1',0),(76.5,'end',0)]
duration=82
@lru_cache(None)
def font(sz,kind):return ImageFont.truetype(['C:/Windows/Fonts/simkai.ttf','C:/Windows/Fonts/msyhbd.ttc','C:/Windows/Fonts/bahnschrift.ttf','public/wendao.ttf'][kind],sz)
@lru_cache(480)
def textpic(txt,sz,col,kind):
    f=font(sz,kind);l,t,r,b=f.getbbox(txt)
    if r-l>658:return textpic(txt,sz-1,col,kind)
    x=Image.new('RGBA',(r-l+20,b-t+21));d=ImageDraw.Draw(x)
    d.text((10-l,13-t),txt,font=f,fill='#091723b0',stroke_width=4,stroke_fill='#0816218e')
    d.text((10-l,9-t),txt,font=f,fill=col,stroke_width=1,stroke_fill='#14242b')
    return x
def label(im,y,txt,sz=36,col=white,kind=0,x=360):
    t=textpic(txt,sz,col,kind);im.paste(t,(round(x-t.width/2),round(y-t.height/2)),t)
def rule(im,y,w=174):
    d=ImageDraw.Draw(im);d.line((360-w,y,347,y),gold,1);d.line((373,y,360+w,y),gold,1);d.polygon([(353,y),(360,y-6),(367,y),(360,y+6)],gold)
def fit(pic):return ImageOps.fit(pic,(W,H),Image.Resampling.BICUBIC)
def mask(top,bottom):
    m=Image.new('L',(1,H));m.putdata([round(228*max(0,1-y/top,(y-H+bottom)/bottom)**.85) for y in range(H)]);return m.resize((W,H))
edges=mask(244,278);bottom=mask(48,290)
sky=load('public/jade-valley.webp');zones=['dragon_abyss','ice_palace','immortal_ruins','chaos_realm']
@lru_cache(24)
def pic(k):
    if k in zones:return fit(load(f'public/assets/zones/zone_{k}.webp'))
    if k=='boss':return load('public/monsters/m06_hundun_zhuizai_beast.webp')
    if k=='gear':return load(old/'gear.jpg')
    return load(src/(k+'.jpg'))
heroes=['shen-zhaoxue','wen-qingheng','pei-zhenyue','zhu-hongling','xie-guanxing']
@lru_cache(5)
def atlas(k):return Image.open(f'public/heroes/s1/{heroes[k]}/1-portrait-idle-v10.webp').convert('RGBA')
@lru_cache(112)
def pose(k,n,h):
    x=n%6*400;y=n//6*576
    return atlas(k).crop((x,y,x+400,y+576)).resize((round(h*400/576),h),Image.Resampling.BICUBIC)
def actor(im,k,i,x,y,h):
    p=pose(k,(int(i/6.24)+k*8)%48,h);im.paste(p,(x-p.width//2,y-h),p)
def card(im,p,w,y):
    h=round(p.height*w/p.width);x=(W-w)//2;y-=h//2
    d=ImageDraw.Draw(im);d.rectangle((x-6,y-6,x+w+5,y+h+5),fill='#09222a',outline='#bc9c68',width=2)
    im.paste(p.resize((w,h),Image.Resampling.BICUBIC),(x,y))
def team(im,i,y,h):
    actor(im,2,i,160,y-39,round(.89*h));actor(im,1,i,565,y-39,round(.88*h));actor(im,0,i,348,y,h)
random.seed(31);particles=[(random.randrange(W),random.randrange(H),random.uniform(.5,2.3)) for _ in range(84)]
qr=qrcode.QRCode(box_size=7,border=4);qr.add_data('https://vue-idle-xiuxian-playtest.pages.dev/');code=qr.make_image(fill_color='#08151e',back_color='#fffbe9').convert('RGB')
def plate(k,i,u):
    off=int(380+270*u);im=sky.crop((off,0,off+W,H))
    im=Image.blend(im,ink,.22 if k in ('open','end') else .65)
    if k=='open':
        label(im,294,'修仙问道',130,gold,3);rule(im,405);label(im,480,'山　门　之　外',52)
        label(im,560,'三人同行    ·    从青萝林到混沌界',24,jade,1)
    if k=='map':
        label(im,122,'八 境 一 卷',70,gold);card(im,pic(k),round(626+42*u),642)
    if k=='disciples':
        actor(im,3,i,167,566,482);actor(im,4,i,543,566,482);team(im,i,1090,655)
        label(im,69,'五人入门，三人同行',40,gold);label(im,510,'祝红绫                  谢观星',25,white,1)
        label(im,1076,'裴镇岳       沈照雪       闻青蘅',28,gold,1)
    if k=='harvest':
        actor(im,0,i,366,721,660);card(im,pic(k),round(605+24*u),806);label(im,89,'历练归来',56,gold)
    if k=='socket':
        n=sum(i>=j for j in [45,104,161]);p=pic('slot'+str(n));card(im,p.crop((0,0,780,1010)),662,612)
        label(im,93,'回锋   ×   回响',55,gold);label(im,1099,['选中回锋','点亮珠孔','选择回响','连珠成功  ·  追击 35%'][n],30,jade,1)
    if k=='gear':
        actor(im,0,i,360,708,676);card(im,pic('gear'),round(642+40*u),837)
        label(im,87,'金仙   ·   霜痕归锋',54,gold);label(im,1090,'四件套    /    回锋留痕，穿霜追击',27,jade,1)
    if k=='journey':
        j=i//60;v=i%60;im=pic(zones[j]).copy()
        if j and v<15:im=Image.blend(pic(zones[j-1]),im,v/15)
        im.paste(ink,(0,0),edges);label(im,625,['龙　渊','冰 雪 宫','仙　墟','混 沌 界'][j],78,gold);rule(im,708)
        if j==3:label(im,815,'沈照雪   ·   祝红绫   ·   谢观星',28,jade,1)
    if k=='boss':
        im=Image.blend(pic('chaos_realm'),ink,.53);card(im,pic(k),round(702-62*u),488);team(im,i,1200,494);label(im,94,'混 沌 主 宰',63,gold)
    if k=='end':
        team(im,i,652,595);im.paste(ink,(0,0),bottom);label(im,613,'修仙问道',110,gold,3);rule(im,706);label(im,755,'山门之外，你与谁同行？',42)
        im.paste(code,((W-code.width)//2,800));label(im,1131,'扫码试玩   ·   竖屏修仙',29,gold,1);label(im,1191,'中后期画面采用金仙测试配装',20,white,1)
    d=ImageDraw.Draw(im,'RGBA')
    for x,y,r in particles:
        x+=math.sin(.02*i+y)*13;y=(y-i*r*.67)%H
        if k in ['open','disciples','journey','boss'] or x<42 or x>678:
            d.ellipse((x-r,y-r,x+r,y+r),fill=(255,225,157,round(142+82*math.cos(y/41))))
    return im

def action(key,n):
    im=fit(load(src/f'{key}-{n}.jpg'));s=states[key][n]
    if s[5]:return im
    im.paste(ink,(0,0),edges)
    if key.startswith('first'):
        label(im,87,'青萝林   ·   初战',54,gold);label(im,1088,'三人结伴   /   自动探索',29,jade,1)
    else:
        cues=[e for t,e in hits[key] if t<=n];damage=sum(e[1] for e in cues)
        if key=='fusion0':
            title='御剑五式' if n<505 else '万灯焚夜';color=blue if n<505 else red
            desc='灼炎  ·  回响  ·  双飞剑  ·  应击' if n<505 else '叠火  ·  引燃  ·  飞剑追击'
        elif key=='final0':
            title='霜痕归锋';color=blue;desc='点寒   照影   回锋   穿霜   横霜' if n<466 else '四件套触发   ·   霜痕归锋·弱点'
            if n>=553:title='护阵回春';desc='立山护队   ·   回春引疗伤';color=jade
        else:
            title='霜天一线';color=blue;desc='满怒   ·   贴身重斩';cues=cues[1:];damage=sum(e[1] for e in cues)
        label(im,87,title,60,color);label(im,155,desc,26,white,1)
        if damage and not (key=='final0' and n>=595):
            caption=f'{len(cues)} 段伤害    /    累计' if key!='final1' else '单击伤害'
            label(im,1081,caption,26,color,1);label(im,1148,f'{damage:,}',72,gold,2)
    return im

def render(k,i,count,j):
    t,key,start=cuts[k];u=i/count
    im=action(key,i+start) if key in states else plate(key,i,u)
    for a,(sec,txt) in enumerate(lines):
        if sec<=j/60<min(sec+5.1,lines[a+1][0]-.15 if a+1<len(lines) else duration):
            # Two concise lines remain legible on a phone in the lower safe area.
            if len(txt)>19:
                split=max(txt.rfind('，',0,20),txt.rfind('。',0,20),txt.rfind('、',0,20))
                if split<8:split=18
                label(im,1194,txt[:split+1],27,white,1)
                label(im,1232,txt[split+1:],27,white,1)
            else:label(im,1214,txt,29,white,1)
            break
    fade=1-min(1,i/(15 if k else 40),(duration*60-j)/27)
    if fade>0 and key not in ['first1','final1']:im=Image.blend(im,ink,fade*.85)
    return im

def soundtrack():
    sr=48000
    cues=[t+(f-start)/60 for idx,(t,k,start) in enumerate(cuts) for f,e in hits.get(k,[]) if f>=start and f<start+(cuts[idx+1][0]-t)*60 and not e[0].startswith('珠·')]
    score=runpy.run_path('scripts/breakthrough-score.py')['score'];score.__globals__['folder']=src
    score(duration,[18,26,32,34,42,58.5,60,71.5,76.5],cues+[22.45,25.28,32.25,32.64,69.45,70.15])
    with wave.open(str(src/'score.wav'),'rb') as f:music=np.frombuffer(f.readframes(sr*duration),'<i2').reshape(-1,2).astype('f')/32768
    mix=music*np.interp(np.arange(len(music))/sr,[0,3,16,19,26,34,41,44,57,59,62,74.6,74.95,75.2,77,81,82],[0,.21,.25,.47,.24,.34,.52,.69,.72,.23,.75,.72,.04,.85,.27,.23,0])[:,None]
    # A shorter, panned chime for each actual echo, flying sword and response.
    for start,key,offset in cuts:
        for frame,event in hits.get(key,[]):
            if not event[0].startswith('珠·'):continue
            s=int(sr*(start+(frame-offset)/60));t=np.arange(sr//4)/sr
            pitch={'珠·回响':1174,'珠·飞剑':1568,'珠·应击':880}[event[0]]
            note=np.sin(2*np.pi*pitch*t)*np.exp(-19*t)*np.minimum(1,t*500)
            mix[s:s+len(t)]+=note[:,None]*([.062,.032] if frame%3 else [.032,.062])
    print('Narration: disabled; soundtrack and on-screen system explanations only.',flush=True)
    with wave.open(str(src/'mix.wav'),'wb') as f:
        f.setparams((2,2,sr,0,'NONE',''));f.writeframes((np.tanh(mix*1.25)*31300).astype('<i2').tobytes())

def edit():
    cmd=[ff,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-framerate','60','-i','-','-i',str(src/'mix.wav'),'-vf','scale=1080:1920:flags=lanczos:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-c:v','libx264','-threads','6','-preset','veryfast','-crf','17','-maxrate','10M','-bufsize','15M','-c:a','aac','-b:a','192k','-movflags','+faststart',str(movie)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as p:
        for k,(t,key,_) in enumerate(cuts):
            count=round(60*((cuts[k+1][0] if k+1<len(cuts) else duration)-t))
            for i in range(count):
                im=render(k,i,count,int(t*60)+i)
                if key=='end' and i==84:im.save(out/'山门之外-封面.jpg',quality=98)
                p.stdin.write(im.tobytes())
        p.stdin.close();assert p.wait()==0

def verify():
    board=Image.new('RGB',(1080,1920));samples=frames=repeats=0;prev=None
    keys=[round(t*60) for t in [3,8,14,19.8,22.6,28,33,36,40,47.6,49.6,55.9,59.3,66.7,75.4,79]]
    with av.open(str(movie)) as c:
        v,a=c.streams.video[0],c.streams.audio[0];v.codec_context.thread_count=4
        assert (v.width,v.height,v.average_rate,v.codec_context.name)==(1080,1920,60,'h264')
        assert (a.rate,a.channels,a.codec_context.name)==(48000,2,'aac')
        for packet in c.demux(v,a):
            for f in packet.decode():
                if isinstance(f,av.VideoFrame):
                    assert abs(f.time-frames/60)<.0001
                    if frames in keys:
                        idx=keys.index(frames);board.paste(f.to_image().resize((270,480),Image.Resampling.LANCZOS),(270*(idx%4),480*(idx//4)))
                    y=np.frombuffer(f.planes[0],np.uint8).reshape(-1,f.planes[0].line_size)[:1920:6,:1080:6]
                    if 18<=f.time<26 or 42<=f.time<58.5 or 60<=f.time<76.5:repeats+=int(np.array_equal(y,prev))
                    prev=y.copy();frames+=1
                else:samples+=f.samples
    assert frames==60*duration and abs(samples-48000*duration)<1024
    board.save(out/'山门之外-成片分镜.jpg',quality=95)
    report=dict(seconds=duration,frames=frames,audioSamples=samples,repeatedBattleFrames=repeats,bytes=movie.stat().st_size,sha256=hashlib.sha256(movie.read_bytes()).hexdigest(),stats={})
    for k,lo,hi in [('fusion0',3,993),('final0',232,553)]:
        samples=states[k][lo:hi];report['stats'][k]=dict(hits=len(hits[k]),damage=sum(e[1] for _,e in hits[k]),peakLayers=max(len(v[4]) for v in samples),framesWithFourDistinctEffects=sum(len(set(v[4]))>=4 for v in samples))
    report['narration']='none';report['onScreenExplanations']=len(lines)
    (out/'山门之外-验收.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(report)
    assert repeats==0, 'Repeated battle frames'
if __name__=='__main__':
    if '--verify' not in sys.argv:soundtrack();edit()
    verify()
