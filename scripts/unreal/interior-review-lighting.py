"""Room-specific white light and equal output from the matching dining pendants."""
import importlib.util
from pathlib import Path


# The modelled reading lights and warm diffusion strips keep their own lamp
# colour. These settings describe the supplemental ceiling fixtures.
CEILING_KELVIN = {
    'ROOM-1-01': 3500, 'ROOM-1-02': 3500, 'ROOM-1-04': 3850,
    'ROOM-1-05': 4200, 'ROOM-1-06': 4000, 'ROOM-1-07': 4200,
    'ROOM-1-08': 3450, 'ROOM-1-09': 3450, 'ROOM-1-10': 3300,
    'ROOM-1-12': 4000, 'ROOM-DRESSING': 3800,
}
PENDANTS = ('AV-ROOM-1-03-emitter-1', 'AV-ROOM-1-03-emitter-2')
PRIVATE_BATH = 'AV-ROOM-1-11-emitter-1'
spec = importlib.util.spec_from_file_location('interior_review_light_witness',
                                            Path(__file__).with_name('performance-optimize.py'))
witness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(witness)


def light_components(u, actors):
    return {a.get_actor_label(): (a, a.get_component_by_class(u.RectLightComponent))
            for a in actors.get_all_level_actors() if a.actor_has_tag('BreziArchvizInteriorLighting')}


def apply(u, actors, output, namespace):
    lights = light_components(u, actors)
    # Both pendants have the same shade, bulb and diffuser. Their brightness
    # originally came from the floor area assigned to the nearest fitting.
    pendant_flux = min(lights[label][1].get_editor_property('intensity') for label in PENDANTS)
    changes = []
    for label, (actor, light) in lights.items():
        room = next((key for key in CEILING_KELVIN if label.startswith('AV-' + key + '-ceiling-')), None)
        before = witness.light_witness(light)
        if room:
            light.set_editor_property('temperature', CEILING_KELVIN[room])
        elif label == PRIVATE_BATH:
            light.set_editor_property('temperature', 3650)
        elif label in PENDANTS:
            light.set_intensity(pendant_flux)
        else:
            continue
        after = witness.light_witness(light)
        if before != after:
            changes.append(dict(actor=actor.get_path_name(), component=light.get_path_name(),
                                label=label, before={'light': before}, after={'light': after}))
    return dict(renderChanges=changes, pendantLumens=pendant_flux)


def verify(u, actors, report):
    lights = light_components(u, actors)
    for change in report['renderChanges']:
        actor, light = lights[change['label']]
        if actor.get_path_name() != change['actor'] or witness.light_witness(light) != change['after']['light']:
            raise ValueError('Saved interior lighting differs for ' + change['label'])
    for label in PENDANTS:
        if lights[label][1].get_editor_property('intensity') != report['pendantLumens']:
            raise ValueError('Mismatched dining pendants')
    for room, kelvin in CEILING_KELVIN.items():
        fixtures = [light for label, (_, light) in lights.items() if label.startswith('AV-' + room + '-ceiling-')]
        if not fixtures or any(light.get_editor_property('temperature') != kelvin for light in fixtures):
            raise ValueError('Unexpected ceiling light colour in ' + room)
    return dict(verifiedFixtures=len(report['renderChanges']), ceilingKelvin=CEILING_KELVIN,
                diningLumensPerPendant=report['pendantLumens'])
