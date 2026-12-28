#!/bin/bash
# Draws every avatar into app/public/looks: <name>.webp is one picture, <name>-loop.webp is its loop as a strip of frames (engine/looks.js says how many).
cd "$(dirname "$0")"; O=${1:-../../app/public/looks}; mkdir -p "$O"; export WEBP=1 LABEL=labels/bill.png
. ./pics.sh
O=$(cd "$O" && pwd)
as() { local suf=$1 add=$2 x; shift 2; Y=(); for x in "$@"; do Y+=("${x%%:*}$suf:${x#*:}$add"); done; }
as -loop "" "${A[@]}"; many 208 12 "${Y[@]}"; as -loop "" "${B[@]}"; many 208 16 "${Y[@]}"; as -loop "" "${C[@]}"; many 208 32 "${Y[@]}"; as -loop "" "${F40[@]}"; many 208 40 "${Y[@]}"; many 208 1 "${A[@]}" "${B[@]}" "${C[@]}" "${F40[@]}" "${D[@]}"
# the same ones cut out, for when one steps out of its pack
as -cut ";CUT=1" "${A[@]}"; many 380 12 "${Y[@]}"; as -cut ";CUT=1" "${B[@]}"; many 380 16 "${Y[@]}"; as -cut ";CUT=1" "${C[@]}"; many 380 32 "${Y[@]}"; as -cut ";CUT=1" "${F40[@]}"; many 380 40 "${Y[@]}"; as -cut ";CUT=1" "${D[@]}"; many 380 1 "${Y[@]}"
# nobody's opened a pack yet: a plain figure, two colors running into each other
i=0; for c in ".12,.5,.98 .2,.9,.95" ".6,.3,1. .98,.45,.8" "1.,.36,.62 1.,.76,.3" "1.,.7,.08 1.,.36,.3" ".08,.76,.52 .7,.95,.3" "1.,.42,.2 1.,.8,.25" ".95,.22,.25 .98,.45,.75" ".3,.8,.2 .1,.8,.8" ".08,.74,.86 .3,.45,1." ".42,.36,1. .25,.85,.95" ".82,.28,.88 .45,.4,1." ".4,.5,.62 .7,.85,.95"; do node fam.mjs 160 1 "p$i:HAT=-1;COL=vec3(${c% *});COL2=vec3(${c#* });$N" && mv "p$i.webp" "$O/" & i=$((i+1)); [ $((i % 4)) = 0 ] && wait; done; wait
LABEL=label.png node fam.mjs 720x960 1 "pack:HAT=20;BARE=1;CUT=1;COL=vec3(1.);ZM=.86;ZY=.585"; mv pack.webp "$O/"
# each one's own place, seen from where its picture is taken, with room around it: the picture's square is 480 of these 1344 x 1152 (Room.jsx lines the two up)
W=("hill:HAT=-1;BARE=1;COL=vec3(1.);ZM=2.544;ZY=.28"); last() { grep -oE "$1=[0-9.]+" <<< "$2" | tail -1 | cut -d= -f2; }
for x in "${A[@]}" "${B[@]}" "${C[@]}" "${F40[@]}" "${D[@]}"; do n=$(last PLACE "$x"); [ -n "$n" ] && W+=("${x%%:*}-place:HAT=-1;BARE=1;COL=vec3(1.);PLACE=$n;ZM=$(bc -l <<< "$(last ZM "$x")*2.4");ZY=$(last ZY "$x")"); done
many 1344x1152 1 "${W[@]}"
# whose place moves too (LIVE in looks.js): 1.3 times the picture's square, laid over the still one
Y=(); for x in "${F40[@]}"; do Y+=("${x%%:*}-scene:${x#*:};HAT=-1;BARE=1;ZM=$(bc -l <<< "$(last ZM "$x")*1.3")"); done; many 400 40 "${Y[@]}"
# things from a pack, by themselves: made-up cigarette packs, a tile, a gold bar, bills, a koi to go, drinks (what someone looks like with them on: wear.sh)
one() { local l=$1; shift; LABEL="labels/$l.png" node fam.mjs 300x372 1 "$@"; }; Z="BARE=1;CUT=1;COL=vec3(1.);ZM=.88;ZY=.16"
one red "cig-red:HAT=21;SIDE=vec3(.64,.06,.08);$Z" & one koi "cig-koi:HAT=21;SIDE=vec3(.04,.27,.19);$Z" & one moon "cig-moon:HAT=21;SIDE=vec3(.05,.08,.28);$Z" & wait
one bamboo "cig-bamboo:HAT=21;SIDE=vec3(.55,.72,.6);$Z" & one rich "cig-rich:HAT=21;SIDE=vec3(.7,.07,.06);$Z" & one hills "cig-hills:HAT=21;SIDE=vec3(.06,.3,.36);$Z" & wait
one tile "tile:HAT=22;$Z" "bag:HAT=30;BARE=1;CUT=1;COL=vec3(1.);ZM=1.02;ZY=.06" "bar:HAT=24;BARE=1;CUT=1;COL=vec3(1.);ZM=.96;ZY=.02"; one bill "bills:HAT=28;BARE=1;CUT=1;COL=vec3(1.);ZM=.96;ZY=.08" "juice:HAT=29;BARE=1;CUT=1;COL=vec3(1.);ZM=1.06;ZY=.24" "water:HAT=29;JC=vec3(.12,.6,1.);BARE=1;CUT=1;COL=vec3(1.);ZM=1.06;ZY=.24"; mv cig-*.webp tile.webp bag.webp bar.webp bills.webp juice.webp water.webp "$O/"
# the points: one coin, standing still and turning round (Coin in Pack.jsx)
node fam.mjs 200 1 "coin:HAT=60;BARE=1;CUT=1;COL=vec3(1.);ZM=.44;ZY=.02;AT=.93"; node fam.mjs 168 40 "coin-loop:HAT=60;BARE=1;CUT=1;COL=vec3(1.);ZM=.44;ZY=.02"; mv coin.webp coin-loop.webp "$O/"
# the streak: a smiley in a fire, like an old GIF (Flame in Streak.jsx)
node fire.mjs "$O"
# skies that move behind a status
B2="HAT=-1;BARE=1;COL=vec3(1.)"; node fam.mjs 264x56 16 "sky-storm:PLACE=14;$B2;ZM=.62;ZY=.9" "sky-aurora:PLACE=5;$B2;ZM=.62;ZY=.75" "sky-lantern:PLACE=15;$B2;ZM=.62;ZY=.85;"; node fam.mjs 264x56 1 "sky-space:PLACE=9;$B2;ZM=.62;ZY=.9;CX=-.4" "sky-beach:PLACE=13;$B2;ZM=.8;ZY=.05" "sky-cooked:PLACE=12;$B2;ZM=.8;ZY=.06" "sky-sea:PLACE=18;$B2;ZM=.8;ZY=-.35" "sky-lime:PLACE=20;$B2;ZM=.62;ZY=.62;CX=-.1" "sky-pond:PLACE=23;$B2;ZM=.62;ZY=-.3;CX=.35"; mv sky-*.webp "$O/"
# the plain ones cut out too, for the dressing room
i=0; for c in ".12,.5,.98 .2,.9,.95" ".6,.3,1. .98,.45,.8" "1.,.36,.62 1.,.76,.3" "1.,.7,.08 1.,.36,.3" ".08,.76,.52 .7,.95,.3" "1.,.42,.2 1.,.8,.25" ".95,.22,.25 .98,.45,.75" ".3,.8,.2 .1,.8,.8" ".08,.74,.86 .3,.45,1." ".42,.36,1. .25,.85,.95" ".82,.28,.88 .45,.4,1." ".4,.5,.62 .7,.85,.95"; do P=("${P[@]}" "p$i-cut:HAT=-1;COL=vec3(${c% *});COL2=vec3(${c#* });$N;CUT=1"); i=$((i+1)); done; node fam.mjs 380 1 "${P[@]}"; mv p*-cut.webp "$O/"
[ -n "$BASE" ] || ./wear.sh "$O"
