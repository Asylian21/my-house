"""CPU topology/support audit using the actual source generator's mesh models.

No Unreal process, asset write or render. Child grids reproduce
lib/babylon-interior.ts:3920 (24x40, two layers); the main source box reproduces
UE uniform tessellation32; ellipsoids use Babylon segments32's nondegenerate
34 latitude /68 longitude topology. These are representative source models,
not native vertex readback or visual acceptance.
"""
import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
MODULE = ROOT / 'scripts/unreal/visual-upgrade-bedding-sculpture.py'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load():
    spec = importlib.util.spec_from_file_location('sculpture_cpu', MODULE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def box_mesh(box):
    vertices, triangles, lookup = [], [], {}
    n=33
    def vertex(point):
        key=tuple(round(v,9) for v in point)
        if key not in lookup:
            lookup[key]=len(vertices);vertices.append(tuple(point))
        return lookup[key]
    for axis in range(3):
        u,v=(axis+1)%3,(axis+2)%3
        for side in (0,1):
            grid=[]
            for row in range(n+1):
                line=[]
                for col in range(n+1):
                    p=[0.,0.,0.];p[axis]=box[side][axis]
                    p[u]=box[0][u]+(box[1][u]-box[0][u])*col/n
                    p[v]=box[0][v]+(box[1][v]-box[0][v])*row/n
                    line.append(vertex(p))
                grid.append(line)
            for row in range(n):
                for col in range(n):
                    a,b=grid[row][col:col+2];c,d=grid[row+1][col:col+2]
                    triangles.extend([(a,b,d),(a,d,c)] if side else [(a,d,b),(a,c,d)])
    assert len(vertices)==6536 and len(triangles)==13068
    return vertices,triangles


def child_mesh(record,kind):
    lo,hi=record['boundsMm']['min'],record['boundsMm']['max']
    vertices,triangles=[],[]
    stride,size=25,1025
    base=lo[2]/10+1.2
    puff=6.5 if kind=='quilt' else 13.
    for layer in range(2):
        for row in range(41):
            for col in range(25):
                u,v=col/24,row/40
                loft=max(0.,math.sin(math.pi*u)*math.sin(math.pi*v))**.4
                folds=.9*math.sin(u*21+v*9)*math.sin(math.pi*u)*math.sin(math.pi*v)
                vertices.append(((lo[0]+u*(hi[0]-lo[0]))/10,
                    -(lo[1]+v*(hi[1]-lo[1]))/10,base+puff*loft+folds-(1.2 if layer else 0)))
    for row in range(40):
        for col in range(24):
            a=row*stride+col;b=a+1;c=a+stride;d=c+1
            triangles.extend([(a,b,c),(b,d,c),(a+size,c+size,b+size),(b+size,c+size,d+size)])
    def edge(a,b):
        triangles.extend([(a,a+size,b),(b,a+size,b+size)])
    for col in range(24):
        edge(col+1,col);edge(40*stride+col,40*stride+col+1)
    for row in range(40):
        edge(row*stride,(row+1)*stride);edge((row+1)*stride+24,row*stride+24)
    assert len(vertices)==2050 and len(triangles)==4096
    return vertices,triangles


def ellipsoid_mesh(box,angle):
    half=[(b-a)/2 for a,b in zip(*box)];center=[(a+b)/2 for a,b in zip(*box)]
    vertices=[(center[0],center[1],box[1][2])];triangles=[];n=68
    for row in range(1,34):
        phi=row*math.pi/34
        for col in range(n):
            theta=col*math.tau/n
            x,y=half[0]*math.sin(phi)*math.cos(theta),half[1]*math.sin(phi)*math.sin(theta)
            vertices.append((center[0]+x*math.cos(angle)-y*math.sin(angle),
                center[1]+x*math.sin(angle)+y*math.cos(angle),center[2]+half[2]*math.cos(phi)))
    bottom=len(vertices);vertices.append((center[0],center[1],box[0][2]))
    for col in range(n):
        next_=(col+1)%n
        triangles.extend([(0,1+col,1+next_),(bottom,1+32*n+next_,1+32*n+col)])
    for row in range(32):
        for col in range(n):
            next_=(col+1)%n;a=1+row*n+col;b=1+row*n+next_;c=1+(row+1)*n+col;d=1+(row+1)*n+next_
            triangles.extend([(a,c,b),(b,c,d)])
    assert len(triangles)==4488
    return vertices,triangles


def triangle_areas(vertices,triangles):
    result=[]
    for ids in triangles:
        a,b,c=[vertices[i] for i in ids]
        ab=[y-x for x,y in zip(a,b)];ac=[y-x for x,y in zip(a,c)]
        cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]]
        result.append(math.sqrt(sum(v*v for v in cross))/2)
    return result


def run(scene_path,output):
    module=load();initial=sha(MODULE);scene=json.loads(scene_path.read_text())
    assert scene['activeDesign']=={'variant':'C','livingLayout':'B','heatingLayout':'B'}
    records={r['id']:r for r in scene['objects'] if module.classify(r)}
    assert len(records)==9
    rows=[]
    for identity,record in sorted(records.items()):
        kind=module.classify(record);lo,hi=record['boundsMm']['min'],record['boundsMm']['max']
        box=[[lo[0]/10,-hi[1]/10,lo[2]/10],[hi[0]/10,-lo[1]/10,hi[2]/10]]
        if identity=='DOM_01183':
            points,triangles=box_mesh(box);contour='box'
        elif record['name'].startswith('C-BEDROOM'):
            points,triangles=ellipsoid_mesh(box,-.035 if identity=='DOM_01185' else .035);contour='ellipse';box=module.points_bounds(points)
        else:
            points,triangles=child_mesh(record,kind);contour='lofted-grid' if kind=='quilt' else 'rectangle';box=module.points_bounds(points)
        topology=tuple(triangles)
        phase=(int(identity[4:])*.61803398875)%1
        changed,delta=module.deformed_points(points,box,kind,phase,contour)
        assert len(changed)==len(points) and tuple(triangles)==topology
        assert min(triangle_areas(changed,triangles))>1e-7
        assert delta['envelopeNormalizationScales'].get('z') is None and not delta['zRangeNormalized']
        assert abs(delta['visualBoundsDriftCm'][0][2])<.00001
        assert max(abs(delta['visualBoundsDriftCm'][j][k]) for j in (0,1) for k in (0,1))<.00001
        assert delta['fixedLowerSupportVertices']>100
        if kind=='quilt':
            assert .8<delta['visualBoundsDriftCm'][1][2]<=3.001
            assert all(p[:2]==q[:2] for p,q in zip(points,changed))
        else:
            assert delta['maxDisplacementMm']<35 and delta['maxXYSurfaceDisplacementMm']>30
        rows.append({'id':identity,'kind':kind,'sourceContour':contour,'vertices':len(points),'triangles':len(triangles),
            'minTriangleAreaCm2':min(triangle_areas(changed,triangles)),'topologyRetained':True,**delta})
    assert sha(MODULE)==initial
    report={'schemaVersion':1,'status':'representative-source-mesh-cpu-audit-passed','generatedAt':datetime.now(timezone.utc).isoformat(),
        'scriptPath':str(MODULE),'scriptSha256':initial,'scenePath':str(scene_path),'sceneSha256':sha(scene_path),
        'sourceGenerator':str(ROOT/'lib/babylon-interior.ts'),'sourceGeneratorSha256':sha(ROOT/'lib/babylon-interior.ts'),
        'sourceGeneratorChildGridLine':3920,'allNineSourcePieceModels':rows,'nativeGeometryReadback':False,
        'nativeImagePixelsEdited':False,'visualQualityAccepted':False,'nativeProcessesStarted':0,
        'limitations':['Representative source generator mesh models are CPU proof; actual imported vertices and saved bounds require native verification.',
                       'Physical softness and cloth appearance require native image review; CPU geometry is not render acceptance.']}
    output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({'status':report['status'],'models':len(rows),'scriptSha256':initial,'output':str(output)},indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--scene',type=Path,default=ROOT/'output/unreal/visual-upgrade-20261008-r4/geometry/scene.json')
    parser.add_argument('--output',type=Path,default=ROOT/'output/unreal/visual-upgrade-20261008-r5/bedding-sculpture-cpu-audit.json')
    args=parser.parse_args();run(args.scene.resolve(),args.output.resolve())
