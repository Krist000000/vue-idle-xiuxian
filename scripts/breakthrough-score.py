"""Original 120 BPM percussion and pentatonic strings, with hit cues from the capture."""
from pathlib import Path
import json, wave
import numpy as np

folder=Path('.tools/breakthrough')
rate=48000
rng=np.random.default_rng(352)
def score(seconds, cuts, hits):
    song=np.zeros((seconds*rate,2))
    def add(start,sound,pan=0):
        i=round(start*rate)
        if i<0 or i>=len(song):return
        a=sound[:len(song)-i]
        song[i:i+len(a)]+=a[:,None]*np.array([1-pan,1+pan])
    def string(s,key,vol,d=1.3,pan=0,bow=False):
        t=np.arange(round(d*rate))/rate
        p=2*np.pi*440*2**((key-69)/12)*t
        if bow:
            a=sum(np.sin(p*k*(1+v*.0024)+np.sin(t*28)*.18)/k**1.38 for k in range(1,6) for v in (-1,1))/2
            a*=np.minimum(1,t*7)*np.minimum(1,(d-t)*4)
        else:
            a=sum(np.sin(p*k*(1+.00025*k*k))*np.exp(-t*(2+.85*k))/k**.84 for k in range(1,8))
            a*=np.minimum(1,t*470)*np.minimum(1,(d-t)*8)
        add(s,a*vol,pan)
    def drum(s,v):
        t=np.arange(rate)/rate
        a=np.sin(2*np.pi*(51*t+2.9*(1-np.exp(-35*t))))*np.exp(-4.8*t)
        a+=.25*np.sin(2*np.pi*98*t)*np.exp(-8*t)+.19*rng.normal(size=len(t))*np.exp(-44*t)
        add(s,a*v*np.minimum(1,t*500))
    def swish(s,v,d):
        t=np.arange(round(rate*d))/rate
        n=np.convolve(rng.normal(size=len(t)),np.ones(8)/3,'same')
        add(s,n*np.sin(np.pi*t/d)**3*v,.22)
    for bar in range(seconds//2):
        s=bar*2;root=[38,36,34,33,38,41,36,33][bar%8]
        if s>=seconds-4:root=38
        dense=12<=s<seconds-3
        for j,n in enumerate([0,7,12,19]):string(s,root+n,.07,2.26,(-1)**j*.4,True)
        notes=[[74,77,79,81],[84,81,79,77],[72,74,77,79],[81,79,77,74]][bar%4]
        for j,n in enumerate(notes):
            if s>=seconds-2 and j:continue
            string(s+j*.5,n,.16,1.5,(-1)**j*.28)
            if dense:string(s+j*.5,n-12,.095,.68,.35,True)
        if s<seconds-2:
            for beat in ([0,.75,1,1.5,1.75] if dense else [0,1]):drum(s+beat,.47 if beat==0 else .19)
            for j,k in enumerate([12,19,24,19,12,19,26,24]):string(s+j*.25,root+k,.09,.29,(-1)**j*.46)
    for s in cuts:
        swish(s-.38,.083,.43);drum(s,.38)
    for s in hits:
        swish(s-.16,.115,.22);drum(s,.48);string(s,86,.085,.51);string(s,93,.055,.4,.17)
    for lag,v in [(.073,.13),(.21,.14),(.391,.13)]:
        n=round(lag*rate);song[n:]+=song[:-n,::-1]*v
    song[-rate:]*=np.linspace(1,0,rate)[:,None]
    with wave.open(str(folder/'score.wav'),'wb') as f:
        f.setparams((2,2,rate,0,'NONE',''));f.writeframes((np.tanh(song*1.16)*30100).astype('<i2').tobytes())
