"""Czech TM-01 print set. Run from the repository with reportlab and node/tsx.
All artwork is authored in millimetres. PDF and web sheets use the same strokes.
"""
import math
import os
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib.colors import HexColor
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

from source import OUT, NAME, d, r, i, a, t, p, k, v, g, ref, b, h, u, f, ac, pc, s, q, di, de

W, H = 420, 297
ink, muted, grey, rule = '#142e42', '#506779', '#8196a3', '#c4d2da'
green, teal, ice, mint = '#106358', '#1d8273', '#f0f5f8', '#e3f3ef'
blue, sky, red, peach = '#1c5c8e', '#e4eff7', '#a3331d', '#fff1e9'
wood, sand, white, wall = '#955521', '#fff0d6', '#ffffff', '#344b5a'
axis = (3.2, 1, .6, 1)
dash = (1.3, 1.1)
font = Path(os.environ.get('DEFRO_FONT_DIR', '/System/Library/Fonts/Supplemental'))
for key, name, alt in [('R','Arial.ttf','LiberationSans-Regular.ttf'),('B','Arial Bold.ttf','LiberationSans-Bold.ttf')]:
    path = font / name
    if not path.is_file():
        path = font / alt
    pdfmetrics.registerFont(TTFont(key, str(path)))
pdf = Canvas(str(OUT / (NAME + '.pdf')), pagesize=(W*mm,H*mm), invariant=True, pageCompression=1)
pdf.setTitle('1.07 | Technická místnost | DEFRO | TM-01')
pdf.setAuthor('RD Březí • koordinace stavby a vytápění')
pdf.setSubject('Alternativní rozmístění zařízení k posouzení dodavateli')
pdf.setCreator('DOM • TM-01')
pdf.showOutline()
svg = []
errors = []
page = 0


def val(x):
    return str(x).replace('.', ',') if not isinstance(x, float) or not x.is_integer() else str(int(x))


def n(x):
    return ('%.3f' % x).rstrip('0').rstrip('.')


def txtwidth(st, size, bold=False):
    return pdfmetrics.stringWidth(str(st), 'B' if bold else 'R', size)


def pen(stroke, weight, fill, pattern):
    pdf.setDash([x*mm for x in pattern] if pattern else [])
    if stroke:
        pdf.setStrokeColor(HexColor(stroke))
        pdf.setLineWidth(weight*mm)
    if fill:
        pdf.setFillColor(HexColor(fill))
    attrs = ' fill="'+(fill or 'none')+'"'
    if stroke:
        attrs += f' stroke="{stroke}" stroke-width="{n(weight)}"'
    if pattern:
        attrs += ' stroke-dasharray="'+' '.join(map(n, pattern))+'"'
    return attrs


def box(x, y, w, h, fill=None, stroke=None, lw=.27, rad=0, pat=None):
    if min(w,h)<0:
        raise ValueError([x,y,w,h])
    style = pen(stroke,lw,fill,pat)
    pdf.roundRect(x*mm,(H-y-h)*mm,w*mm,h*mm,rad*mm,stroke=int(bool(stroke)),fill=int(bool(fill)))
    svg.append(f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" rx="{n(rad)}"{style}/>')


def circ(x,y,r,fill=None,stroke=None,lw=.28,pat=None):
    style = pen(stroke,lw,fill,pat)
    pdf.circle(x*mm,(H-y)*mm,r*mm,stroke=int(bool(stroke)),fill=int(bool(fill)))
    svg.append(f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}"{style}/>')


def poly(pts,color=ink,lw=.3,pat=None,fill=None):
    style = pen(color,lw,fill,pat)
    path=pdf.beginPath()
    for j,(x,y) in enumerate(pts):
        (path.lineTo if j else path.moveTo)(x*mm,(H-y)*mm)
    if fill:
        path.close()
    pdf.drawPath(path,stroke=int(bool(color)),fill=int(bool(fill)))
    shape='polygon' if fill else 'polyline'
    svg.append('<'+shape+' points="'+' '.join(n(x)+','+n(y) for x,y in pts)+'"'+style+'/>')


def line(x,y,x1,y1,color=ink,lw=.3,pat=None):
    poly([(x,y),(x1,y1)],color,lw,pat)


def polar(x,y,r,angle):
    rad=math.radians(angle)
    return x+r*math.cos(rad),y-r*math.sin(rad)


def arcxy(x,y,r,start,stop,steps=24):
    return [polar(x,y,r,start+(stop-start)*j/steps) for j in range(steps+1)]


def arc(x,y,r,start,stop,color=ink,lw=.28,pat=None):
    poly(arcxy(x,y,r,start,stop),color,lw,pat)


def text(x,y,st,size=3.1,bold=False,color=ink,align='start',angle=0,halo=None,limit=None):
    st=str(st)
    width=txtwidth(st,size,bold)
    if limit is not None and width>limit+.1:
        errors.append((page, round(width-limit,2), st))
    offset={'middle':-.5,'start':0,'end':-1}[align]*width
    pdf.saveState()
    pdf.translate(x*mm,(H-y)*mm)
    if angle:
        pdf.rotate(-angle)
    pdf.setFillColor(HexColor(color))
    pdf.setFont('B' if bold else 'R',size*mm)
    attrs = ''
    if halo:
        pdf.setLineWidth(.95*mm)
        pdf.setStrokeColor(HexColor(halo))
        pdf.drawString(offset*mm,0,st,mode=1)
        attrs = f' stroke="{halo}" stroke-width=".95" paint-order="stroke"'
    pdf.drawString(offset*mm,0,st)
    pdf.restoreState()
    if angle:
        attrs+=f' transform="rotate({angle} {n(x)} {n(y)})"'
    svg.append(f'<text x="{n(x)}" y="{n(y)}" font-size="{n(size)}" text-anchor="{align}"'
               f' font-weight="{700 if bold else 400}" fill="{color}"{attrs}>{escape(st)}</text>')


def middle(x,y,st,size=3.1,bold=True,color=ink,**kw):
    text(x,y,st,size,bold,color,'middle',**kw)


def end(x,y,st,size=3.1,bold=False,color=ink,**kw):
    text(x,y,st,size,bold,color,'end',**kw)


def para(x,y,w,st,size=3.12,color=muted,bold=False,lead=None):
    lead=lead or 1.44*size
    row=''
    for word in st.split(' '):
        if row and txtwidth(row+' '+word,size,bold)>w-.3:
            text(x,y,row,size,bold,color,limit=w)
            row=''
            y+=lead
        row=(row+' '+word).strip()
    if row:
        text(x,y,row,size,bold,color,limit=w)
    return y


def panel(x,y,w,h,title,small=''):
    box(x,y,w,h,white,rule,.24,1)
    box(x+.25,y+.25,w-.5,10.6,ice)
    text(x+4,y+7.05,title,3.55,True,ink,limit=w-9-txtwidth(small,2.7,True))
    if small:
        end(x+w-4,y+7,small,2.7,True,green)


def notice(x,y,w,h,title,body,critical=True,sz=3.1):
    fg=red if critical else green
    box(x,y,w,h,peach if critical else mint,None,rad=.9)
    box(x,y,1.1,h,fg)
    text(x+4.4,y+6.6,title,3.35,True,fg,limit=w-8)
    last=para(x+4.4,y+12.1,w-8.5,body,sz,ink)
    if last>y+h-2:
        errors.append((page,'note height '+str(last-y),title))


def heading(x,y,st,col=green):
    text(x,y,st,3.45,True,col)


def table(x,y,widths,rows,rh=8,cols=(),sz=3.02,emphasis=()):
    for j,row in enumerate(rows):
        if len(widths)!=len(row):
            raise ValueError(row)
        top=y+j*rh
        if not j or j%2==0:
            box(x,top,sum(widths),rh,ink if not j else ice)
        xx=x
        for col,(w,st) in enumerate(zip(widths,row)):
            bold=not j or not col or col in emphasis
            color=white if not j else (red if col in emphasis else green if col==0 else ink)
            right=col in cols
            text(xx+(w-2 if right else 2),top+rh/2+sz*.34,st,sz-.17 if not j else sz,
                 bold,color,'end' if right else 'start',limit=w-3.85)
            xx+=w
        line(x,top+rh,x+sum(widths),top+rh,rule,.14)
    return y+len(rows)*rh


def dim(x1,x2,y,value,ref1=None,ref2=None,color=blue,vertical=False,shift=0,sz=2.95,offset=1.16):
    # With vertical=True the first coordinates are ordinates.
    xy=lambda x,y:(y,x) if vertical else (x,y)
    for x,tail in [(x1,ref1),(x2,ref2)]:
        if tail is not None and abs(tail-y)>1:
            sign=1 if tail<y else -1
            line(*xy(x,tail+sign*.65),*xy(x,y+sign*1.35),grey,.16)
        else:
            line(*xy(x,y-1.6),*xy(x,y+1.6),color,.21)
        line(*xy(x-.85,y+.85),*xy(x+.85,y-.85),color,.36)
    line(*xy(min(x1,x2)-1.4,y),*xy(max(x1,x2)+1.4,y),color,.2)
    if value!='':
        middle(*xy((x1+x2)/2+shift,y-offset),value,sz,True,color,angle=-90 if vertical else 0,halo=white)


def dh(x1,x2,y,value,tails=None,**kwargs):
    dim(x1,x2,y,value,*(tails or (None,None)),**kwargs)


def dv(y1,y2,x,value,tails=None,**kwargs):
    dim(y1,y2,x,value,*(tails or (None,None)),vertical=True,**kwargs)


def target(x,y,size=3.5,c=blue):
    line(x-size,y,x+size,y,c,.25)
    line(x,y-size,x,y+size,c,.25)
    circ(x,y,.76,white,c,.25)


def badge(x,y,st,c=ink):
    circ(x,y,4.0,c,white,.42)
    middle(x,y+1.06,st,3.0,True,white)


def leader(x,y,x2,y2,st,color=ink,side=1,size=2.85):
    elbow=x2-3*side
    poly([(x,y),(elbow,y2),(x2,y2)],color,.24)
    circ(x,y,.65,color)
    text(x2+side*1.1,y2+.92,st,size,True,color,'start' if side>0 else 'end',halo=white)


def arrow(x,y,x2,y2,c=green,lw=.48,rad=2.45):
    ang=math.degrees(math.atan2(y-y2,x2-x))
    line(x,y,x2,y2,c,lw)
    poly([(x2,y2),polar(x2,y2,rad,ang-159),polar(x2,y2,rad,ang+159)],None,fill=c)


def link(x,y,label,url,sz=2.9):
    width=txtwidth(label,sz,True)
    text(x,y,label,sz,True,blue)
    line(x,y+.92,x+width,y+.92,blue,.16)
    pdf.linkURL(url,(x*mm,(H-y-1.8)*mm,(x+width)*mm,(H-y+sz+1)*mm),relative=0,thickness=0)


def sheet(j,title,sub,scale):
    global page
    page=j
    svg.clear()
    svg.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="1680" height="1188" viewBox="0 0 420 297"'
               f' font-family="Arial, Liberation Sans, sans-serif" stroke-linejoin="round" stroke-linecap="round" lang="cs">'
               f'<title>TM-01 / {j} • {escape(title)}</title>')
    pdf.bookmarkPage('sheet'+str(j))
    pdf.addOutlineEntry(str(j)+'   '+title,'sheet'+str(j))
    pdf.setLineJoin(1)
    pdf.setLineCap(1)
    box(0,0,W,H,white)
    box(8,7.6,18.3,16,green,rad=1.25)
    middle(17.15,14.4,'1.07',4.25,True,white)
    middle(17.15,20,'TM-01',2.8,True,white)
    text(32,14.45,title,6.45,True,ink,limit=220)
    text(32,21.5,sub,3.15,False,muted,limit=227)
    end(380,13.65,'RODINNÝ DŮM   /   BŘEZÍ U MIKULOVA',3.1,True,green)
    end(380,20.5,'Technická místnost   •   Alternativa k hlavnímu půdorysu C/B/B',3.02,False,muted)
    line(386,8,386,23,rule)
    end(412,17.4,'0'+str(j),7.6,True)
    end(412,22.55,'Z  06',2.8,True,muted)
    line(8,27,412,27,ink,.5)
    line(8,274,412,274,ink,.47)
    text(8,281.6,'K POSOUZENÍ DODAVATELEM',3.4,True,red)
    text(8,288.4,'Není určeno k realizaci. Před montáží ověřit rozměry na stavbě.',3.1,False,muted)
    for x,label,body in [(130,'PODKLAD','Model domu a listy výrobců'),(197,'MĚŘÍTKO  /  mm',scale),
                         (259,'REVIZE  /  DATUM',d.revision+'  •  '+d.date)]:
        line(x-4,277.3,x-4,289.5,rule)
        text(x,281.2,label,2.63,True,muted)
        text(x,288.1,body,3.08,True,ink)
    text(319,281.2,'A3  •  TISK 100 %',2.65,True,muted)
    end(412,281.2,'KONTROLA  50 mm',2.65,True,muted)
    line(362,287,412,287,ink,.34)
    for m in range(6):
        x=362+10*m
        line(x,285.5,x,288.5,ink,.3)
        if m%2==0:
            box(x,286.1,10,1.8,ink)
    text(319,288.1,'Výšky od podlahy ±0',2.95,True)


def finish():
    svg.append('</svg>')
    (OUT / f'{NAME}-{page}.svg').write_text('\n'.join(svg)+'\n',encoding='utf-8')
    pdf.showPage()

def footprint(X,Y,sz):
    """Boiler and feed, viewed from above. Housing envelopes use the model."""
    def part(rect,fill=ice,border=ink,rad=0):
        box(X(rect.x0),Y(rect.y1),(rect.x1-rect.x0)/sz,(rect.y1-rect.y0)/sz,fill,border,.4,rad)
    def local(pt):
        return X(b.x0+pt.x),Y(b.y0+pt.y)
    line(*local(f.inlet),*local(f.outlet),grey,110/sz)
    line(*local(f.inlet),*local(f.outlet),white,.25,axis)
    part(b,sky)
    box(X(b.x0+21),Y(b.y1-29),(pc.A-42)/sz,(pc.I-50)/sz,white,grey,.22,.45)
    line(X(b.x0+12),Y(b.y1-13),X(b.x1-12),Y(b.y1-13),ink,31/sz)
    part(u,wall)
    box(X(u.x0-9),Y(b.y1-20),238/sz,114/sz,ink,muted,.22)
    part(h,ice)
    box(X(h.x0+18),Y(h.y1-18),(pc.B-36)/sz,(h.y1-h.y0-36)/sz,white,grey,.25,.6)
    hx=X((h.x0+h.x1)/2)
    line(hx-81/sz,Y(h.y1-70),hx+81/sz,Y(h.y1-70),ink,22/sz)
    line(*local(f.hoseStart),*local(f.hoseEnd),wood,71/sz)
    line(*local(f.hoseStart),*local(f.hoseEnd),sand,.24,dash)
    mx,my=local(f.outlet)
    z=f.motorSize/sz
    box(mx-z/2,my-z/2,z,z,wall,ink,.3,.28)
    circ(mx,my,z*.27,None,grey,.3)


def floor_plan():
    sheet(1,'Rozmístění zařízení a odstupy','Kotel čelem ke kuchyni, nádrž u sprchy a ohřívač vody na příčce u WC. Půdorys ukazuje navrženou polohu zařízení.','1 : 20')
    scale=20
    X=lambda x:44+(x-r.x0)/scale
    Y=lambda y:224-(y-r.y0)/scale
    xl,xr,yt,yb=X(r.x0),X(r.x1),Y(r.y1),Y(r.y0)
    L,R,U,B=X(i.x0),X(i.x1),Y(i.y1),Y(i.y0)
    e1,e2=Y(de.startYmm+de.widthMm),Y(de.startYmm)
    d1,d2=X(di.startMm),X(di.startMm+di.widthMm)
    west,north,east,south=xl-d.walls.west/scale,yt-d.walls.north/scale,X(s.facadeXmm),yb+d.walls.south/scale
    box(8,32,243,237,white,rule,.25,1)
    heading(14,40,'PŮDORYS  /  1 : 20')
    text(14,46,'Všechny kóty jsou v mm.',2.97,False,muted)
    text(14,51,'Směry X a Y jsou místní.',2.97,False,muted)
    arrow(230,61,243,61)
    arrow(230,61,230,48)
    middle(230,45,'+Y',2.93,True,green)
    end(245,67,'+X',2.93,True,green)
    text(177.5,40,'1.03   /   KUCHYŇ',3,True,muted)
    # Structural wall boundary and modelled finishes
    box(xl,yt,xr-xl,yb-yt,rule)
    box(L,U,R-L,B-U,white)
    for x0,y0,x1,y1 in [(west,north,d1,yt),(d2,north,east,yt),(west,yt,xl,south),
                        (xl,yb,east,south),(xr,yt,east,e1),(xr,e2,east,yb)]:
        box(x0,y0,x1-x0,y1-y0,wall)
    for y0,y1 in [(north,e1),(e2,south)]:
        box(east-10,y0,10,y1-y0,'#e1eaf0',ink,.16)
        for z in range(math.floor(y0)+1,math.floor(y1)+10,4):
            z1,z2=max(z-10,y0),min(z,y1)
            line(east-10+z1-z+10,z1,east+z2-z,z2,grey,.17)
    # D1 and D3 both open out of 1.07
    pivot=X(d.doorHinge.x)
    length=di.leafWidthMm/scale
    cy=Y(d.doorHinge.y)
    arc(pivot,cy,length,90,180,muted,.28,dash)
    box(pivot-1.6,cy-length,1.9,length,sky,ink,.42)
    line(d1+.6,cy,pivot,cy,grey,.23,axis)
    circ(pivot,cy,.82,ink)
    for x0 in [d1,d2-1.4]:
        box(x0,north,1.4,4,sky,ink)
    xf=east
    yf=Y(d.leaf.y1)
    span=(d.leaf.y1-d.leaf.y0)/scale
    arc(xf,yf,span,-90,0,muted,.3,dash)
    box(xf,yf-1,span,2.4,sky,ink,.4)
    line(xf,yf,xf,yf+span,grey,.28,axis)
    circ(xf,yf,.85,ink)
    for yy in (e1,e2-d.frame.frameMm/scale):
        box(X(d.leaf.x1)-1.5,yy,3.8,d.frame.frameMm/scale,sky,ink)
    arrow(xr-13,Y(d.frame.axisY),east+10,Y(d.frame.axisY),green,.35)
    middle(216,135.2,'DVŮR',3.08,True,muted)
    # Independent kitchen extraction above both openings.
    ex,ey=X(v.axisMm[3][0]),Y(v.axisMm[3][1])
    br=v.bendRadiusMm/scale
    row=[(ex,north-8)]+arcxy(ex+br,ey-br,br,180,270)+[(east,ey)]
    poly(row,wood,v.diameterMm/scale+.5)
    poly(row,sand,v.diameterMm/scale)
    poly(row,wood,.24,axis)
    box(east,ey-6,7,12,sand,wood,.42,.3)
    arrow(east+8,ey,east+14,ey,wood)
    middle(130,ey+1.05,'V1   •   digestoř  Ø150',3,True,wood,halo=sand)
    # Heating
    cx,cy=X(a.x),Y(a.y)
    for nozzle in a.ports:
        x0,y0=X(nozzle.base.x),Y(nozzle.base.y)
        x1,y1=X(nozzle.end.x),Y(nozzle.end.y)
        line(x0,y0,x1,y1,wood,2.35)
        circ(x1,y1,1.23,sand,wood)
    circ(cx,cy,a.radius/scale,mint,green,.48)
    circ(cx,cy,ac.K/2/scale,None,teal,.29,dash)
    line(cx,cy,*polar(cx,cy,28,a.nozzleDirection),green,.22,axis)
    target(cx,cy,2.25,green)
    badge(cx,cy-9,'A',green)
    middle(cx,cy+7,'Ø958',3.35,True,green)
    middle(cx,cy+11.5,'800 l',2.95,True,green)
    tx,ty=X(t.box.x0),Y(t.box.y1)
    box(tx,ty,t.depth/scale,t.width/scale,ice,muted,.37,4.7)
    for off in (-1,1):
        box(tx,Y(t.centerY+off*t.span/2)-1.2,3.7,2.4,grey,ink,.2)
    badge(tx+13.5,Y(t.centerY)-2,'T',muted)
    middle(tx+13.5,Y(t.centerY)+6.5,'115 l',3.04,True,muted)
    xk,yk=X(k.center.x),Y(k.center.y)
    pts=[(xk,Y(b.y0)),(xk,yk),(X(q.x),yk)]
    poly(pts,ink,k.diameter/scale+.65)
    poly(pts,grey,k.diameter/scale)
    circ(xk,yk,k.diameter/2/scale,wall,ink,.3)
    poly(pts,white,.24,axis)
    circ(X(q.x),yk,s.diameterMm/2/scale,ink,white,.3)
    middle(X(q.x),yk+1.1,'K2',3.05,True,white)
    footprint(X,Y,scale)
    badge(X((h.x0+h.x1)/2),Y((h.y0+h.y1)/2)+1,'P')
    badge(xk,Y((b.y0+b.y1)/2),'K')
    arrow(xk,Y(u.y1)-2,xk,Y(u.y1)-13)
    end(xk-3.5,Y(u.y1)-8.5,'čelo',2.85,True,green)
    middle(115,119,'1.07   /   7,10 m²',4.15,True)
    middle(115,125,'světlá výška 2 600',3.1,False,muted)
    middle(115,130,'po površích 2 599 × 2 691',3.08,False,muted)
    middle((d1+d2)/2,yt-4.1,'D   800 × 2 100',2.98,True,green)
    middle(xr+8,(e1+e2)/2,'D3   900 × 2 250',2.89,True,green,angle=-90,halo=white)
    # Dimension strings for all four façades and equipment envelopes
    def hxchain(points,y,z,tails=True,colors=()):
        for j,(aa,bb) in enumerate(zip(points,points[1:])):
            dh(X(aa),X(bb),y,str(bb-aa),(z,z) if tails else None,sz=2.93,color=red if j in colors else blue)
    def vychain(points,x,z):
        for aa,bb in zip(points,points[1:]):
            dv(Y(aa),Y(bb),x,str(bb-aa),(z,z),sz=2.92)
    hxchain([r.x0,di.startMm,di.startMm+di.widthMm,r.x1],64,north)
    vychain([r.y0,de.startYmm,de.startYmm+de.widthMm,r.y1],244,east)
    dv(yt,yb,15.6,'2 711',(west,west),sz=3.45)
    vychain([i.y0,a.y-a.radius,a.y+a.radius,t.box.y0,t.box.y1,i.y1],26.5,west)
    hxchain([i.x0,a.x-a.radius,a.x+a.radius,h.x0,h.x1,b.x0,b.x1,i.x1],242.3,south,colors=[6])
    dh(xl,xr,252.9,'2 619',(south,south),sz=3.45)
    dv(Y(b.y1),U,170,'1 706',(X(b.x1),None),color=red)
    dv(Y(b.y0),B,149,'329',color=red)
    dv(Y(a.y+a.radius),Y(t.box.y0),68,'461',(cx,tx+18))
    dh(X(a.x+a.radius),X(h.x0),cy+4,'271')
    dh(X(b.x1),R,183,'112',color=red,offset=1.5)
    dh(xk,X(q.x),211,'osy 1 171',color=ink)
    leader(X(a.ports[0].end.x),Y(a.ports[0].end.y),103,174,'cca 113',wood)
    leader(L,B,18,235,'0,0',green)
    text(14,263.3,'Počátek 0,0 na hotových lících u sprchy a WC. Vpravo je dvůr, nahoře kuchyň.',3.0,False,muted)
    end(245,263.3,'Modře kóty   /   červeně prověřit',2.95,True,red)
    # Schedule and local reference points
    panel(256,32,156,92,'Legenda zařízení a otvorů','LISTY 02–05')
    rows=[
        ('K',p.model,'Kód '+p.orderCode+'   •   těleso 488 × 656   •   hořák 429'),
        ('P','Zásobník pelet DEFRO a podavač','Přibližně 180 kg   •   modelovaný půdorys 614 × 614'),
        ('A',a.model,'Kód '+a.orderCode+'   •   Ø958 s izolací   •   výška 2 106'),
        ('T',t.model,'Kód '+t.code+'   •   115 l   •   520 × 540 × 1 050'),
        ('K2','Fasádní komín, typ k návrhu','Kouřovod Ø159   •   modelovaný vnější plášť Ø230'),
        ('D','Dveře D do kuchyně a D3 na dvůr','Obě křídla se otevírají z místnosti ven. D3 je otvor EAST-03.'),
        ('V1','Samostatný odtah '+v.model,'Trasa Ø150 pod stropem nad dveřmi, vyústění na fasádě.')]
    for j,(code,label,info) in enumerate(rows):
        yy=49.5+j*11.35
        badge(264.5,yy+1,code,{'A':green,'T':muted,'V1':wood}.get(code,ink))
        text(273,yy,label,3.27,True,ink,limit=134)
        text(273,yy+4.16,info,2.97,False,muted,limit=134)
    heading(256,132.2,'Vytyčení od hotového rohu 0,0')
    coords=[('Referenční bod','X','Y','Výška Z / poznámka'),
            ('A   osa nádrže',a.x-i.x0,a.y-i.y0,'0 až 2 106'),
            ('T   stěna, osa závěsu',0,t.centerY-i.y0,'+1 967'),
            ('K   levý dolní roh tělesa',b.x0-i.x0,b.y0-i.y0,'+50 na podstavci'),
            ('P   levý dolní roh',h.x0-i.x0,h.y0-i.y0,'zadní hrana o 70 níže v plánu'),
            ('K2   osa stoupačky',k.center.x-i.x0,k.center.y-i.y0,'od hrdla +1 014'),
            ('K2   osa venkovního pláště',q.x-i.x0,q.y-i.y0,'odbočka +1 870'),
            ('V1   osa na fasádě',s.facadeXmm-i.x0,v.axisMm[-1][1]-i.y0,'+2 377')]
    table(256,136,[58,17,17,64],coords,7.88,(1,2),3.01)
    para(256,206,155,'Stavební rozměr 2 619 × 2 711. Na každé stěně počítáme s 10 mm povrchu. Tloušťky stěn u WC 139, u sprchy 140, ke kuchyni 300 a k fasádě 530 mm.',3.06)
    notice(256,219,156,23.5,'Nedostatek prostoru pro kotel',
           'Od tělesa ke kuchyni zbývá 1 706 mm, k fasádě 112 a za kotlem 329. Návod uvádí 2 000 vpředu a 500 po stranách i vzadu. Podrobnosti na listu 03.')
    notice(256,246,156,23,'Před objednáním ověřit dopravu i napojení',
           'Nádrž bez izolace má Ø745, ale mezi rámy D3 vychází 744 mm. Dále je nutné přepracovat nebo doložit spalinovou cestu. Viz listy 04 a 05.',False)
    finish()

def tank_detail():
    sheet(2,'Akumulační nádrž DEFRO DBO-S 800 l',
          'A   /   '+a.orderCode+'   •   Stojatá nádrž. Písmena v pohledu odpovídají výkresu DEFRO CZ pro DBO S 800 l.','1 : 12,5')
    panel(8,32,182,237,'Čelní pohled na řady hrdel','DEFRO CZ  /  1 : 12,5')
    scale=12.5
    x,bottom=99,239.5
    Y=lambda z:bottom-z/scale
    top=Y(ac.E)
    ro,ri=ac.J/scale/2,ac.K/scale/2
    left,right=x-ro,x+ro
    outer=ri*math.sin(math.pi/4)
    # The envelope and port ordinates are dimensioned. Internal contours are symbolic.
    box(left,top,2*ro,ac.E/scale,mint,green,.48)
    box(x-ri,top+5.25,2*ri,bottom-top-8,white,teal,.29,5.25)
    box(x-2.6,top,5.2,6.6,ice,ink,.31)
    box(x-3.1,top-.12,6.2,.95,white,ink,.29)
    for dx in [-outer,0,outer]:
        line(x+dx,top+8,x+dx,bottom+.7,grey,.19,axis)
    for key in ['F','G','H','I']:
        y=Y(getattr(ac,key))
        line(x-outer-3.6,y,x+outer+3.6,y,rule,.18,dash)
        for dx in [-outer,outer]:
            circ(x+dx,y,2.52,ice,green,.33)
            circ(x+dx,y,1.53,white,green,.28)
            target(x+dx,y,1.23,green)
        middle(x-outer,y+6.6,'KP',2.92,True,green)
        middle(x+outer,y-4.1,'KP',2.92,True,green)
    for key in ['A','B','C','D']:
        y=Y(getattr(ac,key))
        circ(x,y,1.72,sand,wood,.33)
        target(x,y,1.25,wood)
        middle(x,y+5.4,'S' if key=='A' else 'CzT',2.93,True,wood,halo=white)
    line(left-7,bottom,right+8,bottom,ink,.48)
    middle(x,top+11.5,'KP',2.98,True,green,halo=white)
    dh(left,right,51.7,'ØJ   958',(top,top),sz=3.36)
    dh(x-ri,x+ri,60.9,'ØK   745',(top+6,top+6),sz=3.24)
    for idx,code in enumerate(['F','G','H','I']):
        measure=getattr(ac,code)
        dv(bottom,Y(measure),left-10.1-9.2*idx,code+'   '+str(measure),(left-7,x-outer-2.5),sz=3.22)
    for idx,code in enumerate(['A','B','C','D','E']):
        measure=getattr(ac,code)
        dv(bottom,Y(measure),right+9.1+9.18*idx,code+'   '+str(measure),(right+7,x+2 if idx<4 else right),
           sz=3.09,shift=-1.05 if idx==0 else 0)
    middle(x,246.5,'±0   /   spodní rovina nádrže',3.13,True)
    para(14,255,174,'Výšky os hrdel od spodní roviny. Izolace je vyznačena zeleně. Vnitřní obrys nádoby, tloušťky stěn a symboly hrdel jsou schematické. Nad nádrží zbývá 494 mm do stropu.',3.1)
    panel(194,32,118,145,'Natočení v místnosti','1 : 12,5')
    xx,yy=243,110
    edge=xx+(h.x0-a.x)/scale
    y0=yy+(a.y-i.y0)/scale
    x0=xx-(a.x-i.x0)/scale
    box(x0-2,yy-44,2,y0-yy+46,wall)
    box(x0,y0,edge-x0+7,2,wall)
    box(edge,yy-(h.y1-a.y)/scale,6.5,(h.y1-h.y0)/scale,ice,ink,.26)
    middle(edge+3.4,yy+1,'P',3.0,True)
    circ(xx,yy,ro,mint,green,.45)
    circ(xx,yy,ri,white,teal,.31,dash)
    for nozzle in a.ports:
        ang=nozzle.angle
        p1=polar(xx,yy,ro,ang)
        p2=polar(xx,yy,ro+a.projection/scale,ang)
        line(*p1,*p2,wood,3.55)
        circ(*p2,1.68,sand,wood,.25)
        line(xx,yy,*p2,wood,.22,axis)
    end(224,56.5,'105°',3.05,True,wood)
    text(287.5,91.3,'15°',3.05,True,wood)
    arrow(xx,yy,*polar(xx,yy,ro+10,a.nozzleDirection),green)
    arc(xx,yy,21,15,105,green,.24)
    for angle in [37.5,82.5]:
        middle(*polar(xx,yy,24.5,angle),'45°',2.96,True,green,halo=white)
    line(xx-7,yy,xx+ro+5,yy,muted,.22,dash)
    middle(xx+ro-5,yy+4,'+X',2.77,True,muted)
    target(xx,yy,2.95,green)
    middle(xx,yy+8,'DBO-S',3.5,True)
    middle(xx,yy+13.5,'800 l',3.31,True)
    text(270,65.5,'osa 60°',3.11,True,green)
    dh(xx+ro,edge,yy+13.5,'271',sz=2.96)
    dh(x0,xx-ro,yy+2,'70',sz=2.88)
    dv(yy+ro,y0,xx,'100',sz=2.91)
    last=para(198,165.4,109,'Úhly od směru na dvůr proti směru hodinových ručiček. Dva boční sloupce KP jsou od sebe o 90°.',2.94)
    if last>175.7:
        errors.append((page,'tank angle note',last))
    heading(314,37.85,'Rozměry podle DEFRO CZ')
    czText=['Vypouštění S','Čidlo CzT','Čidlo CzT','Čidlo CzT','Celková výška',
            'Řada KP 1','Řada KP 2','Řada KP 3','Řada KP 4','Ø s izolací','Ø bez izolace']
    vals=[('CZ','Popis','mm','PL*')]
    for letter,desc,other in zip('ABCDEFGHIJK',czText,['A*','C','D','E','J','F','G','H','I','L','K']):
        vals.append((letter,desc,str(getattr(ac,letter)),other))
    table(314,42,[14,48,20,16],vals,8.35,(2,3),3.12)
    text(314,149,'* PL = návod DBO, vydání 6, obr. 6.',3,True,muted)
    para(314,155,97,'Polský návod používá pro Ø s izolací písmeno L a pro výšku J. Uvádí navíc B ve výšce 372 mm. Do českého výkresu toto hrdlo nepřidáváme.',3.02)
    panel(199,182,213,43,'Význam symbolů v návodu DEFRO','OBR. 3  /  STR. 5')
    for j,(key1,desc) in enumerate([
        ('KP','Připojení vody, standardně 1½″. U nádrže 800 l ověřit, zda bude dodána varianta se závity 2″.'),
        ('CzT / S','Jímka nebo přípojka čidla ½″ a vypouštění S. Skutečné provedení doloží výrobce.'),
        ('G','Místo pro elektrickou sadu 1½″ podle provedení. Neplést s rozměrovou kótou G = 798 mm.'),
        ('KP nahoře','Horní připojení a využití jednotlivých řad přiřadí projektant ve schématu zapojení.')]):
        y=199.8+6.63*j
        text(203.5,y,key1,3.0,True,green)
        text(227,y,desc,3.03,False,ink,limit=180.7)
    notice(199,229,105,39.9,'Výšky potvrdit před výrobou potrubí',
           'Český výkres uvádí A = 149 mm, polský návod A = 137 mm. Rozdíl 12 mm i další polohu B musí potvrdit dodavatel podle aktuálního výkresu dodané nádrže.',True,2.98)
    notice(308,229,104,39.9,'Armatury a prostor pro montáž',
           'Při uvažovaném přesahu 180 mm zůstává k zásobníku asi 113 mm ve směru X. Ověřit ventil, koleno a izolaci i možnost jejich výměny. Přesah je návrhový odhad.',False,2.98)
    link(203.5,264.5,'DEFRO CZ  /  nádrž a rozměry',ref.tank)
    link(312.5,264.5,'DEFRO PL  /  návod, str. 5 a 7',ref.tankManual+'#page=7')
    finish()

def boiler_detail():
    sheet(3,p.model,
          'K + P   /   '+p.orderCode+'   •   Polohu zásobníku čtěte při pohledu od kuchyně. Míry A až P jsou včetně označení C1 z listu DEFRO CZ.','1 : 12,5  a  1 : 15')
    panel(8,32,176,168,'Půdorys navržené sestavy','1 : 12,5')
    scale=12.5
    X=lambda x:40+(x-h.x0)/scale
    Y=lambda y:172-(y-p.assembly.y0)/scale
    xw=X(i.x1)
    ywall=Y(i.y0)
    xleft,xright=X(h.x0),X(b.x1)
    xopen=xleft+pc.C1/scale
    box(xw,62,4,ywall-62,wall)
    box(34,ywall,xw-30,4,wall)
    box(xright,75,xopen-xright,Y(b.y1)-75,peach,red,.28,pat=dash)
    box(xw,75,4,Y(b.y1)-75,'#efa68c',red,.21)
    line(xw,75,xw,Y(b.y1),red,.52)
    middle((xopen+xw)/2,83,'C1 ?',3.3,True,red)
    middle((xopen+xw)/2,88.6,'zásah',2.93,True,red)
    dh(xw,xopen,96,'266',(None,None),color=red)
    middle(160,139,'FASÁDA',2.76,True,muted,angle=-90)
    line(X(k.center.x)-pc.H/2/scale,Y(b.y0)-1,X(k.center.x)-pc.H/2/scale,Y(p.assembly.y0),wall,.38)
    box(X(k.center.x)-pc.H/2/scale,Y(b.y0),pc.H/scale,k.projection/scale,grey,wall,.4)
    line(X(k.center.x),Y(b.y0),X(k.center.x),Y(p.assembly.y0)+2,ink,.18,axis)
    footprint(X,Y,scale)
    arrow(59,90,59,68,green,.55,3.55)
    middle(59,97,'KE KUCHYNI',2.96,True,green)
    badge(X((h.x0+h.x1)/2),Y((h.y0+h.y1)/2),'P')
    badge(X(k.center.x),Y((b.y0+b.y1)/2),'K')
    dh(xleft,xright,51.5,'C   1 188',(Y(h.y1),Y(b.y1)),sz=3.25)
    for x1,x2,lab in [(h.x0,h.x1,'B   614'),(h.x1,b.x0,'86'),(b.x0,b.x1,'A   488')]:
        dh(X(x1),X(x2),60.7,lab,sz=3)
    dv(Y(p.assembly.y1),Y(p.assembly.y0),16.7,'L   1 296',(X(b.x0+32),X(k.center.x)),sz=3.24)
    dv(Y(u.y1),Y(p.assembly.y0),25.5,'K   1 224',(X(u.x0),xleft),sz=3.17)
    dv(Y(u.y1),Y(b.y1),34,'J   429',(xleft,xleft),sz=2.95)
    dv(Y(b.y1),Y(b.y0),34,'I   656',(xleft,xleft),sz=2.95)
    dv(Y(b.y0),Y(p.assembly.y0),34,'139',sz=2.95)
    dv(ywall,Y(b.y0),151,'329',(xw,xright),color=red)
    dv(ywall,Y(p.assembly.y0),106,'190',color=red)
    dh(xright,xw,128,'112',color=red)
    dv(Y(h.y0),Y(b.y0),93,'70',(X(h.x1),X(b.x0)),sz=2.83)
    dv(ywall,Y(h.y0),52,'259',sz=3.1)
    text(42,196.6,'Zadní stěna u sprchy   /   přípojka komína viz list 04',2.92,False,muted)
    panel(189,32,126,168,'Pohled od kuchyně','1 : 15')
    sc=15
    bx=221
    by=148
    bx1=bx+pc.A/sc
    hx=bx+pc.C/sc
    hx0=hx-pc.B/sc
    Y1=lambda n:by-n/sc
    hy,ky=Y1(pc.F),Y1(pc.D)
    line(195,by+50/sc,310,by+50/sc,ink,.44)
    box(bx,by,bx1-bx,50/sc,grey,ink,.28)
    box(hx0,by,hx-hx0,50/sc,grey,ink,.28)
    box(bx,ky,pc.A/sc,pc.D/sc,sky,ink,.44,1)
    for y0,y1 in [(ky+1.6,ky+25),(ky+27,ky+46),(ky+48,by-4)]:
        box(bx+1.7,y0,pc.A/sc-3.4,y1-y0,white,muted,.25,.7)
        line(bx+3.4,y0+3,bx+10,y0+3,ink,.65)
    box(bx+6.6,Y1(pc.E),16,ky-Y1(pc.E),ice,ink,.32,.6)
    box(bx+9,Y1(pc.E)+2,11,4,wall,ink,.22,.35)
    target(bx+pc.A/(2*sc),Y1(pc.G),2.88,blue)
    circ(bx+pc.A/(2*sc),Y1(pc.G),pc.H/(2*sc),None,blue,.25,dash)
    middle(bx+12,Y1(pc.G)+9,'H   Ø159',2.82,True,blue,halo=white)
    box(bx+9,by-26,15,16,wall,ink,.3,1)
    circ(bx+16.5,by-18,3.45,ink,muted)
    for leg in (hx0+.5,hx-1.6):
        box(leg,hy+2,1.1,by-hy-2,grey,ink,.28)
    box(hx0,hy,pc.B/sc,46.8,ice,ink,.37,.45)
    poly([(hx0+1,hy+46.8),(hx-1,hy+46.8),(hx-14,by-15),(hx0+14,by-15)],ink,.34,fill=ice)
    box(hx0+14,by-15,pc.B/sc-28,13,grey,ink,.33)
    line(hx0+20,by-9,bx1-2,hy+9,grey,4.4)
    line(bx1-2,hy+9,bx+16.5,by-26,wood,3.7)
    line(bx1-2,hy+9,bx+16.5,by-26,sand,.25,dash)
    circ(bx1-2,hy+9,3.95,wall,ink,.3)
    badge(hx-14,hy+20,'P')
    middle(hx-14,hy+29,'180 kg',3,True)
    badge(bx+10,ky+37,'K')
    dv(by,Y1(pc.G),214,'G   964',(bx,bx+pc.A/(2*sc)),sz=3.1)
    dv(by,ky,205.6,'D   1 213',(bx,bx),sz=3.07)
    dv(by,Y1(pc.E),197.2,'E   1 389',(bx,bx+7),sz=3.07)
    dv(by,hy,308.7,'F   1 391',(hx,hx),sz=3.07)
    dh(hx-pc.C1/sc,hx,158.7,'C1   1 566   /   otevřená dvířka',(by+3,by+3),sz=3.09,color=red)
    line(hx-pc.C1/sc,by+2,bx,by+2,red,.4,dash)
    para(194,168.3,116,'Výšky D až G začínají na podstavci. Jeho horní plocha je +50 mm. Výška zásobníku nad podlahou je 1 441 mm. Modrý kruh značí zadní hrdlo v zákrytu.',3.02)
    para(194,185.5,116,'Vpravo od kotle má být zásobník P. Tento pohled obrací sestavu oproti čelní kresbě v katalogu. Dodavatel musí potvrdit pravé provedení, podavač a závěsy dveří.',3.02,ink)
    heading(321,38.5,'Rozměry DEFRO CZ   /   15 kW')
    schedule=[('Kóta','Význam podle nákresu','mm')]
    meanings=['Šířka tělesa','Šířka zásobníku','Šířka sestavy','S otevřenými dvířky','Výška tělesa',
              'Výška s regulací','Výška zásobníku','Osa kouřovodu','Průměr hrdla','Hloubka tělesa',
              'Přesah hořáku','Hrdlo až hořák','Hloubka s podavačem','Zadní přípojka','Zadní výpust',
              'Horní přípojka, příčně','Horní přípojka, podélně']
    for code,desc in zip(vars(pc),meanings):
        schedule.append((code,desc,getattr(pc,code)))
    table(321,43,[15.5,55.5,20],schedule,7.36,(2,),3.04)
    para(321,182.5,90,'M až P jsou kóty přípojek v orientaci výrobce. Neobracet je automaticky se zásobníkem. Objednací výkres musí určit skutečné osy.',3.05)
    link(321,199.1,'Originální nákres DEFRO CZ',ref.boilerDrawing,3)
    heading(8,208.3,'Servisní odstupy podle návodu, § 9.2, obr. 7')
    table(8,212.4,[75,28,26,32],
          [('Od tělesa k pevné stěně','Návrh','Návod','Chybí'),
           ('Čelo ke kuchyni',g.bodyToNorth,p.frontRequired,p.frontRequired-g.bodyToNorth),
           ('Bok k fasádě',g.east,p.sideRequired,p.sideRequired-g.east),
           ('Záda ke sprše',g.rear,p.sideRequired,p.sideRequired-g.rear)],8.05,(1,2,3),3.12,(3,))
    para(8,251.2,160,'Od čela hořáku zbývá k protější stěně 1 277 mm, od podavače 1 205. K boční stěně u WC je od zásobníku 1 299 mm, ale nádrž omezuje přístup na 271 mm ještě před doplněním armatur.',3.13)
    notice(175,206,113,63,'Prověřit možné omezení dvířek',
           'C1 je proti zavřené sestavě větší o 378 mm. Pokud se celá tato šířka přidá na straně fasády, chybí při odstupu 112 mm dalších 266 mm. Červeně je vyznačen tento krajní případ. Skutečnou dráhu dvířek a přístup k čištění ověřit na výrobním výkresu. Povolení odlišných odstupů nelze předpokládat.',True,3.07)
    link(180,263.3,'Návod DEFRO PL  /  str. 16',ref.boilerManual+'#page=16')
    notice(293,206,119,63,'Potvrdit provedení podavače a příslušenství',
           'Půdorys zachovává plnou katalogovou délku 1 296 mm. Zásobník má v modelu hloubku 614 mm. Polohu noh, motoru a pružné hadice musí dodavatel ověřit. Zohlednit sklon hadice nejméně 45° podle návodu, prostor pro plnění pelet a případný odtahový ventilátor. Armatury nejsou v obálce zahrnuty.',False,3.07)
    link(298,263.3,'Technické údaje a provedení 15 kW',ref.boiler)
    finish()

def tube(path,diameter,c=ink):
    pdf.setLineCap(0)
    svg.append('<g stroke-linecap="butt">')
    poly(path,c,diameter+.56)
    poly(path,'#e1e9ee',diameter)
    poly(path,c,.24,axis)
    svg.append('</g>')
    pdf.setLineCap(1)


def chimney():
    sheet(4,'Kouřovod, venkovní komín a odtah kuchyně',
        'K2   /   Modelová trasa k přepracování kominíkem. V1 je samostatný vývod digestoře. Poloměry a výšky K2 jsou předběžné.','1 : 10,  1 : 15,  1 : 30')
    panel(8,32,193,101,'K2   /   Detail v půdorysu u sprchy','1 : 10')
    sc=10
    X=lambda x:52+(x-k.center.x)/sc
    Y=lambda y:102-(y-k.center.y)/sc
    x1,x2=X(k.center.x),X(q.x)
    y1=Y(k.center.y)
    wallX,fac=X(i.x1),X(s.facadeXmm)
    wallY=Y(i.y0)
    box(wallX,52,fac-wallX,wallY-52,ice,grey,.3)
    box(fac-20,52,20,wallY-52,'#d7e3eb',grey,.25)
    for y in range(52,111,4):
        ln=min(20,wallY-y)
        line(fac-20,y,fac-20+ln,y+ln,grey,.18)
    line(wallX,52,wallX,wallY,wall,.6)
    box(16,wallY,fac-16,3.8,wall)
    box(X(b.x0),55,pc.A/sc,Y(b.y0)-55,sky,ink,.5)
    line(X(b.x0),56,X(b.x1),56,white,1.58)
    middle(x1,65,'K   /   zadní část',3.31,True)
    tube([(x1,Y(b.y0)),(x1,y1),(x2,y1)],k.diameter/sc)
    line(x1-k.diameter/(2*sc),Y(p.assembly.y0),x1+k.diameter/(2*sc),Y(p.assembly.y0),ink,.51)
    line(x1-k.diameter/(2*sc),Y(b.y0),x1+k.diameter/(2*sc),Y(b.y0),ink,.57)
    circ(x1,y1,k.diameter/(2*sc),ice,ink,.4)
    target(x1,y1,5,ink)
    circ(x2,y1,s.diameterMm/(2*sc),ice,ink,.54)
    target(x2,y1,5,ink)
    middle(x2,y1-5.8,'K2',3.32,True)
    middle((wallX+fac)/2,80,'fasáda',2.92,True,muted,halo=ice)
    dv(Y(b.y0),Y(p.assembly.y0),35,'139',(x1-8,x1-8))
    dv(Y(p.assembly.y0),y1,35,'100',sz=2.75)
    dv(y1,wallY,35,'90',color=red,sz=2.74)
    dv(Y(b.y0),wallY,20,'329',(X(b.x0),None))
    dh(wallX,fac,60,'540*')
    dh(fac,x2,60,'275',(None,y1-11.5))
    dh(fac,x2-s.diameterMm/(2*sc),80,'160',(None,y1))
    dh(x1,x2,122,'osy 1 171',(wallY,wallY),color=red,sz=3.23)
    end(195,128.8,'* 530 mm stěna + 10 mm povrch uvnitř',2.91,False,muted)
    text(14,128.8,'K ose od fasády 275, k plášti 160 mm.',2.93,False,muted)
    leader(73,y1+k.diameter/(2*sc),82,90,'mezera jen 10,5',red)
    leader(x2+8,y1-7,186,87,'Ø230',ink)
    leader(68,y1-7.95,75,84,'Ø159')
    panel(8,138,193,131,'K2   /   Rozvinutý řez po ose kouřovodu','1 : 15')
    sc=15
    # Lower bend turns up from the spigot in Y. Upper bend turns along X.
    lo,hi=k.elbowRadius,s.upperElbowRadiusMm
    low,high=lo/sc,hi/sc
    z0=238.5
    rx=55
    sx=rx+k.axes/sc
    Z=lambda n:z0-(n-k.outlet)/sc
    z1=Z(s.branchElevationMm)
    lx=rx-low-k.projection/sc
    fx=rx+(s.facadeXmm-k.center.x)/sc
    ix=rx+(i.x1-k.center.x)/sc
    box(15,z0-16,lx-15,28,sky,ink,.43)
    middle((15+lx)/2,z0-5.6,'K',3.75)
    box(ix,159,fx-ix,42,ice,muted,.36)
    line(fx,159,fx,201,wall,.49)
    middle((fx+ix)/2,196.7,'prostup',3,True,muted)
    trace=[(lx,z0)]+arcxy(rx-low,z0-low,low,270,360)+arcxy(rx+high,z1+high,high,180,90)+[(sx,z1)]
    tube(trace,k.diameter/sc)
    line(rx-low,z0-5.3,rx-low,z0+5.3,ink,.34)
    line(lx,z0-5.3,lx,z0+5.3,ink,.42)
    box(sx-s.diameterMm/(2*sc),156,s.diameterMm/sc,83,ice,wall,.48)
    line(sx,153,sx,243,green,.24,axis)
    line(sx-8,z1,sx+8,z1,ink,.24,axis)
    text(sx+13,162,'vnější plášť',3.07,True,ink)
    text(sx+13,166.4,'Ø230',3.06,True,ink)
    line(sx+8,161,sx+11.5,161,grey,.22)
    leader(rx+2.3,z1+2.25,43,173,'R120',blue,-1)
    leader(rx-2,z0-1.6,69,246,'R100',blue)
    dv(z0,z1,23,'856',(lx,rx+high),color=blue,sz=3.34)
    dv(z0-low,z1+high,43,'636',(rx-6,rx-6),sz=2.96)
    dh(rx+high,sx,155.3,'1 051',(z1-5,z1-5),sz=3.01)
    text(64,211,'Ø159   /   osa stoupání',3.05,True,ink)
    line(rx+5.3,210,62,210,muted,.27)
    text(65,223,'Hrdlo +1 014 = 964 + podstavec 50',3.08,True)
    text(65,228.5,'Osa v prostupu +1 870',3.08,True)
    dz=s.branchElevationMm-k.outlet
    developed=dz-lo-hi+(lo+hi)*math.pi/2+k.axes-hi
    text(14,257.3,'Spodní koleno stoupá od sprchy, horní se stáčí k fasádě. Rovina řezu se u stoupačky otáčí o 90°.',2.98,False,muted)
    text(14,263.3,f'Od konce hrdla po osu K2 vychází geometricky asi {round(developed):,} mm po ose. Není to délka pro objednání.'.replace(',',' '),2.98,True,red)
    panel(206,32,78,237,'Komín K2','1 : 30')
    Z=lambda z:257-z/30
    sx=243
    fx=sx-275/30
    w=s.diameterMm/30
    box(fx-2,Z(d.height),2,d.height/30,wall)
    line(213,257,277,257,wall,.5)
    box(sx-w/2,Z(s.topElevationMm),w,(s.topElevationMm-s.baseElevationMm)/30,ice,ink,.51)
    line(sx,Z(s.topElevationMm)-2,sx,Z(s.baseElevationMm)+3,muted,.21,axis)
    box(sx-w/2-1.5,Z(s.topElevationMm)-.8,w+3,1.4,ink)
    for z in [s.baseElevationMm,1350,s.branchElevationMm,2740,3740,4740,5740]:
        line(sx-w/2,Z(z),sx+w/2,Z(z),muted,.23)
    box(fx,Z(s.baseElevationMm),w/2+sx-fx+1,1,ink)
    poly([(fx,Z(s.baseElevationMm)+1),(sx,Z(s.baseElevationMm)+1),(fx,Z(s.baseElevationMm)+9)],ink,fill=wall)
    box(sx-3,Z(1080),6,10,white,ink,.25,.5)
    tube([(fx-8,Z(s.branchElevationMm)),(sx,Z(s.branchElevationMm))],k.diameter/30)
    for z,label in [(6160,'+6 160'),(2600,'+2 600'),(1870,'+1 870'),(440,'+440'),(0,'±0')]:
        line(sx+4.4,Z(z),278,Z(z),grey,.21)
        end(277,Z(z)-1.4,label,3.2,True,blue)
    middle(222.8,117,'Výška nad střechou k ověření',3.03,False,muted,angle=-90)
    dv(Z(s.topElevationMm),Z(s.baseElevationMm),213,'5 720',(sx-w/2,sx-w/2),sz=3.17)
    leader(sx+3,Z(920),254,224,'čištění',ink)
    end(277,178,'strop 1.07',2.89,False,muted)
    end(277,202,'odbočka',2.89,False,muted)
    middle(245,264,'Poloha konzol a dvířek je schematická.',2.78,False,muted)
    notice(289,32,123,52,'K2   /   Délka přípojky neodpovídá návodu',
           'DEFRO v § 9.5 uvádí pro připojení nejvýše 400 až 500 mm a spád ke kotli. Pouhá vodorovná vzdálenost os činí 1 171 mm. Značená trasa nemá doložený spád ani souhlas výrobce. Před prostupem je nutný nový návrh spalinové cesty.',True,3.13)
    link(294,79,'DEFRO PL  /  § 9.5, str. 21',ref.boilerManual+'#page=21')
    heading(289,93,'Vytyčení na fasádě od hotové stěny sprchy')
    table(289,97,[50,23,25,25],
          [('Prvek','Osa Y','Spodek Z','Vrchní Z'),
           ('K2   přípojka Ø159',90,'1 790,5','1 949,5'),
           ('K2   plášť Ø230',90,440,6160),
           ('D3   otvor na dvůr',1939,0,2250),
           ('V1   výdech 240 × 240',2535,2257,2497)],8.3,(1,2,3),3.02)
    para(289,145.5,122,'Od osy K2 k bližší hraně otvoru D3 je 1 399 mm, od pláště 1 284 mm. Osa K2 se oproti hlavnímu návrhu přesouvá o 370 mm ke sprše.',3.1)
    notice(289,162,123,39.8,'Okraj prostupu zasahuje téměř do rohu',
           'Osa je jen 90 mm od hotové stěny. Po odečtení poloviny Ø159 zbývá 10,5 mm bez izolace a průchodky. Prověřit kolena, konstrukční detail, požární odstupy, kondenzát, kotvení a přístup k čištění.',True,3.04)
    heading(289,210.3,'V1   /   Miele DA 2698, potrubí Ø150')
    para(289,217,122,'Nad dveřmi vede samostatný odtah s kolenem R135. Osa klesá od +2 404 na +2 377. Výdech přesahuje 140 mm z fasády. Od ostění D3 zbývá v půdorysu jen 26 mm. Ověřit překlad a umístění venkovní jednotky klimatizace.',3.07)
    para(289,244,122,'Kominík prověří tah pro oba druhy paliva, průřez komína a bezpečný souběh digestoře, kotle a kamen. Projektant musí doložit přívod vzduchu a větrání kotelny.',3.07,ink)
    link(289,266.4,'Podklad k odsavači Miele',v.source)
    finish()

def doors():
    sheet(5,'Dveře, doprava nádrže a závěsný ohřívač',
          'D + D3 + T   /   Šířka otvoru ve zdivu se liší od skutečného průchodu. Nádrž se porovnává ve svislé poloze bez obalu.','1 : 15')
    panel(8,32,118,237,'D3   /   Pohled z místnosti do dvora','1 : 15')
    sc=15
    cy=211.7
    cx=66
    left=cx-de.widthMm/(2*sc)
    right=cx+de.widthMm/(2*sc)
    top=cy-de.heightMm/sc
    fr=d.frame.frameMm/sc
    leaf=(g.frameWithoutLeaf-d.frame.clearWidthMm)/sc
    # Outlines at actual scale. The clear height of a fitted door is unknown.
    box(left-8,top-5,2*8+de.widthMm/sc,5,wall)
    box(left-8,top,8,cy-top,wall)
    box(right,top,8,cy-top,wall)
    box(left,top,fr,cy-top,grey)
    box(right-fr,top,fr,cy-top,grey)
    box(left+fr,top,leaf,cy-top,peach,red,.25)
    line(22,cy,112,cy,ink,.42)
    box(cx-ac.J/(2*sc),cy-ac.E/sc,ac.J/sc,ac.E/sc,None,red,.41,2.1,dash)
    box(cx-ac.K/(2*sc),cy-ac.E/sc,ac.K/sc,ac.E/sc,None,teal,.48,1.3)
    line(cx,cy-ac.E/sc-3,cx,cy,grey,.18,axis)
    yk=cy-ac.E/sc
    dh(left,right,51.25,'stavební otvor 900',(top-4,top-4),sz=3.16)
    dv(top,cy,16.3,'2 250   /   otvor',(left-8,left-8),sz=3.28)
    dv(yk,cy,115,'2 106   /   nádrž',(right,right),sz=3.24)
    dv(top,yk,109,'144',color=blue,sz=2.85)
    dh(left+fr+leaf,right-fr,84,'648 s křídlem',color=red,sz=3.1)
    dh(left+fr,right-fr,97.5,'744 v rámu',color=red,sz=3.1)
    middle(cx,121,'DBO-S   /   800 l',3.65,True,green,halo=white)
    dh(cx-ac.K/(2*sc),cx+ac.K/(2*sc),139,'Ø745   bez izolace',color=green,sz=3.04)
    dh(cx-ac.J/(2*sc),cx+ac.J/(2*sc),151,'Ø958   s izolací',color=red,sz=3.04)
    middle(cx,181,'Porovnání šířek',3,True,muted,halo=white)
    middle(cx,186,'ve stejné ose',3,True,muted,halo=white)
    dh(left,left+fr,219,'78',(cy,cy),sz=2.8)
    dh(left+fr,left+fr+leaf,219,'96',(cy,cy),color=red,sz=2.8)
    dh(right-fr,right,219,'78',(cy,cy),sz=2.8)
    para(13.5,229,107,'Model odečítá dva boky rámu po 78 mm a rezervu 96 mm na otevřené křídlo. Před objednáním dveří vyžádat skutečnou průchozí šířku, výšku a detail prahu.',3.1)
    line(13.5,248,120,248,rule,.24)
    para(13.5,254,107,'Čárkovaně je zobrazen plášť s izolací. Vyznačeny jsou boční překážky. Horní rám a práh nemají doložené rozměry.',3.03)
    heading(132,38.75,'Kterou cestou lze nádrž dopravit?')
    table(132,43,[71,21,24,24],
          [('Kontrola šířky','Volno','Ø745','Ø958'),
           ('D3   bez zárubně','900','+155','−58'),
           ('D3   rám, křídlo sejmuto','744','−1','−214'),
           ('D3   rám s otevřeným křídlem','648','−97','−310'),
           ('D     otvor z kuchyně bez rámu','800','+55','−158')],8.74,(1,2,3),3.11)
    para(132,93,139,'Rozdíl je celková rezerva v mm. Záporné číslo znamená kolizi. V rozměru Ø745 nemusí být zahrnuty výstupky hrdel, obal ani manipulační vůle.',3.02)
    notice(132,108,140,38,'Průchod po dokončení není doložen',
           'Dveře z kuchyně mají stavební výšku 2 100 mm. Nádrž je o 6 mm vyšší i bez rámu. Přes D3 počítat s dodáním před zárubní jen po potvrzení přepravního rozměru a možnosti sejmout izolaci. Vyžádat řešení pro pozdější výměnu.',True,3.04)
    panel(132,151,140,70,'Dveře ve stavebním modelu','OTVOR  /  KŘÍDLO')
    heading(136.5,169.5,'D   /   z kuchyně 1.03 do 1.07')
    para(136.5,175.3,131,'Otvor 800 × 2 100, křídlo 700. Pant na straně fasády. Otevírá se do kuchyně. Ostění od stěny WC je 1 190 mm, na straně fasády 629 mm.',3.06)
    heading(136.5,193.5,'D3   /   EAST-03 do dvora')
    para(136.5,199.3,130,'Otvor 900 × 2 250, křídlo ven k obývacímu pokoji. Od stěny sprchy je 1 499 mm zdiva, ke kuchyni 312 mm. Hrana podavače končí v plánu 3 mm před úrovní ostění. Jde o shodu souřadnic Y, nikoli mezeru mezi díly.',3.06)
    notice(132,226,140,43,'Pořadí montáže a výměna',
           'U volné podlahy vychází geometrická úhlopříčka válce Ø958 × 2 106 asi 2 314 mm, pod stropem 2 600 mm. Otáčení mohou omezit potrubí, vývody a další vybavení. Doložit dopravu nádrže i kotle, prostor pro techniku a přístup pro budoucí servis.',False,3.06)
    panel(278,32,134,237,'T   /   '+t.model,'1 : 15')
    z0=182.4
    z=lambda n:z0-(n-600)/sc
    tx=304
    ox=tx+t.width/(2*sc)
    wx=358.2
    th=t.height/sc
    dhwTop=z(t.top)
    dhwBottom=z(t.bottom)
    bracket=z(t.top-t.bracket)
    # Front elevation and side view. +600 is the lower edge of the service envelope.
    middle(ox,55.4,'Pohled do stěny',2.92,True,muted)
    middle(wx+17,55.4,'Boční pohled',2.92,True,muted)
    line(tx-16,z(d.height),405,z(d.height),wall,.5)
    box(wx-d.walls.west/sc,z(d.height),d.walls.west/sc,z0-z(d.height),wall)
    box(tx,dhwTop,t.width/sc,th,ice,muted,.49,3.8)
    box(wx+t.wallGap/sc,dhwTop,(t.depth-t.wallGap)/sc,th,ice,muted,.49,3.8)
    for off in [-t.span/2,t.span/2]:
        circ(ox+off/sc,bracket,1.03,white,green,.31)
    line(ox-t.span/(2*sc),bracket,ox+t.span/(2*sc),bracket,green,.25,axis)
    box(ox-4.1,bracket-1.6,8.2,3.2,wall,ink,.23,.49)
    line(wx-2,bracket,wx+3,bracket,green,1)
    for pos in t.portOffsets:
        box(ox+pos/sc-.62,dhwBottom-.26,1.24,2.4,grey,ink,.22)
    box(wx+t.offset/sc-.58,dhwBottom-.13,1.16,2.4,grey,ink,.23)
    dv(dhwTop,dhwBottom,286,'A   1 050',(tx,tx),sz=3.07)
    dv(dhwTop,bracket,295,'H   283',(tx,tx),sz=2.89)
    dh(tx,tx+t.width/sc,65,'D   520',(dhwTop,dhwTop),sz=3.05)
    dh(ox-t.span/(2*sc),ox+t.span/(2*sc),bracket+8,'R   450',(bracket,bracket))
    dh(wx,wx+t.depth/sc,65,'B   540',(dhwTop,dhwTop))
    dv(z(d.height),dhwTop,402,'350',(None,wx+36))
    middle(ox,bracket+19,'115 l',3.55,True)
    middle(ox,bracket+26,'+1 967*',3.21,True,green)
    middle(wx+18,bracket+12,'závěs',3.02,True,muted)
    middle(wx+18,dhwTop+5.9,'+2 250',3.07,True)
    middle(wx+18,dhwBottom-4.2,'+1 200',3.07,True)
    for lx,ww in [(tx,t.width/sc),(wx,t.depth/sc)]:
        box(lx,dhwBottom+2.4,ww,t.service/sc-2.4,mint,teal,.27,pat=dash)
        middle(lx+ww*.5,z0-10,'SERVIS',2.88,True,green)
        middle(lx+ww*.5,z0-4.8,'do +600',2.94,True,green)
    dv(dhwBottom,z0,294,'min. 600',(tx,tx),sz=3.03)
    dh(ox-137.25/sc,ox+137.25/sc,z0-21,'274,5',(dhwBottom+2.4,dhwBottom+2.4),sz=2.82)
    dh(wx,wx+t.offset/sc,z0-21,'117',(dhwBottom+2.4,dhwBottom+2.4),sz=2.86)
    text(283,191,'Obj. č. '+t.code+'   •   115 l   •   hmotnost bez vody až 67 kg',3.13,True)
    para(283,197.5,124,'Závěsný nepřímotopný zásobník. Připojení zespodu. Rozteče krajních a vnitřních hrdel 274,5 a 151 mm. Kóta K = 117 mm platí podle řezu výrobce. Před montáží použít jeho šablonu.',3.04)
    para(283,218,124,'* Osa závěsu v návrhu +1 967 podle horní kóty H. Zkontrolovat referenční hrany, kotvení a únosnost příčky 139 mm. Jen voda a prázdná nádoba mohou vážit přibližně 182 kg.',3.04)
    para(283,239.5,124,'Od pláště nádrže A je k T v půdorysu 461 mm. Hrdlo na straně T může při uvažovaném přesahu zmenšit rezervu v ose Y na přibližně 303 mm. Prověřit trasy a přístup k armaturám.',3.04)
    link(283,263,'Dražice  /  rozměrový list OKH 125 NTR/DV',ref.heaterDrawing,3.02)
    finish()

def response(name,x,y,width,height,tip,lines=False,count=55):
    # A printable background remains visible with or without a form viewer.
    box(x,y,width,height,'#f3f8fc',rule,.2,.4)
    pdf.acroForm.textfield(name=name, x=x*mm, y=(H-y-height)*mm, width=width*mm,
        height=height*mm, fontSize=9.2, fontName='Helvetica', textColor=HexColor(ink),
        fillColor=HexColor('#f3f8fc'), borderWidth=0, borderColor=None, tooltip=tip, maxlen=count,
        fieldFlags='multiline doNotScroll' if lines else 'doNotScroll')


def form_font():
    """Use a Central European TrueType subset for the form's default appearance."""
    from reportlab.pdfbase import pdfdoc as pdfd, _glyphlist
    doc,form=pdf._doc,pdf.acroForm
    face=pdfmetrics.getFont('R').face
    chars=bytes(range(256)).decode('cp1250',errors='replace')
    codes=[ord(c) if c.isprintable() or c=='\u00a0' else 0 for c in chars]
    name='DFROTM+'+face.name.decode()
    descriptor=face.addSubsetObjects(doc,name,codes)
    widths=pdfd.PDFArray([round(face.charWidths.get(cp,face.defaultWidth)) for cp in codes[32:]])
    names={cp:k for k,cp in reversed(list(_glyphlist._glyphname2unicode.items()))}
    differences=pdfd.PDFArray([128]+[pdfd.PDFName(names.get(cp,'.notdef')) for cp in codes[128:]])
    encoding=pdfd.PDFDictionary(dict(Type='/Encoding',BaseEncoding='/WinAnsiEncoding',Differences=differences))
    lines=['/CIDInit /ProcSet findresource begin','12 dict begin','begincmap',
           '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
           '/CMapName /Adobe-Identity-UCS def','/CMapType 2 def','1 begincodespacerange',
           '<00> <FF>','endcodespacerange']
    for start in range(32,256,80):
        pairs=[f'<{j:02X}> <{cp:04X}>' for j,cp in enumerate(codes[start:start+80],start) if cp>0]
        lines += [f'{len(pairs)} beginbfchar',*pairs,'endbfchar']
    lines+=['endcmap','CMapName currentdict /CMap defineresource pop','end','end']
    cm=pdfd.PDFStream(content=('\n'.join(lines)+'\n').encode(),filters=[pdfd.PDFZCompress])
    embedded=pdfd.PDFDictionary(dict(
        Type='/Font', Subtype='/TrueType',BaseFont=pdfd.PDFName(name),Encoding=doc.Reference(encoding),
        FirstChar=32,LastChar=255,Widths=widths,FontDescriptor=descriptor,ToUnicode=doc.Reference(cm)))
    appearance=pdfd.PDFString('/Arial_EE 9.2 Tf 0.08 0.18 0.25 rg')
    form.extras.update(DA=appearance,DR=pdfd.PDFDictionary(dict(
        Font=pdfd.PDFDictionary(dict(Arial_EE=doc.Reference(embedded))))))
    for field in form.fields:
        widget=doc.idToObject[field.name]
        if hasattr(widget,'dict') and 'DA' in widget.dict:
            widget.dict['DA']=appearance


def review():
    sheet(6,'Stanovisko dodavatele a požadované změny',
          'Vyplňte prosím body své profese, u ostatních uveďte, kdo je má potvrdit. Vraťte uložené PDF nebo podepsaný sken s přílohami.','Bez měřítka')
    box(8,32,279,11,ink)
    text(12,39.2,'Kontrolní bod a požadované doložení',3.3,True,white)
    text(174,39.2,'Vyjádření, opravená kóta nebo označení přílohy',3.15,True,white)
    topics=[
        ('Kotel a zásobník pelet   /   list 03',
         'Potvrďte přesný typ 15 kW a stranu podavače. Doložte otevření dvířek C1, potřebný servis a řešení odstupů 112, 329 a 1 706 mm.'),
        ('Akumulační nádrž   /   list 02',
         'Dodejte aktuální rozměrový výkres 800 l, hrdla a jejich závity. Rozhodněte mezi A = 149 a 137 mm. Prověřte natočení, ventily a izolaci.'),
        ('Spalinová cesta   /   list 04',
         'Navrhněte funkční trasu K2 podle návodu kotle, včetně výpočtu tahu a řešení prostupu u rohu. Doložte výšku, čištění, kotvení a spád.'),
        ('Přívod vzduchu a požární bezpečnost   /   listy 01 a 04',
         'Prověřte větrání, přívod vzduchu a souběh digestoře, kotle a kamen. Doložte potřebné úpravy dveří, materiálů a požárních odstupů.'),
        ('Doprava, servis a stavební připravenost   /   listy 01 a 05',
         'Jak se nádrž a kotel dostanou dovnitř a později ven? Stanovte minimální čistý průchod, demontáže, pořadí prací a únosnost podlahy.'),
        ('Ohřívač vody a příčka u WC   /   list 05',
         'Potvrďte kotvení OKH 125 do příčky 139 mm, její únosnost a přístup ke spodnímu víku. Zakreslete připojení vody, cirkulace a výměníku.'),
        ('Výkon, hydraulika a další součásti   /   celá sestava',
         'Ověřte tepelnou ztrátu a objem akumulace. Doplňte expanzi, ochranu zpátečky, čerpadla, jištění, odvodnění, elektroinstalaci a regulaci.')]
    for j,(topic,description) in enumerate(topics):
        y=43+22.9*j
        badge(15,y+6.6,str(j+1),green)
        text(22,y+6.7,topic,3.28,True,ink,limit=146)
        last=para(22,y+12.05,146,description,3.02,muted,False,4.14)
        if last>y+21:
            errors.append((6,'row',topic))
        response('odpoved_'+str(j+1),173.5,y+1.9,112,19.1,topic,True,210)
        line(8,y+22.9,287,y+22.9,rule,.2)
    heading(8,211.5,'Přílohy, odkaz na výkres a další podmínky')
    response('podminky',8,215.1,279,26,'Odkaz na výkresy, podmínky nebo přílohy',True,570)
    text(8,248.1,'Posuzoval / firma',3.07,True)
    text(124,248.1,'Profese',3.07,True)
    text(196,248.1,'Datum',3.07,True)
    text(237,248.1,'Podpis na výtisku',3.07,True)
    for name,x,w,count in [('firma',8,112,49),('profese',124,68,31),('datum',196,37,14)]:
        response(name,x,251,w,12.9,name.capitalize(),False,count)
    line(237,263.9,287,263.9,grey,.28)
    panel(293,32,119,63,'Výsledek posouzení','VYBERTE JEDNU MOŽNOST')
    for j,(name,answer) in enumerate([
        ('souhlas','Lze pokračovat v návrhu bez změny poloh.'),
        ('upravy','Nutné změny podle vyjádření vlevo.'),
        ('odmitnuto','Uvedené rozmístění nelze doporučit.')]):
        x=301
        y=51.6+10.2*j
        svg.append(f'<rect x="{n(x-2.27)}" y="{n(y-2.27)}" width="4.54" height="4.54" fill="white" stroke="{green}" stroke-width=".27"/>')
        pdf.acroForm.radio(name='vysledek',shape='square',buttonStyle='check',tooltip=answer,value=name,selected=False,
                           x=(x-2.27)*mm,y=(H-y-2.27)*mm,size=4.54*mm,fillColor=HexColor(white),
                           textColor=HexColor(green),borderColor=HexColor(green),borderWidth=.85,
                           fieldFlags='noToggleToOff radio')
        text(307,y+1.1,answer,3.09,True,ink,limit=101)
    para(298,82.6,109,'Toto vyjádření slouží ke koordinaci dalšího návrhu. Nenahrazuje projekt, revizi ani souhlas s montáží.',3.0)
    notice(293,100,119,49,'Co je zakresleno',
           'Polohy vycházejí z návrhu domu a náčrtu investora. Rozměry jsou nominální. Výkres neobsahuje skutečné zaměření, rozvody, požární řešení ani výpočet spalinové cesty. Neobjednávat zařízení ani neprovádět prostupy bez vyřešení kolizí.',True,3.09)
    panel(293,154,119,115,'Použité podklady','ODKAZY V PDF')
    entries=[
        ('DEFRO CZ  /  Firewood Duo Plus NZ','15 kW, QKD015-15, tabulka A až P',ref.boiler),
        ('DEFRO CZ  /  DBO-S 800 l','QWT0800-OS, rozměrová tabulka A až K',ref.tank),
        ('DEFRO PL  /  Firewood Duo Plus','Vydání II, 10/2024, § 9.2 a 9.5, str. 16 a 21',ref.boilerManual+'#page=16'),
        ('DEFRO PL  /  DBO 150 až 1000','Vydání 6, 07/2023, obr. 3 a 6, str. 5 a 7',ref.tankManual+'#page=7'),
        ('Dražice  /  OKH 125 NTR/DV','Výrobkový list č. 140370602, rozměry a servis',ref.heaterDrawing),
        ('Miele  /  DA 2698','Návod odsavače. Poloha potrubí podle modelu domu.',v.source)]
    for m,(label,note,url) in enumerate(entries):
        y=172+13.3*m
        link(298,y,label,url,3.15)
        text(298,y+5.25,note,2.92,False,muted,limit=110)
    line(298,249.1,407,249.1,rule,.24)
    para(298,255.7,108,'Stavební model C/B/B, místnost 1.07. TM-01 mění pouze osazení techniky a polohu komína. Podklady ověřeny 20. 12. 2026.',2.94)
    finish()


if __name__ == '__main__':
    for draw in [floor_plan,tank_detail,boiler_detail,chimney,doors,review]:
        draw()
    form_font()
    pdf.save()
    if errors:
        raise ValueError(errors)
    print(OUT / (NAME + '.pdf'))
