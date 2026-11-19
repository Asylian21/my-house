"""CPU manifold and continuous-support audit; no Unreal process is started."""
import hashlib
import importlib.util
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT/'output/unreal/visual-upgrade-20261008-r6'


def load(name):
    path = ROOT/'scripts/unreal'/name
    spec = importlib.util.spec_from_file_location(name.replace('-','_'),path)
    module = importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def support_height(x,y,faces):
    matches = []
    for a,b,c in faces:
        if x < min(a[0],b[0],c[0])-1e-6 or x > max(a[0],b[0],c[0])+1e-6:
            continue
        if y < min(a[1],b[1],c[1])-1e-6 or y > max(a[1],b[1],c[1])+1e-6:
            continue
        den = (b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(den) < 1e-10:
            continue
        u = ((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den
        v = ((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den
        w = 1-u-v
        if min(u,v,w) >= -1e-7:
            matches.append(u*a[2]+v*b[2]+w*c[2])
    assert matches, 'Independent support lookup left the quilt surface'
    assert max(matches)-min(matches) < 1e-5, 'Quilt triangle planes disagree at shared edge'
    return sum(matches)/len(matches)


def run():
    module = load('visual-upgrade-throw.py');bedding = load('visual-upgrade-bedding-sculpture.py')
    template = load('test_visual_upgrade_bedding_sculpture.py')
    script = ROOT/'scripts/unreal/visual-upgrade-throw.py';initial = sha(script)
    native_report = ROOT/'output/unreal/visual-upgrade-20261008-r5/visual-import-report.json'
    baseline = json.loads(native_report.read_text())
    quilt = next(q for p in baseline['passes'] for q in p.get('meshes',[]) if q.get('id')=='DOM_01183')
    audit_path = ROOT/'output/unreal/visual-upgrade-20261008-r5/visual-native-audit.json'
    audit = json.loads(audit_path.read_text())
    throw = next(q for q in audit['meshes'] if q['mesh'].endswith('/DOM_01184.DOM_01184'))
    throw_box = [throw['localBounds']['min'],throw['localBounds']['max']]
    points,triangles = template.box_mesh(quilt['beforeBoundsCm'])
    phase = (1183*.61803398875)%1
    points,_ = bedding.deformed_points(points,quilt['beforeBoundsCm'],'quilt',phase,'box')
    support = [[points[i] for i in tri] for tri in triangles]
    upper = [f for f in support if min(p[2] for p in f)>quilt['beforeBoundsCm'][0][2]+.4
             and abs(module.signed_area(f))>1e-7]
    authored,indices,proof = module.throw_geometry(support,quilt['afterBoundsCm'],throw_box)
    assert len(authored)==1732 and len(indices)==3460
    assert proof['closedManifold'] and proof['consistentWinding'] and proof['fullTriangleGapProven']
    assert proof['minimumTriangleAreaCm2']>.001
    assert max(abs(proof['boundsDriftCm'][j][k]) for j in (0,1) for k in (0,1))<1e-6
    assert 2.5 < proof['boundsDriftCm'][1][2] < 3.0
    count = proof['supportVertices'];lower = authored[:count]
    lower_faces = [tri for tri in indices if max(tri)<count]
    # Separate barycentric lookup against the source quilt faces checks every
    # lower vertex and each lower face's centroid, independent of clipping.
    samples = list(lower)
    samples += [tuple(sum(authored[i][k] for i in tri)/3 for k in range(3)) for tri in lower_faces]
    gaps = [p[2]-support_height(p[0],p[1],upper) for p in samples]
    assert max(abs(g-module.GAP_CM) for g in gaps)<1e-5
    # The continuity proof must reject a missing source support patch.
    hole = [f for f in support if not (min(p[2] for p in f)>quilt['beforeBoundsCm'][0][2]+.4
            and -244 < sum(p[0] for p in f)/3 < -238 and 130 < sum(p[1] for p in f)/3 < 150)]
    rejected = False
    try:
        module.throw_geometry(hole,quilt['afterBoundsCm'],throw_box)
    except RuntimeError as error:
        rejected = 'complete original throw footprint' in str(error)
    assert rejected, 'Missing support patch was accepted'
    assert sha(script)==initial
    proof['actualNativeQuiltTrianglesInterpolated'] = False
    report = {'schemaVersion':1,'status':'representative-throw-manifold-and-support-cpu-audit-passed',
        'generatedAt':datetime.now(timezone.utc).isoformat(),'scriptPath':str(script),'scriptSha256':initial,
        'supportTemplate':'n33 source-box tessellation with the pinned sculpted bedding function and exact native-recorded bounds',
        'beddingScriptSha256':sha(ROOT/'scripts/unreal/visual-upgrade-bedding-sculpture.py'),
        'nativeImportReportSha256':sha(native_report),'nativeAuditSha256':sha(audit_path),
        'quiltPhase':phase,'sourceThrowBoundsCm':throw_box,'vertices':len(authored),'triangles':len(indices),
        'proof':proof,'independentBarycentricSamples':len(samples),
        'independentGapMm':[min(gaps)*10,max(gaps)*10],'missingSupportPatchRejected':True,
        'nativeProcessesStarted':0,'nativeTriangleReadback':False,'nativeImagePixelsEdited':False,
        'visualQualityAccepted':False,'limitations':['CPU input is a source tessellation model. The native apply and verify functions read the actual saved quilt triangles and compare all saved throw triangle corners.','This audit does not prove final visual softness or rendered image quality.']}
    OUTPUT.mkdir(parents=True,exist_ok=True);path = OUTPUT/'throw-cpu-audit.json'
    path.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({'status':report['status'],'vertices':len(authored),'triangles':len(indices),
                      'gapMm':report['independentGapMm'],'scriptSha256':initial,'output':str(path)},indent=2))


if __name__=='__main__':
    run()
