"""Centimetre-scale surface recipes for Dom. No runtime mesh generation."""
import math
import random
import dom_fittings as fittings
import dom_exterior_materials as exterior

require = fittings.require
FOLDER = '/Game/Brezi/VisualUpgrade/Dom2/Garden33'
LAWN = ('M_blade_e9a8fa71bc', 'M_blade_ec79480eb2')
GROUND = 'M_yard_b0231e6a85'
WATER = 'M_water_7fb78b672d'
TILES = ('M_tile_7cf8a04842', 'M_tile_57cc9ce388')
FIRE = ('M_FireR9_Flames', 'M_FireR9_Logs', 'M_FireR9_Embers')
FINISHES = (*LAWN, GROUND, WATER, *TILES, *FIRE)

# Visible perimeter in map centimetres. The shared coordinates also drive
# the leaf shader. The two returns stop at the gravel apron of the house.
EDGE = ((-876.,154.5), (-876.,-230.), (-476.,-230.), (-476.,-760.),
        (284.,-760.), (284.,-1123.5), (1234.,-1123.5), (1234.,-874.3))
LIFT, RUN = 4.65, 60.


def split_logs():
    """Three charred logs inside the existing uncollidable Kylie firebox.

    Local coordinates match kyliePlan in lib/kylie-xtra.ts, expressed in cm.
    Ridges, a split face and chipped ends are part of the silhouette, so the
    fire sees real occluders and both alternative flues can move this mesh.
    """
    logs = fittings.geo.Batch('M_FireR9_Logs')
    rng = random.Random(3319)

    def point(x,d,z):
        scale = math.sqrt(.5)
        return 665.3+(d-12.6+x)*scale, -782.+(d-12.6-x)*scale, z+.8

    def facet(points, uv):
        logs.face('ash',points)
        logs.uv[-len(uv):] = uv

    for index,(x,d,h,length,r,dy,dz) in enumerate((
        (-1.2,23.9,57.8,30.8,3.7,4.2,-1.9),
        (1.4,27.7,60.8,25.7,3.2,-3.5,3.1),
        (-3.7,22.3,63.9,21.2,2.5,4.8,2.0))):
        count, slices = 23, 18
        bark = [rng.uniform(.83,1.04) for _ in range(count)]
        scar = [rng.uniform(-.48,.48) for _ in range(count)]
        rings = []
        for i in range(slices+1):
            t = i/slices-.5
            ring = []
            for j in range(count):
                a = j*math.tau/count + .075*math.sin(5.2*t+index)
                # Charring lifts flakes along the grain and rounds the tips.
                radius = r*bark[j] * rng.uniform(.93,1.06) * (.85 if i in (0,slices) else 1.)
                b = radius*math.cos(a)
                z = radius*math.sin(a)
                z = min(z, .68*r + .14*b + rng.uniform(-.07,.07))
                dx = scar[j] if i in (0,slices) else rng.uniform(-.19,.19)
                ring.append(point(x+length*t+dx,d+t*dy+b+.11*math.sin(t*7.+j),
                                  h+t*dz+z+.22*math.sin(t*6.+index)))
            rings.append(ring)
        for i in range(slices):
            for j in range(count):
                k = (j+1)%count
                u,v = i/slices, 1.65*index+j/count
                facet([rings[i][j],rings[i][k],rings[i+1][k],rings[i+1][j]],
                      [(u,v),(u,v+1/count),(u+1/slices,v+1/count),(u+1/slices,v)])
        for end,t in [(0,-.5),(-1,.5)]:
            center = point(x+length*t,d+t*dy,h+t*dz)
            for j in range(count):
                ids = (j,(j+1)%count) if end else ((j+1)%count,j)
                facet([center]+[rings[end][k] for k in ids],
                      [(2.,.5)]+[(2.+.13*math.cos(k*math.tau/count),.5+.45*math.sin(k*math.tau/count)) for k in ids])
    return logs


def grade(offset):
    t = min(1., max(0., offset/RUN))
    return LIFT * (1.-t*t*(3.-2.*t))


def edging():
    """Sloped turf in 2.5 cm courses behind a folded graphite edge.

    Right-angle offsets share miter points, so there is no coplanar overlap
    at either the inward or outward corners of the pool. Stay below the
    walking surface. The original boards, structure and collision remain.
    """
    soil, rim = fittings.geo.Batch(GROUND), fittings.geo.Batch('M_Graphite')
    normals = []
    for (x,y),(xx,yy) in zip(EDGE, EDGE[1:]):
        length = math.hypot(xx-x, yy-y)
        normals.append(((yy-y)/length, (x-xx)/length))
    corners = [(a+c,b+d) for (a,b),(c,d) in zip([(0.,0.)]+normals, normals+[(0.,0.)])]

    def point(i, offset, z):
        x,y = EDGE[i]
        dx,dy = corners[i]
        return x+dx*offset, y+dy*offset, z

    def strip(batch, profile, role):
        for i in range(len(EDGE)-1):
            for a,b in zip(profile,profile[1:]):
                batch.face(role, [point(i,*a),point(i,*b),point(i+1,*b),point(i+1,*a)])

    band = [(.43,-6.5+grade(0.))]+[(d,-6.5+grade(d)) for d in (i*2.5 for i in range(1,24))]
    # Let the final strip run into the existing ground, avoiding z-fighting.
    strip(soil, band+[(RUN,-6.57)], 'sage')
    profile = [(.015,-6.62),(.015,-.09),(.095,.0),(.38,.0),(.48,-.10),(.48,-6.62)]
    strip(rim, profile, 'graphite')
    for i in (0,len(EDGE)-1):
        cap = [point(i,*x) for x in profile]
        rim.face('graphite', cap[::-1] if i == 0 else cap)
    return {'TerraceTurf':soil, 'TerraceFold':rim}


# The same L-infinity distance as the mitered grade, in undeformed world
# coordinates. The authored lawn has no instances on the boards.
def distance_code():
    boxes = [(EDGE[0][0],EDGE[1][1],EDGE[4][0],EDGE[0][1]),
             (EDGE[2][0],EDGE[3][1],EDGE[4][0],EDGE[2][1]),
             (EDGE[4][0],EDGE[5][1],584.,-40.8),
             (EDGE[4][0],EDGE[5][1],EDGE[6][0],EDGE[7][1])]
    lines = ['float deck = 10000.;']
    for i,(l,b,r,t) in enumerate(boxes):
        lines += [f'float2 box{i}=max(float2({l},{b})-P.xy,P.xy-float2({r},{t}));',
                  f'deck=min(deck,max(box{i}.x,box{i}.y));']
    return '\n'.join(lines)+f'\nfloat lift={LIFT}*(1.-smoothstep(0.,{RUN},deck));\n'


# Leaf.x encodes the pigment per leaf, Leaf.y the root-to-cut-tip fraction.
# A soft, clumped lay replaces upright repeats without paying for time-varying
# WPO and the extra velocity pass on all 110 instanced vegetation patches.
BEND = """
float height=clamp(P.z+6.5,0.,8.);
float t=saturate(Leaf.y), age=frac(Leaf.x);
float a=sin(dot(P.xy,float2(.031,.017))+.83*sin(P.y*.088));
float b=sin(dot(P.xy,float2(-.014,.038))+.96*sin(P.x*.047));
float phase=frac(age*7.618+.54*Tuft);
float2 direction=float2(.073+.072*a+.39*(phase-.5),-.03+.088*b+.46*(age-.5));
float shape=.56*t+.44*t*t;
float rim=smoothstep(.35,4.,deck);
float tuftBias=.12*(Tuft-.5)+.095*(phase-.5);
float trim=.091+.024*a-.023*b-tuftBias+.037*(1.-rim);
float2 bend=direction*height*shape*rim;
// Fan short tillers out into the interstices. Preserve the edge, service
// tracks and greenhouse footprint masks. Origin is per instance in WPO.
float2 radial=P.xy-Origin.xy;
float width=smoothstep(.35,2.4,deck)*(.31+.14*Tuft);
bend+=radial*width*(1.-smoothstep(4.1,7.2,length(radial)));
return Existing+float3(bend,lift-height*trim);
"""

PIGMENT = """
float t=saturate(Leaf.y), age=frac(Leaf.x);
float tuft=saturate(Tuft);
float2 q=P.xy;
float2 grid=q*float2(.017,.021);
float2 f=frac(grid); f=f*f*(3.-2.*f);
float h=dot(floor(grid),float2(.06711056,.00583715));
float4 hash=frac(52.982*frac(h+float4(0.,.06711056,.00583715,.07294771)));
float field=lerp(lerp(hash.x,hash.y,f.x),lerp(hash.z,hash.w,f.x),f.y)*2.-1.;
float cluster=sin(dot(q,float2(.113,-.128))+1.32*sin(q.y*.243+tuft*1.6));
float zone=.65*field+.19*cluster+.16*sin(.009*q.x+.018*q.y+2.7*field);
float pigment=saturate(.16+.37*age+.25*tuft+.136*zone+.057*cluster);
float3 deep=lerp(float3(.009,.025,.004),float3(.024,.049,.008),pigment);
float3 tip=lerp(float3(.021,.060,.013),float3(.079,.126,.027),pigment);
float3 leaf=lerp(deep,tip,smoothstep(.045,.87,t));
float grain=saturate(dot(Photo,float3(.21,.71,.08)));
float vein=.925+.34*grain;
float yellow=smoothstep(.81,.985,age)*smoothstep(.59,.96,tuft+.18*zone);
leaf=lerp(leaf,float3(.117,.109,.029),.58*yellow*smoothstep(.52,.98,t));
leaf*=vein*(.93+.092*zone+.041*cluster+.116*tuft);
leaf=lerp(leaf,float3(.054,.058,.018),Wear*(.16+.2*t));
if(Leaf.x>=2.)leaf=lerp(float3(.016,.040,.009),float3(.050,.088,.017),smoothstep(.11,.84,t));
return leaf;
"""

CANOPY = """
float t=saturate(Leaf.y);
float f=.9+.45*frac(Leaf.x);
return normalize(float3(N.xy*f,max(.37,abs(N.z))+.29+.22*t));
"""

# Bend the existing filtered atlas in a rising, nonuniform flow. We keep
# independent subframe interpolation for each of the five intersecting sheets.
FLOW = """
float z=saturate(q.y);
float phase=Time*(3.28+.17*card)+card*11.13;
float curl=sin(z*9.2-phase+.68*sin(q.x*19.+z*8.-phase*1.7));
float lift=sin(15.7*q.x+z*13.-phase*2.1)+.46*sin(31.*q.x-4.*phase+z*22.);
q.x=clamp(q.x+(.012+.048*z)*curl+.009*lift,0.,1.);
q.y=clamp(z+(.018+.019*z)*lift+.037*z*sin(phase*.63),0.,1.);
"""

FLAME = """
float height=saturate(q.y);
float envelope=smoothstep(.025,.16,q.x)*(1.-smoothstep(.84,.975,q.x));
envelope*=smoothstep(.018,.105,height)*(1.-smoothstep(.74,.988,height));
float phase=Time*(2.89+.19*card)+card*3.71;
float plume=q.x-.50-.087*sin(height*7.7-phase)-.028*sin(height*19.-phase*2.4);
float flow=sin(plume*32.+height*10.-phase*2.)+.54*sin(plume*78.+height*21.-phase*3.31);
float base=exp2(-plume*plume*19.)*(1.-smoothstep(.12,.42,height));
float edgeNoise=.07*flow+.052*sin(51.*q.x-height*38.+4.7*phase);
float fuel=saturate(d*(1.09-.29*height)+edgeNoise*sqrt(max(d,0.)));
float tongue=exp2(-102.*plume*plume)*saturate(1.09-height*1.31+.22*flow);
float flame=lerp(.42*fuel,fuel,smoothstep(.09,.31,fuel))+.19*base+.18*tongue;
float emberT=frac(Time*.87+.3*card);
float2 dSpark=float2((q.x-.49-.12*sin(card*9.+emberT*5.))*.88,(height-.16-.73*emberT)*.42);
float spark=exp2(-dot(dSpark,dSpark)*26000.)*sin(emberT*3.14159265)*.32;
return saturate((flame+spark)*envelope);
"""
EMISSION = """
float3 edge=float3(1.,.049,.001);
float3 mid=float3(1.,.303,.018);
float3 core=float3(1.,.83,.41);
float3 tone=lerp(edge,mid,smoothstep(.04,.40,Density));
tone=lerp(tone,core,smoothstep(.37,.86,Density));
return tone*(64.*Density+39.*Density*Density);
"""

# Split charcoal has dark longitudinal fissures, short transverse fractures,
# a lifted grey ash rim and an irregular incandescent core under the bark.
CHAR = """
float2 grainUV=UV;
if(UV.x>1.5)grainUV=float2((UV.x-2.)*.94,UV.y*.61);
float2 q=grainUV*float2(11.,17.);
q+=.092*float2(sin(4.6*q.y+q.x),sin(q.x*4.+q.y*.37));
q+=.033*float2(sin(q.y*13.+q.x*18.),sin(q.x*14.+q.y*2.7));
float2 id=floor(q), f=frac(q);
float best=10., second=12., ashSeed=.5;
[unroll] for(int j=-1;j<=1;++j) {
    [unroll] for(int i=-1;i<=1;++i) {
        float2 delta=float2(i,j);
        float2 cell=id+delta;
        float3 h=frac(float3(cell.xyx)*float3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        float2 pick=frac((h.xx+h.yz)*h.zy);
        float2 offset=delta+.08+.84*pick-f;
        float radius=dot(offset,offset);
        if(radius<best){second=best;best=radius;ashSeed=pick.y;}
        else second=min(second,radius);
    }
}
float rift=sqrt(second)-sqrt(best);
float aa=clamp(.42*length(fwidth(q)),.013,.16);
float crack=1.-smoothstep(.013-aa,.058+aa,rift);
float rim=1.-smoothstep(.045,.147+aa,rift);
float hot=saturate(.51+.31*sin(11.*UV.x+2.7*UV.y)+.27*sin(23.*UV.y-5.*UV.x)+.16*ashSeed);
float vein=sin(q.y*19.+sin(q.x*1.6)+q.x*.34)*exp2(-2.2*aa);
float ash=saturate(.08+.48*ashSeed+.22*rim+.17*vein+.18*hot);
return float3(saturate((.09+.91*hot)*(crack+.18*rim)),ash,vein*.6+crack*.32);
"""
COAL = """
float grain=saturate(Scan.r*2.4+.12*sin(2.7*Position.x+Position.y));
float pulse=.78+.15*sin(Time*1.17+Position.x*.33+Position.y*.57)+.07*sin(3.1*Time-Position.y*.94);
float heat=smoothstep(.018,.56,grain);
return lerp(float3(1.,.016,.0007),float3(1.,.31,.014),heat)*(.32+9.7*heat)*pulse;
"""

# Metre-scale swell, capillaries and moving caustics stay synchronized with
# the existing film. Taper the oscillation at pool edges. Preserve jets and
# the swimmer's expanding ripples, even when the background is almost calm.
RIPPLES = """
float2 edge=min(P.xy-float2(-346.,-530.),float2(254.,-260.)-P.xy);
float wall=max(0.,min(edge.x,edge.y));
float2 pos=P.xy*.01;
float2 tiny=float2(.89,.46);
float phase=dot(pos,tiny)*57.2+1.6*sin(pos.y*5.1-Clock*2.1)-Clock*21.2;
float detail=(1.-smoothstep(.88,2.7,fwidth(phase)))*.006*cos(phase);
float fillet=.044*exp2(-wall*1.65);
float2 border=sign(P.xy-float2(-46.,-395.))*float2(edge.x<edge.y?1.:0.,edge.y<=edge.x?1.:0.);
float2 wind=float2(-.58,.815);
float other=dot(pos,wind)*31.+1.2*sin(5.3*pos.x+Clock*1.3)-Clock*17.4;
float small=(1.-smoothstep(.5,2.6,fwidth(other)))*.012*sin(other);
float2 base=Src.xy*(.53+.27*smoothstep(.08,3.8,wall))+tiny*detail+wind*small;
return normalize(float3(base+border*fillet+perturb,1.));
"""


def recoat(u, source):
    name = source.get_name()
    writer = exterior.graph.Writer(u, FOLDER)
    writer.serial = 150
    path = FOLDER+'/'+name
    require(name in FINISHES and not writer.assets.does_asset_exist(path), 'Unexpected finish '+path)
    m = writer.assets.duplicate_asset(source.get_path_name().split('.')[0], path)
    require(isinstance(m, u.Material), 'Cannot duplicate '+name)
    nodes = list(u.MaterialEditingLibrary.get_material_expressions(m))

    def role(key):
        node, = [n for n in nodes if str(n.get_editor_property('desc')).endswith(':'+key)]
        return node

    def change(key, code):
        role(key).set_editor_property('code', code)

    def replace(key, before, after):
        code = str(role(key).get_editor_property('code'))
        require(code.count(before) == 1, 'Unknown donor code '+key)
        change(key, code.replace(before, after))

    if name in LAWN:
        change('fresh-rye-and-fescue', PIGMENT)
        change('thin-leaf-transmission', 'return Color*float3(.27,.34,.18);')
        change('canopy-oriented-lighting', CANOPY)
        change('light-inside-sward', 'return lerp(.37,1.,smoothstep(.085,.72,Leaf.y));')
        bend = writer.custom(m,'cut-tip-lay', distance_code()+BEND, {
            'P':(role('world-position-cm'),''),
            'Origin':(writer.node(m,'tuft-centre',u.MaterialExpressionObjectPositionWS),''),
            'Leaf':(role('tiller-pigment-and-height'),''),
            'Tuft':(role('individual-tuft'),''),
            'Existing':writer.input(m,'WORLD_POSITION_OFFSET')}, 3)
        writer.out(bend, 'WORLD_POSITION_OFFSET')
        # Prune the few overhanging card tips that would otherwise poke
        # through a board at the inside corners.
        mask = writer.custom(m,'terrace-outline', distance_code()+'return deck<.42 ? 0. : Mask;', {
            'P':(role('world-position-cm'),''),'Mask':writer.input(m,'OPACITY_MASK')}, 1)
        writer.out(mask, 'OPACITY_MASK')
    elif name == GROUND:
        ground = writer.custom(m,'mown-root-shadow', distance_code()+"""
float shade=.59+.41*smoothstep(.6,6.,deck);
float nearField=1.-smoothstep(220.,600.,length(P-Camera));
float3 base=Original*float3(.69,.82,.82);
return lerp(base,lerp(base,float3(.022,.046,.008),.52),nearField)*shade;
""", {'P':(role('native-centimetres'),''),
      'Camera':(writer.node(m,'view-origin',u.MaterialExpressionCameraPositionWS),''),
      'Original':writer.input(m,'BASE_COLOR')}, 3)
        writer.out(ground, 'BASE_COLOR')
    elif name == WATER:
        require(m.get_editor_property('shading_model') == u.MaterialShadingModel.MSM_SINGLE_LAYER_WATER,
                'Pool must keep its refractive surface')
        for key, rgb in [('ScatteringPerMetre',(.020,.066,.074)), ('AbsorptionPerMetre',(.166,.038,.023))]:
            node, = [n for n in nodes if isinstance(n,u.MaterialExpressionVectorParameter)
                     and str(n.get_editor_property('parameter_name')) == key]
            node.set_editor_property('default_value',u.LinearColor(*rgb,1.))
        role('clear-sheltered-pool-roughness').set_editor_property('r', .104)
        replace('interactive-wave-slope','return normalize(Src+float3(perturb,0.));', RIPPLES)
    elif name in TILES:
        replace('submerged-sun-refractive-jacobian','submerged*.32*focus;', 'submerged*.57*focus;')
        replace('tile-colour','Original.rgb*Tint.rgb', 'Original.rgb*Tint.rgb*float3(1.02,1.12,1.10)')
    elif name == FIRE[0]:
        for i in range(4):
            replace('atlas-tile-'+str(i),'float frame=', FLOW+'\nfloat frame=')
        key = 'loop-continuous-attached-fire-density'
        density = role(key).get_editor_property('code').partition('float edge=')[0]
        require('float d=lerp(' in density, 'Expected interpolated flame atlas')
        change(key, density+FLAME)
        change('warm-density-premultiplied-emission', EMISSION)
    elif name == FIRE[1]:
        change('filtered-irregular-char-fractures', CHAR)
        change('char-and-pale-ash-color',
               'return (Base*.51+float3(.17,.142,.118)*Char.y*Char.y)*(1.-.84*Char.x);')
        change('subtle-char-grain-normal', 'return normalize(float3(Char.z*.31,(Char.y-.5)*.24,1.));')
        change('restrained-glowing-log-cracks', """
float heat=.75+.17*sin(1.22*Time+UV.x*16.)+.08*sin(Time*3.1+UV.y*28.);
float3 core=lerp(float3(1.,.048,.001),float3(1.,.31,.016),smoothstep(.47,.91,Char.x));
return core*Char.x*Char.x*heat*23.4;
""")
    elif name == FIRE[2]:
        change('living-coal-temperature', COAL)
    errors = list(writer.lib.recompile_material(m))
    require(not errors,'Material errors '+name+': '+str(errors))
    writer.assets.set_metadata_tag(m,'BreziGeneratedBy','scripts/unreal/dom_garden.py')
    require(writer.assets.save_loaded_asset(m,False), 'Cannot persist '+name)
    return m
