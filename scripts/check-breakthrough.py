"""Decode the final cut, verify frame cadence & sound, and export a contact sheet."""
import hashlib, json, runpy
import av
import numpy as np
from PIL import Image

edit=runpy.run_path('scripts/breakthrough.py')
movie,out,cuts,seconds=[edit[k] for k in ('movie','out','cuts','seconds')]
frames=samples=duplicates=0
previous=None
board=Image.new('RGB',(1080,1440))
levels=np.zeros(seconds)
places={n:i for i,n in enumerate([90,236,322,538,702,829,1255,1422,1606,1752,2023,2139])}
with av.open(str(movie)) as reader:
    v,a=reader.streams.video[0],reader.streams.audio[0]
    v.codec_context.thread_count=4
    assert (v.width,v.height,v.average_rate,v.codec_context.name)==(1080,1920,60,'h264')
    assert (a.rate,a.channels,a.codec_context.name)==(48000,2,'aac')
    for packet in reader.demux(v,a):
        for f in packet.decode():
            if isinstance(f,av.VideoFrame):
                assert abs(f.time-frames/60)<.0001,(frames,f.time)
                if frames in places:
                    p=places[frames]
                    board.paste(f.to_image().resize((270,480),Image.Resampling.LANCZOS),(270*(p%4),480*(p//4)))
                luma=np.frombuffer(f.planes[0],np.uint8).reshape(-1,f.planes[0].line_size)[:1920:6,:1080:6]
                assert luma.std()>3,frames
                if frames<120 or 360<=frames<630 or 870<=frames<2040:
                    duplicates+=int(np.array_equal(luma,previous))
                previous=luma.copy();frames+=1
            else:
                idx=min(seconds-1,int(f.time))
                levels[idx]=max(levels[idx],float(np.abs(f.to_ndarray()).max()))
                samples+=f.samples
assert frames==seconds*60 and abs(samples-seconds*48000)<1024
assert min(levels)>.01 and duplicates==0,(min(levels),duplicates)
board.save(out/'破境-分镜.jpg',quality=96)
report=dict(file=movie.name,bytes=movie.stat().st_size,sha256=hashlib.sha256(movie.read_bytes()).hexdigest(),
    seconds=seconds,frames=frames,video='1080x1920 H.264 60 fps CFR',audio='AAC 48 kHz stereo',audioSamples=samples,
    repeatedBattleFrames=duplicates,scenes=[{'start':s,'title':title,'hits':edit['hits'].get(key,[])} for s,key,_,title,*rest in cuts])
(out/'破境-验收.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print({k:v for k,v in report.items() if k!='scenes'})
