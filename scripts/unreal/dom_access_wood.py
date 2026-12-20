"""Refit the existing double-depth steel rack to the R15 fence line (UE cm)."""
import math
from pathlib import Path
import dom_fittings as fittings

require = fittings.require
SOURCE = Path(__file__).resolve().parents[2] / 'lib/side-access.json'
# R15 is a historical four-bay importer. Its geometry tests must keep the
# actual R15 dimensions when the active site moves to the joined R17 roof.
# dom-access-import.py still checks SOURCE against this before editing a map.
RACK = {
    "centerMm": {
        "x": 30434.797415155444,
        "y": 5558.915215
    },
    "along": {
        "x": -0.0036283893824784466,
        "y": 0.999993417373579
    },
    "widthMm": 4122.677170342662,
    "depthMm": 970,
    "heightMm": 1600,
    "baseMm": -65,
    "bays": 4,
    "chimneyGapMm": 100
}
CENTER = ((RACK['centerMm']['x']-15200)/10, (10800-RACK['centerMm']['y'])/10, 0.)
WIDTH = RACK['widthMm']/10
YAW = math.degrees(math.atan2(RACK['along']['x'], RACK['along']['y']))
POSTS = tuple((WIDTH-8.) * (i/4 - .5) for i in range(5))
require([RACK[k] for k in ('depthMm','heightMm','baseMm','bays','chimneyGapMm')] == [970,1600,-65,4,100],
        'Unexpected wood store profile')
require(400 < WIDTH < 425 and abs(math.hypot(*RACK['along'].values())-1.)<1.e-8, 'Invalid rack or fence')


def frame():
    """Keep the original post gauges, foot plates, bevels and pitched roof."""
    source = fittings.sibling('dom_woodpile')
    result = source.frame()
    # Position each post rigidly within its bay. Shorten clear spans only.
    def place(y):
        for old, new in zip(source.POSTS, POSTS):
            if abs(y-old) <= 4.:
                return new + y-old
            if y < old-4.:
                return new-4. + (y-old+4.)*(POSTS[1]-POSTS[0]-8.)/110.
        raise RuntimeError('Steel outside roof')
    top = max(p[2] for p in result.vertices)
    result.vertices = [(x+25.5+(.25 if x>21. else 0.), place(y), z+(153.5-top if z>150. else 0.))
                       for x,y,z in result.vertices]
    return result


def pack():
    # A private copy keeps the R14 parameters immutable. Repack the sawn logs
    # onto the shorter spans; stretching individual logs would break contact.
    stock = fittings.sibling('dom_woodpile')
    stock.POSTS = POSTS
    stock.YAW = YAW
    stock.SIN, stock.COS = math.sin(math.radians(YAW)), math.cos(math.radians(YAW))
    stock.ROOT = (CENTER[0]+25.5*stock.COS, CENTER[1]+25.5*stock.SIN, 0.)
    groups = [[] for _ in range(stock.VARIANTS)]
    for row in stock.stack():
        groups[row['index']].append(row)
    require(min(map(len,groups))>100,'Incomplete wood store')
    return stock, groups


def revise(u, actors, scene, expected, namespace):
    proof = fittings.sibling('performance-optimize')
    removed = {path:r['label'] for path,r in expected.items() if 'BreziWoodStore' in r['tags']
               and r['label'] in ('Dom / Drevník / Passage / Front','Dom / Drevník / Passage / North')}
    require(len(removed)==2, 'Expected the two former supplemental collision boxes')
    for path in removed:
        require(actors.destroy_actor(scene.pop(path)), 'Could not remove old wood store clearance')
        del expected[path]

    def place(path, center, scale):
        actor = scene[path]
        actor.modify()
        require(actor.set_actor_location_and_rotation(u.Vector(*center),u.Rotator(yaw=YAW),False,True),
                'Cannot place '+path)
        actor.set_actor_scale3d(u.Vector(*scale))
        row = expected[path]
        pose = proof.transform(actor.get_actor_transform())
        require(math.dist(pose[0],center)<.001 and math.dist(pose[2],scale)<.00001,'Incorrect wood store position')
        row['transform'] = row['components'][0]['transform'] = pose

    body, = [p for p,r in expected.items() if r['label']=='Firewood store | walking collision']
    require('BreziFirewoodRack' in expected[body]['tags'] and expected[body]['hidden'], 'Invalid rack collision donor')
    place(body, (*CENTER[:2],73.5), (.97,WIDTH/100,1.6))
    rack, = [p for p,r in expected.items() if r['label']=='Dom / Drevník / Stojan a strecha']
    place(rack, CENTER, (1.,1.,1.))
    c = scene[rack].get_component_by_class(u.StaticMeshComponent)
    donor = c.get_editor_property('static_mesh')
    require(donor.get_name()=='SM_WoodStore' and c.get_material(0).get_name()=='M_WoodStoreAnthracite',
            'Unexpected wood store finish')
    steel = frame()
    asset = fittings.create_mesh(u,namespace,donor,'ShortRack',steel,c.get_material(0))
    c.modify()
    require(c.set_static_mesh(asset),'Cannot install shortened rack')
    expected[rack]['components'][0]['mesh'] = asset.get_path_name()

    stock, groups = pack()
    instances = []
    for index,records in enumerate(groups):
        path, = [p for p,r in expected.items() if r['label']=='Dom / Drevník / Štiepané drevo %02d'%(index+1)]
        actor = scene[path]
        c = actor.get_component_by_class(u.HierarchicalInstancedStaticMeshComponent)
        row = expected[path]['components'][0]
        require(c and c.get_instance_count()==row['instanceCount']
                and c.get_editor_property('static_mesh').get_name()=='SM_SplitLog_%02d'%index, 'Invalid log group')
        actor.modify()
        c.modify()
        c.clear_instances()
        items = [stock.transform(u,record) for record in records]
        require(list(c.add_instances(items,True,True,False))==list(range(len(items))), 'Incomplete log group')
        actor.synchronize_instance_bounds()
        require(c.get_instance_count()==len(items), 'Wrong number of logs')
        poses = [proof.instance_value(c,i) for i in range(len(items))]
        for pose,item in zip(poses,items):
            require(math.dist(pose[0],proof.transform(item)[0])<.001,'Misplaced log')
        row.update(instanceCount=len(items),orderedInstanceTransformsSha256=proof.digest(poses))
        instances.append(dict(actor=path,count=len(items),sha256=proof.digest(poses)))
    report = dict(frameActor=rack,frameMesh=asset.get_path_name(),triangles=len(steel.tris),body=body,
                  instances=instances,bays=4,rowsDeep=2,billets=sum(map(len,groups)),centerCm=CENTER,
                  yawDegrees=YAW,sizeCm=[97.,WIDTH,160.])
    return removed, [rack,body,*[v['actor'] for v in instances]], report
