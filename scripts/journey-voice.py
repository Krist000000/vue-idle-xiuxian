"""Optional narration takes for the original trailer; use subtitle-only if unavailable."""
from pathlib import Path
import asyncio
lines=[(1,'出山那天，我只认得青萝林。'),(5.6,'师父却指了指，地图上最远的那一处。'),(11,'这么远，一个人怎么去？'),(15,'谁说你是一个人？'),(20,'第一场，是镇岳替我挡下了那一击。'),(26,'后来，我们带回了一颗会回响的珠子。'),(32,'听。一剑落下，还有一声。'),(37.3,'等我凑齐了霜痕归锋，又学会了另一招。'),(43,'有人用剑引火，有人用火，点亮万盏灯。'),(55.5,'终于，我们走到了地图的尽头。'),(70.5,'下一程，你和谁一起走？')]
async def take(i,txt):
    import edge_tts
    path=Path('.tools/journey')/f'voice{i}.mp3'
    if path.exists() and path.stat().st_size>3000:return
    for attempt in range(3):
        try:
            await edge_tts.Communicate(txt,'zh-CN-YunxiNeural' if i==3 else 'zh-CN-XiaoxiaoNeural',rate='-6%').save(str(path))
            return
        except Exception as e:
            if attempt==2:print(i,str(e))
async def record():
    await take(0,lines[0][1])
    for i,(_,txt) in enumerate(lines[1:],1):await take(i,txt)
if __name__=='__main__':asyncio.run(record())
