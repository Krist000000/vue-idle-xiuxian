"""Edit the 60 Hz battle captures. Run from the project root on Windows."""
from pathlib import Path
from functools import lru_cache
import json, math, random, subprocess, sys, runpy
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg

src=Path('.tools/breakthrough')
sys.path.insert(0,str(src/'lib'))
import qrcode
out=Path('trailer/破境');out.mkdir(parents=True,exist_ok=True)
W,H=720,1280
gold='#ffe3a1';jade='#9bf1dc';ice='#b3edff';flame='#ffb073';ivory='#fff8e1'
stats={r['key']:r for r in json.loads((src/'rounds.json').read_text(encoding='utf8'))}
states={key:json.loads((src/(key+'.json')).read_text(encoding='utf8')) for key in stats}
# start (s), source, in point (frames), title, caption, color
cuts=[(0,'rage',180,'一剑，能有多重？','沈照雪　/　天道化身',ice),
      (2,'link',0,'一招，六颗珠','御剑术　·　回响　·　多重投射',jade),
      (4.5,'stars',0,'点亮经脉','星图升华　/　御剑仙尊',gold),
      (6,'gems',180,'御剑术 · 六连','一剑出手，回响与飞剑追击',ice),
      (10.5,'gear',0,'霜痕归锋','神品四件套　·　分霜剑扣',gold),
      (12.5,'forge',0,'强化至 +12','灵纹共鸣　·　强化爆伤',gold),
      (14.5,'sword',31,'五式连斩','点寒　照影　回锋　穿霜　横霜',ice),
      (21,'fire',243,'叠火，再引燃','祝红绫　/　万灯焚夜',flame),
      (25,'guard',195,'镇岳天门','裴镇岳　/　混沌主宰',gold),
      (27,'storm',170,'星河九转','谢观星　/　原始混沌','#d7c2ff'),
      (29.5,'ember',30,'焚天灯海','祝红绫　/　原始混沌',flame),
      (34,'end',0,'修仙问道','破 境　·　万 法 归 一',gold)]
seconds=38
movie=out/'修仙问道-破境-竖屏60fps.mp4'
hits={}
for key,row in stats.items():
    times=[n for n,s in enumerate(states[key]) if s[2] and s[2]!=states[key][n-1][2]]
    events=[e for e in row['events'] if e[1] is not None or e[0] is None]
    assert len(times)==len(events),(key,times,events)
    hits[key]=[(n,e[0],e[1]) for n,e in zip(times,events) if e[4]==row['events'][row['shots'][0]['start']][4] and e[1]]

@lru_cache(None)
def font(kind,size):
    # The web logo is a four-character subset. Use a full Chinese font for subtitles.
    return ImageFont.truetype(['C:/Windows/Fonts/simkai.ttf','C:/Windows/Fonts/msyhbd.ttc','C:/Windows/Fonts/bahnschrift.ttf','public/wendao.ttf'][kind],size)

@lru_cache(250)
def lettering(text,size,kind,color):
    f=font(kind,size);l,t,r,b=f.getbbox(text)
    tile=Image.new('RGBA',(r-l+20,b-t+22));d=ImageDraw.Draw(tile)
    d.text((10-l,14-t),text,font=f,fill='#020e16bd',stroke_width=3,stroke_fill='#02121c88')
    d.text((10-l,10-t),text,font=f,fill=color,stroke_width=1,stroke_fill='#1a2027')
    return tile

def label(im,y,text,size,kind=0,color=gold,x=360):
    tile=lettering(text,size,kind,color)
    assert tile.width<=W-12,(text,tile.size)
    im.paste(tile,(round(x-tile.width/2),round(y-tile.height/2)),tile)

def rule(im,y,length,color=gold):
    d=ImageDraw.Draw(im)
    for sign in [-1,1]:d.line((360+sign*15,y,360+sign*length,y),fill=color,width=1)
    d.polygon([(360,y-6),(366,y),(360,y+6),(354,y)],fill=color)

def shade():
    mask=Image.new('L',(1,H))
    mask.putdata([round(238*max(0,1-y/262,(y-962)/318)**.75) for y in range(H)])
    return mask.resize((W,H))

mask=shade();ink=Image.new('RGB',(W,H),'#04121b')
valley=Image.open('public/jade-valley.webp').convert('RGB')
atlas=Image.open('public/heroes/s1/shen-zhaoxue/1-portrait-idle-v10.webp').convert('RGBA')
qr=qrcode.QRCode(box_size=7,border=4,error_correction=qrcode.constants.ERROR_CORRECT_M)
qr.add_data('https://vue-idle-xiuxian-playtest.pages.dev/')
code=qr.make_image(fill_color='#04151d',back_color='#fff5da').convert('RGB')
random.seed(193)
dust=[(random.randrange(W),random.randrange(H),random.uniform(.45,1.7)) for i in range(60)]

@lru_cache(12)
def panel(key):
    return Image.open(src/(key+'.jpg')).convert('RGB')

@lru_cache(48)
def portrait(idx):
    w,h=atlas.width//6,atlas.height//8;x=idx%6*w;y=idx//6*h
    return atlas.crop((x,y,x+w,y+h)).resize((535,770),Image.Resampling.LANCZOS)

def artwork(key,i,u):
    off=round(400+125*u)
    im=valley.crop((off,0,off+W,H))
    im=Image.blend(im,ink,.45 if key=='end' else .76)
    if key=='end':
        art=portrait(int(i/6.24)%48);im.paste(art,(92,-10),art)
        im.paste(ink,(0,0),mask)
    else:
        shot=panel('link'+str(min(4,i//26)) if key=='link' else key)
        if key=='link':shot=shot.crop((0,0,540,607))
        if key=='stars':shot=shot.crop((0,78,540,797))
        if key=='forge':shot=shot.crop((0,45+round(u*204),540,715+round(u*204)))
        width=round((662 if key=='gear' else 638)+38*u)
        h=round(width*shot.height/shot.width);x=(W-width)//2;y=(H-h)//2
        shot=shot.resize((width,h),Image.Resampling.LANCZOS)
        d=ImageDraw.Draw(im);d.rectangle((x-5,y-5,x+width+4,y+h+4),outline='#d1b679',width=2)
        im.paste(shot,(x,y))
    d=ImageDraw.Draw(im,'RGBA')
    for x,y,v in dust:
        px=x+9*math.sin((y+i)/45);py=(y-v*i)%H
        if key=='end' or py<175 or py>1100:
            d.ellipse((px-v,py-v,px+v,py+v),fill=(255,225,156,176))
    return im

def frame(k,i,count):
    t,key,begin,title,sub,color=cuts[k];n=i+begin;u=i/count
    intro=(key=='sword' and n<167) or (key=='ember' and n<168)
    if key in stats:
        im=Image.open(src/f'{key}-{n}.jpg').convert('RGB').resize((W,H),Image.Resampling.BICUBIC)
        if not intro:im.paste(ink,(0,0),mask)
    else:im=artwork(key,i,u)
    rise=round(25*max(0,1-i/15)**3)
    if key=='end':
        label(im,617,title,118,3);rule(im,708,224);label(im,754,sub,36,0,ivory)
        im.paste(code,((W-code.width)//2,806));label(im,1136,'扫码试玩　·　手机竖屏',30,1,ivory)
        label(im,1200,'混沌界实战画面取自金仙测试配装',21,1,jade)
    elif intro:
        label(im,87,'修仙问道   /   破 境',29,1,ivory)
    else:
        label(im,57,'修仙问道     /     破 境',23,1,ivory)
        label(im,134+rise,title,66,1 if '+' in title else 0,color)
        if key in stats:
            active=[v for v in hits[key] if v[0]<=n]
            if active:
                when,name,_=active[-1];total=sum(v[2] for v in active)
                cap=('累计伤害' if len(hits[key])>1 else '单击伤害')
                label(im,1040,name+'　·　'+cap,24,1,color)
                label(im,1112,f'{total:,}',82+max(0,12-(n-when)*2),2,gold)
            else:rule(im,1108,int(180*min(1,(i+3)/18)),color)
            label(im,1194,sub,28,1,ivory)
        else:
            rule(im,1113,196,color);label(im,1175,sub,31,1,ivory)
            if key=='gear':
                label(im,321,'金仙配装　/　十二部位',31,1,ivory)
                label(im,965,'单件评分  57.763 亿',44,1,gold)
    if k and i<7:im=Image.blend(im,Image.new('RGB',(W,H),color),.30*(1-i/7)**2)
    if key=='end' and count-i<18:im=Image.blend(ink,im,(count-i)/18)
    return im

def render():
    timeline=[];impacts=[]
    for k,(s,key,start,*_) in enumerate(cuts):
        count=round(60*((cuts[k+1][0] if k+1<len(cuts) else seconds)-s))
        timeline.append(count)
        impacts.extend(s+(n-start)/60 for n,_,_ in hits.get(key,[]) if start<=n<start+count)
        frame(k,count-20,count)
    runpy.run_path('scripts/breakthrough-score.py')['score'](seconds,[c[0] for c in cuts],impacts)
    cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-framerate','60','-i','-',
         '-i',str(src/'score.wav'),'-vf','scale=1080:1920:flags=lanczos:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709',
         '-c:v','libx264','-threads','6','-preset','veryfast','-crf','17','-maxrate','8700k','-bufsize','12500k','-c:a','aac','-b:a','192k','-movflags','+faststart',str(movie)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
        for k,count in enumerate(timeline):
            for i in range(count):
                im=frame(k,i,count)
                if k==len(cuts)-1 and i==66:im.save(out/'破境-封面.jpg',quality=97)
                proc.stdin.write(im.tobytes())
        proc.stdin.close();assert proc.wait()==0
    print(movie,movie.stat().st_size)
    runpy.run_path('scripts/check-breakthrough.py')

if __name__=='__main__':render()
