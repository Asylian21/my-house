"""Seamless skins for Mediterranean cucurbits in the kitchen greenhouse.

Each string is a UE material Custom expression with float2 UV and float2 Var
inputs. U wraps around the fruit and V runs from stem to blossom. Var contains
maturity and an individual seed in [0, 1]. Colour expressions return linear
base colour and perceptual roughness in alpha. Normals are in tangent space.
"""

# Integer angular harmonics wrap around U. Independently phased pigment layers
# keep fruits from reading as copies even on a tightly trained cucumber cordon.
_POLAR = """
float angle = 6.2831853 * UV.x;
float along = saturate(UV.y);
float seed = saturate(Var.y);
float age = saturate(Var.x);
float phase = 6.2831853 * seed;
float poles = smoothstep(.012,.10,along) * (1.-smoothstep(.91,.989,along));
float mottle = .5 + .21*sin(5.*angle + phase + 19.*along)
                  + .16*cos(3.*angle - 2.*phase + 29.*along)
                  + .10*sin(9.*angle - 11.*along + 1.1*sin(5.*angle + phase));
"""

def _value_noise(name, columns, rows):
    """A variable-size, seam-periodic value field with a pixel footprint filter."""
    return """
float NAME;
{
    float2 cell=UV*float2(COLS.,ROWS.)+float2(.24*sin(5.*angle+21.*along+phase),.31*cos(4.*angle-13.*along));
    float2 loc=floor(cell), t=frac(cell);
    float x0=loc.x-COLS.*floor(loc.x/COLS.);
    float x1=x0+1.-COLS.*step(COLS.-1.,x0);
    float2 ys=(loc.y+float2(0.,1.))*91.47;
    float4 c=float4(x0,x1,x0,x1)*17.19+ys.xxyy+phase*24.912;
    float4 k=frac(sin(c)*14347.765);
    t=t*t*(3.-2.*t);
    float signal=lerp(lerp(k.x,k.y,t.x),lerp(k.z,k.w,t.x),t.y);
    float2 fp=fwidth(cell);
    NAME=lerp(signal,.5,smoothstep(.37,1.35,max(fp.x,fp.y)));
}
""".replace('NAME',name).replace('COLS',str(columns)).replace('ROWS',str(rows))


_CUCUMBER_FIELD = _POLAR + """
float flutes = 10.*angle + .43*sin(3.*angle+.7*phase+11.*along)
             + .40*sin(13.*along+phase) + phase;
float riffle = .5+.5*cos(flutes);
float stripe = smoothstep(.44,.94,riffle);
float flowerBand = smoothstep(.47+.09*sin(3.*angle+phase),.99,along);
float stripeEnds = smoothstep(.48+.17*sin(4.*angle+phase)+.13*cos(3.*angle-1.3*phase),1.,along);
float2 cells = float2(20.,46.);
float2 pt = UV*cells + float2(.28*sin(11.*along+phase),.19*sin(2.*angle-phase));
float2 ij = floor(pt);
float2 wrapped = float2(ij.x-20.*floor(ij.x/20.),ij.y+41.*seed);
float3 h = frac(wrapped.xyx * float3(.1031,.11369,.13787) + seed*.171);
h += dot(h,h.yzx+19.19);
float3 rnd = frac((h.xxy+h.yxx)*h.zyx);
float2 delta = frac(pt) - (.23 + .54*rnd.xy);
float d = length(delta);
float size = .13 + .085*rnd.y;
float pick = smoothstep(.49,.63,rnd.z)*poles;
float bump = (1.-smoothstep(.02,size,d))*pick;
float poreCenter = (1.-smoothstep(.012,.37*size,d))*pick;
"""

CUCUMBER = _CUCUMBER_FIELD + _value_noise("peel", 53, 106) + """
float fruitTone = saturate(.16+.41*seed+.28*mottle+.15*(1.-age));
float3 rind = lerp(float3(.014,.041,.012),float3(.041,.091,.023),fruitTone);
float pale = (.16+.64*stripeEnds)*stripe + .19*flowerBand;
rind = lerp(rind,float3(.103,.147,.048),saturate(pale)*(.68+.19*mottle));
rind *= .83+.14*mottle+.055*riffle+.17*peel;
float dusty=smoothstep(.65,.93,peel)*(.24+.38*flowerBand);
rind=lerp(rind,float3(.094,.135,.064),dusty*.24);
rind = lerp(rind,float3(.117,.134,.066),.26*bump+.39*poreCenter);
float scar = smoothstep(.981,.998,along);
rind = lerp(rind,float3(.074,.060,.028),.70*scar);
return float4(rind,.40+.057*mottle+.040*flowerBand+.10*bump+.11*scar);
"""

CUCUMBER_NORMAL = _CUCUMBER_FIELD + """
// Taper each tiny blister into the fruit; wider longitudinal flutes run beneath it.
float radialSlope = sin(3.14159265*saturate(d/size))*pick*(1.-step(size,d));
float2 blister = delta/max(.001,d) * radialSlope*.23;
float2 fluting = float2(.055*sin(flutes),.011*cos(12.*along+phase))*poles;
return normalize(float3(blister+fluting,1.));
"""

# F2/F1 nearest-site bisectors form a connected net. The cell coordinates and
# hash wrap independently in longitude. Pulling sites with low-frequency sine
# fields meanders and branches the cork without a visible texture seam.
_MELON_FIELD = _POLAR + """
float2 cellScale=float2(33.,17.);
float2 warp=float2(.42*sin(3.*angle+13.*along+phase)+.23*cos(7.*angle-29.*along),
                   .44*cos(4.*angle-15.*along+phase)+.22*sin(6.*angle+26.*along));
float2 pt=UV*cellScale+warp;
float2 ij=floor(pt), inCell=frac(pt);
float nearest=100., second=101.;
float2 nearVector=float2(0.,0.), nextVector=float2(0.,0.);
[unroll] for (int j=-1; j<=1; ++j) {
    [unroll] for (int i=-1; i<=1; ++i) {
        float2 neighbour=float2(i,j);
        float2 cell=ij+neighbour;
        cell.x-=33.*floor(cell.x/33.);
        float3 h=frac(cell.xyx*float3(.1031,.11369,.13787)+seed*.27);
        h+=dot(h,h.yzx+19.19);
        float2 site=.13+.74*frac((h.xx+h.yz)*h.zy);
        float2 v=neighbour+site-inCell;
        float dist=dot(v,v);
        if (dist<nearest) {
            second=nearest; nextVector=nearVector; nearest=dist; nearVector=v;
        } else if (dist<second) {
            second=dist; nextVector=v;
        }
    }
}
float2 netAxis=nextVector-nearVector;
float edgeDist=(second-nearest)/max(.002,2.*length(netAxis));
float thickness=.030+.011*sin(11.*angle+31.*along+phase)+.017*age;
float edgeAA=min(.15,max(.009,.30*fwidth(edgeDist)));
float centralNet=1.-smoothstep(thickness*.43,thickness+edgeAA,edgeDist);
float netShoulder=1.-smoothstep(thickness*.72,2.*thickness+edgeAA,edgeDist);
float net=(.73*centralNet+.27*netShoulder)*lerp(.24,1.,poles);
float channelWave=9.*angle+phase+.13*sin(2.*angle+8.*along);
float channel=smoothstep(.64,.99,cos(channelWave))*poles;
"""

MELON = _MELON_FIELD + _value_noise("fissure", 71, 36) + _value_noise("grain", 188, 91) + """
float3 fleshSkin=lerp(float3(.091,.111,.045),float3(.252,.165,.065),
                      saturate(.06+.85*age+.21*(mottle-.5)));
fleshSkin*=.89+.18*mottle;
fleshSkin=lerp(fleshSkin,fleshSkin*float3(.69,.79,.69),channel*.65);
float3 cork=lerp(float3(.284,.211,.123),float3(.459,.342,.204),
                 saturate(.19+.41*mottle+.47*age));
// Thin secondary cork fissures bridge the larger net. Attenuate before they
// become subpixel; broad primary ridges still read at garden-view distance.
float trace=abs(fissure-.48);
float filament=(1.-smoothstep(.016,.058,trace))*smoothstep(.11,.27,abs(fissure-.5)+.36*mottle);
float2 ft=fwidth(UV*float2(71.,36.));
filament*=1.-smoothstep(.37,1.05,max(ft.x,ft.y));
float dried=saturate(net*(.64+.32*age)+filament*(.27+.26*age)*poles);
fleshSkin*=.85+.24*grain+.09*fissure;
cork*=.85+.29*grain;
float3 rind=lerp(fleshSkin,cork,dried);
float scar=smoothstep(.970+.006*sin(3.*angle),.997,along);
rind=lerp(rind,float3(.145,.105,.056),scar);
return float4(rind,min(.91,.52+.27*dried+.07*mottle+.06*scar));
"""

MELON_NORMAL = _MELON_FIELD + """
// Positive tangent slopes face away from the nearest cork filament's crest.
float flank=sin(3.14159265*saturate(edgeDist/(thickness*1.95)))
            *(1.-step(thickness*1.95,edgeDist));
float2 ridgeNormal=-netAxis/max(.001,length(netAxis)) * flank * (.15+.15*age);
float2 sutureNormal=float2(-.053*sin(channelWave)*channel,0.);
return normalize(float3((ridgeNormal+sutureNormal)*poles,1.));
"""

_WATERMELON_FIELD = _POLAR + _value_noise("marble", 34, 19) + _value_noise("fleck", 81, 42) + """
float count=9.+floor(seed*2.99);
float bandPhase=count*angle+phase+.66*sin(2.*angle+12.*along-phase)
              +.36*cos(5.*angle-21.*along+.5*phase);
float edgeFeather=.08*sin(13.*angle+42.*along+phase)+.05*cos(24.*angle-70.*along)
                  +.04*sin(27.*angle+96.*along+phase);
edgeFeather+=(marble-.5)*1.48+(fleck-.5)*.77;
float stripe=smoothstep(-.37,.38,cos(bandPhase)+edgeFeather);
float vein=.5+.5*cos(2.*bandPhase+.7*sin(8.*angle-32.*along));
float fine=.5+.24*cos(58.*angle+81.*along+phase)+.24*sin(41.*angle-69.*along);
"""

WATERMELON = _WATERMELON_FIELD + """
float3 sage=lerp(float3(.027,.069,.020),float3(.049,.098,.030),saturate(.48*mottle+.49*age));
float3 forest=lerp(float3(.008,.028,.010),float3(.020,.047,.017),saturate(.56*mottle+.30*vein));
float3 rind=lerp(sage,forest,stripe*(.82+.18*poles))*(.78+.12*mottle+.11*marble+.17*fleck);
float dapple=smoothstep(.61,.90,fleck)*(.25+.69*marble)*poles;
rind=lerp(rind,lerp(sage,float3(.073,.119,.042),.34),.45*dapple);
// A subdued cream contact patch on one face of an otherwise striped fruit.
float field=smoothstep(.80,.987,cos(angle-4.52))*(1.-smoothstep(.065,.27,abs(along-.54)));
float3 earth=lerp(float3(.089,.104,.037),float3(.145,.138,.057),age);
rind=lerp(rind,earth,field*(.24+.32*age));
float blossom=smoothstep(.976,.996,along);
rind=lerp(rind,float3(.113,.094,.044),blossom*.78);
return float4(rind,.41+.065*mottle+.037*fine+.055*field+.08*blossom);
"""

WATERMELON_NORMAL = _WATERMELON_FIELD + """
// A smooth, taut rind carries small wax irregularities; pigment bands have no hard ridges.
float2 skin=float2(.019*sin(58.*angle+81.*along+phase)+.011*sin(11.*angle-phase),
                   .014*cos(41.*angle-69.*along)+.008*cos(3.*angle-14.*along));
return normalize(float3(skin*poles,1.));
"""
