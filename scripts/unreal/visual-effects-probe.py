"""Read only native atmosphere/source inspection in a verified isolated clone."""
import importlib.util
import json
import os
from pathlib import Path

def load(filename):
    spec = importlib.util.spec_from_file_location(filename.replace('-', '_'), Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); return module

def main():
    import unreal as u
    base = load('visual-upgrade-import.py')
    output = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve()
    project = output / 'Project/BreziTwin'
    base.require(Path(u.Paths.project_dir()).resolve() == project, 'Wrong isolated project')
    content = project / 'Content'; baseline = base.inventory(content)
    levels = u.get_editor_subsystem(u.LevelEditorSubsystem); actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    base.require(levels.load_level(base.MAP), 'Cannot load current map')
    original = base.witness(u, actors); base.audit(u, actors, output, original)
    base.save(output / 'sky-source-inspection.json', load('visual-effects-sky.py').inspect(u, actors))
    base.require(base.inventory(content) == baseline, 'Probe changed assets')
    u.log('BREZI_VISUAL_AUDIT_COMPLETE')

if __name__ == '__main__': main()
