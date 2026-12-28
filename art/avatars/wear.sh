#!/bin/bash
# What anyone can put on, drawn once for each shape of figure so it sits right: on-<thing>-<shape>.webp (n and t are the two cameras most of them share). On the ones that move as a whole (smileys, koi, Blendy, the astronaut) it moves along, frame for frame.
# Also each figure with its own hat off, for when another goes on: <picture>-bald.webp, -bald-loop, -bald-cut. The cigarettes: on-cig-* smokes, and the paper of each brand is laid over it.
cd "$(dirname "$0")"; O=${1:-../../app/public/looks}; O=$(cd "$O" && pwd); export WEBP=1 LABEL=labels/bill.png; . ./pics.sh
# mouth, shades, hat, and how each thing is drawn
TOPS=("hat-prop:TOP=0" "hat-crown:TOP=1;AT=.35" "hat-flower:TOP=2" "hat-halo:TOP=4" "hat-phones:TOP=5" "hat-party:TOP=6;HC=vec3(.92,.08,.1)" "hat-party-yellow:TOP=6;HC=vec3(1.,.8,.05)" "hat-party-green:TOP=6;HC=vec3(.1,.7,.2)" "hat-party-purple:TOP=6;HC=vec3(.55,.18,.9)" "hat-party-blue:TOP=6;HC=vec3(.12,.36,1.)" "hat-party-white:TOP=6;HC=vec3(.97)" "hat-pumpkin:TOP=40" "hat-santa:TOP=41" "hat-wizard:TOP=42" "hat-cowboy:TOP=7;AT=.0" "hat-koi:TOP=33;AT=.06" "hat-straw:TOP=34" "hat-beanie:TOP=38")
GLASS=("fire:FR=vec3(.78,.8,.86);L1=vec3(.55,.0,.06);L2=vec3(1.,.3,.02);L3=vec3(1.,.86,.15)" "ice:FR=vec3(.86,.9,.96);L1=vec3(.12,.05,.6);L2=vec3(.05,.55,1.);L3=vec3(.7,1.,1.)" "jade:FR=vec3(1.,.8,.36);L1=vec3(.0,.22,.2);L2=vec3(.05,.78,.42);L3=vec3(.86,1.,.3)" "black:FR=vec3(.4,.42,.48);L1=vec3(.02,.02,.05);L2=vec3(.12,.1,.24);L3=vec3(.62,.42,.95)")
PAPERS=("cig-red:CP=vec3(.86,.12,.12);CF=vec3(1.,.8,.3)" "cig-koi:CP=vec3(.1,.5,.36);CF=vec3(.96,.93,.84)" "cig-moon:CP=vec3(.1,.14,.42);CF=vec3(1.,.8,.3)" "cig-bamboo:CP=vec3(.66,.84,.5);CF=vec3(.3,.56,.26)" "cig-rich:CP=vec3(1.,.8,.26);CF=vec3(.84,.1,.1)" "cig-hills:CP=vec3(.2,.6,.66);CF=vec3(.95,.92,.84)")
GLASS+=("rose:FR=vec3(1.,.72,.78);L1=vec3(.7,.05,.3);L2=vec3(1.,.4,.6);L3=vec3(1.,.86,.88)" "honey:FR=vec3(1.,.8,.36);L1=vec3(.5,.24,.02);L2=vec3(.95,.62,.12);L3=vec3(1.,.93,.6)" "white:FR=vec3(.98);L1=vec3(.05,.07,.12);L2=vec3(.2,.26,.36);L3=vec3(.7,.8,.92)")
S1=(); S12=(); S16=(); M16=(); M32=(); TILES=()
of() { local x; for x in "${A[@]}" "${B[@]}" "${C[@]}"; do [ "${x%%:*}" = "$1" ] && echo "${x#*:}"; done; }
for n in n t smile long short blendy space stroopy; do up=""; move=0; ps=1.
	case $n in n) d="HAT=-1;COL=vec3(1.);$N";; t) d="HAT=-1;COL=vec3(1.);$T";; stroopy) d="$(of $n);BALD=1";; *) d=$(of $n);; esac
	case $n in smile) move=32; ps=6.; up="HATS=.88;HATUP=.055"; d="$d;HX=.5,-.3,.86";; long|short) move=16; ps=5.; up="HATUP=.05;HATS=1."; d="$d;HX=.5,.06,.5";; blendy) move=16; ps=4.; up="HATS=.74;HATUP=.62"; d="$d;HX=.7,-.02,.74";; space) move=16; ps=7.; up="HATS=1.44;HATUP=.05";; stroopy) up="HATS=.94;HATUP=.1";; esac
	put() { case $move in 32) M32+=("$1");; 16) M16+=("$1");; *) case $2 in 12) S12+=("$1");; 16) S16+=("$1");; *) S1+=("$1");; esac;; esac; }
	for h in "${TOPS[@]}"; do u=$up; case $n:${h%%:*} in blendy:hat-phones|blendy:hat-pumpkin) u="HATS=1.05;HATUP=.0";; smile:hat-pumpkin) u="HATS=1.12;HATUP=-.05";; long:hat-pumpkin|short:hat-pumpkin) u="HATS=1.3;HATUP=-.12";; stroopy:hat-pumpkin) u="HATS=1.28;HATUP=-.02";; n:hat-wizard) u="HATS=.9;HATUP=.03";; smile:hat-wizard) u="HATS=.68;HATUP=.12";; space:hat-wizard) u="HATS=1.16;HATUP=.17";; stroopy:hat-wizard) u="HATS=.84;HATUP=.16";; esac; f=1; case $h in hat-prop*) f=12;; hat-koi*) f=16;; esac; put "on-${h%%:*}-$n:$d;${h#*:};WEAR=4;CUT=1;${u:+$u;}PS=$ps" $f; done
	for g in "${GLASS[@]}"; do put "on-${g%%:*}-$n:$d;WEAR=2;CUT=1;${g#*:}" 1; done
	put "on-juice-$n:$d;WEAR=3;CUT=1" 1; put "on-water-$n:$d;WEAR=3;CUT=1;JC=vec3(.12,.6,1.)" 1; put "on-cig-$n:$d;WEAR=1;CUT=1" 16; for c in "${PAPERS[@]}"; do put "on-${c%%:*}-$n:$d;WEAR=1;CUT=1;PAPER=1;${c#*:}" 1; done
	TILES+=("on-tile-$n:$d;WEAR=6;CUT=1;FLEX=22"); for k in "bar:FLEX=24" "bills:FLEX=28" "bag:FLEX=30"; do S1+=("on-${k%%:*}-$n:$d;WEAR=6;CUT=1;${k#*:}"); done; done
# with their own hat off
BALD=(); BL12=(); BL16=(); BC1=(); BC16=()
for x in "${A[@]}" "${B[@]}"; do n=${x%%:*}; d=${x#*:}; case $n in aqua|fisher|stroopy|fall|wizard|blendy-ice|blendy-lava) d="$d;BALD=1"; BC16+=("$n-bald-cut:$d;CUT=1");; prop|crown|flower|halo|phones|party|cowboy|bolt|cloud|ufo) d=$(sed -E 's/HAT=[0-9]+/HAT=-1/' <<< "$d"); BC1+=("$n-bald-cut:$d;CUT=1");; *) continue;; esac
	BALD+=("$n-bald:$d"); case $n in prop|crown|flower) BL12+=("$n-bald-loop:$d");; *) BL16+=("$n-bald-loop:$d");; esac; done
BL40=(); BC40=(); for x in "${F40[@]}"; do n=${x%%:*}; d="${x#*:};BALD=1"; BALD+=("$n-bald:$d"); BL40+=("$n-bald-loop:$d"); BC40+=("$n-bald-cut:$d;CUT=1"); done
want() { [ -z "$ONLY" ] || [[ " $ONLY " == *" $1 "* ]]; }
want still && { many 320 1 "${S1[@]}"; LABEL=labels/tile.png many 320 1 "${TILES[@]}"; many 208 1 "${BALD[@]}"; many 380 1 "${BC1[@]}"; E="HAT=-1;BARE=1;COL=vec3(1.);CUT=1"; Y=(); for g in "${GLASS[@]}"; do Y+=("${g%%:*}:$E;WEAR=2;ZM=.23;ZY=.665;${g#*:}"); done; many 480x260 1 "${Y[@]}"
	Y=(); for h in "${TOPS[@]}"; do z="ZM=.4;ZY=.98"; case $h in hat-flower*) z="ZM=.44;ZY=1.2";; hat-halo*) z="ZM=.34;ZY=1.26";; hat-phones*) z="ZM=.46;ZY=.72";; hat-party*) z="ZM=.4;ZY=1.08";; hat-pumpkin*) z="ZM=.56;ZY=.76";; hat-santa*) z="ZM=.46;ZY=1.06";; hat-wizard*) z="ZM=.66;ZY=1.16";; hat-cowboy*) z="ZM=.5;ZY=.98";; hat-koi*) z="ZM=.6;ZY=.86;AT=.2";; hat-straw*) z="ZM=.52;ZY=.98";; hat-crown*) z="ZM=.36;ZY=1.04";; hat-beanie*) z="ZM=.4;ZY=1.02";; esac; Y+=("${h%%:*}:$E;WEAR=4;${h#*:};$z"); done; many 360x300 1 "${Y[@]}"; }
want loop && { many 320 12 "${S12[@]}"; many 320 16 "${S16[@]}"; many 208 12 "${BL12[@]}"; many 208 16 "${BL16[@]}"; many 380 16 "${BC16[@]}"; many 208 40 "${BL40[@]}"; many 380 40 "${BC40[@]}"; }
want move && many 320 16 "${M16[@]}"
want spin && many 320 32 "${M32[@]}"
exit 0
