"""The clip's sound, made from nothing: 120 beats a minute, ten seconds."""
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter,sosfilt
R=44100;N=int(R*10);o=np.zeros((N,2));rng=np.random.default_rng(3)
def put(s,t,g=1,p=0):
    i=int(t*R);s=s[:N-i]
    if len(s):o[i:i+len(s),0]+=s*g*np.sqrt(.5*(1-p));o[i:i+len(s),1]+=s*g*np.sqrt(.5*(1+p))
T=lambda d:np.arange(int(d*R))/R
f=lambda m:440*2**((m-69)/12)
def filt(x,a,k):return sosfilt(butter(2,a,k,fs=R,output='sos'),x)
def kick():t=T(.3);return np.sin(2*np.pi*(48*t+11*(1-np.exp(-t*28))))*np.exp(-t*11)
def clap():t=T(.22);n=filt(rng.standard_normal(len(t)),[900,5000],'band');return n*(np.exp(-t*24)+.6*np.exp(-np.abs(t-.012)*300))
def hat(d=45):t=T(.12);return filt(rng.standard_normal(len(t)),7500,'high')*np.exp(-t*d)
def pluck(m,d=.5):t=T(d);w=2*np.pi*f(m)*t;return (np.sin(w)+.45*np.sin(2*w)*np.exp(-t*9)+.25*np.sin(4*w)*np.exp(-t*18))*np.exp(-t*7)*np.minimum(1,t*400)
def bass(m,d=.22):t=T(d);w=2*np.pi*f(m)*t;return np.tanh(1.6*(np.sin(w)+.35*np.sin(2*w)))*np.exp(-t*5)*np.minimum(1,t*300)*np.minimum(1,(d-t)*60)
def pad(ms,d):
    t=T(d);return sum(np.sin(2*np.pi*f(m)*(1+e)*t) for m in ms for e in(-.002,.002))/len(ms)*np.minimum(1,t*6)*np.minimum(1,(d-t)*5)
def jingle():t=T(.6);return sum(a*np.sin(2*np.pi*h*t)*np.exp(-t*k) for h,a,k in((2637,1,9),(4186,.7,12),(5920,.5,16),(7350,.3,20)))*(1+.5*np.sin(2*np.pi*27*t)*np.exp(-t*8))
def pop(a=350,b=1100):t=T(.12);return np.sin(2*np.pi*(a*t+(b-a)*t*t/.24))*np.exp(-t*22)
def whoosh(d):t=T(d);return filt(rng.standard_normal(len(t)),[500,3500],'band')*np.sin(np.pi*t/d)**2
put(whoosh(.7),.3,.35);put(kick(),1,1.1);put(jingle(),1,.22);put(jingle(),1.16,.14,.3)
chords=[(1,45,(57,60,64)),(2,41,(57,60,65)),(3,48,(55,60,64)),(4,43,(55,59,62)),(5,45,(57,60,64)),(6,41,(57,60,65)),(7,43,(55,59,62)),(8,43,(55,59,62))]
for t,r,c in chords:
    if t<8:
        put(pad([m for m in c],1.02),t,.13)
        for k,g in((0,1),(.25,.6),(.5,.9),(.75,.7)):put(bass(r-(0 if r<44 else 0)),t+k,.3*g)
    for k in(0,.5):
        if t<8:put(kick(),t+k,.8)
    if t<8 and t>1:put(clap(),t+.5,.3)
    if t>=2 and t<8:
        for k in range(8):put(hat(30 if k%4==2 else 60),t+k*.125,.09 if k%2==0 else .05,.3*(-1)**k)
mel=[(1.25,76),(1.5,79),(1.75,81),(2.25,81),(2.5,79),(2.75,76),(3,72),(3.25,76),(3.5,79),(3.75,76),(4,74),(4.25,79),(4.5,83),(4.75,79),(5,76),(5.25,81),(5.5,84),(5.75,81),(6,84),(6.25,81),(6.5,84),(6.75,88),(7,86),(7.25,83),(7.5,86),(7.75,91)]
for i,(t,m) in enumerate(mel):put(pluck(m),t,.2,.25*(-1)**i);put(pluck(m),t+.1875,.05,-.4*(-1)**i)
for t in(1.3,3,4,5,6.05,6.2,8.35):put(pop(),t,.28)
for t in(6.5,7,7.5):put(jingle(),t,.07)
# the last chord, and the sparkle of the wink
put(kick(),8,.9);put(whoosh(.45),8.1,.2)
for i,m in enumerate((48,60,64,67,72,76)):put(pluck(m,1.45)*1,8.5+i*.02,.2)
put(pad((60,64,67),1.5),8.5,.16);put(kick(),8.5,.9);put(jingle(),8.55,.2)
for i,m in enumerate((84,88,91,96)):put(pluck(m,.5),8.55+i*.06,.13,.4)
o*=np.minimum(1,(10-np.arange(N)/R)/.35)[:,None];o=np.tanh(o/np.abs(o).max()*1.5);o*=.82/np.abs(o).max()
wavfile.write('m.wav',R,(o*32767).astype(np.int16))
