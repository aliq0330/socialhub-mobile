from ava import *
from ava import A
FB=dict(yaw=-10,pitch=3,res=900)
P('a_king',*C['king'],'Cheer_with_Both_Hands_1',1.1,**FB)
P('a_queen',*C['queen'],'Idle_12',3.0,**FB)
P('a_wizard',*C['wizard'],'mage_soell_cast_4',1.2,**FB)
P('a_witch',*C['witch'],'Idle_12',3.0,**{**FB,'yaw':12})
P('a_girl',*C['girl'],'Cheer_with_Both_Hands_1',1.1,**{**FB,'yaw':14})
P('a_boy',*C['boy'],'Cheer_with_Both_Hands_1',1.6,**FB)
P('a_elf',*C['elf'],'Idle_11',.5,**{**FB,'yaw':14})
for k in C: P('h_'+k,*C[k],'Idle_12',3.0,(0,0,-1.70),yaw=-8,pitch=2,fixed=.33,res=320,fov=12)
