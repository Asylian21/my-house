"""Keep the soil watering, gravel edge and stone detailing attached to the relocated beds."""
import json
from math import dist
from pathlib import Path


SOURCE_BEDS = '/Game/Brezi/VisualUpgrade/GardenHarvest/Beds/'
XY_FINISHES = {'M_WorkedKitchenGardenSoil', 'M_CompactedGardenGravel',
               'M_GardenGraniteTreads', 'M_SunkenCourseStone'}
MORTAR = 'M_SunkenLimeMortar'
LOCAL_ROLE = 'CornerGreenhouseLocalCm'


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def expression(u, material, role):
    matches = [node for node in u.MaterialEditingLibrary.get_material_expressions(material)
               if str(node.get_editor_property('desc')).endswith(':' + role)]
    require(len(matches) == 1, f'{material.get_name()}: expected one {role} expression')
    return matches[0]


def rebase(u, source, namespace, floor_z, use_xy, use_height):
    lib, assets = u.MaterialEditingLibrary, u.EditorAssetLibrary
    path = namespace + '/Beds/' + source.get_name()
    require(not assets.does_asset_exist(path), 'Corner bed material already exists: ' + path)
    material = assets.duplicate_asset(source.get_path_name(), path)
    require(material, 'Could not duplicate ' + source.get_name())
    fixed_frame = expression(u, material, 'bed-local-centimetres')
    world, = lib.get_inputs_for_material_expression(material, fixed_frame)
    require(isinstance(world, u.MaterialExpressionWorldPosition)
            and str(fixed_frame.get_editor_property('code')).startswith('float2 d=P.xy-float2('),
            'Unknown installed bed material frame')
    space = u.MaterialPositionTransformSource
    local = lib.create_material_expression(material, u.MaterialExpressionTransformPosition, -1250, 110)
    require(local, 'Cannot create the bed coordinate transform')
    local.set_editor_property('desc', 'GardenCorner:' + LOCAL_ROLE)
    local.set_editor_property('transform_source_type', space.TRANSFORMPOSSOURCE_WORLD)
    local.set_editor_property('transform_type', space.TRANSFORMPOSSOURCE_LOCAL)
    require(lib.connect_material_expressions(world, '', local, ''), 'Cannot read absolute world position')
    if use_xy:
        # The four bed meshes share the house frame at import and have identity
        # scale. In local centimetres irrigation can remain at each plant crown.
        fixed_frame.set_editor_property('code', 'return P.xy;')
        require(lib.connect_material_expressions(local, '', fixed_frame, 'P'), 'Cannot rebase bed region')
    if use_height:
        height = expression(u, material, 'height-above-aisle')
        require(str(height.get_editor_property('code')).startswith('return P.z-('), 'Unknown aisle datum')
        height.set_editor_property('code', f'return P.z-({floor_z:.4f});')
        require(lib.connect_material_expressions(local, '', height, 'P'), 'Cannot rebase aisle height')
    errors = lib.recompile_material(material)
    require(not errors and assets.save_loaded_asset(material, False),
            f'Cannot compile or save {path}: {errors}')
    return material


def apply(u, actors, output, namespace, donor=None):
    import garden_corner_layout as layout
    if donor is None:
        clone = json.loads((Path(output) / 'source-clone.json').read_bytes())
        receipt = json.loads(Path(clone['packageReceiptPath']).read_bytes())
        donor = json.loads(Path(receipt['importReportPath']).read_bytes())
    beds, = [stage for stage in donor['passes'] if 'plantedRootsCm' in stage and 'placements' in stage]
    by_path = {actor.get_path_name(): actor for actor in actors.get_all_level_actors()}
    floor_z = float(beds['aisleFloorCm'])
    new_grade = layout.world_point(0., 0., 0.)[2]
    changes = []
    for row in beds['placements']:
        name = row['material'].rsplit('.', 1)[-1]
        use_xy = name in XY_FINISHES
        # The installed lime mortar obtains its tone from height only. A
        # horizontal move at constant grade can therefore reuse it verbatim.
        shifted_grade = abs(row['origin'][2] - new_grade) > .001
        if not use_xy and not (name == MORTAR and shifted_grade):
            continue
        actor = by_path[row['actor']]
        c = actor.get_component_by_class(u.StaticMeshComponent)
        source = c.get_material(0)
        require(row['material'] == SOURCE_BEDS + name + '.' + name == source.get_path_name()
                and row['local'] == [0, 0, 0] and actor.actor_has_tag('BreziKitchenGardenBeds')
                and row['mesh'] == c.get_editor_property('static_mesh').get_path_name(),
                'Unexpected source of corner bed finish ' + name)
        use_height = name in {'M_SunkenCourseStone', MORTAR}
        material = rebase(u, source, namespace.rstrip('/'), floor_z, use_xy, use_height)
        actor.modify()
        c.modify()
        c.set_material(0, material)
        changes.append(dict(actor=row['actor'], component=c.get_path_name(), slot=0,
                            before=source.get_path_name(), after=material.get_path_name(),
                            localXY=use_xy, localHeight=use_height))
    require({b['before'].rsplit('.', 1)[-1] for b in changes if b['localXY']} == XY_FINISHES,
            'Incomplete material coverage for the four greenhouse bed finishes')
    return dict(bindings=changes, addedActors=[], aisleFloorCm=floor_z)


def verify(u, actors, report):
    import garden_corner_layout as layout
    by_path = {a.get_path_name(): a for a in actors.get_all_level_actors()}
    lib = u.MaterialEditingLibrary
    space = u.MaterialPositionTransformSource
    for change in report['bindings']:
        c = by_path[change['actor']].get_component_by_class(u.StaticMeshComponent)
        material = c.get_material(change['slot'])
        require(c.get_path_name() == change['component'] and material.get_path_name() == change['after'],
                'Relocated bed material binding differs')
        local = expression(u, material, LOCAL_ROLE)
        origin, = lib.get_inputs_for_material_expression(material, local)
        require(isinstance(origin, u.MaterialExpressionWorldPosition)
                and local.get_editor_property('transform_source_type') == space.TRANSFORMPOSSOURCE_WORLD
                and local.get_editor_property('transform_type') == space.TRANSFORMPOSSOURCE_LOCAL,
                'Bed material lost its world-to-local basis')
        for enabled, role, code in ((change['localXY'], 'bed-local-centimetres', 'return P.xy;'),
                                    (change['localHeight'], 'height-above-aisle',
                                     f"return P.z-({report['aisleFloorCm']:.4f});")):
            if enabled:
                node = expression(u, material, role)
                require(list(lib.get_inputs_for_material_expression(material, node)) == [local]
                        and str(node.get_editor_property('code')) == code, 'Detached bed finish: ' + role)
        # Compare actual saved transforms to the intended root, door and end
        # of the aisle; the asymmetric samples distinguish the two gables.
        transform = c.get_world_transform()
        for pt in [(-60.8, -76., 0.), (0., -224., 0.), (0., 121., report['aisleFloorCm'])]:
            actual = transform.transform_location(u.Vector(*pt))
            require(dist((actual.x, actual.y, actual.z), layout.world_point(*pt)) < .015,
                    'Saved mesh does not align to the plant/entry coordinate basis')
    return dict(verifiedBindings=len(report['bindings']), localFrameVerified=True)
