precision highp float; uniform vec2 R; uniform float P; uniform sampler2D Lb; out vec4 O; float A=1.; // P: where the loop is, 0 to 1
#define PI 3.14159265
#ifndef COL2
#define COL2 COL // what the color runs into, further down
#endif
#if defined(HAT) && HAT==27
#define BODY mix(COL2,COL,smoothstep(.13,.19,p.y))
#else
#define BODY mix(COL2,COL,smoothstep(-.62,.86,p.y))
#endif
#if defined(WEAR) && WEAR==6
#define IT FLEX // held: which thing
#ifndef HX
#define HX .4,-.36,.62 // where the hand would be
#endif
#define HELD(p) ((p-vec3(HX))/.36)
#elif defined(HAT)
#define IT HAT
#else
#define IT -1
#endif
#ifndef PO
#define PO P // where the pose is; held still while only the smoke moves
#endif
#ifndef FC
#define FC vec3(.06,.05,.04) // what a smiley's face is drawn in
#endif
#ifndef BK
#define BK 0 // Blendy: 1 gold, 2 galaxy, 3 ice, 4 lava
#endif
#ifndef CX
#define CX 0. // slides the clouds along
#endif
// a smiley lingers on its face and hurries round the back
#define SPIN (PO*2.*PI-.86*sin(PO*2.*PI))
#define UPS (.1+.07*sin(P*2.*PI))
#ifdef WEAR
#define LOOSE(n) 0
#else
#define LOOSE(n) n
#endif
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+17.1;a*=.5;}return s;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
#ifndef PLACE
#define PLACE 0 // the green hill
#endif
#define V vec3
// when the lightning is lit, over the loop
float flash(){ float a=fract(P+.02); return max(max(exp(-26.*a),step(.09,a)*.75*exp(-22.*(a-.09))),step(.5,a)*max(exp(-22.*(a-.5)),step(.6,a)*.8*exp(-20.*(a-.6)))); }
#if PLACE==1 // golden hour over a wheat field
const V S0=V(1.,.78,.45),S1=V(.55,.27,.72),CL=V(1.,.72,.62),G0=V(.72,.38,.06),G1=V(1.,.8,.3),HZ=V(1.,.74,.5),TN=V(1.03,.98,.96);
#elif PLACE==2 // tulips
const V S0=V(.86,.97,1.),S1=V(.32,.74,.98),CL=V(1.),G0=V(.12,.5,.16),G1=V(.42,.78,.24),HZ=V(.98,.84,.92),TN=V(1.);
#elif PLACE==3 // rain
const V S0=V(.7,.77,.83),S1=V(.3,.4,.52),CL=V(.86,.89,.93),G0=V(.1,.35,.2),G1=V(.34,.6,.32),HZ=V(.62,.71,.76),TN=V(.95,.98,1.02);
#elif PLACE==4 // above the clouds
const V S0=V(1.,.95,.86),S1=V(.42,.72,1.),CL=V(1.),G0=V(.74,.84,.97),G1=V(1.),HZ=V(1.,.97,.93),TN=V(1.02);
#elif PLACE==5 // northern lights
const V S0=V(.12,.36,.5),S1=V(.03,.05,.2),CL=V(.2,.3,.5),G0=V(.02,.17,.2),G1=V(.08,.42,.36),HZ=V(.1,.4,.48),TN=V(.9,.98,1.04);
#elif PLACE==6 // candy
const V S0=V(1.,.93,.8),S1=V(.98,.47,.66),CL=V(1.,.95,.96),G0=V(.36,.78,.7),G1=V(.72,.97,.86),HZ=V(1.,.88,.84),TN=V(1.);
#elif PLACE==7 // desert
const V S0=V(1.,.72,.38),S1=V(.42,.3,.72),CL=V(1.,.62,.52),G0=V(.72,.26,.1),G1=V(1.,.58,.26),HZ=V(1.,.62,.36),TN=V(1.02,.98,.96);
#elif PLACE==8 // a field at night
const V S0=V(.24,.86,.72),S1=V(.2,.08,.5),CL=V(.42,.4,.86),G0=V(.05,.3,.16),G1=V(.3,.74,.24),HZ=V(.2,.66,.6),TN=V(1.);
#elif PLACE==9 // the moon
const V S0=V(.98,.5,.72),S1=V(.13,.07,.42),CL=V(.5,.3,.9),G0=V(.5,.46,.72),G1=V(.94,.9,1.),HZ=V(.82,.52,.8),TN=V(1.);
#elif PLACE==10 // sunflowers
const V S0=V(.8,.95,1.),S1=V(.16,.56,.96),CL=V(1.),G0=V(.16,.46,.08),G1=V(.4,.68,.14),HZ=V(.97,.9,.5),TN=V(1.);
#elif PLACE==11 // lavender
const V S0=V(1.,.88,.93),S1=V(.6,.56,.96),CL=V(1.,.95,1.),G0=V(.3,.16,.55),G1=V(.68,.48,.92),HZ=V(.9,.8,.98),TN=V(1.);
#elif PLACE==12 // cooked: everything around it, too
const V S0=V(1.,.62,.2),S1=V(.62,.1,.1),CL=V(.35,.1,.12),G0=V(.13,.06,.07),G1=V(.36,.17,.14),HZ=V(.95,.42,.16),TN=V(1.02,.97,.95);
#elif PLACE==14 // a storm, the way 1997 drew one
const V S0=V(.42,.2,.78),S1=V(.05,.02,.16),CL=V(.3,.16,.56),G0=V(.07,.04,.2),G1=V(.26,.16,.5),HZ=V(.4,.22,.74),TN=V(1.);
#elif PLACE==15 // a street of lanterns, late
const V S0=V(.62,.16,.2),S1=V(.07,.09,.26),CL=V(.2,.08,.14),G0=V(.07,.05,.09),G1=V(.2,.1,.14),HZ=V(.42,.1,.14),TN=V(1.);
#elif PLACE==16 // under water
const V S0=V(.46,.98,.94),S1=V(.02,.34,.86),CL=V(.5,.95,1.),G0=V(.5,.78,.66),G1=V(.94,.98,.78),HZ=V(.4,.92,.92),TN=V(.98,1.02,1.03);
#elif PLACE==17 // a desktop from 2006
const V S0=V(.86,1.,.92),S1=V(.2,.55,.98),CL=V(1.),G0=V(.16,.66,.4),G1=V(.62,.95,.42),HZ=V(.86,1.,.94),TN=V(1.02);
#elif PLACE==18 // open water
const V S0=V(.8,.99,1.),S1=V(.05,.5,.95),CL=V(1.),G0=V(.0,.42,.78),G1=V(.2,.86,.94),HZ=V(.72,.97,1.),TN=V(1.);
#elif PLACE==20 // where the juice comes from
const V S0=V(1.,.98,.66),S1=V(.42,.86,.5),CL=V(1.,1.,.92),G0=V(.1,.52,.3),G1=V(.56,.9,.36),HZ=V(.92,1.,.7),TN=V(1.);
#elif PLACE==19 // a field of money
const V S0=V(.95,1.,.84),S1=V(.3,.72,.5),CL=V(.98,1.,.92),G0=V(.3,.6,.35),G1=V(.8,.95,.7),HZ=V(.86,.97,.78),TN=V(1.);
#elif PLACE==21 // a koi pond, early
const V S0=V(.93,1.,.88),S1=V(.24,.76,.66),CL=V(1.),G0=V(.02,.4,.36),G1=V(.2,.74,.6),HZ=V(.82,1.,.9),TN=V(1.);
#elif PLACE==22 // the pond in autumn, late
const V S0=V(1.,.8,.5),S1=V(.86,.24,.3),CL=V(1.,.93,.78),G0=V(.36,.06,.16),G1=V(.86,.32,.26),HZ=V(1.,.7,.42),TN=V(1.02,.98,.96);
#elif PLACE==23 // the pond at night
const V S0=V(.1,.34,.32),S1=V(.03,.05,.07),CL=V(.16,.4,.37),G0=V(.01,.08,.09),G1=V(.05,.3,.26),HZ=V(.1,.36,.33),TN=V(.94,1.,.98);
#elif PLACE==25 // a pond on the best day of 2006
const V S0=V(.86,.98,1.),S1=V(.05,.5,.95),CL=V(1.),G0=V(.0,.36,.6),G1=V(.16,.76,.9),HZ=V(.8,.97,1.),TN=V(1.);
#elif PLACE==59 // under a volcano
const V S0=V(1.,.5,.2),S1=V(.2,.05,.12),CL=V(.5,.16,.14),G0=V(.07,.04,.05),G1=V(.24,.13,.13),HZ=V(.6,.2,.12),TN=V(1.03,.97,.94);
#elif PLACE==47 // above the clouds, when the first stars are out
const V S0=V(1.,.66,.8),S1=V(.16,.08,.44),CL=V(.86,.5,.86),G0=V(.42,.28,.74),G1=V(.98,.84,1.),HZ=V(1.,.76,.88),TN=V(1.);
#elif PLACE==48 // icebergs
const V S0=V(.93,1.,1.),S1=V(.3,.66,.94),CL=V(1.),G0=V(.66,.82,.96),G1=V(1.,1.,1.),HZ=V(.88,.97,1.),TN=V(1.);
#elif PLACE==49 // gold on green
const V S0=V(.1,.42,.28),S1=V(.02,.2,.14),CL=V(.1,.4,.26),G0=V(.02,.2,.12),G1=V(.12,.44,.28),HZ=V(.12,.44,.28),TN=V(1.);
#elif PLACE==50 // a castle, at night
const V S0=V(.62,.5,.95),S1=V(.07,.07,.32),CL=V(.4,.34,.8),G0=V(.05,.14,.2),G1=V(.16,.4,.42),HZ=V(.42,.36,.8),TN=V(1.);
#elif PLACE==26 // Rio, late in the day, on the wavy pavement
const V S0=V(1.,.82,.5),S1=V(.96,.42,.5),CL=V(1.,.88,.74),G0=V(.12,.12,.14),G1=V(.98,.97,.94),HZ=V(1.,.8,.56),TN=V(1.02,1.,.98);
#elif PLACE==27 // Patagonia
const V S0=V(.86,.96,1.),S1=V(.22,.6,.95),CL=V(1.),G0=V(.5,.52,.16),G1=V(.92,.84,.38),HZ=V(.86,.94,.98),TN=V(1.);
#elif PLACE==28 // printed cloth
const V S0=V(.98,.72,.2),S1=V(.98,.72,.2),CL=V(1.),G0=V(.02,.36,.2),G1=V(.2,.66,.32),HZ=V(.3,.72,.4),TN=V(1.);
#elif PLACE==29 // a holiday made of colored powder
const V S0=V(1.,.93,.8),S1=V(1.,.7,.45),CL=V(1.),G0=V(.95,.62,.4),G1=V(1.,.9,.74),HZ=V(1.,.88,.78),TN=V(1.);
#elif PLACE==30 // paper flags across a square
const V S0=V(.7,.95,.96),S1=V(.08,.62,.78),CL=V(1.),G0=V(.68,.26,.16),G1=V(.95,.55,.36),HZ=V(.98,.82,.66),TN=V(1.);
#elif PLACE==31 // the woods in fall
const V S0=V(1.,.93,.76),S1=V(.42,.72,.93),CL=V(1.),G0=V(.52,.17,.05),G1=V(1.,.6,.16),HZ=V(1.,.86,.62),TN=V(1.02,1.,.97);
#elif PLACE==32 // space, with a waffle for a moon
const V S0=V(.6,.5,.9),S1=V(.22,.15,.48),CL=V(.55,.45,.85),G0=V(.36,.28,.62),G1=V(.72,.62,.95),HZ=V(.62,.52,.9),TN=V(1.);
#elif PLACE==34 // peach
const V S0=V(1.,.93,.84),S1=V(1.,.66,.55),CL=V(1.),G0=V(.92,.5,.42),G1=V(1.,.78,.62),HZ=V(1.,.88,.78),TN=V(1.);
#elif PLACE==35 // grape
const V S0=V(.93,.86,1.),S1=V(.55,.4,.92),CL=V(.96,.92,1.),G0=V(.4,.24,.7),G1=V(.72,.55,.95),HZ=V(.84,.74,1.),TN=V(1.);
#elif PLACE==36 // cherry
const V S0=V(1.,.9,.93),S1=V(.96,.42,.55),CL=V(1.),G0=V(.6,.06,.2),G1=V(.92,.26,.4),HZ=V(1.,.74,.8),TN=V(1.);
#elif PLACE==37 // lemon
const V S0=V(1.,1.,.86),S1=V(1.,.86,.3),CL=V(1.),G0=V(.82,.62,.06),G1=V(1.,.9,.36),HZ=V(1.,.97,.7),TN=V(1.);
#elif PLACE==38 // lagoon
const V S0=V(.86,1.,.97),S1=V(.2,.78,.76),CL=V(1.),G0=V(.02,.42,.46),G1=V(.2,.78,.7),HZ=V(.7,.97,.92),TN=V(1.);
#elif PLACE==39 // coal
const V S0=V(.8,.82,.86),S1=V(.36,.4,.48),CL=V(.9,.91,.94),G0=V(.16,.18,.22),G1=V(.42,.46,.52),HZ=V(.66,.7,.76),TN=V(1.);
#elif PLACE==40 // snow
const V S0=V(.95,.98,1.),S1=V(.62,.8,.98),CL=V(1.),G0=V(.78,.87,.97),G1=V(1.,1.,1.),HZ=V(.93,.97,1.),TN=V(1.);
#elif PLACE==41 // cocoa
const V S0=V(1.,.94,.86),S1=V(.86,.68,.52),CL=V(1.,.97,.92),G0=V(.34,.2,.13),G1=V(.66,.44,.3),HZ=V(.95,.82,.68),TN=V(1.);
#elif PLACE==42 // bluey
const V S0=V(.9,.95,1.),S1=V(.5,.62,1.),CL=V(1.),G0=V(.2,.3,.8),G1=V(.5,.64,1.),HZ=V(.78,.86,1.),TN=V(1.);
#elif PLACE==43 // pinky
const V S0=V(1.,.95,.9),S1=V(1.,.75,.5),CL=V(1.),G0=V(.9,.4,.5),G1=V(1.,.7,.72),HZ=V(1.,.88,.82),TN=V(1.);
#elif PLACE==44 // limey
const V S0=V(.98,1.,.8),S1=V(.7,.9,.4),CL=V(1.),G0=V(.3,.6,.1),G1=V(.75,.92,.35),HZ=V(.94,1.,.72),TN=V(1.);
#elif PLACE==46 // blue on blue, like the picture on the lightbox
const V S0=V(.72,.97,1.),S1=V(.04,.36,.82),CL=V(.9,1.,1.),G0=V(.02,.16,.44),G1=V(.12,.5,.86),HZ=V(.6,.92,1.),TN=V(1.);
#elif PLACE==51 // mint
const V S0=V(.92,1.,.96),S1=V(.36,.84,.68),CL=V(1.),G0=V(.08,.48,.38),G1=V(.5,.93,.74),HZ=V(.84,.98,.92),TN=V(1.);
#elif PLACE==52 // blueberry
const V S0=V(.9,.9,1.),S1=V(.42,.44,.86),CL=V(1.),G0=V(.2,.2,.56),G1=V(.6,.64,.97),HZ=V(.82,.84,1.),TN=V(1.);
#elif PLACE==53 // mango
const V S0=V(1.,.84,.52),S1=V(.92,.3,.44),CL=V(1.,.86,.74),G0=V(.56,.12,.34),G1=V(1.,.52,.46),HZ=V(1.,.72,.5),TN=V(1.);
#elif PLACE==54 // pickle
const V S0=V(.98,1.,.82),S1=V(.62,.88,.24),CL=V(1.),G0=V(.24,.46,.04),G1=V(.72,.92,.32),HZ=V(.93,1.,.68),TN=V(1.);
#elif PLACE==55 // butter
const V S0=V(1.,.99,.93),S1=V(1.,.86,.5),CL=V(1.),G0=V(.86,.62,.24),G1=V(1.,.92,.62),HZ=V(1.,.96,.82),TN=V(1.);
#elif PLACE==56 // oyster
const V S0=V(.9,.94,.97),S1=V(.4,.52,.62),CL=V(1.),G0=V(.2,.3,.38),G1=V(.6,.71,.79),HZ=V(.82,.88,.92),TN=V(1.);
#elif PLACE==57 // beet
const V S0=V(1.,.92,.95),S1=V(.93,.52,.7),CL=V(1.),G0=V(.66,.24,.42),G1=V(1.,.72,.83),HZ=V(1.,.85,.91),TN=V(1.);
#elif PLACE==58 // soda
const V S0=V(.84,.95,1.),S1=V(.1,.34,.72),CL=V(.94,.98,1.),G0=V(.06,.16,.46),G1=V(.34,.58,.94),HZ=V(.7,.88,1.),TN=V(1.);
#elif PLACE==60 // up only
const V S0=V(.87,1.,.92),S1=V(.08,.6,.4),CL=V(1.),G0=V(.04,.34,.2),G1=V(.34,.82,.46),HZ=V(.8,.98,.88),TN=V(1.);
#elif PLACE==61 // a rainbow, end to end
const V S0=V(.92,.98,1.),S1=V(.28,.68,1.),CL=V(1.),G0=V(.16,.5,.12),G1=V(.62,.9,.34),HZ=V(.88,.98,.94),TN=V(1.);
#elif PLACE==64 // reeds
const V S0=V(1.,1.,.84),S1=V(.46,.84,.56),CL=V(1.),G0=V(.02,.3,.26),G1=V(.24,.72,.56),HZ=V(.93,1.,.84),TN=V(1.);
#elif PLACE==68 // all of it
const V S0=V(1.),S1=V(.9,.9,.95),CL=V(1.),G0=V(.5,.28,.12),G1=V(.9,.62,.34),HZ=V(.96,.84,.7),TN=V(1.);
#elif PLACE==69 // purple
const V S0=V(.95,.9,1.),S1=V(.6,.4,.95),CL=V(1.),G0=V(.34,.14,.62),G1=V(.72,.5,1.),HZ=V(.88,.78,1.),TN=V(1.);
#elif PLACE==70 // orange
const V S0=V(1.,.95,.86),S1=V(1.,.62,.3),CL=V(1.),G0=V(.72,.3,.04),G1=V(1.,.7,.3),HZ=V(1.,.87,.68),TN=V(1.);
#elif PLACE==71 // red
const V S0=V(1.,.92,.9),S1=V(.95,.42,.42),CL=V(1.),G0=V(.62,.1,.12),G1=V(1.,.52,.48),HZ=V(1.,.8,.77),TN=V(1.);
#elif PLACE==72 // hearts
const V S0=V(1.,.9,.94),S1=V(1.,.46,.64),CL=V(1.),G0=V(.74,.14,.36),G1=V(1.,.6,.74),HZ=V(1.,.83,.9),TN=V(1.);
#elif PLACE==73 // payday
const V S0=V(.92,1.,.9),S1=V(.3,.78,.46),CL=V(1.),G0=V(.06,.42,.2),G1=V(.5,.88,.46),HZ=V(.84,1.,.86),TN=V(1.);
#elif PLACE==33 // loops, going out
const V S0=V(.32,.1,.13),S1=V(.07,.05,.08),CL=V(.3,.1,.13),G0=V(.1,.05,.07),G1=V(.3,.11,.13),HZ=V(.66,.24,.22),TN=V(1.);
#elif PLACE==24 // a coin for a sun
const V S0=V(1.,.93,.7),S1=V(.06,.42,.95),CL=V(1.),G0=V(.75,.34,.02),G1=V(1.,.78,.24),HZ=V(1.,.93,.7),TN=V(1.);
#elif PLACE==13 // the beach
const V S0=V(.84,.98,1.),S1=V(.12,.62,.94),CL=V(1.),G0=V(.93,.78,.52),G1=V(1.,.92,.72),HZ=V(.7,.95,.98),TN=V(1.);
#else
const V S0=V(.74,.92,1.),S1=V(.1,.46,.92),CL=V(1.),G0=V(.17,.58,.09),G1=V(.64,.88,.18),HZ=V(.75,.93,.98),TN=V(1.);
#endif
float sph(vec3 p,float r){return length(p)-r;}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/max(k1,1e-4);}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r;}
float cone(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(ra,rb,h);}
float tor(vec3 p,float a,float b){return length(vec2(length(p.xz)-a,p.y))-b;}
float cyl(vec3 p,float r,float h,float e){vec2 d=vec2(length(p.xz)-r+e,abs(p.y)-h+e);return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
vec2 un(vec2 a,vec2 b){return a.x<b.x?a:b;}
const vec3 H=vec3(0,.6,0),CA=vec3(.1,-.17,.38),CB=vec3(.5,-.2,.68); // the head; where the cigarette starts and ends
float buddy(vec3 p){ float b=ell(p-vec3(0,-.36,0),vec3(.47,.66,.4)); vec3 q=vec3(abs(p.x),p.yz),k=q-vec3(.43,-.33,.06); k.xy*=rot(-.3); b=smin(b,ell(k,vec3(.185,.4,.21)),.1); return smax(b,-(p.y+.84),.16); }
vec3 onHead(vec3 p){ vec3 q=p-H; q.yz*=rot(.1); return q; }
#ifdef FACE
// smiley: what's painted on it, as a depth, so eyes and mouth sit pressed in
float faceOf(vec3 q){ vec3 n=normalize(q); float x=atan(n.x,n.z),y=asin(clamp(n.y,-1.,1.)); vec2 e=vec2(abs(x)-.34,y-.24); float d;
#if FACE==0
  d=length(e/vec2(.1,.17))-1.; vec2 m=vec2(x,y+.02); float r=length(m)-.62; float arc=max(abs(r)-.05*smoothstep(.0,-.5,m.y),m.y+.16); d=min(d*.1,arc); d=min(d,length(vec2(abs(x)-.6,y+.2))-.06);
#elif FACE==1
  d=(length(e/vec2(.11,.15))-1.)*.1; d=min(d,(length(vec2(x,y+.34)/vec2(.17,.22))-1.)*.15);
#elif FACE==2
  vec2 c=e; c*=rot(.785); d=min(max(abs(c.x)-.035,abs(c.y)-.15),max(abs(c.y)-.035,abs(c.x)-.15)); vec2 m=vec2(x,y+.34+.05*sin(x*13.)); d=min(d,max(abs(m.y)-.04,abs(x)-.4));
#elif FACE==4 // asleep
  vec2 c=vec2(e.x,e.y+.02); d=max(abs(length(c-vec2(0.,.1))-.16)-.034,c.y-.03); d=min(d,(length(vec2(x,y+.3)/vec2(.075,.09))-1.)*.08);
#elif FACE==5 // not happy
  d=(length(e/vec2(.1,.13))-1.)*.1; vec2 b=e-vec2(-.02,.24); b*=rot(-.42); d=min(d,length(max(abs(b)-vec2(.16,.012),0.))-.03); vec2 m=vec2(x,y+.72); d=min(d,max(abs(length(m)-.42)-.04,-m.y+.24));
#elif FACE==6 // in love
  vec2 c=e/.2; c.x=abs(c.x); d=(length(vec2(c.x,c.y-.7*sqrt(c.x)+.2))-.78)*.16; vec2 m=vec2(x,y+.02); d=min(d,max(abs(length(m)-.6)-.05*smoothstep(.0,-.5,m.y),m.y+.18));
#elif FACE==7 // paid
  vec2 c=vec2(x-sign(x)*.34,y-.22); c/=1.05; vec2 k=c*(c.y<0.?-1.:1.); k.y=abs(c.y); d=max(abs(length(k-vec2(0.,.07))-.075)-.024,-(k.x+k.y-.05)*.7); d=min(d,max(abs(c.x)-.018,abs(c.y)-.21)); vec2 m=vec2(x,y+.02); d=min(d,max(abs(length(m)-.6)-.05*smoothstep(.0,-.5,m.y),m.y+.18));
#else
  d=max(-(y-.36),max(abs(abs(x)-.34)-.27,y-.4)); d=1.; vec2 g=vec2(abs(x)-.33,y-.2); d=min(d,length(max(abs(g)-vec2(.2,.1)+.07,0.))-.07); d=min(d,max(abs(y-.27)-.03,abs(x)-.2)); d=min(d,max(abs(y-.27)-.02,abs(x)-1.7)); vec2 m=vec2(x-.05,y+.02); float r=length(m)-.5; d=min(d,max(max(abs(r)-.045,m.y+.16),-x-.2));
#endif
  return n.z<-.2&&FACE!=3?1.:d; }
#endif
#if PLACE==7
float rock(vec3 p,vec3 c,vec3 s){ vec3 q=p-c; float y=clamp((q.y+s.y)/(2.*s.y),0.,1.); float step2=.07*smoothstep(.5,.44,y)+.12*smoothstep(.24,.12,y); vec2 e=vec2(length(max(abs(q.xz)-s.xz+.24,0.))-.24-step2-.045*ns(vec2(atan(q.x,q.z)*4.,1.))-.03*ns(q.xz*5.)-.02*sin(q.y*21.),abs(q.y)-s.y); return (min(max(e.x,e.y),0.)+length(max(e,0.)))*.7-.03; }
float cactus(vec3 p){ vec3 q=p-vec3(1.02,0.,-1.7); float a=atan(q.x,q.z); float d=cap(q,vec3(0,-.7,0),vec3(0,.36,0),.115); d=smin(d,cap(q,vec3(0,-.06,0),vec3(.27,-.03,0),.07),.05); d=smin(d,cap(q,vec3(.27,-.03,0),vec3(.29,.24,0),.07),.05); d=smin(d,cap(q,vec3(0,-.24,0),vec3(-.24,-.2,0),.065),.05); d=smin(d,cap(q,vec3(-.24,-.2,0),vec3(-.26,.06,0),.065),.05); return d-.009*sin(a*11.); }
#endif
float rbox(vec3 p,vec3 b,float e){ vec3 q=abs(p)-b+e; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-e; }
vec3 pose(vec3 p){ p-=vec3(0,.1,0); p.yz*=rot(.2); p.xz*=rot(-.5); return p; }
vec3 stack(vec3 p){ p-=vec3(0,.1,0); p.yz*=rot(-.42); p.xz*=rot(-.5); return p; }
vec3 lid(vec3 k){ vec3 c=vec3(0,.42,-.19); k-=c; k.yz*=rot(.98); return k+c; }
#ifndef FR
#define FR vec3(.78,.8,.86) // the frame
#define L1 vec3(.55,.0,.06)
#define L2 vec3(1.,.3,.02)
#define L3 vec3(1.,.86,.15)
#endif
#ifndef SIDE
#define SIDE vec3(.6,.06,.08)
#endif
#ifdef JAR
vec3 jar(vec3 p){ float b=.5-.5*cos(P*4.*PI); p-=vec3(0,.24+.05*b,0); p.xy*=rot(.07*sin(P*2.*PI)); return p; }
float fill(vec2 k){ return .13+.045*sin(k.x*4.2+P*2.*PI)+.02*sin(k.x*9.-P*4.*PI); }
#endif
// a koi, nose at +x and its back at +y. w: how far its tail swings, fl: 1 lays the tail flat, for one seen from above. How far, and which part
vec2 koi(vec3 k,float w,float fl){ k.z+=w*smoothstep(.3,-1.,k.x)*1.6; vec3 m=vec3(k.xy,abs(k.z)); float b=smin(ell(k-vec3(.2,0,0),vec3(.43,.345,.33)),ell(k-vec3(-.14,-.01,0),vec3(.5,.31,.26)),.2); b=smin(b,cone(k,vec3(-.35,0,0),vec3(-.74,.02,0),.17,.085),.16);
  vec2 d=vec2(b,75.); vec3 lp=k-vec3(.615,-.05,0); d.x=smin(d.x,length(vec2(length(lp.yz)-.05,lp.x))-.034,.035);
  vec3 u=k-vec3(-.74,.02,0); if(fl>.5) u=u.xzy; u.z+=.05*sin(u.x*8.); vec3 l=vec3(u.x,abs(u.y),u.z); l.xy*=rot(-.6); float f=ell(l-vec3(-.3,.0,0),vec3(.42,.21,.05)); f=smin(f,ell(u-vec3(-.03,0,0),vec3(.15,.1,.05)),.08);
  vec3 g=k-vec3(-.08,.31,0); g.xy*=rot(-.22); f=min(f,ell(g,vec3(.29,.17,.04))); vec3 s=m-vec3(.1,-.13,.26); s.xz*=rot(.75); s.yz*=rot(.5); f=min(f,ell(s-vec3(0,0,.17),vec3(.14,.036,.23))); d=un(d,vec2(f*.8,76.));
  d=un(d,vec2(sph(m-vec3(.39,.13,.225),.1),78.)); d=un(d,vec2(sph(m-vec3(.43,.14,.268),.071),77.)); return d; }
// the one in the picture: leaping when it's a long, diving when it's a short
#if HAT==31 || HAT==32
#ifndef YAW
#define YAW (HAT==31?-.38:-.6)
#endif
#ifndef PIT
#define PIT (HAT==31?.74:.6)
#endif
#define KS 1.06
#define KW (.085*sin(P*4.*PI+k.x*2.6))
vec3 koiAt(vec3 p){ vec3 k=p-vec3(.0,.5+.05*sin(P*2.*PI),0); 
#if HAT==31
  k.xz*=rot(YAW); k.xy*=rot(-PIT);
#else
  k.xz*=rot(YAW); k.xy*=rot(PIT);
#endif
  k/=KS; k.y+=.2*k.x*k.x-.05; return k; }
vec3 koiOut(vec3 k){ k.y-=.2*k.x*k.x-.05; k*=KS;
#if HAT==31
  k.xy*=rot(PIT); k.xz*=rot(-YAW);
#else
  k.xy*=rot(-PIT); k.xz*=rot(-YAW);
#endif
  return k+vec3(.0,.5+.05*sin(P*2.*PI),0); }
#endif
// two of them chasing each other round a ring, the way Zenex draws them. c: its middle
#if HAT==33
#ifndef RING
#define RING (H+vec3(0,.1,-.12))
#define RR .98
#define RS .9
#endif
vec2 duo(vec3 p){ vec3 q=p-RING; vec2 d=vec2(1e3,0.); float r=length(q.xy),a=atan(q.y,q.x); for(int i=0;i<2;i++){ float o=mod(a+P*2.*PI-float(i)*PI+PI,2.*PI)-PI; vec3 k=vec3(-o*RR,q.z,r-RR)/RS; vec2 f=koi(k,.05*sin(P*4.*PI+k.x*3.+float(i)*2.),1.); d=un(d,vec2(f.x*RS*.8,f.y+(i==0?0.:5.))); } return d; }
#endif
// a drink with a straw: how far, and which part. k: its own space, about 1.5 tall
vec2 cup(vec3 k){ float R0=.33+.09*k.y,w=smax(length(k.xz)-R0,abs(k.y)-.56,.07); w=smax(w,-smax(length(k.xz)-R0+.05,.42-k.y,.02),.015); vec2 d=vec2(w,56.); d=un(d,vec2(tor(k-vec3(0,.555,0),R0-.02,.03),58.)); return d; }
// a clear bag of water, tied at the top, with a koi in it: 85 the bag, 86 the string
#define SW (.07*sin(P*2.*PI))
vec2 bag(vec3 p){ vec3 k=p-vec3(0,.72,0); k.xy*=rot(SW); k+=vec3(0,.72,0); k.y+=.18; float an=atan(k.x,k.z); float b=ell(k-vec3(0,-.22,0),vec3(.56,.58,.42)); b=smax(b,-(k.y+.74),.1); b=smin(b,cone(k,vec3(0,.3,0),vec3(0,.62,0),.2,.055),.16); float top=smax(cone(k,vec3(0,.62,0),vec3(0,.98,0),.05,.3)+.02*sin(an*9.),k.y-.93,.02); top=max(top,-(cone(k,vec3(0,.64,0),vec3(0,1.04,0),.03,.3)+.02*sin(an*9.))); b=smin(b,top*.7,.03); vec2 d=vec2(b*.8,85.); d=un(d,vec2(tor(k-vec3(0,.62,0),.066,.03),86.)); return d; }
#ifdef JAR
#define SIP vec3(.56,-.42,.56) // where the drink is held
#else
#define SIP vec3(.5,-.6,.72)
#endif
#ifndef PS
#define PS 1.
#endif
#ifndef CP
#define CP vec3(.97,.96,.93) // the paper, and the filter
#define CF vec3(.86,.55,.2)
#endif
#ifndef JC
#define JC vec3(.36,.8,.16) // what's in it
#endif
#ifndef HC
#define HC vec3(.93,.12,.1) // a paper hat's color
#endif
#define PK8 (2.*PI/8.)
// A paper party hat, folded into points, a little wider at the top.
float paperHat(vec3 q){ vec3 u=q-vec3(0,.25,0); float a=atan(u.x,u.z)+PK8*.5,a2=mod(a,PK8)-PK8*.5,k=1.-abs(a2)/(PK8*.5),r=length(u.xz),t=.13+.33*k; float R0=.462+.15*max(u.y,0.)+.02*(k-.5); return max(abs(r-R0)-.012,max(u.y-t,-u.y-.1))*.6; }
float pumpkin(vec3 u){ float g=abs(cos(atan(u.x,u.z)*4.5)),l=length(u.xz); return (ell(u,vec3(.64,.53,.6))+.055*(1.-sqrt(g))*smoothstep(.02,.34,l)+.07*exp(-26.*l*l)*step(0.,u.y))*.7; }
float stalk(vec3 u){ return cone(u,vec3(0,.4,0),vec3(.05,.6,.0),.1,.07)-.012*sin(atan(u.x,u.z)*6.); }
// the B with two strokes: how far u is from its edge, u.y from -.6 to .6
float btc(vec2 u){ vec2 w=u*rot(-.22); float st=max(abs(w.x+.2)-.085,abs(w.y)-.44),e=min(abs(length((w-vec2(-.02,.21))*vec2(.8,1.))-.2)-.075,abs(length((w-vec2(.03,-.21))*vec2(.76,1.))-.22)-.075); e=max(e,-(w.x+.2)); return min(st,min(e,max(abs(abs(w.x+.02)-.1)-.045,abs(abs(w.y)-.52)-.1))); }
#ifdef WEAR
#ifdef JAR
#define WS 1.3
vec3 onWear(vec3 p){ return (jar(p)-vec3(0,-.2,0))/WS; }
vec3 offWear(vec3 q){ q=q*WS+vec3(0,-.2,0); q.xy*=rot(-.07*sin(P*2.*PI)); return q+vec3(0,.24+.05*(.5-.5*cos(P*4.*PI)),0); }
#elif defined(FACE)
#define WS 1.86
vec3 onWear(vec3 p){ vec3 q=p-vec3(0,.34+.05*sin(PO*2.*PI),0); q.xz*=rot(-SPIN); return q/WS; }
vec3 offWear(vec3 q){ q*=WS; q.xz*=rot(SPIN); return q+vec3(0,.34+.05*sin(PO*2.*PI),0); }
#else
#define WS 1.
#if HAT==9
vec3 onWear(vec3 p){ return onHead(p-vec3(0,UPS,0)); }
vec3 offWear(vec3 q){ q.yz*=rot(-.1); return q+H+vec3(0,UPS,0); }
#elif HAT==31 || HAT==32
#undef WS
#define WS .84
vec3 onWear(vec3 p){ vec3 k=koiAt(p)-vec3(.26,.03,0); return vec3(-k.z,k.y,k.x)*KS/WS; }
vec3 offWear(vec3 q){ q*=WS/KS; return koiOut(vec3(q.z,q.y,-q.x)+vec3(.26,.03,0)); }
#elif HAT==36
#undef WS
#define WS 1.34
vec3 onWear(vec3 p){ return onHead(p)/WS; }
vec3 offWear(vec3 q){ q*=WS; q.yz*=rot(-.1); return q+H; }
#else
vec3 onWear(vec3 p){ return onHead(p); }
vec3 offWear(vec3 q){ q.yz*=rot(-.1); return q+H; }
#endif
#endif
#endif
float HW=1e3; // how far the worn hat is, so only it gets drawn
#if PLACE==68 && !defined(CUT)
float fth(vec3 p,vec2 a,vec2 b,float ra,float rb,float z){ vec2 pa=p.xy-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.),d=length(pa-ba*h)-mix(ra,rb,h); vec2 w=vec2(d+.01,abs(p.z-z+.03*(d+.03)*0.)-.004); return min(max(w.x,w.y),0.)+length(max(w,0.))-.011; }
vec3 birdAt(vec3 p,int i){ float a=P*2.*PI; if(i==0){ p-=vec3(1.2,1.42+.05*sin(a+.6),-1.1); p.xy*=rot(-.16); p.xz*=rot(.3); return p/.74; } p-=vec3(-1.34,1.62+.04*sin(a+2.6),-2.1); p.xy*=rot(.2); p.xz*=rot(-.42); return p/.56; }
vec3 wingAt(vec3 p,float f){ vec3 w=vec3(abs(p.x),p.yz)-vec3(.1,.13,-.04); w.xy*=rot(f); w.xy*=rot(f*.7*smoothstep(.2,1.1,w.x)); w.z+=.2*w.x*w.x; return w; }
vec2 bird(vec3 p,float f){ float B=length(p-vec3(0,.22,0))-1.42; if(B>.12) return vec2(B,170.); vec3 m=vec3(abs(p.x),p.yz),w=wingAt(p,f); float d1=1e3,d2=1e3;
  for(int i=0;i<7;i++){ float g=float(i)/6.,a=mix(1.02,-.72,g),l=.6-.16*g*g-.1*(1.-g)*(1.-g); vec2 r0=vec2(.6-.05*g,.34-.05*g); d1=min(d1,fth(w,r0,r0+l*vec2(cos(a),sin(a)),.045,.05-.012*(1.-g),-.05+.011*float(i))); }
  for(int i=0;i<6;i++){ float g=float(i)/5.; vec2 r0=vec2(mix(.52,.02,g),mix(.3,.0,g)); float a=mix(-.86,-1.42,g); d1=min(d1,fth(w,r0,r0+mix(.46,.3,g)*vec2(cos(a),sin(a)),.05,.056,.02+.009*float(i))); }
  for(int i=0;i<8;i++){ float g=float(i)/7.; vec2 r0=g<.4?mix(vec2(.68,.4),vec2(.56,.3),g/.4):mix(vec2(.56,.3),vec2(.06,.0),(g-.4)/.6); float a=mix(.35,-1.35,smoothstep(0.,.75,g)); d2=min(d2,fth(w,r0,r0+.2*vec2(cos(a),sin(a)),.05,.055,.062+.006*float(i))); }
  float arm=smin(cone(w,vec3(0,0,.03),vec3(.36,.24,.05),.1,.07),cone(w,vec3(.36,.24,.05),vec3(.66,.38,.03),.07,.045),.05); float bd=ell(p-vec3(0,-.02,0),vec3(.165,.31,.17)); bd=smin(bd,arm,.08); bd=smin(bd,cone(m,vec3(.08,-.2,.05),vec3(.1,-.36,.15),.085,.045),.05);
  vec2 d=vec2(bd,170.); d=un(d,vec2(d2,171.)); d=un(d,vec2(d1,172.));
  float tl=1e3; for(int i=0;i<4;i++){ float g=float(i),a=-1.57+.17*g+.06; tl=min(tl,fth(vec3(m.x,p.y,p.z),vec2(.015*g,-.24),vec2(.015*g,-.24)+.36*vec2(cos(a),sin(a)),.035,.06,-.05-.012*g)); } d=un(d,vec2(tl,173.));
  vec3 h=p-vec3(0,.36,.1); h.xz*=rot(-.62); h.yz*=rot(.08); vec3 hm=vec3(abs(h.x),h.yz); float hd=smin(ell(h,vec3(.108,.112,.135)),cone(p,vec3(0,.12,.03),vec3(0,.33,.08),.178,.1),.07); float fr=.012*sin(atan(p.x,p.z)*11.)*smoothstep(.22,.05,p.y); hd=max(hd,.08+fr*3.-p.y); hd=smin(hd,cone(hm,vec3(.06,.075,.02),vec3(.052,.052,.125),.035,.02),.02); d=un(d,vec2(hd,173.));
  float bk=smin(cone(h,vec3(0,.0,.1),vec3(0,.005,.2),.06,.05),cone(h,vec3(0,.005,.2),vec3(0,-.1,.262),.05,.006),.03); d=un(d,vec2(bk,174.)); d=un(d,vec2(ell(hm-vec3(.092,.03,.068),vec3(.02,.024,.026)),175.));
  float ft=cap(m,vec3(.1,-.36,.15),vec3(.1,-.43,.2),.03); for(int i=0;i<3;i++){ float g=float(i)-1.; ft=min(ft,cone(m,vec3(.1,-.43,.2),vec3(.1+.065*g,-.47,.3-.02*abs(g)),.027,.018)); ft=min(ft,cone(m,vec3(.1+.065*g,-.47,.3-.02*abs(g)),vec3(.1+.07*g,-.54,.31),.02,.004)); } d=un(d,vec2(ft,174.)); d.x*=.86; return d; }
vec3 gunAt(vec3 p,float s){ p-=vec3(0,.42,-.62+.05*s); p.x*=s; p.xy*=rot(-.74); return p/1.12; }
vec2 gun(vec3 q){ float B=rbox(q,vec3(1.25,.28,.1),.05); if(B>.1) return vec2(B,170.); vec2 d=vec2(cap(q,vec3(-.1,.045,0),vec3(1.12,.045,0),.027),180.); d=un(d,vec2(length(vec2(length(q.yz-vec2(.045,0.))-.024,max(abs(q.x-1.12)-.03,0.)))-.01,180.)); d=un(d,vec2(rbox(q-vec3(1.04,.085,0),vec3(.025,.022,.008),.006),180.));
  vec3 z=vec3(q.xy,q.z*1.35); float wd=cone(z,vec3(.0,.0,0),vec3(.74,.012,0),.052,.036); float st=smin(cone(z,vec3(-.26,-.005,0),vec3(-.5,-.09,0),.045,.05),cone(z,vec3(-.5,-.09,0),vec3(-.94,-.17,0),.052,.115),.05); st=smax(st,-(q.x+1.0-.12*q.y),.02); d=un(d,vec2(min(wd,st)*.74,181.)); d=un(d,vec2(rbox(q-vec3(-.15,.015,0),vec3(.17,.06,.036),.018),182.)); d=un(d,vec2(rbox(q-vec3(-1.0,-.175,0),vec3(.018,.12,.045),.014),182.));
  d=un(d,vec2(length(vec2(length(vec2((q.x+.2)*.62,q.y+.085))-.055,q.z))-.013,182.)); d=un(d,vec2(cap(q,vec3(-.29,.06,0),vec3(-.34,.115,0),.017),180.)); for(int i=0;i<2;i++){ float x0=i==0?.36:.7; d=un(d,vec2(rbox(q-vec3(x0,.022,0),vec3(.022,.064,.05),.02),182.)); } return d; }
vec3 jetTo(int i){ float s=-4.4+13.6*P; vec2 o=i==0?vec2(0.):i==1?vec2(-.78,.4):vec2(-.86,-.36); return vec3(s+o.x,1.98+.1*s+o.y,-4.+.25*float(i)); }
vec3 jetAt(vec3 p,int i){ p-=jetTo(i); p.xy*=rot(.1); p.yz*=rot(-.85-.25*sin(P*2.*PI)); return p/.84; }
vec2 jet(vec3 q){ float B=length(q)-.72; if(B>.1) return vec2(B,183.); vec3 z=vec3(q.xy,abs(q.z)); float b=smin(cone(q,vec3(.6,-.01,0),vec3(.12,0,0),.006,.072),cone(q,vec3(.12,0,0),vec3(-.42,0,0),.072,.06),.03); b=smin(b,rbox(q-vec3(-.02,-.035,0),vec3(.2,.045,.085),.035),.03); vec2 d=vec2(b,183.);
  float w=max(max(dot(q.xz*vec2(1.,sign(q.z))-vec2(.16,.05),vec2(.8,.6)),-(q.x+.24)),max(z.z-.44,abs(q.y)-.012)),tl=max(max(dot(q.xz*vec2(1.,sign(q.z))-vec2(-.3,.04),vec2(.8,.6)),-(q.x+.52)),max(z.z-.24,abs(q.y)-.01)); d=un(d,vec2(min(w,tl)*.9,184.)); vec3 k=z-vec3(0,.03,.06); k.yz*=rot(-.4); d=un(d,vec2(max(max(dot(k.xy-vec2(-.2,0.),vec2(.8,.6)),-(q.x+.5)),max(k.y-.25,abs(k.z)-.01))*.9,184.)); d=un(d,vec2(ell(q-vec3(.24,.062,0),vec3(.14,.045,.042)),178.)); d=un(d,vec2(cyl((q-vec3(-.44,0,0)).yxz,.055,.05,.012),180.)); d=un(d,vec2(cone(q,vec3(-.46,0,0),vec3(-.78-.07*sin(P*40.*PI),0,0),.046,.004),185.)); return d; }
vec2 usa(vec3 p){ float a=P*2.*PI; vec2 d=vec2(1e3,170.); for(int i=0;i<2;i++){ vec2 e=bird(birdAt(p,i),.2*sin(a+float(i)*2.4)-.04); d=un(d,vec2(e.x*(i==0?.74:.56),e.y+(i==0?0.:100.))); } vec2 k; for(int i=0;i<2;i++){ float s=i==0?1.:-1.; k=gun(gunAt(p,s)); d=un(d,vec2(k.x*1.12,k.y+(i==0?0.:100.))); } for(int i=0;i<3;i++){ k=jet(jetAt(p,i)); d=un(d,vec2(k.x*.84,k.y+100.*float(i)*step(182.5,k.y)*step(k.y,184.5))); } return d; }
#endif
#if HAT==60
vec3 coin(vec3 p){ p-=vec3(0,.02,0); p.xy*=rot(-.1); p.yz*=rot(-.12); p.xz*=rot(P*2.*PI); return p; }
float bite(vec3 k){ return min(min(length(k.xy-vec2(.2,.61))-.18,length(k.xy-vec2(.42,.45))-.215),min(length(k.xy-vec2(.6,.59))-.3,length(k.xy-vec2(.62,.2))-.19)); }
#endif
vec2 map(vec3 p){ vec2 d=vec2(1e3,0.);
#if PLACE==68 && !defined(CUT)
  d=usa(p);
#endif
#if PLACE==7 && !defined(CUT)
  d=un(d,vec2(min(rock(p,vec3(-1.75,.15,-5.4),vec3(.62,.95,.5)),min(rock(p,vec3(2.25,-.05,-6.2),vec3(.5,.72,.4)),rock(p,vec3(-3.1,-.2,-6.6),vec3(.8,.5,.5)))),40.));
  d=un(d,vec2(cactus(p),41.));
#endif

#ifdef FACE
  vec3 q=p-vec3(0,.34+.05*sin(PO*2.*PI),0); q.xz*=rot(-SPIN); float f=faceOf(q); d=un(d,vec2(sph(q,.8)+.022*smoothstep(.02,-.03,f),1.));
#else
#if defined(BARE)
  vec3 q=p;
#elif HAT==31 || HAT==32
  vec3 q=koiAt(p); { vec3 k=q; vec2 f=koi(k,KW,0.); d=un(d,vec2(f.x*KS*.8,f.y)); }
#elif defined(JAR)
  vec3 q=jar(p); { float b=rbox(q,vec3(.6,.54,.45),.27); b=smin(b,cyl(q-vec3(0,.56,0),.37,.12,.04),.1); d=un(d,vec2(b,60.)); d=un(d,vec2(tor(q-vec3(0,.63,0),.355,.075),61.)); 
#if BK==4 && !defined(BALD) // on fire, where the cork was
    { vec3 k=q-vec3(0,.68,0); float w=.07*sin(k.y*7.-P*4.*PI)*smoothstep(0.,.5,k.y); k.x+=w; float fl=cone(k,vec3(0,.1,0),vec3(0,.72,0),.23,.01); vec3 s=k-vec3(.17,0,.03); s.x+=.05*sin(k.y*9.-P*4.*PI+2.); fl=smin(fl,cone(s,vec3(0,.05,0),vec3(.04,.42,0),.13,.01),.05); s=k-vec3(-.17,0,.02); s.x+=.05*sin(k.y*9.-P*4.*PI+4.); fl=smin(fl,cone(s,vec3(0,.05,0),vec3(-.05,.5,0),.13,.01),.05); d=un(d,vec2(fl*.7,152.)); }
#elif BK==3 && !defined(BALD) // snowed on, and dripping
    { float sn=ell(q-vec3(.02,.74,0),vec3(.4,.2,.38)); sn=smin(sn,ell(q-vec3(-.05,.88,.02),vec3(.25,.16,.24)),.1); d=un(d,vec2(sn-.012*ns(q.xz*9.),132.)); float ic=1e3; for(int i=0;i<9;i++){ float j=float(i),a=j*.7+.35; vec3 o=vec3(sin(a)*.38,.6,cos(a)*.38); ic=min(ic,cone(q,o,o-vec3(0,.16+.2*h1(vec2(j,3.)),0)+vec3(sin(a),0,cos(a))*.03,.055,.006)); } d=un(d,vec2(ic*.9,153.)); }
#else
    d=un(d,vec2(cyl(q-vec3(0,.79,0),.27+.05*q.y,.17,.05),62.));
#endif
    
    float wv=.35*sin(P*4.*PI); vec3 e1=vec3(-.98,.16,.2),h1a=vec3(-1.16+.12*wv,.56,.3),e2=vec3(.92,-.3,.22),h2=vec3(.66,-.4,.5); d=un(d,vec2(min(min(cap(q,vec3(-.56,-.02,.1),e1,.05),cap(q,e1,h1a,.05)),min(cap(q,vec3(.56,-.04,.1),e2,.05),cap(q,e2,h2,.05))),63.));
    vec3 g=q-h1a; g.xy*=rot(-.3*wv); float gl=ell(g-vec3(0,.05,0),vec3(.15,.16,.1)); gl=smin(gl,cap(g,vec3(-.04,.1,0),vec3(-.13,.33,0),.052),.04); gl=smin(gl,cap(g,vec3(.04,.1,0),vec3(.09,.34,0),.052),.04); gl=smin(gl,cap(g,vec3(.1,.0,.03),vec3(.17,.09,.08),.05),.04); gl=min(gl,sph(q-h2,.155)); d=un(d,vec2(gl,64.));
    vec3 f=vec3(abs(p.x)-.3,p.y+.4,p.z-.2)/1.22; d=un(d,vec2(cap(p,vec3(sign(p.x)*.27,-.38,.02),vec3(sign(p.x)*.24,-.1,.02),.055),63.)); f.xz*=rot(-.3); float sh1=smax(ell(f,vec3(.2,.17,.29)),-(f.y+.05),.03); d=un(d,vec2(sh1*1.22,65.)); d=un(d,vec2(rbox(f+vec3(0,.075,0),vec3(.2,.045,.29),.044)*1.22,64.)); }
#else
#if HAT==9
  p.y-=UPS;
#endif
#if HAT==26 // a drop of water
  { vec3 k=onHead(p); float wb=.03*sin(P*2.*PI); float hd=sph(k,.43);
#ifndef BALD
    hd=smin(hd,cone(k,vec3(0,.16,0),vec3(.07+wb,.86,0),.33,.012),.12);
#endif
    d=un(d,vec2(min(buddy(p),hd),1.)); for(int i=0;i<LOOSE(9);i++){ float g=float(i),a=g*.698+.2,u=fract(P+h1(vec2(g,3.))),rr=.52+.34*u; d=un(d,vec2(ell(p-vec3(cos(a)*rr,-.62+1.5*u*(1.-u)*(.7+.6*h1(vec2(g,5.))),sin(a)*rr*.8+.05),vec3(.05,.062,.05)*(1.-.5*u)),1.)); } }
#else
  d=un(d,vec2(min(buddy(p),sph(p-H,.43)),1.));
#endif
  vec3 q=onHead(p);
#endif
#endif
#if HAT==27 // Ben: long hair round a bald top, little round glasses, a ruffle
  { vec3 k=vec3(abs(q.x),q.y,q.z); float w=.018*sin(q.y*24.+k.x*9.)+.012*sin(atan(q.x,q.z)*26.); float h=ell(k-vec3(.37,-.16,-.06),vec3(.17,.44,.3)); h=smin(h,ell(k-vec3(.4,-.5,.04),vec3(.17,.16,.24)),.1); h=smin(h,ell(q-vec3(0,-.08,-.24),vec3(.47,.52,.3)),.12); h=smax(h,-ell(q-vec3(0,.16,.42),vec3(.36,.6,.5)),.06); d=un(d,vec2((h+w)*.7,66.));
    vec3 g=vec3(abs(q.x)-.165,q.y-.02,q.z-.425); g.xz*=rot(-.32); d=un(d,vec2(length(vec2(length(g.xy)-.115,g.z))-.017,67.)); d=un(d,vec2(cap(vec3(abs(q.x),q.y,q.z),vec3(0,.055,.465),vec3(.06,.04,.46),.014),67.)); d=un(d,vec2(cap(vec3(abs(q.x),q.y,q.z),vec3(.28,.03,.39),vec3(.42,.05,.1),.013),67.));
    for(int i=0;i<LOOSE(6);i++){ float j=float(i),y=fract(P+h1(vec2(j,2.))),sd=mod(j,2.)<.5?-1.:1.; vec3 u=p-vec3(sd*(.62+.42*h1(vec2(j,7.)))+.12*sin(y*7.+j),1.75-2.5*y,-.1+.62*h1(vec2(j,4.))); u.xz*=rot(j*1.3+y*2.); u.xy*=rot(.7*sin(y*9.+j)); u.yz*=rot(.8+.6*sin(y*7.+j*2.)); float bd=rbox(u,vec3(.23,.012,.1),.01)*.8; if(bd<d.x) d=vec2(bd,70.+j); }
    float c=1e3; for(int i=0;i<3;i++){ float j=float(i); vec3 u=p-vec3(.0,.13-.13*j,.33+.035*j); u.y+=.02*sin(u.x*38.+j*2.); c=smin(c,ell(u,vec3(.17-.02*j,.075,.09)),.03); } d=un(d,vec2(c*.8,64.)); }
#endif
#if HAT==10 // hair on end
  { float e=1e3; for(int i=0;i<15;i++){ float f=float(i),a=f*2.399963+.4,k=sqrt((f+.5)/15.)*1.18; vec3 dir=normalize(vec3(cos(a)*sin(k),cos(k)+.12,sin(a)*sin(k))); float l=.42+.16*h1(vec2(f,2.))+.03*sin(P*2.*PI*2.+f*1.7); e=smin(e,cone(q,dir*.26,dir*(.38+l),.15,.008),.05); } d=un(d,vec2(e,42.)); }
#endif
#if HAT==34
  { float tug=.03*sin(P*4.*PI)+.015*sin(P*8.*PI),h=clamp((p.y+.4)/1.9,0.,1.); vec3 a0=vec3(.34,-.4,.5),a1=vec3(1.16,1.5+tug,.5); vec3 pr=p; pr.x+=.17*sin(h*PI); d=un(d,vec2(cone(pr,a0,a1,.036,.013)*.75,89.)); d=un(d,vec2(sph(p-vec3(.3,-.27,.5),.115),1.));
#ifndef WEAR
    vec3 f=vec3(1.14,.62+tug*1.6,.5); d=un(d,vec2(cap(p,a1,f+vec3(0,.1,0),.007)*.7,90.)); { vec3 e=p-f-vec3(-.07,.02,0); e.y=max(e.y,0.)+min(e.y,0.); float hk=length(vec2(length(e.xy)-.07,e.z))-.014; hk=p.y>f.y+.02?1e3:hk; d=un(d,vec2(min(hk,cap(p,f+vec3(0,.12,0),f+vec3(0,.02,0),.014)),90.)); }
    vec3 k=p-f+vec3(.02,.05,0); k.xy*=rot(-PI*.5+.16*sin(P*4.*PI)); k.x+=.36; k/=.6; vec2 q8=koi(k,.13*sin(P*8.*PI+k.x*3.),0.); d=un(d,vec2(q8.x*.6*.75,q8.y));
#endif
  }
#endif
#if HAT==34 && !defined(BALD)
  { vec3 u=q-vec3(0,.24,0); u.yz*=rot(-.06); vec3 v=u; v.y+=.16*dot(v.xz,v.xz)-.03; float br=smax(ell(v,vec3(.8,.055,.74)),-1.,.01),cr=ell(u-vec3(0,.1,0),vec3(.42,.4,.4)); cr=smax(cr,u.y-.38,.09); cr=smax(cr,-ell(u-vec3(0,.52,0),vec3(.12,.2,.34)),.08); d=un(d,vec2(smin(br*.7,cr,.06),97.)); d=un(d,vec2(length(vec2(length(u.xz*vec2(1.,1.05))-.425,(u.y-.09)*.55))-.03,98.)); }
#endif
#if HAT==36 // Stroopy: a tall soft block of a helmet, a visor a little wider than it, and a waffle in his hand
  { d=un(d,vec2(rbox(q-vec3(0,.04,0),vec3(.55,.5,.47),.38),93.)); d=un(d,vec2(rbox(q-vec3(0,-.04,.07),vec3(.615,.27,.47),.255),94.));
#ifndef BALD
    float sw=.05*sin(P*2.*PI); d=un(d,vec2(cap(q,vec3(0,.5,0),vec3(sw,.76,0),.034),96.)); d=un(d,vec2(sph(q-vec3(sw*1.15,.83,0),.115),95.));
#endif
#ifndef WEAR
    float wv=.05*sin(P*4.*PI); vec3 hd=vec3(-.72,.04+wv,.42); d=un(d,vec2(cap(p,vec3(-.4,-.3,.1),hd,.1),95.)); d=un(d,vec2(sph(p-hd,.135),93.)); vec3 k=p-hd-vec3(-.02,.27,.05); k.xz*=rot(.25); float wf=cyl(k.xzy,.25,.045,.03); wf=max(wf,-(length(k.xy-vec2(-.17,.22))-.11)); d=un(d,vec2(wf*.9,146.));
#endif
  }
#endif
#if HAT==42 // a wizard
  { float a=atan(p.x,p.z); vec3 k=q; float b=ell(k-vec3(0,-.26,.2),vec3(.36,.3,.28)); b=smin(b,cone(k,vec3(0,-.34,.3),vec3(.03*sin(P*2.*PI),-1.06,.46),.27,.05),.12); b-=.016*sin(k.x*34.+2.*sin(k.y*7.)); vec3 m=vec3(abs(k.x),k.yz); b=smin(b,ell(m-vec3(.13,-.08,.42),vec3(.17,.065,.08)),.03); b=min(b,ell(m-vec3(.17,.13,.4),vec3(.11,.045,.06))); d=un(d,vec2(b*.75,132.)); d=un(d,vec2(sph(k-vec3(0,.0,.45),.075),1.));
    vec3 hd=vec3(-.76,-.12,.34); d=un(d,vec2(sph(p-hd,.125),1.)); d=un(d,vec2(cap(p,vec3(-.76,-1.,.34),vec3(-.76,.98,.34),.042)-.01*sin(p.y*17.),89.)); vec3 o=p-vec3(-.76,1.22,.34); d=un(d,vec2(sph(o,.17),151.)); vec3 cl=o; float ca=atan(cl.x,cl.z)-.4,cs=2.*PI/3.; ca=mod(ca+cs*.5,cs)-cs*.5; float cr=length(cl.xz); vec3 c3=vec3(cr*sin(ca),cl.y,cr*cos(ca)); d=un(d,vec2(min(cap(c3,vec3(0,-.27,0),vec3(0,-.12,.19),.028),cap(c3,vec3(0,-.12,.19),vec3(0,.07,.17),.022)),89.)); }
#endif
#if HAT>=46 && HAT<=50 // animals: eyes, and what goes with them
  { vec3 m=vec3(abs(q.x),q.yz); float bk=1.-.9*exp(-pow((P-.6)/.035,2.));
#if HAT==46 // bull
    float hn=smin(cone(m,vec3(.3,.27,0),vec3(.56,.3,.02),.115,.095),cone(m,vec3(.56,.3,.02),vec3(.6,.62,.1),.095,.012),.12); d=un(d,vec2(hn*.9,162.)); vec3 k=m-vec3(.47,.1,-.02); k.xy*=rot(.5+.1*sin(P*4.*PI)); d.x=min(d.x,ell(k,vec3(.15,.07,.055)));
    d=un(d,vec2(ell(q-vec3(0,-.17,.3),vec3(.27,.17,.215)),160.)); d=un(d,vec2(ell(m-vec3(.125,-.13,.485),vec3(.03,.022,.02)),167.)); k=q-vec3(0,-.21,.5); k.yz*=rot(.3+.16*sin(P*4.*PI)); d=un(d,vec2(length(vec2(length(k.xy-vec2(0,-.05))-.075,k.z))-.021,163.));
    d=un(d,vec2(ell((m-vec3(.165,.09,.385))/vec3(1.,bk,1.),vec3(.045,.055,.04))*.6,167.));
#elif HAT==47 // bear
    float ea=min(sph(m-vec3(.31,.33,-.02),.155),1.); d.x=smin(d.x,ea,.05); d=un(d,vec2(ell(m-vec3(.315,.335,.1),vec3(.085,.085,.055)),160.)); d=un(d,vec2(ell(q-vec3(0,-.14,.34),vec3(.21,.155,.17)),160.)); d=un(d,vec2(ell(q-vec3(0,-.07,.5),vec3(.075,.052,.045)),167.)); d=un(d,vec2(ell((m-vec3(.16,.08,.39))/vec3(1.,bk,1.),vec3(.045,.055,.04))*.6,167.));
#else // frog
    d.x=smin(d.x,sph(m-vec3(.215,.33,.12),.17),.06); vec3 k=m-vec3(.22,.355,.2); d=un(d,vec2(sph(k,.125),161.)); d=un(d,vec2(ell((k-vec3(.0,.0,.1))/vec3(1.,bk,1.),vec3(.06,.062,.04))*.7,167.));
#endif
  }
#endif
#if HAT==44 && !defined(BALD) // a trucker hat
  { float cr=ell(q-vec3(0,.1,-.03),vec3(.476,.46,.476)); cr=smin(cr,ell(q-vec3(0,.21,.09),vec3(.4,.455,.4)),.09); cr=smax(cr,.135+.05*q.z-q.y,.025); d=un(d,vec2(cr*.85,154.)); vec3 u=q-vec3(0,.2,.4); u.y+=.62*u.x*u.x+.16*u.z; float br=ell(u,vec3(.415,.034,.4)); br=smax(br,-(q.z-.2),.03); d=un(d,vec2(br*.62,155.)); d=un(d,vec2(ell(q-vec3(0,.655,.05),vec3(.045,.028,.045)),155.)); }
#endif
#if HAT==37 // round and round: the loop and its three dots
  { vec3 u=p-H-vec3(0,.04,-.3); u.xy*=rot(-P*2.*PI-.75); float a=atan(u.x,u.y),s=a<0.?-1.:1.,a2=s*max(abs(a),.64); d=un(d,vec2(length(vec3(u.xy-.78*vec2(sin(a2),cos(a2)),u.z))-.095,99.)); d=un(d,vec2(sph(vec3(u.xy-.78*vec2(sin(s*.47),cos(.47)),u.z),.078),99.)); d=un(d,vec2(sph(u-vec3(0,.78,0),.108),99.)); }
#endif
#if HAT==39 // confetti
  for(int i=0;i<LOOSE(12);i++){ float j=float(i),y=fract(P+h1(vec2(j,2.))),sd=mod(j,2.)<.5?-1.:1.; vec3 k=p-vec3(sd*(.62+.6*h1(vec2(j,7.)))+.08*sin(y*7.+j),1.9-2.6*y,-.2+.8*h1(vec2(j,4.))); k.xz*=rot(j*1.3+y*8.); k.yz*=rot(j+y*11.); float cf=rbox(k,vec3(.07,.012,.045),.008)*.8; if(cf<d.x) d=vec2(cf,120.+mod(j,3.)); }
#endif
#if HAT==38 // dressed for it
#ifndef BALD
  { vec3 u=q-vec3(0,.12,0); float a=atan(u.x,u.z); float dm=ell(u,vec3(.475,.47,.475))-.012*sin(a*26.); dm=smax(dm,-(u.y+.02),.03); d=un(d,vec2(dm*.85,102.)); float bd=rbox(vec3(length(u.xz)-.455,u.y-.03,0.),vec3(.045,.085,.5),.04)-.01*sin(a*34.); d=un(d,vec2(bd*.8,103.)); vec3 k=u-vec3(0,.54,0); d=un(d,vec2((sph(k,.135)-.022*sin(k.x*44.)*sin(k.y*44.)*sin(k.z*44.))*.6,103.)); }
#endif
  { float a=atan(p.x,p.z); vec3 u=p-vec3(0,.17+.03*sin(a*2.),.02); float sc=length(vec2(length(u.xz*vec2(1.,1.08))-.34,u.y*.85))-.125; float tl=rbox(p-vec3(.2,-.16,.42)-vec3(.06*p.y,0,0),vec3(.1,.26,.045),.04); d=un(d,vec2(smin(sc,tl,.05)*.85,101.));
    for(int i=0;i<LOOSE(9);i++){ float j=float(i),y=fract(P+h1(vec2(j,2.))),sd=mod(j,2.)<.5?-1.:1.; vec3 k=p-vec3(sd*(.6+.62*h1(vec2(j,7.)))+.14*sin(y*7.+j),1.9-2.6*y,-.2+.8*h1(vec2(j,4.))); k.xz*=rot(j*1.3+y*5.); k.xy*=rot(.9*sin(y*8.+j)); k.yz*=rot(.8*sin(y*7.+j*2.)); float lf=ell(k,vec3(.105,.014,.066))*.8; if(lf<d.x) d=vec2(lf,110.+j); } }
#endif
#if HAT==33 && !defined(WEAR)
  d=un(d,duo(p));
#endif
#if HAT==12 && !defined(WEAR) // two goldfish going round
  for(int i=0;i<2;i++){ float a=-P*2.*PI+float(i)*PI+.5; vec3 k=q-vec3(cos(a)*.9,-.2+.42*float(i)+.05*sin(a*2.),sin(a)*.66); k.xz*=rot(a+PI*.5); k/=1.55; k.z+=.03*sin(P*8.*PI+k.x*9.)*smoothstep(.1,-.25,k.x); float b=ell(k,vec3(.15,.1,.062)); vec3 u=k-vec3(-.2,0,0); b=smin(b,ell(u-vec3(-.02,.045,0),vec3(.085,.05,.016)),.03); b=smin(b,ell(u-vec3(-.02,-.045,0),vec3(.085,.05,.016)),.03); b=smin(b,ell(k-vec3(0,.1,0),vec3(.075,.05,.014)),.03); d=un(d,vec2(b*.85,47.)); d=un(d,vec2(sph(vec3(k.xy,abs(k.z))-vec3(.095,.022,.048),.017),48.)); }
#endif
#if HAT==11 // shades and a cigarette
  { vec2 k=vec2(abs(q.x),q.y-.07); vec2 e=abs(k-vec2(.185,-.01-.05*k.x))-vec2(.125,.085)+.055; float g=length(max(e,0.))+min(max(e.x,e.y),0.)-.055; g=min(g,length(max(abs(k-vec2(0,.035))-vec2(.1,.012),0.))-.012); g=min(g,max(length(max(abs(k-vec2(.35,.035))-vec2(.12,.012),0.))-.012,-q.z-.12)); if(q.z<-.12) g=1.; g=smax(g,abs(length(q)-.455)-.022,.02); d=un(d,vec2(g*.8,43.)); d=un(d,vec2(cap(q,CA,CB,.04),44.)); }
#endif
#if HAT==0 // propeller
  float dome=smax(ell(q,vec3(.475,.52,.475)),-(q.y-.09),.03),an=atan(q.x,q.z); dome-=.012*smoothstep(.0,.12,abs(sin(an*3.))); d=un(d,vec2(dome,2.));
  vec3 b=q-vec3(0,.1,0); b.y+=.32*b.x*b.x+.1*max(b.z-.3,0.); d=un(d,vec2(smax(ell(b-vec3(0,0,.36),vec3(.4,.05,.44)),-(length(b.xz)-.42),.02)*.8,3.));
  d=un(d,vec2(sph(q-vec3(0,.53,0),.055),5.)); d=un(d,vec2(cap(q,vec3(0,.5,0),vec3(0,.68,0),.018),5.));
  vec3 w=q-vec3(0,.69,0); w.xz*=rot(-P*PI*PS); float s=sign(w.x); w.x=abs(w.x); w.yz*=rot(.5*s); d=un(d,vec2(ell(w-vec3(.23,0,0),vec3(.24,.022,.085))*.8,4.)); d=un(d,vec2(sph(q-vec3(0,.7,0),.045),2.5));
#elif HAT==1 // crown, turning
  q-=vec3(0,.33,0); q.xz*=rot(P*2.*PI/5.); float a=atan(q.x,q.z),k=2.*PI/5.,a2=mod(a+k*.5,k)-k*.5,r=length(q.xz),t=.12+.24*(1.-abs(a2)/(k*.5)); float R0=.36+.09*max(q.y,0.); float c=max(abs(r-R0)-.028,max(q.y-t,-q.y-.09)); d=un(d,vec2(c*.6,5.)); d=un(d,vec2(length(vec2(r-.375,q.y+.07))-.045,5.)); vec3 u=vec3(r*sin(a2),q.y,r*cos(a2)); d=un(d,vec2(sph(u-vec3(0,.38,.395),.055),5.)); d=un(d,vec2(ell(u-vec3(0,.05,.385),vec3(.05,.06,.035)),6.));
#elif HAT==2 // flower, its petals going round
  d=un(d,vec2(cap(q+vec3(.12*q.y*q.y-.03,0,0),vec3(0,.38,0),vec3(0,.72,0),.026),7.)); vec3 u=q-vec3(-.03,.92,.03); u.yz*=rot(-1.12); u.xz*=rot(P*2.*PI/7.); float a=atan(u.x,u.z),k=2.*PI/7.,a2=mod(a+k*.5,k)-k*.5,r=length(u.xz); d=un(d,vec2(ell(vec3(r*sin(a2),u.y-.12*r*r,r*cos(a2)-.24),vec3(.105,.045,.17))*.8,8.)); d=un(d,vec2(ell(u-vec3(0,.03,0),vec3(.12,.08,.12)),9.)); vec3 l=q-vec3(.16,.5,.02); l.xy*=rot(.5); d=un(d,vec2(ell(l,vec3(.15,.025,.07))*.8,7.));
#elif HAT==3 // rain cloud
  vec3 u=p-vec3(.0,1.5+.02*sin(P*2.*PI),0); float c=ell(u,vec3(.52,.2,.3)); c=smin(c,sph(u-vec3(-.22,.12,0),.23),.1); c=smin(c,sph(u-vec3(.12,.17,.02),.27),.1); c=smin(c,sph(u-vec3(.38,.02,0),.18),.1); d=un(d,vec2(c,10.)); for(int i=0;i<LOOSE(11);i++){ float f=float(i),x=-.45+f*.09,y=fract(P*2.+h1(vec2(f,2.))),z=.5; d=un(d,vec2(cap(p,vec3(x*1.15,1.3-y*1.5,z),vec3(x*1.15,1.2-y*1.5,z),.022),11.)); }
#elif HAT==4 // halo
  vec3 u=q-vec3(0,.68+.035*sin(P*2.*PI),0); d=un(d,vec2(tor(u,.33,.05),5.));
#elif HAT==5 // headphones, nodding
  vec3 u=p-H; u.xy*=rot(.05); float b=max(length(vec2(length(u.xy)-.53,u.z*.7))-.045,-(u.y-.02)); d=un(d,vec2(b,12.)); vec3 e=u; e.x=abs(e.x)-.47; d=un(d,vec2(ell(e,vec3(.125,.2,.2)),12.)); float pu=.06+.012*max(0.,sin(P*4.*PI)); d=un(d,vec2(ell(e-vec3(.09,0,0),vec3(pu,.13,.13)),13.));
#elif HAT==6 // party hat
  d=un(d,vec2(paperHat(q),131.));
#elif HAT==42 && !defined(BALD)
  { vec3 u=q-vec3(0,.21,0); u.yz*=rot(-.07); float l=length(u.xz); vec3 v=u; v.y+=.05*sin(atan(u.x,u.z)*2.+.6)*l; float br=ell(v,vec3(.8,.055,.76)); float c=cone(u,vec3(0,.0,0),vec3(.02,.5,-.04),.44,.24); c=smin(c,cone(u,vec3(.02,.5,-.04),vec3(.17,.86,-.02),.22,.1),.08); c=smin(c,cone(u,vec3(.17,.86,-.02),vec3(.42,.92,.06),.1,.03),.05); c-=.01*sin(u.y*15.+u.x*8.); d=un(d,vec2(smin(br*.7,smax(c,-u.y,.02)*.8,.05),150.)); d=un(d,vec2(rbox(vec3(length(u.xz)-.425+.1*u.y,u.y-.1,0.),vec3(.03,.055,.5),.02)*.8,5.)); }
#elif HAT==7 // cowboy
  vec3 u=q-vec3(0,.24,0); float tip=.5-.5*cos(P*2.*PI); u.yz*=rot(-.16*tip*tip); u.y-=.03*tip; float r=length(u.xz); vec3 v=u; v.y-=.3*abs(u.x)*abs(u.x)*abs(u.x)*1.6; float br=ell(v,vec3(.78,.05,.6)); float cr=ell(u-vec3(0,.12,0),vec3(.39,.46,.36)); cr=smax(cr,-(ell(u-vec3(0,.66,0),vec3(.1,.19,.42))),.1); cr=smax(cr,-(u.y+.03),.02); d=un(d,vec2(smin(br*.7,cr,.07),16.)); d=un(d,vec2(length(vec2(length(u.xz*vec2(1.,1.07))-.4,(u.y-.08)*.6))-.03,17.));
#elif HAT==8 // little ufo
  vec3 u=p-vec3(.0,1.44+.04*sin(P*2.*PI),0); u.xy*=rot(.12*sin(P*2.*PI)); d=un(d,vec2(ell(u,vec3(.6,.13,.6)),18.)); d=un(d,vec2(smax(sph(u-vec3(0,.05,0),.29),-(u.y-.05),.02),19.)); float a=atan(u.x,u.z)+P*2.*PI/8.,k=2.*PI/8.,a2=mod(a+k*.5,k)-k*.5,r=length(u.xz); d=un(d,vec2(sph(vec3(r*sin(a2),u.y-.03,r*cos(a2)-.5),.06),20.));
#elif HAT==9 // astronaut: the glass is added after
  d=un(d,vec2(tor(p-vec3(0,.17,0),.36,.075),21.)); p.y+=UPS;
#elif HAT==21 // a flip-top pack, open
  { vec3 k=pose(p); d=vec2(rbox(k-vec3(0,-.165,0),vec3(.5,.585,.19),.03),50.); d=un(d,vec2(rbox(k-vec3(0,-.02,.0),vec3(.462,.585,.16),.03),52.));
    float s=clamp(floor((k.x+.42)/.12+.5),0.,7.); for(int j=0;j<2;j++){ float up=(s==5.&&j==1)?.2:(s==2.&&j==1)?.07:0.; vec3 c=k-vec3(-.42+s*.12,.44+up,j==1?.075:-.05); d=un(d,vec2(cyl(c,.056,.26,.012),53.)); }
    vec3 l=lid(k); d=un(d,vec2(smax(rbox(l-vec3(0,.585,0),vec3(.5,.165,.19),.03),-rbox(l-vec3(0,.5,0),vec3(.47,.2,.165),.02),.004),51.)); }
#elif HAT==22 // a thick tile
  { vec3 k=pose(p); d=vec2(rbox(k,vec3(.47,.64,.27),.1),54.); }
#elif HAT==23 // a chain with a coin on it
  { vec3 k=pose(p)-vec3(0,.16,0); float a=atan(k.x*.86,-k.y),m=30.,i=floor(a/(2.*PI)*m+.5),b=i*2.*PI/m; vec2 c=vec2(sin(b)/.86,-cos(b))*.62; vec3 u=k-vec3(c,0); u.xy*=rot(-atan(cos(b)/.86,sin(b))); if(mod(i,2.)>.5) u=u.xzy; u.x-=clamp(u.x,-.062,.062); float g=length(vec2(length(u.xy)-.052,u.z))-.03; d=vec2(g*.8,55.);
    vec3 v=k-vec3(0,-.98,.02); float co=cyl(v.xzy,.27,.045,.02); co=smax(co,-cyl((v-vec3(0,0,.05)).xzy,.21,.02,.01),.01); d=un(d,vec2(co,55.)); d=un(d,vec2(tor((v-vec3(0,.31,0)).yxz,.05,.02),55.)); vec2 q2=v.xy; float lt=max(min(max(abs(q2.x+.05)-.028,abs(q2.y)-.125),max(abs(q2.x-.02)-.1,abs(q2.y+.1)-.028)),abs(v.z-.03)-.025); d=un(d,vec2(lt-.006,55.)); }
#elif HAT==60 // the points: a chocolate coin in gold foil, with a bite out of it, turning round once
  { vec3 k=coin(p); float c=cyl(k.xzy,.62,.105,.04); vec3 u=vec3(k.xy,abs(k.z)-.105); c=smax(c,-cyl(u.xzy,.49,.03,.012),.012);
    vec2 w=vec2(k.x*sign(k.z),k.y); float l=cap(vec3(w,0),vec3(-.075,.29,0),vec3(-.075,-.1,0),.1); for(int i=0;i<6;i++){ float a=1.5708*float(i)/5.; l=smin(l,length(w-vec2(.075-.15*cos(a),-.11-.15*sin(a)))-.1,.03); }
    c=smin(c,smax(l,abs(u.z)-.035,.03),.01); d=vec2(smax(c,-bite(k),.012),191.); }
#elif HAT==24 // a gold bar
  { vec3 k=pose(p); k.y+=.12; float z=k.y*.32; vec3 e=abs(vec3(k.x,k.y,k.z))-vec3(.74-z,.24,.34-z); float g=length(max(e+.03,0.))+min(max(e.x,max(e.y,e.z))+.03,0.)-.03; vec3 u=vec3(k.x,k.z+.0,k.y); float dent=max(rbox(k-vec3(0,.26,0),vec3(.4,.03,.13),.02),-1.); d=vec2(smax(g*.85,-dent,.01),55.); }
#elif HAT==28 // a stack of hundreds
  { vec3 k=stack(p); d=vec2(rbox(k,vec3(.78,.24,.36),.02)-.004*sin(k.y*150.)*step(abs(k.y),.2),68.); d=un(d,vec2(rbox(k,vec3(.15,.255,.375),.02),69.)); }
#elif HAT==30 // a koi to go
  d=bag(p);
#elif HAT==29 // a tall drink
  { vec3 k=p-vec3(0,.02,0); k.xy*=rot(.1); k.yz*=rot(.16); d=cup(k); d=un(d,vec2(cap(k,vec3(-.12,-.4,0),vec3(.2,.98,0),.042),57.)); d=un(d,vec2(cap(k,vec3(.2,.98,0),vec3(.44,1.06,0),.042),57.)); }
#elif HAT==20
  { vec3 k=p-vec3(0,.58,0); k.yz*=rot(.12); k.xz*=rot(-.3); k.xy*=rot(.035); float hh=1.12,ww=.8*(1.-.035*cos(k.y*2.6)),e=clamp((hh-.15-abs(k.y))/.42,0.,1.); e=e*(2.-e); float x=clamp(k.x/ww,-1.,1.),th=.012+.27*sqrt(max(1.-x*x,0.))*sqrt(e),ed=hh-.15-abs(k.y); th+=e>0.?.028*sin(k.x*17.+2.5*ns(k.xy*3.))*exp(-7.*ed)*step(0.,ed):.007*sin(k.y*95.); th+=.03*(abs(ns(k.xy*vec2(5.,2.6)+9.)-.5)-.2)*e+.018*(abs(ns(k.xy*vec2(9.,6.)+3.)-.5)-.2)*e;
  float pk=(abs(k.z)-th)*.42; pk=max(pk,(abs(k.x)-ww)*.8); pk=max(pk,(abs(k.y)-hh+.028*abs(fract(k.x*9.)*2.-1.))*.7); d=vec2(pk,28.); }
#endif
#ifdef WEAR
  { vec3 w=onWear(p);
#if WEAR==4
    { vec3 q=w; vec2 d0=d; d=vec2(1e3,0.);
#ifdef HATUP
    q=(q-vec3(0,HATUP,0))/HATS;
#endif
#if TOP==0
  float dome=smax(ell(q,vec3(.475,.52,.475)),-(q.y-.09),.03),an=atan(q.x,q.z); dome-=.012*smoothstep(.0,.12,abs(sin(an*3.))); d=un(d,vec2(dome,2.));
  vec3 b=q-vec3(0,.1,0); b.y+=.32*b.x*b.x+.1*max(b.z-.3,0.); d=un(d,vec2(smax(ell(b-vec3(0,0,.36),vec3(.4,.05,.44)),-(length(b.xz)-.42),.02)*.8,3.));
  d=un(d,vec2(sph(q-vec3(0,.53,0),.055),5.)); d=un(d,vec2(cap(q,vec3(0,.5,0),vec3(0,.68,0),.018),5.));
  vec3 w=q-vec3(0,.69,0); w.xz*=rot(-P*PI*PS); float s=sign(w.x); w.x=abs(w.x); w.yz*=rot(.5*s); d=un(d,vec2(ell(w-vec3(.23,0,0),vec3(.24,.022,.085))*.8,4.)); d=un(d,vec2(sph(q-vec3(0,.7,0),.045),2.5));
#elif TOP==1
  q-=vec3(0,.33,0); q.xz*=rot(P*2.*PI/5.); float a=atan(q.x,q.z),k=2.*PI/5.,a2=mod(a+k*.5,k)-k*.5,r=length(q.xz),t=.12+.24*(1.-abs(a2)/(k*.5)); float R0=.36+.09*max(q.y,0.); float c=max(abs(r-R0)-.028,max(q.y-t,-q.y-.09)); d=un(d,vec2(c*.6,5.)); d=un(d,vec2(length(vec2(r-.375,q.y+.07))-.045,5.)); vec3 u=vec3(r*sin(a2),q.y,r*cos(a2)); d=un(d,vec2(sph(u-vec3(0,.38,.395),.055),5.)); d=un(d,vec2(ell(u-vec3(0,.05,.385),vec3(.05,.06,.035)),6.));
#elif TOP==2
  d=un(d,vec2(cap(q+vec3(.12*q.y*q.y-.03,0,0),vec3(0,.38,0),vec3(0,.72,0),.026),7.)); vec3 u=q-vec3(-.03,.92,.03); u.yz*=rot(-1.12); u.xz*=rot(P*2.*PI/7.); float a=atan(u.x,u.z),k=2.*PI/7.,a2=mod(a+k*.5,k)-k*.5,r=length(u.xz); d=un(d,vec2(ell(vec3(r*sin(a2),u.y-.12*r*r,r*cos(a2)-.24),vec3(.105,.045,.17))*.8,8.)); d=un(d,vec2(ell(u-vec3(0,.03,0),vec3(.12,.08,.12)),9.)); vec3 l=q-vec3(.16,.5,.02); l.xy*=rot(.5); d=un(d,vec2(ell(l,vec3(.15,.025,.07))*.8,7.));
#elif TOP==4
  vec3 u=q-vec3(0,.68+.035*sin(P*2.*PI),0); d=un(d,vec2(tor(u,.33,.05),5.));
#elif TOP==5
  vec3 u=q; float b=max(length(vec2(length(u.xy)-.53,u.z*.7))-.045,-(u.y-.02)); d=un(d,vec2(b,12.)); vec3 e=u; e.x=abs(e.x)-.47; d=un(d,vec2(ell(e,vec3(.125,.2,.2)),12.)); float pu=.06+.012*max(0.,sin(P*4.*PI)); d=un(d,vec2(ell(e-vec3(.09,0,0),vec3(pu,.13,.13)),13.));
#elif TOP==6
  d=un(d,vec2(paperHat(q),131.));
#elif TOP==40 // a pumpkin, right over the head
  { vec3 u=(q-vec3(0,.05,0))/.93; d=un(d,vec2(pumpkin(u)*.93,140.)); d=un(d,vec2(stalk(u)*.75,141.)); }
#elif TOP==42 // a wizard's
  { vec3 u=q-vec3(0,.21,0); u.yz*=rot(-.07); float l=length(u.xz); vec3 v=u; v.y+=.05*sin(atan(u.x,u.z)*2.+.6)*l; float br=ell(v,vec3(.8,.055,.76)); float c=cone(u,vec3(0,.0,0),vec3(.02,.5,-.04),.44,.24); c=smin(c,cone(u,vec3(.02,.5,-.04),vec3(.17,.86,-.02),.22,.1),.08); c=smin(c,cone(u,vec3(.17,.86,-.02),vec3(.42,.92,.06),.1,.03),.05); c-=.01*sin(u.y*15.+u.x*8.); d=un(d,vec2(smin(br*.7,smax(c,-u.y,.02)*.8,.05),150.)); d=un(d,vec2(rbox(vec3(length(u.xz)-.425+.1*u.y,u.y-.1,0.),vec3(.03,.055,.5),.02)*.8,5.)); }
#elif TOP==41 // a santa hat
  { vec3 u=q-vec3(0,.17,0); float a=atan(u.x,u.z),fl=.02*ns(vec2(a*7.,u.y*16.)); float bd=rbox(vec3(length(u.xz)-.455,u.y-.03,0.),vec3(.075,.105,.5),.075)-fl; d=un(d,vec2(bd*.7,132.));
    float c=cone(u,vec3(0,.0,0),vec3(.06,.42,-.03),.46,.3); c=smin(c,cone(u,vec3(.06,.42,-.03),vec3(.36,.64,.0),.27,.15),.12); c=smin(c,cone(u,vec3(.36,.64,0),vec3(.62,.42,.1),.145,.07),.07); c=smax(c,-(u.y),.02)-.008*sin(u.y*20.-u.x*12.); d=un(d,vec2(c*.8,130.)); d=un(d,vec2((sph(u-vec3(.66,.34,.13),.135)-fl)*.7,132.)); }
#elif TOP==7
  vec3 u=q-vec3(0,.24,0); float tip=.5-.5*cos(P*2.*PI); u.yz*=rot(-.16*tip*tip); u.y-=.03*tip; float r=length(u.xz); vec3 v=u; v.y-=.3*abs(u.x)*abs(u.x)*abs(u.x)*1.6; float br=ell(v,vec3(.78,.05,.6)); float cr=ell(u-vec3(0,.12,0),vec3(.39,.46,.36)); cr=smax(cr,-(ell(u-vec3(0,.66,0),vec3(.1,.19,.42))),.1); cr=smax(cr,-(u.y+.03),.02); d=un(d,vec2(smin(br*.7,cr,.07),16.)); d=un(d,vec2(length(vec2(length(u.xz*vec2(1.,1.07))-.4,(u.y-.08)*.6))-.03,17.));
#elif TOP==34 // straw, and wide
  { vec3 u=q-vec3(0,.2,0); u.yz*=rot(-.08); float a=atan(u.x,u.z),l=length(u.xz); float s=(u.y-.5+l*.62)*.8; s=smax(s,-(s+.045),.01); s=smax(s,l-.86,.03); s-=.006*sin(l*70.)+.005*sin(a*44.)*smoothstep(.1,.4,l); d=un(d,vec2(s*.8,87.)); d=un(d,vec2(sph(u-vec3(0,.5,0),.05),87.)); d=un(d,vec2(length(vec2(l-.45,(u.y-.245)*.7))-.032,88.)); }
#elif TOP==38 // a beanie
  { vec3 u=q-vec3(0,.12,0); float a=atan(u.x,u.z); float dm=ell(u,vec3(.475,.47,.475))-.012*sin(a*26.); dm=smax(dm,-(u.y+.02),.03); d=un(d,vec2(dm*.85,102.)); float bd=rbox(vec3(length(u.xz)-.455,u.y-.03,0.),vec3(.045,.085,.5),.04)-.01*sin(a*34.); d=un(d,vec2(bd*.8,103.)); vec3 k=u-vec3(0,.54,0); d=un(d,vec2((sph(k,.135)-.022*sin(k.x*44.)*sin(k.y*44.)*sin(k.z*44.))*.6,103.)); }
#elif TOP==33 // two koi going round
  { vec3 u=q-vec3(0,.2,0); u.yz*=rot(.34); float a=atan(u.z,u.x),r0=length(u.xz); for(int i=0;i<2;i++){ float o=mod(a-P*2.*PI-float(i)*PI+PI,2.*PI)-PI; vec3 k=vec3(o*.74,u.y-.02*sin(P*4.*PI+float(i)*PI),r0-.74)/.5; vec2 f=koi(k,.05*sin(P*4.*PI+k.x*3.+float(i)*2.),0.); d=un(d,vec2(f.x*.5*.75,f.y+(i==0?0.:5.))); } }
#endif
#ifdef HATUP
    d.x*=HATS;
#endif
    d.x*=WS; HW=d.x; d=un(d0,d); }
#elif WEAR==6 // something in the hand
    { vec3 p0=p,h=HELD(p); vec2 d0=d; d=vec2(1e3,0.); { vec3 p=h;
#if FLEX==22
  { vec3 k=pose(p); d=vec2(rbox(k,vec3(.47,.64,.27),.1),54.); }
#elif FLEX==24
  { vec3 k=pose(p); k.y+=.12; float z=k.y*.32; vec3 e=abs(vec3(k.x,k.y,k.z))-vec3(.74-z,.24,.34-z); float g=length(max(e+.03,0.))+min(max(e.x,max(e.y,e.z))+.03,0.)-.03; vec3 u=vec3(k.x,k.z+.0,k.y); float dent=max(rbox(k-vec3(0,.26,0),vec3(.4,.03,.13),.02),-1.); d=vec2(smax(g*.85,-dent,.01),55.); }
#elif FLEX==28
  { vec3 k=stack(p); d=vec2(rbox(k,vec3(.78,.24,.36),.02)-.004*sin(k.y*150.)*step(abs(k.y),.2),68.); d=un(d,vec2(rbox(k,vec3(.15,.255,.375),.02),69.)); }
#elif FLEX==30
  d=bag(p);
#endif
    } d.x*=.36; HW=d.x; d=un(d0,d); }
#elif WEAR==3 // a drink, with the straw where a mouth would be
    { vec3 c0=SIP,k=(w-c0)/.4; k.xy*=rot(-.12); d=un(d,vec2(cup(k).x*.4*WS,cup(k).y)); vec3 s1=c0+vec3(-.14,.5,0),s2=vec3(.1,c0.y+.45,.43); d=un(d,vec2(min(cap(w,c0+vec3(-.02,-.1,0),s1,.021),cap(w,s1,s2,.021))*WS,57.)); }
#elif WEAR==1 // a cigarette
    d=un(d,vec2(cap(w,CA,CB,.04)*WS,44.));
#else // wraparound mirror shades: two raked lenses, a jointed bridge, metal arms
    vec2 k=vec2(abs(w.x),w.y-.075),l=k-vec2(.206,-.006); l*=rot(.17); vec2 e=abs(l)-vec2(.176,.108-.24*max(l.x-.03,0.)-.1*max(-l.x-.09,0.))+.085; float le=length(max(e,0.))+min(max(e.x,e.y),0.)-.085,R0=length(w); if(w.z<.0) le=1.;
    d=un(d,vec2(smax(le+.006,abs(R0-.466)-.013,.012)*.75*WS,45.));
    float f=smax(abs(le)-.0095,abs(R0-.476)-.015,.007); float nb=smax(max(abs(k.x)-.05,abs(k.y-.03-.3*k.x)-.015),abs(R0-.484)-.015,.008); nb=min(nb,smax(max(abs(k.x)-.011,abs(k.y-.022)-.03),abs(R0-.488)-.018,.006)); nb=min(nb,length(vec3(k.x-.385,k.y-.04,R0-.482))-.015); f=min(f,max(nb,-w.z)); // the bridge and the hinges, at the front only
    float arm=smax(max(abs(k.y-.035-.03*w.z)-.021-.02*w.z,w.z-.22),max(-w.z-.3,abs(R0-.462)-.026),.012); arm=max(arm,.33-k.x); f=min(f,arm);
    d=un(d,vec2(f*.75*WS,46.));
#endif
  }
#endif
#ifdef CUT
  return d;
#endif
#if PLACE==4
  float g=p.y+.66-.12*sin(p.x*1.3+.6)-.34*fbm(p.xz*1.7)+.1;
#elif PLACE==7 || PLACE==13
  float g=p.y+.62-.16*sin(p.x*1.1+.6)*(PLACE==13?.25:1.)-.12*sin(p.z*.9)*(PLACE==13?.2:1.)-.012*sin(p.z*30.+p.x*7.+5.*ns(p.xz*2.))*smoothstep(-6.,1.,p.z);
#elif PLACE==18 || (PLACE>=21 && PLACE<=23) || PLACE==25 || PLACE==64
  float r8=length(p.xz-vec2(0,.05)),g=p.y+.5-.03*sin(r8*15.-P*4.*PI)*exp(-.95*r8)-.025*sin(p.x*2.6+p.z*1.7+P*2.*PI)-.012*sin(p.x*7.-p.z*5.);
#elif PLACE==26
  float g=p.y+.56-.05*sin(p.x*1.1+.6)-.003*ns(p.xz*40.);
#elif PLACE==9
  float g=p.y+.64-.13*sin(p.x*1.1+.6)-.08*sin(p.z*.9); for(int i=0;i<3;i++){ float s=i==0?.62:i==1?1.25:2.6; vec2 k=p.xz*s+vec2(.35+float(i)*3.1,.18+float(i)*1.7),c=floor(k+.5); vec2 o=k-c-(vec2(h1(c),h1(c+7.))-.5)*.36; float r=length(o),q=.17+.12*h1(c+3.); if(h1(c+5.)>.28) g+=(.1*smoothstep(q,q*.3,r)-.035*smoothstep(q*.7,q,r)*smoothstep(q*1.55,q,r))/s; }
#else
  float g=p.y+.62-.16*sin(p.x*1.1+.6)-.1*sin(p.z*.9)-.02*ns(p.xz*22.)-.03*ns(p.xz*7.);
#endif
  return un(d,vec2(g*.7,30.)); }
vec3 nrm(vec3 p){vec2 e=vec2(.0012,-.0012);return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);}
float shd(vec3 o,vec3 d){float r=1.,t=.03;for(int i=0;i<44;i++){float h=map(o+d*t).x;r=min(r,7.*h/t);t+=clamp(h,.02,.22);if(r<.004||t>4.)break;}r=clamp(r,0.,1.);return r*r*(3.-2.*r);}
float aoc(vec3 p,vec3 n){float o=0.,s=1.;for(int i=0;i<5;i++){float h=.02+.13*float(i);o+=(h-map(p+n*h).x)*s;s*=.72;}return clamp(1.-1.2*o,0.,1.);}
const vec3 L=normalize(vec3(-.5,.92,.62));
vec3 bub(vec3 c,vec2 u,vec2 o,float r){ vec2 e=(u-o)/r; float l=length(e); if(l>1.02) return c; vec3 rim=mix(vec3(.75,1.,.95),vec3(1.,.86,1.),.5+.5*sin(atan(e.x,e.y)*2.+P*2.*PI)); vec3 k=mix(c,vec3(1.),.1); k=mix(k,rim,.75*smoothstep(.72,1.,l)); k=mix(k,vec3(1.),.9*smoothstep(1.,.7,length((e-vec2(-.36,.5))*rot(.6)/vec2(.3,.17)))); k=mix(k,vec3(1.),.5*smoothstep(1.,.5,length((e-vec2(.42,-.55))*rot(.7)/vec2(.24,.09)))); return mix(c,k,smoothstep(1.02,.97,l)); }
#if PLACE==68
float cloth(vec2 u){ float a=P*2.*PI; return .62*sin(u.x*2.5+u.y*1.5-a+.9*sin(u.y*1.6+.4))+.3*sin(u.x*4.3-u.y*2.7-a+1.3+.7*sin(u.x*1.9))+.13*sin(u.x*8.6+u.y*5.2-2.*a+2.2*sin(u.y*2.6)); }
#endif
vec3 sky(vec2 u){ vec3 c=mix(S0,S1,smoothstep(-.3,1.35,u.y)); float f=fbm(u*vec2(1.5,2.6)+vec2(3.,1.));
#if PLACE==1
  c=mix(c,vec3(1.,.93,.7),smoothstep(.31,.295,length(u-vec2(.62,.16)))); c+=vec3(.3,.16,.02)*exp(-3.*length(u-vec2(.62,.16)));
#elif PLACE==5
  for(int i=0;i<3;i++){ float g=float(i),y=.34+.2*g+.16*sin(u.x*(1.5+.4*g)+g*2.+P*2.*PI)+.06*sin(u.x*5.+g); float q=(u.y-y); c+=mix(vec3(.1,1.,.62),vec3(.55,.3,1.),clamp(q*2.2,0.,1.))*(q>0.?exp(-4.2*q):exp(16.*q))*(.55-.1*g)*(.75+.25*sin(u.x*24.+g*4.)); }
#elif PLACE==7
  { float m=length(u-vec2(.5,.2)); c+=vec3(.5,.2,.02)*exp(-2.6*m); c=mix(c,vec3(1.,.95,.72),smoothstep(.27,.255,m)); }
#elif PLACE==8
  { float m=length(u-vec2(-.5,.52)); c+=vec3(.5,.62,.5)*exp(-3.2*m)*.8; c=mix(c,mix(vec3(1.,1.,.9),vec3(.88,.93,.8),smoothstep(.46,.6,ns(u*5.+2.))),smoothstep(.335,.32,m)); }
#elif PLACE==9
  { vec2 k=u*9.,id=floor(k); c=mix(c,vec3(.36,.2,.86),.55*smoothstep(.42,.75,fbm(u*1.3+8.))); c+=vec3(1.,.95,.9)*smoothstep(.075,.03,length(fract(k)-.5-(vec2(h1(id+2.),h1(id+5.))-.5)*.6))*step(.74,h1(id));
    vec2 e=u-vec2(-.5,.55); e*=rot(-.38); float R0=.3,m=length(e)/R0; vec3 n=vec3(e/R0,sqrt(max(1.-m*m,0.))); float li=clamp(dot(n,normalize(vec3(.35,.55,.7))),0.,1.); vec3 pl=mix(vec3(1.,.58,.3),vec3(1.,.86,.58),smoothstep(-.3,.3,sin(e.y*34.+2.*ns(e*6.)))); pl=mix(pl*vec3(.62,.2,.5),pl,smoothstep(.1,.8,li))+vec3(1.)*pow(li,18.)*.5;
    float rr=length(e*vec2(1.,4.1)),ring=smoothstep(.4,.415,rr)*smoothstep(.62,.605,rr); vec3 rc=mix(vec3(.6,.95,1.),vec3(1.,.8,.98),smoothstep(.42,.6,rr))*(.82+.18*sin(rr*70.)); if(e.y>0.) c=mix(c,rc,ring*.92); c=mix(c,pl,smoothstep(1.02,.985,m)); if(e.y<=0.) c=mix(c,rc,ring*.95); return c; }
#elif PLACE==14
  { float F=flash(); c=mix(c,CL,smoothstep(.42,.78,f)*.9); c+=vec3(.34,.24,.6)*F*(.4+.9*smoothstep(.35,.7,f)); float late=step(.45,fract(P+.02)); for(int i=0;i<2;i++){ float g=float(i)+late*2.,bx=i==0?mix(-.62,.7,late):mix(.8,-.3,late); 
      float x=bx+.42*(ns(vec2(u.y*2.3,g*7.))-.5)+.13*(ns(vec2(u.y*9.,g*3.+1.))-.5)+.05*(ns(vec2(u.y*31.,g))-.5),d=abs(u.x-x); float k=(.011/(d+.004)+.05/(d+.06))*step(-.25,u.y)*(i==0?1.:.7);
      float y0=.55-.2*float(i),x0=bx+.42*(ns(vec2(y0*2.3,g*7.))-.5)+.13*(ns(vec2(y0*9.,g*3.+1.))-.5),q=y0-u.y,s=(i==0?1.:-1.)*(late>.5?-1.:1.); float d2=abs(u.x-(x0+s*q*.62+.16*(ns(vec2(u.y*8.,g+20.))-.5)+.05*(ns(vec2(u.y*30.,g+9.))-.5))); k+=(.007/(d2+.004)+.02/(d2+.05))*smoothstep(0.,.04,q)*smoothstep(.62,.3,q)*.8;
      c+=vec3(.78,.72,1.)*min(k,2.2)*max(F,.16)*.85; } return c; }
#elif PLACE==16
  { float a=u.x+.32*u.y; float ra=.5*pow(ns(vec2(a*4.2+.7*sin(P*2.*PI),1.)),2.)+.4*pow(ns(vec2(a*9.-.5*sin(P*2.*PI),5.)),3.); c+=vec3(.55,.8,.7)*ra*smoothstep(-.5,1.2,u.y); return c; }
#elif PLACE==20
  { vec2 e=u-vec2(-.52,.52); e*=rot(P*PI/4.); float m=length(e)/.36,a=atan(e.x,e.y),k=PI/4.,a2=abs(mod(a+k*.5,k)-k*.5); vec3 s=mix(vec3(.98,1.,.86),mix(vec3(.62,.9,.2),vec3(.86,.98,.42),smoothstep(.2,.8,m)+.25*ns(e*40.)),smoothstep(.0,.05,m*sin(k*.5-a2)-.045)*smoothstep(.84,.8,m)); s=mix(s,vec3(.28,.7,.16),smoothstep(.9,.93,m)); c+=vec3(.2,.2,.02)*exp(-2.4*max(m-1.,0.)); c=mix(c,s,smoothstep(1.02,.99,m)); if(m<1.) return c; }
#elif PLACE==19
  { vec2 e=u-vec2(0.,.1); float a=atan(e.x,e.y),l=length(e); c=mix(c,vec3(.98,1.,.9),.5*smoothstep(.42,.5,abs(fract(a*14./PI)-.5))); float ln=abs(fract(l*15.+.35*sin(a*16.)+.35*sin(a*9.-l*6.))-.5); c=mix(c,vec3(.12,.46,.28),.34*smoothstep(.16,.05,ln)); return c; }
#elif PLACE==23
  { float m=length(u-vec2(0.,.42)); c+=vec3(.2,.5,.42)*exp(-2.2*m)*.9; c=mix(c,mix(vec3(.98,1.,.9),vec3(.8,.93,.84),smoothstep(.46,.62,ns(u*6.3+vec2(4.37,9.71)))),smoothstep(.375,.362,m)); vec2 k=u*11.,id=floor(k); if(m>.4) c+=vec3(.7,.9,.85)*smoothstep(.06,.02,length(fract(k)-.5-(vec2(h1(id+2.),h1(id+5.))-.5)*.6))*step(.82,h1(id)); f*=.72; }
#elif PLACE==25
  { c=mix(c,CL,smoothstep(.48,.72,f)*.97); for(int i=0;i<2;i++){ float g=float(i),h=i==0?.3+.17*sin(u.x*1.5+.9)+.05*sin(u.x*3.7):.13+.13*sin(u.x*1.9+3.6),y=u.y+.17; vec3 gr=mix(i==0?vec3(.2,.62,.16):vec3(.1,.52,.1),i==0?vec3(.72,.93,.3):vec3(.56,.88,.2),smoothstep(-.12,.0,y-h)); c=mix(c,gr,smoothstep(0.,.01,h-y)); }
    for(int i=0;i<7;i++){ float g=float(i),v0=fract(P+h1(vec2(g,3.))); c=bub(c,u,vec2((i<4?-1.:1.)*(.42+.62*h1(vec2(g,5.)))+.05*sin(v0*2.*PI+g),-.1+1.5*v0),(.05+.1*h1(vec2(g,8.)))*smoothstep(0.,.1,v0)*smoothstep(1.,.92,v0)); } return c; }
#elif PLACE==59
  { float y=u.y+.17,x=abs(u.x-.5),h=.95-1.02*pow(x,.72)+.05*(ns(vec2(u.x*11.,2.))-.5); c+=vec3(1.,.42,.1)*.75*exp(-3.4*length((u-vec2(.5,.62))*vec2(1.3,1.))); for(int i=0;i<7;i++){ float g=float(i),v0=fract(P+h1(vec2(g,3.))); vec2 o=vec2(.5+(h1(vec2(g,5.))-.5)*1.1*v0,.6+1.5*v0*(1.-v0)*(.6+.8*h1(vec2(g,9.)))); c=mix(c,vec3(1.,.72,.2),smoothstep(.022,.008,length(u-o))); } h=min(h,.72+.03*sin(u.x*40.)); vec3 rk=mix(vec3(.12,.06,.09),vec3(.3,.12,.12),smoothstep(0.,.8,y)); float st=abs(u.x-.5-.09*sin(y*8.+1.)*(1.-y)); st=min(st,abs(u.x-.42+.3*(.72-y)+.03*sin(y*17.))); rk=mix(rk,vec3(1.,.5,.08),smoothstep(.034,.012,st)*step(.05,y)); rk=mix(rk,vec3(1.,.8,.3),smoothstep(.06,.0,h-y)*step(.6,y)); c=mix(c,rk,smoothstep(0.,.012,h-y)); return c; }
#elif PLACE==47
  { vec2 k=u*8.,id=floor(k); c+=vec3(1.,.95,1.)*smoothstep(.07,.02,length(fract(k)-.5-(vec2(h1(id+2.),h1(id+5.))-.5)*.6))*step(.72,h1(id))*smoothstep(.2,.9,u.y); vec2 e=u-vec2(.62,.72); e*=rot(-.5); float l=length(e*vec2(1.,2.3)),a=atan(e.x,e.y*2.3)-P*2.*PI/2.+3.2*log(l+.08); float arm=.5+.5*sin(a*2.); vec3 g=mix(vec3(.5,.35,1.),vec3(1.,.8,.95),arm); c=mix(c,g,(.25+.75*arm)*smoothstep(.62,.05,l)); c=mix(c,vec3(1.,.97,.9),smoothstep(.16,.02,l)); vec2 s=u-vec2(-.72,.92); s*=rot(.55); c+=vec3(1.,.95,1.)*smoothstep(.014,.0,abs(s.y)*(1.+0.))*smoothstep(-.4,.0,s.x)*smoothstep(.02,.0,s.x); return c; }
#elif PLACE==48
  { c=mix(c,CL,smoothstep(.5,.76,f)*.96); for(int i=0;i<4;i++){ float g=float(i),x0=i==0?.72:i==1?-.8:i==2?.2:-1.5,s=i==0?.8:i==1?.56:.32; vec2 e=vec2(u.x-x0,u.y+.17); float h=s*max(1.-abs(e.x+.12*s)/(s*.62),0.); h=max(h,s*.62*max(1.-abs(e.x-.3*s)/(s*.46),0.)); h=max(h,s*.4*max(1.-abs(e.x+.42*s)/(s*.36),0.)); float fc=step(0.,e.x+.12*s+.1*(e.y-.2)); if(abs(e.x-.3*s)<.2*s&&e.y<h*.9&&e.x>.12*s) fc=step(.3*s,e.x); vec3 b=mix(vec3(.96,1.,1.),vec3(.55,.84,.97),fc); b=mix(b,vec3(.36,.72,.93),.5*smoothstep(.3*s,.0,e.y)); c=mix(c,mix(b,HZ,g*.16),smoothstep(0.,.01,h-e.y)); } return c; }
#elif PLACE==49
  { vec2 e=u-vec2(.0,.42); float l=length(e),a=atan(e.x,e.y)+P*2.*PI/12.; float ry=smoothstep(-.12,.12,sin(a*12.)); c=mix(c,mix(vec3(1.,.8,.26),vec3(.1,.4,.24),smoothstep(.15,1.75,l)),ry*.85); c+=vec3(1.,.8,.3)*.5*exp(-2.4*l); return c; }
#elif PLACE==50
  { vec2 k=u*9.,id=floor(k); c+=vec3(1.,.95,.85)*smoothstep(.06,.02,length(fract(k)-.5-(vec2(h1(id+2.),h1(id+5.))-.5)*.6))*step(.8,h1(id))*step(.25,u.y); vec2 e=u-vec2(.66,.95); float mo=max(length(e)-.2,.17-length(e-vec2(.09,.04))); c+=vec3(.5,.42,.3)*.5*exp(-3.*length(e)); c=mix(c,vec3(1.,.95,.7),smoothstep(.008,-.004,mo));
    vec3 st=vec3(.13,.1,.36); float y=u.y+.17; for(int i=0;i<6;i++){ float x0=i==0?.72:i==1?.98:i==2?.46:i==3?1.2:i==4?-1.02:-1.24,w=i==0?.12:i==1?.085:i==2?.08:i==3?.1:i==4?.07:.09,h=i==0?.74:i==1?.5:i==2?.42:i==3?.6:i==4?.34:.5; float x=abs(u.x-x0); float tw=max(x-w,y-h),rf=max(x*1.9+(y-h)-w*2.5,h-y); c=mix(c,mix(st,HZ,i>3?.4:.1),smoothstep(.006,-.006,min(tw,rf))); vec2 wn=vec2(u.x-x0,y-h*.72); float wd=max(abs(wn.x)-.018,abs(wn.y)-.036); wd=min(wd,max(abs(wn.x)-.018,abs(wn.y+.17)-.036)); c=mix(c,vec3(1.,.8,.35),smoothstep(.006,-.006,wd)*(i>3?.6:1.)); }
    float wl=max(abs(u.x-.84)-.44,y-.26-.03*step(.5,fract(u.x*9.))); c=mix(c,st,smoothstep(.006,-.006,wl)); return c; }
#elif PLACE==26
  { float m=length(u-vec2(-.62,.12)); c+=vec3(.3,.2,.02)*exp(-2.6*m); c=mix(c,vec3(1.,.97,.78),smoothstep(.2,.188,m)); float s1=.62*pow(max(1.-pow(abs(u.x-.62)/.3,2.2),0.),.6),s2=.3*pow(max(1.-pow(abs(u.x-.2)/.3,2.),0.),.7),s3=.2*pow(max(1.-pow(abs(u.x-1.05)/.42,2.),0.),.8),s4=.26*pow(max(1.-pow(abs(u.x+1.15)/.5,2.),0.),.8); float y=u.y+.17; c=mix(c,vec3(.72,.34,.5),smoothstep(0.,.012,max(s4,s3)-y)); c=mix(c,mix(vec3(.2,.34,.36),vec3(.55,.3,.42),smoothstep(.0,.6,y)),smoothstep(0.,.012,max(s1,s2)-y)); f*=.86; }
#elif PLACE==27
  { float m=length(u-vec2(-.72,.62)); float a=atan(u.x+.72,u.y-.62); c=mix(c,vec3(1.,.8,.2),smoothstep(.01,-.01,m-.16-.07*abs(fract(a*8./PI+P)-.5)*2.)); for(int i=0;i<2;i++){ float g=float(i),x=u.x*(1.+.3*g)+g*4.; float h=(i==0?.72:.36)*pow(max(1.-abs(u.x-(i==0?.45:-.3))/(i==0?1.1:2.2),0.),1.4)+.2*abs(ns(vec2(x*3.1,g))-.5)+.13*abs(ns(vec2(x*8.,g+3.))-.5)+.03*ns(vec2(x*30.,g)); float y=u.y+.17,k=h-y; vec3 rk=mix(vec3(.36,.42,.56),vec3(.62,.68,.8),ns(vec2(x*14.+y*7.,y*9.))); rk=mix(rk,vec3(1.),smoothstep(.0,.1,y-(i==0?.26:.3)+.22*(ns(vec2(x*9.,y*5.))-.5))); c=mix(c,rk,smoothstep(0.,.01,k)); } f*=.84; }
#elif PLACE==28
  { vec2 k=u*2.1; float row=floor(k.y); k.x+=.5*mod(row,2.); vec2 id=floor(k),o=fract(k)-.5; float l=length(o)*2.,q=h1(id+3.),a=atan(o.x,o.y); vec3 c1=vec3(.02,.42,.26),c2=vec3(.98,.96,.88),c3=vec3(.9,.26,.12),c4=vec3(.05,.14,.36); vec3 w=mix(vec3(.98,.72,.2),c4,step(.35,fract((u.x+u.y)*9.))*.0); w=mix(w,c4,smoothstep(1.02,1.,l)); w=mix(w,c2,smoothstep(.92,.9,l)); w=mix(w,q<.5?c1:c3,smoothstep(.8,.78,l+.05*sin(a*12.+P*2.*PI))); w=mix(w,c2,smoothstep(.52,.5,l)); w=mix(w,q<.5?c3:c1,smoothstep(.42,.4,l)); w=mix(w,vec3(.98,.72,.2),smoothstep(.2,.18,l)); vec2 o2=fract(k+.5)-.5; float d2=(abs(o2.x)+abs(o2.y)); w=mix(w,c1,smoothstep(.1,.09,d2)); return mix(w,HZ,smoothstep(.35,-.25,u.y)*.35); }
#elif PLACE==29
  { for(int i=0;i<6;i++){ float g=float(i); vec2 o=vec2(-1.1+.45*g+.05*sin(P*2.*PI+g),.12+.55*h1(vec2(g,2.))+.05*sin(P*2.*PI+g*2.)); vec2 k=(u-o)*vec2(1.,1.15); float q=length(k)/(.42+.2*h1(vec2(g,5.)))+.75*(fbm(u*3.2+g*7.)-.5)+.25*(ns(u*22.+g)-.5); vec3 h=i==0?vec3(.98,.2,.55):i==1?vec3(1.,.78,.08):i==2?vec3(.12,.72,.9):i==3?vec3(.56,.26,.9):i==4?vec3(.16,.74,.4):vec3(1.,.42,.12); c=mix(c,h,.86*smoothstep(1.,.35,q)); } for(int i=0;i<2;i++){ vec2 k=u*(i==0?16.:27.),id=floor(k); float q=h1(id+float(i)*9.); if(q>.72){ vec3 h=q<.8?vec3(.98,.2,.55):q<.88?vec3(1.,.78,.08):q<.94?vec3(.12,.72,.9):vec3(.56,.26,.9); c=mix(c,h,smoothstep(.2,.12,length(fract(k)-.5-(vec2(h1(id+2.),h1(id+5.))-.5)*.5))); } } return c; }
#elif PLACE==30
  { c=mix(c,CL,smoothstep(.5,.76,f)*.96); for(int i=0;i<3;i++){ float g=float(i),y0=.4+.36*g,sag=.14*cos(u.x*1.7+g*1.3),y=y0-sag+.012*sin(u.x*9.+P*2.*PI+g*2.); c=mix(c,vec3(.3,.2,.2),smoothstep(.008,.004,abs(u.y-y))); float w0=.27,x=u.x+g*.13,id=floor(x/w0),ox=(fract(x/w0)-.5)*w0,sw=.02*sin(P*2.*PI+id*1.7+g); ox+=sw*(y-u.y)*4.; float dy=y-u.y,bot=.235+.018*cos(ox*2.*PI/.056); if(dy>0.&&dy<bot&&abs(ox)<.118){ float q=mod(id+g*2.,5.); vec3 h=q<1.?vec3(.95,.16,.42):q<2.?vec3(1.,.72,.05):q<3.?vec3(.1,.66,.36):q<4.?vec3(.42,.22,.78):vec3(1.,.42,.1); vec2 e=vec2(abs(ox),dy-.115); float a=atan(e.x,e.y),l=length(e); float hole=l-.052-.022*cos(a*6.); hole=max(hole,-(l-.022)); hole=min(hole,length(vec2(abs(e.x-.085),abs(e.y)-.07))-.013); hole=min(hole,length(vec2(mod(ox+.02,.04)-.02,dy-.03))-.009); if(hole>0.) c=mix(h,vec3(1.),.12*(1.-dy/.2)); } } return c; }
#elif PLACE==31
  { for(int i=0;i<13;i++){ float g=float(i),far=step(g,5.5); float x0=far>.5?-1.5+g*.6+.2*h1(vec2(g,1.)):-1.62+(g-6.)*.54+.2*h1(vec2(g,1.)); if(far<.5&&abs(x0)<.3) x0+=.5; float r0=far>.5?.2:.3,y0=far>.5?.14:.32+.1*h1(vec2(g,4.)); vec2 o=u-vec2(x0,y0); vec3 h=h1(vec2(g,7.))<.33?vec3(.86,.18,.08):h1(vec2(g,7.))<.66?vec3(1.,.5,.08):vec3(1.,.76,.14); h=mix(h,HZ,far*.45); if(abs(o.x+.012*sin(u.y*20.+g))<(far>.5?.014:.026)&&o.y<0.) c=mix(vec3(.3,.17,.12),HZ,far*.4); float l=length(o*vec2(1.,.86))/r0+.55*(fbm(u*7.+g*3.)-.5)+.3*(ns(u*30.+g)-.5); c=mix(c,h*mix(.72,1.15,smoothstep(-.8,.9,(o.y-o.x*.5)/r0+.8*(ns(u*20.+g*2.)-.5))),smoothstep(1.,.94,l)); } f*=.8; }
#elif PLACE==32
  { vec2 k=u*9.,id=floor(k); c=mix(c,vec3(.8,.6,.98),.3*smoothstep(.45,.75,fbm(u*1.4+3.))); c+=vec3(1.)*smoothstep(.07,.03,length(fract(k)-.5-(vec2(h1(id+2.),h1(id+5.))-.5)*.6))*step(.76,h1(id)); vec2 e=u-vec2(.62,.62); e*=rot(.35+.0*P); float R0=.36,m=length(e)/R0; if(m<1.){ vec2 g=abs(fract(e*13.+.5)-.5); float rd=smoothstep(.12,.2,min(g.x,g.y)); vec3 w=mix(vec3(.96,.7,.36),vec3(.7,.38,.12),rd); w=mix(w,vec3(1.,.82,.5),.5*smoothstep(.1,.02,min(g.x,g.y))*step(0.,e.y-e.x)); w=mix(w,vec3(.6,.28,.06),smoothstep(.86,.98,m)); w*=mix(.62,1.12,smoothstep(-.7,.7,(e.y-e.x)/R0)); c=mix(c,w,smoothstep(1.,.97,m)); } return c; }
#elif PLACE==61
  { c=mix(c,CL,smoothstep(.5,.76,f)*.95); float s=(1.62-length(u-vec2(.05,-.42)))/.11+.03*sin(u.x*5.+P*2.*PI),id=floor(s); vec3 k=id<1.?vec3(.93,.12,.16):id<2.?vec3(1.,.52,.08):id<3.?vec3(1.,.86,.12):id<4.?vec3(.12,.72,.3):id<5.?vec3(.12,.42,.94):vec3(.52,.2,.8); k=mix(k,vec3(1.),.42*smoothstep(1.1,.0,abs(s-1.3))); k=mix(k,k*.86,smoothstep(4.6,6.,s)); c=mix(c,k,smoothstep(-.06,.03,s)*smoothstep(6.06,5.97,s));
    for(int i=0;i<2;i++){ vec2 e=u-vec2(i==0?-1.28:1.36,-.1); float d0=1e3; for(int j=0;j<5;j++){ float h=float(j); d0=min(d0,length((e-vec2((h-2.)*.17,.05*sin(h*2.1)+.012*sin(P*2.*PI+h)))/vec2(1.,.86))-.16); } c=mix(c,mix(vec3(.78,.88,1.),vec3(1.),smoothstep(-.12,.14,e.y)),smoothstep(.02,-.02,d0)); } return c; }
#elif PLACE==60
  { float sg=1.; c=mix(c,CL,smoothstep(.5,.76,f)*.5); for(int i=-9;i<10;i++){ float g=float(i),x0=g*.27,gr=h1(vec2(g+30.,3.)),bb=.045*sin(P*2.*PI+g); float mid=.42+sg*(.16*g+.1*(gr-.5))+bb,hh=.1+.13*h1(vec2(g+30.,7.)),up=gr<.76?sg:-sg; vec3 k=up>0.?vec3(.1,.82,.42):vec3(.94,.2,.24); vec2 e=vec2(u.x-x0,u.y-mid); float wk=max(abs(e.x)-.013,abs(e.y)-hh-.12); vec2 q0=abs(e)-vec2(.075,hh)+.03; float bd=length(max(q0,0.))+min(max(q0.x,q0.y),0.)-.03; c=mix(c,k*.7,smoothstep(.006,-.004,wk)); vec3 b=mix(k*.72,k,smoothstep(.075,-.03,e.x)); b=mix(b,vec3(1.),.62*smoothstep(.022,.006,abs(e.x+.035))*smoothstep(.0,-.03,bd)); c=mix(c,b,smoothstep(.006,-.004,bd)); } return c; }
#elif PLACE==64
  { c=mix(c,CL,smoothstep(.5,.76,f)*.8); float m=length(u-vec2(-.5,.5)); c+=vec3(.3,.26,.02)*exp(-2.6*m); c=mix(c,vec3(1.,.95,.55),smoothstep(.25,.235,m)); for(int i=0;i<16;i++){ float g=float(i),s=mod(g,2.)<.5?-1.:1.,x0=s*(.72+.1*g+.06*h1(vec2(g,2.))),h=.42+.62*h1(vec2(g,4.)),y=u.y+.17,sw=.05*sin(P*2.*PI+g)*y; float x=u.x-x0-sw-.12*s*y*y*(h1(vec2(g,6.))-.3); vec3 k=mix(vec3(.05,.32,.14),vec3(.3,.62,.2),h1(vec2(g,8.))); c=mix(c,k,smoothstep(.006,-.004,max(abs(x)-.024*(1.-y/(h*1.15)),y-h))); if(h1(vec2(g,9.))>.45){ vec2 e=vec2(x,y-h+.06); c=mix(c,mix(vec3(.3,.15,.05),vec3(.55,.3,.12),smoothstep(.03,-.03,x)),smoothstep(.006,-.004,max(length(vec2(e.x,max(abs(e.y)-.08,0.)))-.032,0.)-.0005)); } } return c; }
#elif PLACE==68 // the flag, heavy cloth in the wind
  { float e0=.012,h0=cloth(u),hx=(cloth(u+vec2(e0,0.))-h0)/e0,hy=(cloth(u+vec2(0.,e0))-h0)/e0; vec3 nn=normalize(vec3(-hx*.34,-hy*.34,1.)); float l=clamp(dot(nn,normalize(vec3(-.55,.5,.62)))*1.25-.12,0.,1.); vec2 q=u+vec2(.022*hx,.085*h0+.006*hy); q*=rot(.17); float gr=.94+.12*ns(u*90.);
    float s=(q.y+.6)/.19,rd0=smoothstep(-.09,.09,sin(s*PI)); vec3 w=mix(vec3(.4,.66,.74),vec3(1.,.965,.88),smoothstep(.1,.72,l)),k=mix(vec3(.36,.02,.05),vec3(.96,.2,.1),smoothstep(.05,.9,l)); c=mix(w,k,rd0);
    vec3 b=mix(vec3(.015,.04,.2),vec3(.09,.28,.86),smoothstep(.05,.95,l)); vec2 g=(q-vec2(-.13,.4))/.27; float id=floor(g.y); g.x+=.5*mod(id,2.); vec2 o=fract(g)-.5; o*=rot(.16); float a=atan(o.x,o.y),sg=PI/5.,bb=mod(a+sg,2.*sg)-sg; vec2 z=length(o)*vec2(sin(abs(bb)),cos(bb)),A0=vec2(0.,.37),e=.15*vec2(sin(sg),cos(sg))-A0; float s0=(e.x*(z.y-A0.y)-e.y*(z.x-A0.x))/length(e); b=mix(b,w,smoothstep(.02,-.02,s0)); c=mix(c,b,smoothstep(.008,-.008,max(q.x-.06,.4-q.y))); c*=gr; c+=.16*pow(l,9.); return c; }
#elif PLACE==72
  { c=mix(c,CL,smoothstep(.5,.76,f)*.95); for(int i=0;i<13;i++){ float g=float(i),v0=fract(P+h1(vec2(g,3.))),s=.09+.13*h1(vec2(g,8.)); vec2 e=(u-vec2(-2.2+4.4*fract(g*.382)+.05*sin(v0*2.*PI+g),-.3+2.1*v0))/s; e*=rot(.3*sin(v0*2.*PI+g*2.)); float h=length(vec2(e.x,e.y-.7*sqrt(abs(e.x))+.2))-.78; vec3 k=mix(vec3(.86,.05,.28),vec3(1.,.42,.58),smoothstep(-.7,.7,e.y)); k=mix(k,vec3(1.),.75*smoothstep(1.,.4,length((e-vec2(-.36,.42))*rot(.6)/vec2(.22,.12)))); c=mix(c,k,smoothstep(.05,-.03,h)*smoothstep(0.,.1,v0)*smoothstep(1.,.9,v0)); } return c; }
#elif PLACE==73
  { vec2 e=u-vec2(0.,.4); float a=atan(e.x,e.y)+P*2.*PI/10.; return mix(c,mix(vec3(1.),c,smoothstep(.2,1.9,length(e))),.55*smoothstep(-.1,.1,sin(a*10.))); }
#elif PLACE==33
  { float l=length(u-vec2(0.,.3)); float g=l*3.2-P; float id=floor(g),o=abs(fract(g)-.5); c+=vec3(.95,.36,.31)*smoothstep(.07,.02,o)*exp(-.9*l)*.75+vec3(.9,.36,.3)*.3*exp(-2.2*l); return c; }
#elif PLACE==24
  { c=mix(c,CL,smoothstep(.5,.76,f)*.95); vec2 e=(u-vec2(-.6,.56))/.36; float w=max(abs(cos(P*2.*PI)),.12); c+=vec3(.5,.34,.08)*exp(-2.2*length(e)); e.x/=w; float l=length(e); vec3 k=mix(vec3(1.,.58,.03),vec3(1.,.9,.4),smoothstep(-.9,.9,e.y-.5*e.x)); k=mix(k,mix(vec3(1.,.95,.6),vec3(.86,.44,.02),smoothstep(.3,-.5,e.y-.4*e.x)),smoothstep(.8,.84,l)); k=mix(k,vec3(.8,.4,.02),.6*smoothstep(.05,.0,abs(l-.8))); k=mix(k,vec3(.78,.38,.0),.5*smoothstep(.1,.0,btc(e/1.02-vec2(.02,-.03)))); k=mix(k,vec3(1.),smoothstep(.02,-.02,btc(e/1.02))); k=mix(k,vec3(1.),.45*smoothstep(.12,.0,abs(e.x*.8+e.y*.6-1.6+3.2*fract(P*2.+.5)-.0))*step(.3,w)); return mix(c,k,smoothstep(1.02,.98,l)); }
#elif PLACE==22
  { float m=length(u-vec2(-.55,.12)); c+=vec3(.4,.18,.02)*exp(-2.6*m); c=mix(c,vec3(1.,.96,.76),smoothstep(.27,.255,m)); }
#elif PLACE==17
  { for(int i=0;i<4;i++){ float g=float(i),y=.18+.17*g+.2*sin(u.x*(1.2+.2*g)+g*1.1+P*2.*PI)+.12*u.x; float q=u.y-y; c=mix(c,vec3(1.),.34*smoothstep(-.34,.0,q)*step(q,0.)+.5*smoothstep(.012,.0,abs(q))); } return c; }
#elif PLACE==15
  { for(int i=0;i<16;i++){ float g=float(i); vec2 o=vec2(h1(vec2(g,1.))*2.8-1.4,h1(vec2(g,2.))*1.35-.12); float r0=.06+.13*h1(vec2(g,3.)),q=length(u-o)/r0; vec3 k=g<7.?vec3(1.,.2,.14):g<12.?vec3(1.,.62,.2):vec3(.2,.8,.78); c+=k*(smoothstep(1.,.93,q)*.46+smoothstep(.12,.0,abs(q-.93))*.2)*(.8+.2*sin(P*2.*PI+g*2.)); } return c; }
#elif PLACE==12
  c=mix(c,vec3(1.,.9,.5),smoothstep(.42,.4,length(u-vec2(-.1,.12)))*.95);
#endif
#if PLACE==5
  { vec2 k=u*15.,id=floor(k); c+=vec3(.75,.8,.9)*smoothstep(.07,.02,length(fract(k)-.5-(vec2(h1(id+2.),h1(id+5.))-.5)*.6))*step(.8,h1(id)); f*=.8; }
#endif
  return mix(c,CL,smoothstep(.5,.76,f)*.96); }
vec3 jelly(vec3 c,vec3 n,vec3 v,float sh,float ao){ float f=clamp(dot(n,v),0.,1.); vec3 deep=pow(c,vec3(2.1))*.6,lite=mix(c,vec3(1.),.5); vec3 k=mix(deep,c,smoothstep(.0,.6,f)); k=mix(k,lite,.85*smoothstep(.1,.95,dot(n,normalize(vec3(.28,-.72,.62))))*smoothstep(.12,.55,f)); k*=mix(.95,1.04,sh)*mix(.74,1.,ao);
  float w=dot(n,normalize(vec3(-.12,.86,.5))); k=mix(k,vec3(1),smoothstep(.70,.80,w)*mix(.34,.95,smoothstep(.72,1.,w))*mix(.35,1.,ao)); return k+vec3(1)*.5*sh*pow(clamp(dot(reflect(-L,n),v),0.,1.),70.); }
vec3 toy(vec3 c,vec3 n,vec3 v,float sh,float ao,float g){ float d=clamp(dot(n,L),0.,1.)*sh; vec3 k=c*(d*1.0+mix(.42,.66,n.y*.5+.5)*ao); float f=pow(1.-clamp(dot(n,v),0.,1.),4.); k=mix(k,vec3(1),f*.25*g); float w=dot(n,normalize(vec3(-.2,.8,.56))); k=mix(k,vec3(1),g*.5*smoothstep(.84,.9,w)); return k+g*sh*pow(clamp(dot(reflect(-L,n),v),0.,1.),60.)*.6; }
vec3 gold(vec3 n,vec3 v,float sh,float ao){ vec3 r=reflect(-v,n); float e=.5+.5*r.y; vec3 k=mix(vec3(.86,.5,.04),vec3(1.,.82,.2),smoothstep(.1,.7,e)); k=mix(k,vec3(1.,.97,.72),smoothstep(.78,.95,e)); k=mix(k,vec3(.98,.64,.08),.5*smoothstep(.08,.0,abs(r.y+.02))); return k*mix(.8,1.05,sh)*mix(.7,1.,ao)+pow(clamp(dot(r,L),0.,1.),40.)*.8*sh; }
#if PLACE==68 && !defined(CUT)
vec3 usaCol(vec3 p,vec3 n,vec3 v,float m,float sh,float ao){ float who=0.; if(m>=369.){ m-=200.; who=2.; } else if(m>=269.){ m-=100.; who=1.; } bool two=who>.5; sh=mix(.45,1.,sh); ao=mix(.35,1.,ao); vec3 rr=reflect(-v,n); float e=rr.y;
  if(m<=173.&&m>=170.){ vec3 q=birdAt(p,two?1:0),w=wingAt(q,.2*sin(P*2.*PI+(two?2.4:0.))-.04); if(m==173.) return toy(vec3(1.,.99,.97),n,v,sh,ao,.25); vec3 c=m==170.?vec3(.36,.19,.09):m==171.?vec3(.46,.26,.13):vec3(.24,.125,.065); float l=length(w.xy-vec2(.5,.25)); c*=m==172.?mix(1.25,.62,smoothstep(.25,.75,l)):1.; c*=.9+.18*ns(q.xy*vec2(26.,14.)); return toy(c*1.25,n,v,sh,ao,.28); }
  if(m==174.) return toy(vec3(1.,.7,.06),n,v,sh,ao,.7); if(m==175.) return toy(vec3(.075,.075,.085),n,v,sh,ao,.35);
  if(m==178.){ vec3 c=mix(vec3(.08,.2,.32),vec3(.6,.88,1.),smoothstep(-.2,.7,e)); return c+vec3(1.)*.6*smoothstep(.42,.46,e+.4*rr.x)*smoothstep(.62,.58,e+.4*rr.x); }
  if(m==181.){ vec3 q=gunAt(p,two?-1.:1.); vec3 c=mix(vec3(.36,.15,.05),vec3(.66,.32,.12),ns(vec2(q.x*5.+2.*ns(q.xy*vec2(3.,14.)),q.y*34.))); return toy(c,n,v,sh,ao,.8); }
  if(m==185.) return mix(vec3(1.,.55,.1),vec3(1.,.96,.75),clamp(dot(n,v),0.,1.)); if(m==183.||m==184.){ vec3 q=jetAt(p,int(who)); vec3 c=m==183.?mix(vec3(.62,.67,.74),vec3(.95,.97,1.),step(.0,q.y)):vec3(.8,.84,.9); if(m==184.) c=mix(c,vec3(.9,.08,.13),step(.3,abs(q.z))); if(m==184.&&abs(q.y)>.05) c=vec3(.1,.25,.8); return toy(c,n,v,sh,mix(.6,1.,ao),.8); }
  if(m==182.) return gold(n,v,sh,ao); vec3 c=mix(vec3(.1,.11,.14),vec3(.5,.54,.6),smoothstep(-.5,.1,e)); c=mix(c,vec3(.18,.2,.25),smoothstep(.08,.16,e)*smoothstep(.45,.3,e)); c=mix(c,vec3(.97,.98,1.),smoothstep(.4,.75,e)); if(m==180.) c*=vec3(.62,.66,.76); return c*mix(.6,1.05,sh)*ao; }
#endif
vec3 shade(vec3 p,vec3 n,vec3 v,float m,float sh,float ao){ vec3 q=onHead(p);
#if HAT==60
  if(bite(coin(p))<.012) return toy(vec3(.36,.17,.08),n,v,mix(.7,1.,sh),mix(.6,1.,ao),.5); { vec3 k=coin(p); float in_=smoothstep(.5,.485,length(k.xy)); vec3 c=gold(n,v,mix(.75,1.,sh),mix(.55,1.,ao)); return mix(c,mix(c*vec3(.99,.81,.46),mix(c,vec3(1.,.95,.62),.62),smoothstep(.066,.09,abs(k.z)+.0)),in_); }
#endif
#if PLACE==68 && !defined(CUT)
  if(m>=170.) return usaCol(p,n,v,m,sh,ao);
#endif

#ifdef WEAR
#if WEAR==6
  p=HELD(p);
#else
  q=onWear(p);
#ifdef HATUP
  if(WEAR==4) q=(q-vec3(0,HATUP,0))/HATS;
#endif
#endif
#endif
#if IT==30
  if(m==86.) return toy(vec3(.96,.2,.26),n,v,1.,1.,.8);
  if(m==85.){ vec3 k=p-vec3(0,.72,0); k.xy*=rot(SW); k+=vec3(0,.72,0); k.y+=.18; float lv=.12+.02*sin(k.x*7.+P*4.*PI)-SW*k.x*1.6,f=clamp(dot(n,v),0.,1.); vec3 air=mix(vec3(.7,.86,.9),vec3(.98,1.,1.),smoothstep(.15,.8,f)),wt=mix(vec3(.1,.56,.72),mix(vec3(.5,.92,.94),vec3(.2,.74,.86),smoothstep(.1,-.7,k.y)),smoothstep(.0,.6,f)); vec3 c=mix(air,wt,smoothstep(.012,-.012,k.y-lv)); c=mix(c,vec3(1.),.8*smoothstep(.022,.008,abs(k.y-lv)));
    for(int i=0;i<2;i++){ float g=float(i),s=i==0?1.:-1.; vec2 u=k.xy-vec2(s*(.03+.05*sin(P*2.*PI)),i==0?-.12:-.42); u.x*=s; u.y+=.035*sin(P*4.*PI+u.x*9.)*smoothstep(.1,-.4,u.x); float b=length(u/vec2(.24,.115))-1.; vec2 z=u-vec2(-.24,0.); z.y=abs(z.y); z*=rot(-.5); b=min(b,length((z-vec2(-.09,0.))/vec2(.125,.06))-1.); b=min(b,length((u-vec2(-.02,.1))/vec2(.1,.07))-1.); vec3 kc=i==0?vec3(.04,.7,.4):vec3(.96,.18,.22); kc=mix(kc,mix(kc,vec3(1.),.45),smoothstep(.02,.1,u.y)); c=mix(c,kc,smoothstep(.06,-.06,b)); c=mix(c,vec3(1.),smoothstep(.034,.026,length(u-vec2(.14,.025)))); c=mix(c,vec3(.02),smoothstep(.02,.013,length(u-vec2(.147,.025)))); }
    c=mix(c,vec3(1.),.85*smoothstep(.05,.03,length((k.xy-vec2(-.33,.0))*mat2(.95,.3,-.3,.95)/vec2(.55,2.2)))); float w=dot(n,normalize(vec3(-.3,.75,.58))); return c+vec3(1.)*.4*smoothstep(.9,.96,w); }
#endif
  if(m==1.){
#ifdef FACE
    vec3 f=p-vec3(0,.34+.05*sin(PO*2.*PI),0); f.xz*=rot(-SPIN); return mix(jelly(BODY,n,v,sh,ao),toy(FC,n,v,sh,ao,.8),smoothstep(.012,-.012,faceOf(f)));
#else
#if HAT==26
    { vec3 w=jelly(mix(vec3(.02,.42,.95),vec3(.3,.88,1.),smoothstep(-.6,.9,p.y)),n,v,sh,ao); float ca=abs(ns(p.xy*6.+vec2(sin(P*2.*PI),cos(P*2.*PI))*.5)-.5)+abs(ns(p.xy*9.+7.)-.5); return w+vec3(.35,.5,.45)*smoothstep(.16,.02,ca)*smoothstep(-.9,.2,p.y); }
#endif
#if HAT==50
    { vec3 fc=jelly(BODY,n,v,sh,ao); if(q.z>.0&&p.y>.1){ float g=max(abs(q.y+.07-.55*q.x*q.x)-.016,abs(q.x)-.33); fc=mix(fc,vec3(.05,.2,.08),smoothstep(.008,-.008,g)); fc=mix(fc,vec3(1.,.6,.62),.5*smoothstep(.07,.03,length(vec2(abs(q.x)-.34,q.y+.03)))); } return fc; }
#endif
#ifdef TEAM
    if(p.y<.19){ float x=p.x,y=p.y,s=abs(x)-.42-.1*smoothstep(.1,-.3,y); vec3 c;
#if TEAM==1 // Brazil
      c=vec3(1.,.83,.06); vec2 e=(p.xy-vec2(0,-.24)); float rh=abs(e.x)/.27+abs(e.y)/.175-1.; if(p.z>0.){ c=mix(c,vec3(.02,.56,.26),smoothstep(.03,-.03,rh-.3)); c=mix(c,vec3(1.,.83,.06),smoothstep(.03,-.03,rh)); float q9=length(e)-.095; c=mix(c,vec3(.05,.2,.6),smoothstep(.008,-.008,q9)); c=mix(c,vec3(1.),smoothstep(.012,.004,abs(length(e-vec2(-.03,-.2))-.215))*step(q9,0.)); } c=mix(c,vec3(.02,.56,.26),smoothstep(.0,.015,s-.07));
#elif TEAM==2 // Argentina
      c=mix(vec3(1.),vec3(.38,.72,.95),smoothstep(-.12,.12,cos(x*2.*PI/.3))); vec2 e=p.xy-vec2(0,-.2); float a=atan(e.x,e.y),l=length(e); if(p.z>0.){ c=mix(c,vec3(1.),smoothstep(.15,.14,l)); c=mix(c,vec3(.98,.7,.1),smoothstep(.006,-.006,l-.06-.05*abs(fract(a*8./PI)-.5)*2.)); }
#elif TEAM==3 // Nigeria
      c=mix(vec3(1.),vec3(.0,.5,.28),smoothstep(-.012,.012,abs(x)-.17));
#elif TEAM==4 // India
      c=y>-.08?vec3(1.,.6,.16):y>-.34?vec3(1.):vec3(.08,.54,.2); vec2 e=p.xy-vec2(0,-.21); float a=atan(e.x,e.y),l=length(e); if(p.z>0.) c=mix(c,vec3(.03,.1,.52),max(smoothstep(.014,.008,abs(l-.088)),max(smoothstep(.02,.014,l),smoothstep(.34,.2,abs(fract(a*12./PI)-.5)*-1.+.5)*step(l,.088)*.9)));
#elif TEAM==7 // the USA: one star
      c=COL2; { vec2 k=vec2(x,y+.2); float sg=PI/5.,b=mod(atan(k.x,k.y)+sg,2.*sg)-sg; vec2 z=length(k)*vec2(sin(abs(b)),cos(b)),A0=vec2(0.,.2),e=.08*vec2(sin(sg),cos(sg))-A0; float s0=(e.x*(z.y-A0.y)-e.y*(z.x-A0.x))/length(e); if(p.z>0.) c=mix(c,vec3(1.),smoothstep(.006,-.006,s0)); }
#elif TEAM==6 // Satoshi
      c=mix(vec3(1.,.42,.02),vec3(1.,.66,.12),smoothstep(-.6,.2,y)); if(p.z>0.) c=mix(c,vec3(1.),smoothstep(.022,-.022,btc((p.xy-vec2(0,-.215))/.36)));
#else // Mexico
      c=x<-.17?vec3(.0,.45,.3):x<.17?vec3(1.):vec3(.82,.08,.16);
#endif
      return jelly(mix(c,vec3(1.),.04),n,v,sh,ao); }
#endif
#if HAT==43
    { vec3 c=jelly(BODY,n,v,sh,ao); vec2 k=p.xy; k.x=abs(k.x); float br=.5+.5*sin(P*2.*PI),b=1e3; vec2 z=q.xy; z.x=abs(z.x); float hd=min(length((z-vec2(0,.075))*vec2(1.,1.06))-.265,length(max(abs(z-vec2(0,-.17))-vec2(.1,.07),0.))-.05);
      if(q.y>-.3&&p.y>.2){ float so=length((z-vec2(.112,.045))*vec2(1.,.92)*rot(.12))-.076,no=max(z.x*1.5-(.0-(q.y+.05)),-(q.y+.115)); no=max(no,q.y+.055); float tt=max(abs(q.y+.205)-.045,min(abs(z.x)-.007,abs(z.x-.068)-.007)); b=max(hd,-min(so,min(no,tt))); }
      else { b=max(k.x-.034-.012*sin(p.y*46.),max(p.y-.16,-p.y-.7)); for(int i=0;i<4;i++){ float j=float(i),w=j<.5?.24:j<1.5?.3:j<2.5?.3:.24; float y=p.y+.02+.128*j+.34*k.x*k.x*(1.+.1*br); b=min(b,max(abs(y)-.031*(1.-.5*k.x/w),k.x-w)); } vec2 a=k-vec2(.03,.1),ba=vec2(.3,-.04); b=min(b,length(a-ba*clamp(dot(a,ba)/dot(ba,ba),0.,1.))-.026); a=k-vec2(.4,.0); ba=vec2(.14,-.52); b=min(b,length(a-ba*clamp(dot(a,ba)/dot(ba,ba),0.,1.))-.03); b=min(b,min(length(k-vec2(.4,.02))-.05,length(k-vec2(.54,-.52))-.046)); }
      float fr=smoothstep(.1,.45,n.z); c+=vec3(.3,.8,1.)*.34*exp(-16.*max(b,0.))*fr; vec3 bn=mix(vec3(.78,.93,1.),vec3(1.),smoothstep(0.,-.03,b)); c=mix(c,bn,.95*smoothstep(.007,-.007,b)*fr); return c+vec3(1.)*.55*pow(clamp(dot(reflect(-L,n),v),0.,1.),50.); }
#endif
    return jelly(BODY,n,v,sh,ao);
#endif
  }
  if(m==150.){ vec3 u=q-vec3(0,.21,0); float a=atan(u.x,u.z); vec3 c=mix(vec3(.1,.16,.72),vec3(.2,.3,.95),smoothstep(-.1,.8,u.y)); if(u.y>.17){ vec2 k=vec2(a/(2.*PI)*7.+floor((u.y-.17)/.26)*.5,(u.y-.17)/.26),id=floor(k),o=(fract(k)-.5)*vec2(1.25,1.); float sz=smoothstep(.95,.3,u.y); float s=mod(id.x+id.y,2.)<.5?max(length(o)-.26*sz,.21*sz-length(o-vec2(.11,.05))):length(o)-(.13+.08*pow(abs(cos(atan(o.x,o.y)*2.5)),3.))*sz; c=mix(c,vec3(1.,.84,.24),smoothstep(.02,-.02,s)); } return toy(c,n,v,mix(.55,1.,sh),mix(.5,1.,ao),.2); }
  if(m==151.){ vec3 o=(p-vec3(-.76,1.22,.34))/.17; float sw=ns(o.xy*2.4+vec2(cos(P*2.*PI),sin(P*2.*PI))*.8+2.*ns(o.yz*2.)); vec3 c=mix(vec3(.05,.6,.42),mix(vec3(.35,1.,.75),vec3(.95,1.,.85),smoothstep(.5,.85,sw)),smoothstep(.2,.6,sw)); c+=vec3(.4,1.,.8)*pow(1.-clamp(dot(n,v),0.,1.),2.)*.5; return c+smoothstep(.93,.97,dot(n,normalize(vec3(-.4,.7,.6)))); }
#if HAT>=46 && HAT<=50
  if(m==160.){ vec3 c=jelly(HAT==46?vec3(.96,.78,.66):mix(BODY,vec3(1.),.62),n,v,mix(.7,1.,sh),mix(.7,1.,ao)); if(HAT==47){ vec2 e=vec2(abs(q.x)-.045,q.y+.155); c=mix(c,vec3(.12,.06,.04),smoothstep(.007,-.007,max(abs(length(e)-.045)-.009,e.y))); } return c; } if(m==161.) return toy(vec3(1.),n,v,mix(.62,1.,sh),mix(.55,1.,ao),.2); if(m==162.){ float k=smoothstep(.3,.78,length(q.xy)); return toy(mix(vec3(1.,.96,.84),vec3(.5,.36,.24),smoothstep(.55,1.05,length(q.xy))*.9),n,v,mix(.6,1.,sh),ao,.7); }
  if(m==163.) return gold(n,v,sh,ao); if(m==167.) return toy(vec3(.05,.045,.06),n,v,1.,1.,1.)+smoothstep(.9,.95,dot(n,normalize(vec3(-.3,.6,.75))));
#endif
#if HAT==44
  if(m==155.){ vec3 c=vec3(.9,.07,.12); float st=abs(length((q.xz-vec2(0,.4))/vec2(.415,.4))-.86); c=mix(c,vec3(1.,.5,.5),.5*smoothstep(.012,.004,st)*step(.3,q.z)); return toy(c,n,v,mix(.6,1.,sh),mix(.55,1.,ao),.55); }
  if(m==154.){ float seam=q.z-.02-.12*(q.y-.2); if(seam<0.){ vec2 k=vec2(atan(q.x,-q.z)*9.,q.y*20.); k.x+=.5*mod(floor(k.y),2.); float ho=smoothstep(.36,.2,length(fract(k)-.5)); return toy(mix(vec3(.12,.3,.86),vec3(.03,.08,.36),ho),n,v,mix(.6,1.,sh),mix(.6,1.,ao),.3); }
    vec3 c=vec3(1.); c=mix(c,vec3(.12,.3,.86),smoothstep(.016,.008,seam)); vec2 e=vec2(q.x,q.y-.385)/1.22; float l=1e3; { vec2 k=e+vec2(.142,0.); l=k.y>-.022?length(vec2(abs(k.x)-.044,max(k.y-.066,0.))):abs(length(k+vec2(0,.022))-.044); }
    { vec2 k=e.y<0.?-e:e; k-=vec2(0,.034); float a=atan(k.y,k.x),s=abs(length(k)-.034); if(a>-PI*.5&&a<.45) s=min(length(k-.034*vec2(cos(.45),sin(.45))),length(k-vec2(0,-.034))); l=min(l,s); }
    { vec2 k=e-vec2(.142,0.); k.x=abs(k.x); vec2 pa=k-vec2(0,.066),ba=vec2(.052,-.132); l=min(l,length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))); l=min(l,length(vec2(max(k.x-.034,0.),k.y+.026))); }
    c=mix(c,vec3(.88,.06,.12),smoothstep(.004,-.004,l-.0265)); c=mix(c,vec3(1.),smoothstep(.003,-.003,l-.021)); c=mix(c,vec3(.07,.18,.68),smoothstep(.004,-.004,l-.0165)); return toy(c,n,v,mix(.66,1.,sh),mix(.6,1.,ao),.12); }
#endif
  if(m==130.) return toy(vec3(.86,.06,.08),n,v,mix(.5,1.,sh),mix(.5,1.,ao),.15); if(m==132.) return toy(vec3(1.),n,v,mix(.6,1.,sh),mix(.6,1.,ao),.0);
  if(m==131.){ vec3 u=q-vec3(0,.25,0); float a=atan(u.x,u.z)+PK8*.5,a2=mod(a,PK8)-PK8*.5,in1=step(dot(n.xz,u.xz),0.); vec3 c=HC*(a2>0.?1.06:.8)*mix(1.,.62,in1); return c*(.86+.42*clamp(dot(n,normalize(vec3(.3,.8,.5))),0.,1.))*mix(.8,1.,sh)*mix(.6,1.,ao)+.05*pow(clamp(1.-dot(n,v),0.,1.),2.); } // flat, in two tones, like the old game's
  if(m==141.) return toy(mix(vec3(.36,.42,.14),vec3(.56,.46,.2),.5+.5*sin(atan(p.x,p.z)*6.)),n,v,mix(.5,1.,sh),mix(.5,1.,ao),.1); if(m==142.) return toy(vec3(.97,.93,.82),n,v,mix(.55,1.,sh),mix(.5,1.,ao),.25); if(m==143.) return vec3(.1,.06,.12)*(.6+.4*n.y);
  if(m==144.) return toy(vec3(.96,.46,.1)*(.72+.34*ns(p.xy*3.)),n,v,mix(.5,1.,sh),mix(.4,1.,ao),.25);
  if(m==140.){ vec3 u=(q-vec3(0,.05,0))/.93; float g=abs(cos(atan(u.x,u.z)*4.5)); vec3 c=toy(mix(vec3(.9,.34,.03),vec3(1.,.58,.1),smoothstep(0.,.6,g)),n,v,mix(.6,1.,sh),mix(.65,1.,ao),.6); if(u.z<.05) return c;
    for(int s=0;s<2;s++){ vec2 o=u.xy+(s==0?vec2(0.):vec2(-.014,-.018)); vec2 e=vec2(abs(o.x)-.215,o.y-.0); float f=max(abs(e.x)*1.35+e.y-.18,-e.y)*.7; f=smax(f,length(e-vec2(0.,.05))-.13,.03); float w=.1*(1.-pow(abs(o.x)/.39,2.)),q0=o.y+.27-.9*o.x*o.x; float mo=max(abs(q0)-w,abs(o.x)-.37); mo=max(mo,-max(abs(abs(o.x)-.13)-.042,.02-q0)); f=min(f,mo);
      c=mix(c,s==0?vec3(.66,.24,.02):mix(vec3(1.,.66,.1),vec3(1.,.97,.6),smoothstep(.45,.0,length(o+vec2(0.,.14)))),smoothstep(.007,-.004,f)); }
    return c; }
  if(m==97.) return toy(mix(vec3(.3,.31,.33),vec3(.4,.41,.43),ns(q.xz*30.)),n,v,mix(.55,1.,sh),mix(.5,1.,ao),.2); if(m==98.) return toy(vec3(.08),n,v,sh,ao,.3); if(m==99.) return toy(vec3(.93,.34,.29),n,v,mix(.7,1.,sh),mix(.6,1.,ao),.8);
  if(m==101.) return toy(mod(floor((p.y<.03?p.y*9.:atan(p.x,p.z)*3.2)),2.)<.5?vec3(.78,.16,.12):vec3(1.,.9,.74),n,v,mix(.6,1.,sh),mix(.5,1.,ao),.15); if(m==102.) return toy(vec3(.13,.36,.33)*(.86+.2*sin(atan(q.x,q.z)*26.)),n,v,mix(.6,1.,sh),mix(.5,1.,ao),.2); if(m==103.) return toy(vec3(1.,.93,.82),n,v,mix(.6,1.,sh),mix(.5,1.,ao),.15);
#if HAT==39
  if(m>=120.) return toy(m<121.?vec3(1.,.83,.06):m<122.?vec3(.02,.62,.3):vec3(.1,.3,.8),n,v,1.,1.,.4);
#endif
#if HAT==38
  if(m>=110.&&m<120.){ float g=h1(vec2(m,3.)); return toy(g<.33?vec3(.86,.18,.08):g<.66?vec3(1.,.5,.08):vec3(1.,.78,.16),n,v,1.,1.,.2); }
#endif
#if HAT==36
  if(m==93.) return toy(mix(vec3(.7,.62,.94),vec3(.93,.89,1.),smoothstep(.27,.285,q.y)*step(p.y,1.3)*step(.4,p.y)),n,v,mix(.6,1.,sh),mix(.6,1.,ao),.6); if(m==95.) return toy(vec3(1.,.78,.08),n,v,mix(.6,1.,sh),mix(.6,1.,ao),.6); if(m==96.) return toy(vec3(.2,.16,.3),n,v,sh,ao,.4);
  if(m==146.){ vec2 k=p.xy-vec2(-.74,.31+.05*sin(P*4.*PI)); vec2 g=abs(fract(k*8.+.5)-.5); return toy(mix(vec3(1.,.74,.38),vec3(.72,.4,.13),smoothstep(.16,.24,max(.5-g.x,.5-g.y)-.22)),n,v,mix(.6,1.,sh),mix(.6,1.,ao),.3); }
  if(m==94.){ vec3 c=toy(vec3(.08,.06,.13),n,v,1.,1.,.3); c=mix(c,vec3(1.),.8*smoothstep(.012,-.012,length(max(abs((q.xy-vec2(-.4,.115))*rot(.3))-vec2(.055,.0),0.))-.022)*step(.2,q.z)); float bl=1.-.92*exp(-pow((P-.55)/.03,2.)); vec2 e=vec2(abs(q.x)-.21,(q.y+.0)/bl),g=abs(e)-vec2(.074,.095)+.055; float ey=length(max(g,0.))+min(max(g.x,g.y),0.)-.055; float px=min(max(abs(q.x)-.03,abs(q.y+.185)-.03),max(abs(abs(q.x)-.06)-.03,abs(q.y+.145)-.03));
    c=mix(c,vec3(1.,.55,.7),smoothstep(.01,-.01,length(max(abs(vec2(abs(q.x)-.39,q.y+.13))-vec2(.03,.0),0.))-.034)*step(.2,q.z)); c=mix(c,vec3(1.,.82,.14)*1.05,smoothstep(.008,-.008,min(ey,px))*step(.2,q.z)); return mix(c,vec3(1.,.98,.86),smoothstep(.026,.016,length(vec2(q.x+(q.x>0.?-.185:.235),q.y-.035)))*step(.2,q.z)*step(.5,bl)); }
#endif

  if(m==2.){ float a=mod(floor((atan(q.x,q.z)+PI)/(PI/3.))+2.,4.); vec3 c=a<.5?vec3(1.,.8,.08):a<1.5?vec3(.95,.15,.15):a<2.5?vec3(.13,.45,.96):vec3(.12,.7,.34); return toy(c,n,v,sh,ao,.55); }
  if(m==2.5) return toy(vec3(.95,.15,.15),n,v,sh,ao,1.); if(m==3.) return toy(vec3(.1,.6,.29),n,v,sh,ao,.4); if(m==4.) return toy(vec3(.2,.55,1.),vec3(n.x*.3,abs(n.y),abs(n.z)),v,1.,1.,.5); if(m==5.) return gold(n,v,sh,ao);
  if(m==6.) return jelly(vec3(.98,.13,.25),n,v,sh,1.); if(m==7.) return toy(vec3(.3,.78,.2),n,v,sh,ao,.5); if(m==8.) return toy(vec3(1.,.99,.97),n,v,mix(.6,1.,sh),mix(.6,1.,ao),.0); if(m==9.) return toy(vec3(1.,.76,.06),n,v,sh,ao,.3);
  if(m==10.) return mix(vec3(.72,.78,.9),vec3(1.),clamp(.5+.55*n.y+.15*n.x*-1.,0.,1.)); if(m==11.) return mix(vec3(.25,.6,1.),vec3(.85,.96,1.),clamp(n.y*.5+.5,0.,1.));
  if(m==12.) return toy(vec3(1.,1.,1.)*.96,n,v,mix(.5,1.,sh),mix(.6,1.,ao),.8); if(m==13.) return jelly(vec3(.98,.2,.35),n,v,sh,1.);
  if(m==14.){ vec3 u=q-vec3(0,.3,0); float s=fract(atan(u.x,u.z)/(2.*PI)*3.+u.y*1.6-P); vec3 c=s<.34?vec3(1.,.8,.1):s<.67?vec3(1.,.28,.5):vec3(.2,.62,1.); return toy(c,n,v,sh,ao,.5); } if(m==15.) return toy(vec3(1.),n,v,mix(.5,1.,sh),mix(.6,1.,ao),.0);
  if(m==16.) return toy(vec3(.8,.46,.2),n,v,sh,ao,.12); if(m==17.) return toy(vec3(.98,.86,.62),n,v,sh,ao,.2);
  if(m==18.) return toy(vec3(.8,.86,.98),n,v,mix(.6,1.,sh),1.,1.); if(m==19.) return jelly(vec3(.35,.98,.62),n,v,1.,1.); if(m==20.){ vec3 u=p-vec3(0,1.42,0); float i=mod(floor((atan(u.x,u.z)+P*2.*PI/8.)/(2.*PI/8.)+.5),2.); return i<.5?vec3(1.,.85,.2):vec3(1.,.35,.45); }
#if IT>=21
  { vec3 k=pose(p); vec3 nk=n; nk.yz*=rot(.2); nk.xz*=rot(-.5); float dl=clamp(dot(n,L),0.,1.)*mix(.5,1.,sh);
    if(m==55.) return gold(n,v,sh,ao);
    if(m==50.||m==51.||m==54.){ vec3 w=k,nn=nk; if(m==51.){ w=lid(k); nn.yz*=rot(.98); }
      vec3 c=SIDE; bool front=nn.z>.6; if(m==54.){ c=w.z<-.02?vec3(.03,.5,.28):vec3(.97,.95,.88); if(front) c=pow(texture(Lb,vec2(w.x/.94+.5,.5-w.y/1.28)).rgb,vec3(2.)); return toy(c,n,v,sh,ao,.9); }
      if(front) c=texture(Lb,vec2(w.x+.5,.5-w.y/1.5)).rgb; float g=front?smoothstep(.2,.09,length(c-vec3(.969,.784,.263))):0.; if(abs(nn.y)<.4&&!front&&abs(abs(w.y)-.6)<.004) g=1.;
      vec3 rr=reflect(-v,n); vec3 o=c*c*(dl*1.05+.5*ao)+vec3(1.)*.1*smoothstep(.5,.95,sin(rr.x*4.+rr.y*3.+.8)); o=sqrt(o)+.3*pow(clamp(dot(rr,L),0.,1.),30.); if(m==51.&&nn.z<-.6) return vec3(.93,.9,.84)*(.5+.5*dl);
      vec3 fo=mix(vec3(.72,.42,.06),vec3(1.,.9,.5),.5+.5*sin(w.x*5.+w.y*7.+rr.x*6.)); return mix(o,fo*(.55+.6*dl)+.35*pow(clamp(dot(rr,normalize(vec3(-.2,.5,.8))),0.,1.),6.),g*.8); }
    if(m==52.) return gold(normalize(n+.25*vec3(sin(k.y*60.),0.,cos(k.x*40.))),v,sh,ao);
    if(m==53.){ vec3 c=k.y>.655+(k.y>.8?.05:0.)?vec3(.96,.93,.86):vec3(.88,.62,.26); c=mix(vec3(.9,.66,.3),vec3(.97,.94,.88),step(.9,nk.y)); return toy(c,n,v,sh,ao,.2); } }
#endif
#if HAT==20
  if(m==28.){ vec3 k=p-vec3(0,.58,0); k.yz*=rot(.12); k.xz*=rot(-.3); k.xy*=rot(.035); vec3 c=texture(Lb,vec2(k.x/1.64+.5,.5-k.y/2.26)).rgb; c*=c; vec3 rr=reflect(-v,n); float cr=smoothstep(.96,.975,abs(k.y)); c=mix(c,vec3(.72,.9,.78),cr*.55); float d=clamp(dot(n,L),0.,1.)*mix(.5,1.,sh);
    vec3 o=c*(d*1.15+.42*ao+.1); float s1=smoothstep(.55,.95,sin(rr.x*5.+rr.y*2.2+.6))*smoothstep(-.5,.5,rr.y+.3),s2=smoothstep(.72,1.,sin(rr.x*9.-rr.y*3.)); o+=(c*.7+.22)*(s1*.55+s2*.28)*ao; o+=vec3(.9,1.,.94)*pow(clamp(dot(rr,L),0.,1.),26.)*.75; float f=pow(1.-clamp(dot(n,v),0.,1.),3.); return sqrt(mix(o,vec3(.85,1.,.9),f*.35)); }
#endif
#if PLACE==7
  if(m==40.){ float b=ns(vec2(p.y*7.+.25*ns(p.xz*2.),1.)); vec3 c=mix(vec3(.72,.24,.13),vec3(1.,.56,.32),smoothstep(.3,.7,b)); return c*(.42*ao+.85*sh*clamp(dot(n,L),0.,1.)+.12); }
  if(m==41.) return toy(vec3(.2,.6,.3),n,v,sh,ao,.35);
#endif
#if HAT==10
  if(m==42.) return toy(vec3(1.,.8,.12),n,v,sh,1.,1.)+vec3(1.,.9,.6)*.25*flash();
#endif
#if HAT==11
  if(m==43.) return toy(vec3(.03,.03,.05),n,v,mix(.6,1.,sh),1.,1.8);
  if(m==44.){ vec3 a0=CA,b0=CB-CA; float k=clamp(dot(q-a0,b0)/dot(b0,b0),0.,1.); vec3 c=k<.3?CF:k<.335?vec3(1.,.82,.25):k<.9?CP:mix(vec3(1.,.16,.02),vec3(1.,.52,.1),.5+.5*sin(P*4.*PI)); return k>.9?c*1.2:toy(c,n,v,mix(.55,1.,sh),1.,.3); }
#endif
#if HAT==12
  if(m==47.) return toy(mix(vec3(1.,.42,.06),vec3(1.,.86,.5),smoothstep(.2,-.7,n.y)),n,v,mix(.6,1.,sh),ao,1.); if(m==48.) return vec3(.03);
#endif
#ifdef WEAR
  if(m==44.){ vec3 w=onWear(p); float k=clamp(dot(w-CA,CB-CA)/dot(CB-CA,CB-CA),0.,1.); vec3 c=k<.3?CF:k<.335?vec3(1.,.82,.25):k<.9?CP:mix(vec3(1.,.16,.02),vec3(1.,.52,.1),.5+.5*sin(P*4.*PI)); return k>.9?c*1.2:toy(c,n,v,1.,1.,.3); }
  if(m==46.){ vec3 rr=reflect(-v,n); float e=rr.y; vec3 c=mix(FR*.22,FR,smoothstep(-.35,.25,e)); c=mix(c,FR*.35,smoothstep(.28,.36,e)*smoothstep(.62,.5,e)); return c+vec3(1.)*smoothstep(.7,.9,e)*.65; }
  if(m==45.){ vec3 rr=reflect(-v,n); float e=clamp(.5+.62*rr.y+.24*rr.x,0.,1.); vec3 c=mix(L1,L2,smoothstep(.08,.5,e)); c=mix(c,L3,smoothstep(.45,.88,e)); c=mix(c,vec3(1.),.75*smoothstep(.72,.8,rr.y+.22*rr.x)); return c+.5*pow(clamp(dot(rr,L),0.,1.),30.); }
#endif
  if(m==56.){
#if defined(WEAR) && WEAR==3
    vec3 k=(onWear(p)-SIP)/.4; k.xy*=rot(-.12);
#else
    vec3 k=p-vec3(0,.02,0); k.xy*=rot(.1); k.yz*=rot(.16);
#endif
    float lv=.28+.02*sin(k.x*9.+P*2.*PI); vec3 g=mix(vec3(.86,.95,.96),vec3(1.),smoothstep(.2,.9,dot(n,v))); vec3 c=k.y<lv?jelly(mix(JC*.8,mix(JC,vec3(1.),.18),smoothstep(-.6,.4,k.y)),n,v,1.,1.):g; c=mix(c,vec3(1.),.6*smoothstep(.03,.0,abs(k.y-lv))); for(int i=0;i<6;i++){ float j=float(i); vec2 o=vec2(-.2+.08*j,-.4+.6*fract(h1(vec2(j,3.))+P)); if(o.y<lv-.05) c=mix(c,vec3(1.),.55*smoothstep(.045,.03,length(vec2(k.x,k.y)-o))); } c=mix(c,vec3(1.),.75*smoothstep(.035,.02,abs(k.x+.2+.03*k.y))*smoothstep(.5,.42,abs(k.y))); return c; }
  if(m==57.) return toy(mod(floor(p.y*13.+p.x*3.),2.)<.5?vec3(1.,.25,.3):vec3(1.),n,v,1.,1.,.8); if(m==58.) return toy(vec3(.95,.99,1.),n,v,1.,1.,1.);
#ifdef JAR
  if(m==152.){ vec3 k=jar(p); float h=(k.y-.68)/.75,f=clamp(dot(n,v),0.,1.); return mix(mix(vec3(1.,.3,.03),vec3(1.,.72,.12),smoothstep(.1,.7,f)),vec3(1.,.97,.68),smoothstep(.45,.95,f)*smoothstep(.75,.0,h))*1.05; }
  if(m==153.) return toy(vec3(.72,.92,1.),n,v,mix(.8,1.,sh),mix(.8,1.,ao),1.);
#if BK>0
  if(m>=60.&&m<=65.){ vec3 k=jar(p); float f=clamp(dot(n,v),0.,1.),lv=fill(k.xy),bl=1.-.92*smoothstep(.03,.0,abs(fract(P+.3)-.5)); vec2 e=vec2(abs(k.x)-.17,k.y+.12); float ey=(m==60.&&n.z>0.)?smoothstep(.12,-.06,length(e/vec2(.082,.15*bl))-1.):0.; vec3 c;
#if BK==1 // solid gold
    c=gold(n,v,mix(.7,1.,sh),mix(.6,1.,ao)); if(m==60.){ c=mix(c,vec3(1.,.95,.66),.55*smoothstep(.03,.0,abs(k.y-lv))); c=mix(c,c*vec3(.9,.78,.55),.5*step(k.y,lv)); } if(m==62.||m==63.) c*=vec3(.94,.76,.56); c=mix(c,mix(vec3(.02,.36,.2),vec3(.35,1.,.62),smoothstep(-.15,.15,e.y-e.x*.6)),ey); c=mix(c,vec3(1.),.9*ey*smoothstep(.03,.015,length(e-vec2(-.02,.06))));
#elif BK==4 // rock, and what's in it
    float cr=min(abs(ns(p.xy*5.+p.z*3.)-.5),abs(ns(p.yz*4.6+vec2(p.x*2.,7.))-.5)),pl=.85+.15*sin(P*4.*PI); c=toy(vec3(.17,.12,.13)*(.75+.5*ns(p.xy*24.)),n,v,mix(.6,1.,sh),mix(.6,1.,ao),.35); c=mix(c,vec3(1.,.42,.05)*1.15*pl,smoothstep(.035,.008,cr)); c+=vec3(.8,.16,.02)*.4*smoothstep(.12,.0,cr);
    if(m==60.){ vec2 u=k.xy*3.+.5*vec2(cos(P*2.*PI),sin(P*2.*PI)); float a=ns(u+2.*ns(u*1.3+4.)); vec3 lava=mix(vec3(.75,.06,.01),mix(vec3(1.,.36,.03),vec3(1.,.86,.25),smoothstep(.45,.8,a)),smoothstep(.18,.42,a)); lava=mix(lava,vec3(1.,.95,.6),.9*smoothstep(.05,.0,abs(k.y-lv))); float in1=smoothstep(.22,.6,f)*step(0.,n.z); vec3 gl=mix(vec3(.2,.1,.1),vec3(.42,.16,.09),smoothstep(.6,-.1,k.y-lv)); c=mix(c,mix(gl,lava,smoothstep(.008,-.008,k.y-lv)),in1); c=mix(c,vec3(1.,.99,.86),ey); c+=vec3(1.,.8,.6)*.5*smoothstep(.04,.02,abs(k.x+.42))*smoothstep(.34,.24,abs(k.y+.02))*in1; }
#elif BK==2 // stars, blended
    c=toy(m==64.?vec3(.97,.95,1.):m==63.?vec3(.16,.1,.36):m==62.?mix(vec3(.3,.18,.5),vec3(.52,.36,.76),ns(p.xy*22.)):m==65.?vec3(.5,.3,1.):vec3(.86,.82,1.),n,v,mix(.6,1.,sh),mix(.6,1.,ao),.8);
    if(m==60.){ vec2 u=k.xy-vec2(.05,-.16); float l=length(u),a=atan(u.x,u.y)+2.6*l; vec2 z=l*vec2(cos(a),sin(a)); float t0=P*2.*PI,n1=ns(z*4.2+vec2(cos(t0),sin(t0))*.35+3.),n2=ns(z*8.5-vec2(cos(t0),sin(t0))*.3+9.); vec3 g=mix(vec3(.05,.02,.24),vec3(.36,.12,.86),smoothstep(.25,.7,n1)); g=mix(g,vec3(1.,.42,.82),smoothstep(.55,.95,n1*.65+n2*.5)); g=mix(g,vec3(.35,.85,1.),.7*smoothstep(.62,.9,n2)*smoothstep(.6,.3,n1)); vec2 q0=k.xy*13.,id=floor(q0),o=fract(q0)-.5-(vec2(h1(id+2.),h1(id+5.))-.5)*.6; g+=vec3(1.)*step(.6,h1(id))*smoothstep(.16,.04,length(o))*(.6+.4*sin(t0*2.+h1(id+7.)*6.)); g=g*(.72+.4*smoothstep(.0,.6,f)); g=mix(g,vec3(1.,.8,1.),.85*smoothstep(.03,.008,abs(k.y-lv+.012))); vec3 gl=mix(vec3(.5,.44,.8),vec3(.97,.95,1.),smoothstep(.1,.75,f)); c=mix(gl,g,smoothstep(.006,-.006,k.y-lv)); c=mix(c,vec3(1.),ey); c=mix(c,vec3(1.),.8*smoothstep(.04,.02,abs(k.x+.45))*smoothstep(.36,.26,abs(k.y+.02))); }
#else // ice
    float fr=ns(p.xy*7.+p.z*5.)*.6+.4*ns(p.xy*19.); vec3 icy=mix(vec3(.3,.66,.95),vec3(.86,.97,1.),smoothstep(.75,.15,f)+.35*smoothstep(.5,.8,fr)); c=toy(icy,n,v,mix(.75,1.,sh),mix(.7,1.,ao),1.); if(m==60.){ c=mix(c,toy(mix(vec3(.05,.42,.88),vec3(.4,.82,1.),smoothstep(.35,.75,fr)),n,v,1.,1.,.8),.8*smoothstep(.01,-.01,k.y-lv)*smoothstep(.2,.7,f)); vec2 q9=k.xy-vec2(.27,.2); c=mix(c,vec3(1.),.75*smoothstep(.014,.004,min(abs(q9.y+q9.x*1.4+.04*sin(q9.x*30.)),abs(q9.y-q9.x*.5+.1)))*step(length(q9),.2)); c=mix(c,vec3(.03,.1,.34),ey); c=mix(c,vec3(1.),ey*smoothstep(.034,.02,length(e-vec2(-.02,.06)))); }
    if(m==64.||m==61.) c=toy(vec3(.97,.99,1.),n,v,mix(.7,1.,sh),mix(.6,1.,ao),.3); if(m==63.) c=toy(vec3(.2,.5,.86),n,v,sh,ao,.8);
#endif
    if(BK!=4) c+=vec3(1.)*.6*sh*pow(clamp(dot(reflect(-L,n),v),0.,1.),50.); return c; }
#endif
  if(m==60.){ vec3 k=jar(p); float lv=fill(k.xy),f=clamp(dot(n,v),0.,1.); vec3 gl=mix(vec3(.62,.82,.74),vec3(.97,1.,.98),smoothstep(.1,.75,f)); vec3 li=jelly(BODY,n,v,sh,ao); vec3 c=mix(gl,li,smoothstep(.006,-.006,k.y-lv)); c=mix(c,mix(BODY,vec3(1.),.55),.8*smoothstep(.028,.012,abs(k.y-lv+.012)));
    if(n.z>0.){ for(int i=0;i<4;i++){ float j=float(i),u=fract(P+j*.27); vec2 o=vec2(-.3+.2*j+.03*sin(P*2.*PI+j*2.),lv+.03+.3*u); c=mix(c,mix(vec3(.3,.76,.2),vec3(.85,1.,.7),smoothstep(.02,.0,length(k.xy-o-vec2(-.015,.02))-.01)),smoothstep(.0,-.012,length(k.xy-o)-(.035+.03*h1(vec2(j,8.)))*(1.-u*u))); }
      float bl=1.-.92*smoothstep(.03,.0,abs(fract(P+.3)-.5)); vec2 e=vec2(abs(k.x)-.17,k.y+.12); c=mix(c,vec3(1.),smoothstep(.12,-.06,length(e/vec2(.082,.15*bl))-1.)); }
    c=mix(c,vec3(1.),.8*smoothstep(.04,.02,abs(k.x+.45))*smoothstep(.36,.26,abs(k.y+.02))); return c+vec3(1.)*.5*sh*pow(clamp(dot(reflect(-L,n),v),0.,1.),50.); }
  if(m==61.) return toy(vec3(.97,1.,.98),n,v,mix(.6,1.,sh),ao,1.); if(m==62.) return toy(mix(vec3(.62,.36,.14),vec3(.86,.58,.28),ns(p.xy*22.)*.6+.4*ns(p.xz*50.)),n,v,sh,ao,.15); if(m==63.) return toy(vec3(.06,.08,.07),n,v,sh,ao,.6); if(m==65.) return toy(BODY*.92,n,v,sh,ao,.8);
#endif
  if(m==64.) return toy(vec3(1.),n,v,mix(.6,1.,sh),mix(.5,1.,ao),.4); if(m==87.) return toy(mix(vec3(.82,.6,.24),vec3(1.,.86,.5),.5+.35*sin(length(q.xz)*70.)+.2*sin(atan(q.x,q.z)*44.)),n,v,mix(.55,1.,sh),mix(.55,1.,ao),.25); if(m==88.) return toy(vec3(.86,.16,.2),n,v,sh,ao,.4); if(m==89.) return toy(vec3(.62,.36,.14),n,v,sh,ao,.5); if(m==90.) return vec3(.24,.25,.27);
#ifndef LONG
#define LONG vec3(.08,.74,.44)
#define SHORT vec3(.96,.2,.26)
#endif
  if(m==77.||m==82.) return toy(vec3(.03,.03,.05),n,v,1.,1.,1.2); if(m==78.||m==83.) return toy(vec3(1.),n,v,1.,1.,.4);
  if(m==75.||m==76.||m==80.||m==81.){ bool g=m<79.; vec3 c=g?LONG:SHORT;
#if HAT==31 || HAT==32
    c=mix(c,vec3(1.,.98,.92),.6*smoothstep(-.02,-.3,koiAt(p).y));
#endif
    bool fin=m==76.||m==81.; if(fin) return mix(jelly(mix(c,vec3(1.),.2),n,v,mix(.75,1.,sh),ao),jelly(c*.8,n,v,mix(.75,1.,sh),ao),.5+.5*sin(p.x*46.+p.y*38.)*.6); return jelly(c,n,v,sh,ao); }
#if HAT==27
  if(m>=70.&&m<76.){ float j=m-70.,y=fract(P+h1(vec2(j,2.))),sd=mod(j,2.)<.5?-1.:1.; vec3 u=p-vec3(sd*(.62+.42*h1(vec2(j,7.)))+.12*sin(y*7.+j),1.75-2.5*y,-.1+.62*h1(vec2(j,4.))); u.xz*=rot(j*1.3+y*2.); u.xy*=rot(.7*sin(y*9.+j)); u.yz*=rot(.8+.6*sin(y*7.+j*2.)); vec3 c=texture(Lb,vec2(u.x/.46+.5,.5+u.z/.2)).rgb; return toy(pow(c,vec3(1.4)),n,v,mix(.7,1.,sh),1.,.2); }
  if(m==66.){ float s=.5+.5*sin(atan(q.x,q.z)*44.+q.y*7.+3.*ns(q.xy*7.)); return toy(mix(vec3(.46,.47,.5),vec3(.86,.87,.9),s),n,v,mix(.55,1.,sh),ao,.25); } if(m==67.) return gold(n,v,1.,1.);
#endif
#if IT==28
  if(m==68.||m==69.){ vec3 k=stack(p),nk=n; nk.yz*=rot(-.42); nk.xz*=rot(-.5); vec3 c; if(m==69.) c=vec3(.98,.78,.2); else if(nk.y>.6) c=texture(Lb,vec2(k.x/1.56+.5,.5+k.z/.72)).rgb; else c=mix(vec3(.55,.76,.55),vec3(.93,.99,.88),smoothstep(-.4,.4,sin(k.y*150.))); return toy(c*c*.6+c*.4,n,v,sh,ao,.3); }
#endif
  if(m==21.) return toy(vec3(.93,.95,.98),n,v,sh,ao,.8);
#if PLACE==4 || PLACE==9
  vec3 c=mix(G0,G1,clamp(.25+.9*fbm(p.xz*3.),0.,1.));
#elif PLACE==7 || PLACE==13
  vec3 c=mix(G0,G1,clamp(.35+.5*fbm(p.xz*1.6)+.12*ns(p.xz*60.),0.,1.));
#else
  vec3 c=mix(G0,G1,clamp(ns(p.xz*vec2(26.,9.))*.6+.45*fbm(p.xz*2.),0.,1.));
#endif
#if PLACE==2 || PLACE==10 || PLACE==11
  { vec2 k=p.xz*vec2(7.5,5.)*(PLACE==11?1.5:1.); k.x+=.5*mod(floor(k.y),2.); vec2 id=floor(k),o=fract(k)-.5-(vec2(h1(id),h1(id+9.))-.5)*.45; float q=h1(id+4.),b=smoothstep(.36,.27,length(o*vec2(1.,1.2)))*step(.12,q);
    vec3 fl=PLACE==2?(q<.5?vec3(1.,.42,.66):q<.75?vec3(1.,.97,.99):vec3(1.,.24,.42)):PLACE==10?vec3(1.,.82,.1):mix(vec3(.72,.5,1.),vec3(.88,.72,1.),q); c=mix(c,fl,b); if(PLACE==10) c=mix(c,vec3(.4,.2,.05),smoothstep(.14,.08,length(o*vec2(1.,1.2)))*step(.12,q)); }
#endif
#if PLACE==26
  { float s=sin(p.x*3.+.6)*.24+p.z*.8; c=mix(G0,G1,smoothstep(.46,.54,abs(fract(s*1.05)-.5)*2.)); }
#endif
#if PLACE==29
  { float q=fbm(p.xz*1.3+4.); c=mix(c,vec3(.98,.3,.58),.8*smoothstep(.5,.62,q)); c=mix(c,vec3(.2,.72,.88),.8*smoothstep(.5,.62,fbm(p.xz*1.4+11.))); c=mix(c,vec3(1.,.8,.15),.85*smoothstep(.52,.62,fbm(p.xz*1.5+23.))); }
#endif
#if PLACE==31
  { vec2 k=p.xz*7.,id=floor(k),o=fract(k)-.5-(vec2(h1(id),h1(id+9.))-.5)*.5; float q=h1(id+4.); o*=rot(q*6.); vec3 h=q<.33?vec3(.84,.16,.07):q<.66?vec3(1.,.5,.06):vec3(1.,.78,.16); c=mix(c,h,smoothstep(.02,-.02,length(o*vec2(1.,1.7))-.36)); }
#endif
#if PLACE==33
  { float l=length(p.xz-vec2(0,.05)); c+=vec3(.95,.36,.31)*.5*smoothstep(.09,.02,abs(fract(l*1.5-P)-.5))*exp(-.35*l); }
#endif
#if PLACE==19
  for(int i=0;i<3;i++){ float j=float(i); vec2 k=p.xz*rot(.5+j*1.9)*.62+j*3.7,z=vec2(.98,.52); float ro=floor(k.y/z.y); k.x+=.5*mod(ro,2.)*z.x; vec2 id=floor(k/z),o=(fract(k/z)-.5)*z; o*=rot((h1(id+j)-.5)*.7); vec2 q8=abs(o)-vec2(.44,.19); if(max(q8.x,q8.y)<0.&&(i==0||h1(id+j*5.)>.42)) c=pow(texture(Lb,o/vec2(.88,.38)*vec2(1.,-1.)+.5).rgb,vec3(1.35))*1.06; else if(max(q8.x,q8.y)<.05&&(i>0&&h1(id+j*5.)>.42)) c*=mix(.62,1.,smoothstep(.0,.05,max(q8.x,q8.y))); }
#endif
#if (PLACE>=21 && PLACE<=23) || PLACE==25 || PLACE==64
  { float fr=pow(1.-clamp(dot(n,v),0.,1.),2.); c=mix(mix(G0,G1,.25+.6*ns(p.xz*vec2(4.,8.))),HZ,fr*.62); float r9=length(p.xz-vec2(0,.05)); c=mix(c,mix(HZ,vec3(1.),.6),.55*smoothstep(.75,.98,sin(r9*15.-P*4.*PI))*exp(-1.1*r9));
#if PLACE==23
    c+=vec3(.75,.95,.86)*.5*exp(-7.*p.x*p.x)*smoothstep(.45,.9,ns(vec2(p.x*7.,p.z*13.)+vec2(0.,sin(P*2.*PI)*.4)));
#endif
    for(int i=0;i<9;i++){ float j=float(i); vec2 o=vec2((mod(j,2.)<.5?-1.:1.)*(.72+.9*h1(vec2(j,1.))),.75-4.6*h1(vec2(j,2.))-.3*j*.2),u=p.xz-o; float R0=PLACE==22?.13+.06*h1(vec2(j,3.)):.26+.2*h1(vec2(j,3.)),l=length(u)/R0,a=atan(u.x,u.y)+j*1.7;
#if PLACE==22 // maple leaves
      a=mod(a+PI,2.*PI/5.)-PI/5.; float e=l*(1.25-.62*cos(a*2.4)+.16*cos(a*9.)); vec3 lf=mix(vec3(1.,.34,.12),vec3(1.,.72,.16),h1(vec2(j,6.))); c=mix(c,lf*(.7+.4*smoothstep(.09,.02,abs(a))),smoothstep(1.02,.95,e));
#else // lily pads
      float cut=abs(mod(a+PI,2.*PI)-PI); vec3 pd=mix(vec3(.12,.56,.26),vec3(.44,.86,.38),.35+.5*l)*(PLACE==23?.42:1.); pd=mix(pd,pd*1.35,.6*smoothstep(.1,.0,abs(fract(a*7./PI)-.5))); float in1=smoothstep(1.02,.97,l)*step(.16+.1*(1.-l),cut); c=mix(c,pd,in1); c=mix(c,pd*1.5,in1*smoothstep(.86,.95,l)*.6);
      if(h1(vec2(j,9.))>.62){ float a3=mod(a+PI,2.*PI/7.)-PI/7.,q9=length(u-R0*.1)/(R0*.42),pt=q9*(1.3-.42*cos(a3*7.)); c=mix(c,mix(vec3(1.,.97,.92),vec3(1.,.46,.7),q9)*(PLACE==23?.75:1.),smoothstep(1.,.9,pt)); c=mix(c,vec3(1.,.82,.2),smoothstep(.3,.24,q9)); }
#endif
    } return c*(.72+.28*sh); }
#endif
#if PLACE==18
  { float fr=pow(1.-clamp(dot(n,v),0.,1.),2.); c=mix(mix(G0,G1,.35+.5*ns(p.xz*vec2(5.,9.))),HZ,fr*.7); float gl=smoothstep(.76,.9,ns(p.xz*vec2(9.,26.)+vec2(P*0.))); c=mix(c,vec3(1.),gl*.7); float r9=length(p.xz-vec2(0,.05)); c=mix(c,vec3(1.),.6*smoothstep(.75,.98,sin(r9*15.-P*4.*PI))*exp(-1.1*r9)); return c*(.75+.25*sh); }
#endif
#if PLACE==12 || PLACE==59
  c=mix(c,vec3(1.,.42,.06)*1.5,smoothstep(.035,.0,abs(ns(p.xz*2.6+3.)-.5))*.95); if(abs(ns(p.xz*2.6+3.)-.5)<.03) return c;
#endif
#if PLACE==13
  { float sh0=-1.15+.22*sin(p.x*1.4+.4)+.05*sin(P*2.*PI),d0=p.z-sh0; if(d0<0.){ vec3 w0=mix(vec3(.36,.9,.88),vec3(.04,.5,.82),smoothstep(0.,-4.5,d0)); w0+=.16*smoothstep(.62,.8,ns(p.xz*vec2(3.,9.)+vec2(P*0.,0.))); return mix(w0,vec3(1.),smoothstep(-.16,-.02,d0)*.95); } c*=mix(.8,1.,smoothstep(0.,.35,d0)); }
#endif
 return c*(.5*ao+.72*sh*clamp(dot(n,L),0.,1.)); }
#if PLACE==68 && !defined(CUT)
float lick(vec2 e,float sp){ return mix(ns(vec2(e.x,e.y-P*sp)),ns(vec2(e.x+5.,e.y-(P-1.)*sp)),P); }
float flame(vec2 e,float s){ if(e.y<-.06||e.y>1.25||abs(e.x)>.75) return 0.; float n=lick(vec2(e.x*4.+s*7.,e.y*2.6),14.)-.5,m=lick(vec2(e.x*10.+s*3.,e.y*6.),26.)-.5; float x=e.x+(n*.62+m*.26)*smoothstep(0.,.55,e.y),w=.3*pow(max(1.-e.y*.86,0.),.8)*(.6+.75*smoothstep(0.,.2,e.y)); return clamp((1.-abs(x)/max(w,.001))*(1.25-.55*e.y)+m*.7*e.y,0.,1.)*smoothstep(-.05,.03,e.y); }
vec4 heat(float k){ vec3 c=mix(vec3(.72,.05,.01),vec3(1.,.38,.02),smoothstep(.08,.34,k)); c=mix(c,vec3(1.,.8,.16),smoothstep(.34,.6,k)); c=mix(c,vec3(1.,.98,.82),smoothstep(.62,.92,k)); return vec4(c,smoothstep(.04,.24,k)); }
vec3 pyro(int i){ float g=float(i); float x=i==0?-2.5:i==1?1.02:i==2?1.74:i==3?2.5:i==4?-1.04:-1.78; float up=.5+.5*sin(P*4.*PI+g*2.3); return vec3(x,-.84+.16*sin(x*1.1+.6)-.02,1.02+.85*up*up); }
vec3 over(vec3 c,vec3 ro,vec3 rd,float t){
  for(int i=0;i<6;i++){ vec3 f=pyro(i); float tf=(-2.7-ro.z)/rd.z; if(t<tf) continue; vec2 e=((ro+rd*tf).xy-f.xy); vec4 h=heat(flame(e/vec2(1.05,f.z),float(i)+1.)); c+=vec3(1.,.42,.08)*.34*exp(-2.6*length(e-vec2(0.,.3))); c=mix(c,h.rgb,h.a); }
 return c; }
vec3 smoke(vec3 c,vec3 ro,vec3 rd){ for(int i=2;i>=0;i--){ vec3 o=jetTo(i); float tf=(o.z-ro.z)/rd.z; vec2 e=(ro+rd*tf).xy-o.xy; e*=rot(.1); float s=-e.x-.5; if(s<0.) continue; float w=.07+.085*sqrt(s),pf=ns(vec2(e.x*5.+P*68.,e.y*7.+float(i)*4.)),y=e.y+.05*(pf-.5)*s; float k=smoothstep(w,w*.35,abs(y)-.03*pf)*smoothstep(0.,.12,s)*exp(-.12*s)*smoothstep(7.,4.,s); vec3 b=i==0?vec3(1.):i==1?vec3(.93,.1,.15):vec3(.12,.3,.95); b=mix(b*.68,mix(b,vec3(1.),.12),smoothstep(-w,w,y)); c=mix(c,c*.62,.6*smoothstep(w*1.5,w*.4,abs(y+.05))*exp(-.45*s)); c=mix(c,b,k*.96); } return c; }
#endif
vec3 render(vec2 u){ vec3 ro=vec3(0,1.05,7.4),ta=vec3(0,ZY,0),w=normalize(ta-ro),x=normalize(cross(w,vec3(0,1,0))),y=cross(x,w),rd=normalize(u.x*x+u.y*y+5.1*w); float t=1.8; vec2 h; bool hit=false;
  for(int i=0;i<190;i++){ h=map(ro+rd*t); if(h.x<.0004*t*.35){hit=true;break;} t+=h.x*.84; if(t>15.)break; }
  bool worn=HW<=h.x+1e-5;
#ifdef WEAR // only what's worn is kept, so nothing else gets lit
  vec3 c=vec3(0); hit=hit&&(WEAR==4||WEAR==6?worn:WEAR==3?h.y>=56.&&h.y<=58.:h.y>=44.&&h.y<=46.);
#else
  vec3 bg=sky(u*1.02+vec2(CX,.1)),c=bg;
#if PLACE==68 && !defined(CUT)
  c=smoke(c,ro,rd);
#endif
#endif
#ifdef CUT
  A=hit?1.:0.; if(!hit) c=vec3(0);
#endif
  if(hit){ vec3 p=ro+rd*t,n=nrm(p); float sh=shd(p+n*.006,L),ao=aoc(p,n); c=shade(p,n,-rd,h.y,sh,ao); if(h.y==30.) c=mix(c,HZ,smoothstep(8.,14.,t)*(PLACE==9?.3:.75)); else if(h.y<28.) c*=TN;
#if PLACE==68 && !defined(CUT)
    if(h.y==30.) for(int i=0;i<6;i++){ vec3 f0=pyro(i); c+=vec3(.95,.36,.06)*.55*f0.z*exp(-1.9*length(p-vec3(f0.x,f0.y,-2.6))); }
#endif
#if PLACE==14
    c*=1.+.5*flash()*(h.y==30.?1.6:.5);
#endif
#if PLACE==8
    if(h.y==30.) c+=vec3(.42,.6,.2)*smoothstep(1.05,.2,length((p.xz-vec2(0,.05))*vec2(1.,1.15)));
#endif
#if PLACE==15
    if(h.y==30.) c+=vec3(.9,.2,.1)*.5*exp(-3.*pow(p.x+.9,2.))*(.6+.4*ns(p.xz*vec2(14.,3.)))+vec3(.9,.5,.12)*.42*exp(-4.*pow(p.x-.95,2.))*(.6+.4*ns(p.xz*vec2(14.,3.)+4.));
#endif
#if PLACE==7
    if(h.y==40.) c=mix(c,HZ,.3);
#endif
    }
#if PLACE==68 && !defined(CUT)
  c=over(c,ro,rd,hit?t:99.);
#endif
#ifdef WEAR
#if WEAR==3
  if(!(hit&&h.y>=56.&&h.y<=58.)){ A=0.; c=vec3(0); }
#elif WEAR==4
  if(!(hit&&worn)){ A=0.; c=vec3(0); }
#elif WEAR==6
  if(!(hit&&worn)){ A=0.; c=vec3(0); }
#else
  if(!(hit&&h.y>=44.&&h.y<=46.)){ A=0.; c=vec3(0); }
#ifdef PAPER
  { vec3 w=onWear(ro+rd*t); if(dot(w-CA,CB-CA)/dot(CB-CA,CB-CA)>.89){ A=0.; c=vec3(0); } }
#endif
#endif
#endif
#if HAT==16 || PLACE==16 || PLACE==17 // bubbles, in front
#if !defined(CUT) && !defined(BARE)
  for(int i=0;i<9;i++){ float g=float(i),s0=h1(vec2(g,4.)),y=fract(h1(vec2(g,2.))+P*(1.+step(.6,s0))*(PLACE==16?1.:0.)); vec2 o=vec2(h1(vec2(g,1.))*2.-1.,PLACE==16?y*2.4-1.1:h1(vec2(g,7.))*1.7-.7+.05*sin(P*2.*PI+g)); if(abs(o.x)<.42&&o.y<.75) o.x=sign(o.x+.01)*(.55+.3*s0); o.x+=.03*sin(P*2.*PI+g*2.); float R1=(PLACE==16?.035:.07)+.09*s0*s0,q=length(u-o)/R1; if(q<1.){ vec3 ir=.5+.5*cos(vec3(0.,2.1,4.2)+q*5.+(u.x-o.x)*18.); float rim=smoothstep(.55,1.,q); c=mix(c,mix(vec3(1.),ir,.45),.12+.5*rim); vec2 hl=(u-o)/R1-vec2(-.38,.42); c=mix(c,vec3(1.),.9*smoothstep(.2,.1,length(hl*vec2(1.,1.4)))); } }
#endif
#endif
#if HAT==11 || (defined(WEAR) && WEAR==1 && !defined(PAPER))
#ifdef WEAR
  { vec3 E=offWear(CB);
#else
  { vec3 E=CB; E.yz*=rot(-.1); E+=H;
#endif
    vec3 s=ro+rd*((E.z-ro.z)/rd.z); float y=s.y-E.y,w=.022+.075*y+.02*sin(y*9.-P*2.*PI),x=E.x+.13*y*sin(y*4.2-P*2.*PI)+.035*sin(y*11.-P*4.*PI)*smoothstep(0.,.3,y),k=exp(-pow((s.x-x)/w,2.))*smoothstep(.0,.06,y)*smoothstep(1.35,.25,y),k2=exp(-pow((s.x-x-.05*sin(y*7.+1.-P*2.*PI))/(w*.55),2.))*smoothstep(.08,.2,y)*smoothstep(1.1,.2,y); float al=clamp(.62*k+.4*k2,0.,.9); c=mix(c,vec3(.93,.94,.98),al); A=1.-(1.-A)*(1.-al); }
#endif
#if HAT==42 && !defined(WEAR) && !defined(CUT) // the orb's light
  { vec3 bp=ro+rd*((.34-ro.z)/rd.z); c+=vec3(.25,.95,.7)*(.42+.1*sin(P*4.*PI))*exp(-4.2*length(bp.xy-vec2(-.76,1.22))); }
#endif
#if HAT==8 && !defined(WEAR)
  vec3 bp=ro+rd*(-ro.z/rd.z); float bw=.16+.3*(1.4-bp.y),be=smoothstep(bw,bw*.72,abs(bp.x))*smoothstep(-.75,-.3,bp.y)*step(bp.y,1.4); if(!(hit&&h.y>=18.&&h.y<=20.)) c=mix(c,vec3(.82,1.,.7),be*(.3+.06*sin(bp.y*22.+P*2.*PI)));
#endif
#if HAT==9 && !defined(WEAR)
  vec3 oc=ro-(H+vec3(0,.05+UPS,0)); float b=dot(oc,rd),q=b*b-dot(oc,oc)+.62*.62; if(q>0.){ float ts=-b-sqrt(q); if(ts<t||!hit){ vec3 n=normalize(oc+rd*ts); float f=pow(1.-clamp(dot(n,-rd),0.,1.),2.2); c=mix(c,vec3(.8,.94,1.),.1+.75*f); float g=dot(n,normalize(vec3(-.45,.7,.6))); c=mix(c,vec3(1),.75*smoothstep(.93,.95,g)+.25*smoothstep(.6,.95,g)*smoothstep(.2,.5,n.y)); A=1.-(1.-A)*(1.-.1-.75*f)*(1.-.75*smoothstep(.93,.95,g)); } }
#endif
  return c; }
void main(){ vec3 c=vec3(0); float al=0.; for(int a=0;a<3;a++)for(int b=0;b<3;b++){ c+=render((2.*(gl_FragCoord.xy+(vec2(a,b)-1.)/3.)-R)/R.y*ZM); al+=A/9.; } O=vec4(min(clamp(c/9.,0.,1.),vec3(al)),al); }
