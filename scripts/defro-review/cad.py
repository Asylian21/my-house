"""Editable model-space DXF, 1 unit = 1 mm. Same datum and coordinates as sheet 01."""
import math

import ezdxf
from ezdxf.enums import TextEntityAlignment
from ezdxf import units

from source import OUT, NAME, d, r, i, a, t, p, k, v, b, h, u, f, ac, pc, s, q, di, de

# Keep published bytes independent of wall clock and workstation user.
ezdxf.options.write_fixed_meta_data_for_testing=True
doc=ezdxf.new('R2010',units=units.MM,setup=False)
doc.header['$MEASUREMENT']=1
doc.header['$LUNITS']=2
doc.header['$LUPREC']=1
doc.styles.get('Standard').dxf.font='Arial.ttf'
space=doc.modelspace()
for layer,index,thickness in [
        ('01-ZDIVO',7,50),('02-POVRCH',8,20),('03-DVERE',4,25),
        ('10-K-KOTEL',151,35),('11-P-ZASOBNIK',151,25),('12-A-AKUMULACE',3,35),
        ('13-T-OHRIVAC',4,30),('14-K2-KOMIN',7,35),('15-V1-ODTAH',30,20),
        ('20-OSY',8,13),('21-POPIS',7,20),('22-KOTY',4,18),
        ('23-K-OVERENI',1,25),('24-ODHAD-HRDLA',30,18)]:
    doc.layers.add(layer,color=index,lineweight=thickness)
layers={int(la.dxf.name[:2]):la.dxf.name for la in doc.layers if la.dxf.name[:2].isdigit()}
doc.linetypes.add('TM_AXIS',pattern=[96,60,-12,12,-12],description='Axis')
doc.linetypes.add('TM_DASH',pattern=[50,30,-20],description='Hidden or suggested')
# Use short layers and a style without external shape file dependencies.
dim_style=doc.dimstyles.new('TM-01',dxfattribs={
    'dimtxt':42,'dimasz':22,'dimexe':21,'dimexo':12,'dimgap':10,'dimtad':1,
    'dimdec':1,'dimzin':8,'dimtih':0,'dimtoh':0,'dimdsep':44,'dimscale':1,
})
dim_style.set_arrows(blk='ARCHTICK')
dim_style.set_text_align(halign='center',valign='above')


def X(x):
    return round(x-i.x0,5)


def Y(y):
    return round(y-i.y0,5)


def cfg(layer,dash=None):
    out={'layer':layers[layer]}
    if dash:
        out['linetype']=dash
    return out


def label(x,y,content,height=43,layer=21,align='mid',angle=0):
    t=space.add_text(content,height=height,rotation=angle,dxfattribs=cfg(layer))
    alignment=TextEntityAlignment.MIDDLE_CENTER if align=='mid' else TextEntityAlignment.MIDDLE_LEFT
    t.set_placement((x,y),align=alignment)


def path(pts,layer,closed=False,dash=None):
    space.add_lwpolyline(pts,close=closed,dxfattribs=cfg(layer,dash))


def rect(x0,y0,x1,y1,layer,dash=None):
    path([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],layer,True,dash)


def circle(x,y,rad,layer,dash=None):
    space.add_circle((x,y),rad,dxfattribs=cfg(layer,dash))


def dim(aa,bb,at,offset,vertical=False,must=False):
    a1,a2=sorted([aa,bb])
    xy=lambda a,b:(b,a) if vertical else (a,b)
    ent=space.add_linear_dim(base=xy(a1,at),p1=xy(a1,offset),p2=xy(a2,offset),
                             angle=90 if vertical else 0,dimstyle='TM-01',
                             dxfattribs=cfg(23 if must else 22))
    ent.render()


def outline(outline,layer):
    rect(X(outline.x0),Y(outline.y0),X(outline.x1),Y(outline.y1),layer)


def steel_line(pt1,pt2,diam,layer,mark=True):
    x1,y1=pt1
    x2,y2=pt2
    radius=diam/2
    theta=math.atan2(y2-y1,x2-x1)
    dx,dy=-math.sin(theta)*radius,math.cos(theta)*radius
    path([(x1+dx,y1+dy),(x2+dx,y2+dy),(x2-dx,y2-dy),(x1-dx,y1-dy)],layer,True)
    if mark:
        path([pt1,pt2],20,dash='TM_AXIS')


# Finished SW faces = 0,0. Occupied room wall outlines kept separate for snaps.
xl,xr,yb,yt=X(r.x0),X(r.x1),Y(r.y0),Y(r.y1)
xm,ym=X(i.x1),Y(i.y1)
west,east=xl-d.walls.west,X(s.facadeXmm)
south,north=yb-d.walls.south,yt+d.walls.north
d1,d2=X(di.startMm),X(di.startMm+di.widthMm)
e1,e2=Y(de.startYmm),Y(de.startYmm+de.widthMm)
path([(west,south),(west,north),(d1,north),(d1,yt),(xl,yt),(xl,yb),(xr,yb),(xr,e1),(east,e1),(east,south)],1,True)
path([(d2,north),(east,north),(east,e2),(xr,e2),(xr,yt),(d2,yt)],1,True)
for y1,y2 in [(south,e1),(e2,north)]:
    path([(east-200,y1),(east-200,y2)],1)
path([(d1,ym),(0,ym),(0,0),(xm,0),(xm,e1)],2)
path([(d2,ym),(xm,ym),(xm,e2)],2)
pivot,hinge=X(d.doorHinge.x),Y(d.doorHinge.y)
rect(pivot-32,hinge,pivot+6,hinge+di.leafWidthMm,3)
space.add_arc((pivot,hinge),di.leafWidthMm,90,180,dxfattribs=cfg(3))
path([(pivot,hinge),(pivot-di.leafWidthMm,hinge)],3,dash='TM_DASH')
label((d1+d2)/2,yt+94,'D   800 x 2100',43,3)
px,py=east,Y(d.leaf.y1)
span=d.leaf.y1-d.leaf.y0
frame=d.frame.frameMm
for y in [e1,e2-frame]:
    rect(X(d.leaf.x1)-57,y,X(d.leaf.x1)+21,y+frame,3)
rect(px,py-24,px+span,py+24,3)
space.add_arc((px,py),span,270,360,dxfattribs=cfg(3))
path([(px,py),(px,py-span)],3,dash='TM_DASH')
label(xr+135,(e1+e2)/2,'D3   900 x 2250',43,3,angle=90)
# Heating components and feed
outline(b,10)
outline(u,10)
outline(h,11)
rect(X(h.x0+17),Y(h.y0+17),X(h.x1-17),Y(h.y1-17),11)
local=lambda pt:(X(b.x0+pt.x),Y(b.y0+pt.y))
mx,my=local(f.outlet)
half=f.motorSize/2
rect(mx-half,my-half,mx+half,my+half,11)
inlet=local(f.inlet)
motor=(mx,my)
tx=inlet[0]+(Y(h.y1)-inlet[1])*(mx-inlet[0])/(my-inlet[1])
steel_line((tx,Y(h.y1)),motor,110,11)
steel_line(local(f.hoseStart),local(f.hoseEnd),72,11)
label(X(k.center.x),Y(b.y0)+326,'K  15 kW',46,10)
label(X(h.x0)+307,Y(h.y0)+307,'P  180 kg',46,11)
# Nozzle rows are at ±45 degrees to the proposed axis. They are provisional.
xc,yc=X(a.x),Y(a.y)
circle(xc,yc,a.radius,12)
circle(xc,yc,ac.K/2,12,'TM_DASH')
circle(xc,yc,24,12)
phi=math.radians(a.nozzleDirection)
path([(xc,yc),(xc+555*math.cos(phi),yc+555*math.sin(phi))],20,dash='TM_AXIS')
for j in a.ports:
    steel_line((X(j.base.x),Y(j.base.y)),(X(j.end.x),Y(j.end.y)),46,24)
    circle(X(j.end.x),Y(j.end.y),23,24)
label(xc,yc+106,'A   DBO-S',51,12)
label(xc,yc-108,'800 l   Ø958',44,12)
outline(t.box,13)
for y in [Y(t.centerY)-t.span/2,Y(t.centerY)+t.span/2]:
    rect(0,y-18,54,y+18,13)
label(t.depth/2,Y(t.centerY),'T   115 l',48,13)
# Two projections of the stack and the overhead duct. Each can be hidden.
xp,yp=X(k.center.x),Y(k.center.y)
steel_line((xp,Y(b.y0)),(xp,yp),k.diameter,14)
steel_line((xp,yp),(X(q.x),yp),k.diameter,14)
circle(xp,yp,k.diameter/2,14)
circle(X(q.x),yp,s.diameterMm/2,14)
label(X(q.x),yp+203,'K2  Ø230',45,14)
vx,vy=X(v.axisMm[3][0]),Y(v.axisMm[3][1])
radius=v.bendRadiusMm
for side in [-v.diameterMm/2,0,v.diameterMm/2]:
    lay=20 if side==0 else 15
    bend=(vx+radius,vy+radius)
    typ='TM_AXIS' if side==0 else 'TM_DASH'
    path([(vx-side,north+120),(vx-side,vy+radius)],lay,dash=typ)
    space.add_arc(bend,radius+side,180,270,dxfattribs=cfg(lay,typ))
    path([(vx+radius,vy-side),(east,vy-side)],lay,dash=typ)
rect(east,vy-120,east+v.terminalDepthMm,vy+120,15)
label(1510,vy-146,'V1   digestoř  Ø150',45,15)
label(1260,2075,'1.07    7,10 m²',69)
label(1260,1968,'SV 2600   /   2599 x 2691',47)
# Native dimension entities, actual geometry, no text overrides.
dim(xl,xr,-652,south)
dim(yb,yt,-651,west,True)
for pts,at,ref,vert in [
        ([xl,d1,d2,xr],3880,north,False),([yb,e1,e2,yt],3950,east,True),
        ([0,xc-a.radius,xc+a.radius,X(h.x0),X(h.x1),X(b.x0),X(b.x1),xm],-402,south,False),
        ([0,yc-a.radius,yc+a.radius,Y(t.box.y0),Y(t.box.y1),ym],-405,west,True)]:
    for pt1,pt2 in zip(pts,pts[1:]):
        dim(pt1,pt2,at,ref,vert)
dim(Y(b.y1),ym,2478,X(b.x1),True,True)
dim(0,Y(b.y0),2078,X(b.x0),True,True)
dim(xp,X(q.x),-225,south)
dim(X(b.x1),xm,1140,Y(b.y1),False,True)
dim(xc+a.radius,X(h.x0),yc-130,yc)
dim(yc+a.radius,Y(t.box.y0),458,t.depth,True)
label(0,4206,'RD Březí   /   1.07   /   TM-01   /   1:1 mm',86,21,'left')
label(0,4068,'Pouze k posouzení. Souřadnice od hotového rohu u WC a sprchy.',53,23,'left')
notes=[
    ('TM-01    |    LEGENDA',21),('K    '+p.model,10),('P    Podavač a zásobník pelet 180 kg',11),
    ('A    '+a.model+'   /   '+a.orderCode,12),('T    '+t.model+'   /   '+t.code,13),
    ('K2  Hrdlo Ø159 a plášť komína Ø230',14),('V1  Odtah digestoře nad dveřmi',15),
    ('D    Kuchyň   /   D3    Boční dvůr',3),
    ('Posoudit servis, dopravu a kouřovod.',23),('Hrdla a armatury jsou jen odhad.',24),
    ('Kóty a upozornění viz PDF listy 01 až 06.',21)]
for index,(note,ly) in enumerate(notes):
    label(4300,2630-index*140,note,53,ly,'left')
doc.set_modelspace_vport(height=5550,center=(2900,1760))
out=OUT/(NAME+'.dxf')
doc.saveas(out)
reopened=ezdxf.readfile(out)
audit=reopened.audit()
assert not audit.errors and not audit.fixes
assert reopened.units==units.MM
plan=reopened.modelspace()
measures=[round(abs(dim.get_measurement()),1) for dim in plan.query('DIMENSION')]
assert all(number in measures for number in [2619,2711,900,800,112,329,1706,1171,271,461])
assert any(en.dxf.radius==479 and en.dxf.center.isclose((549,579,0)) for en in plan.query('CIRCLE'))
print(out, len(measures), 'dimensions')
