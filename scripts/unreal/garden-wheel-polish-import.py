"""Use the frontage material calibrated against the signed gate-approach images."""
from importlib import util
from pathlib import Path


if __name__ == '__main__':
    path = Path(__file__).with_name('garden-wheel-import.py')
    spec = util.spec_from_file_location('garden_wheel_import', path)
    garden = util.module_from_spec(spec)
    spec.loader.exec_module(garden)
    garden.STAGES = ('ground-r2', 'join', 'apron', 'tracks')
    check = garden.check_stage

    def check_stage(name, before, after, changes):
        check('ground' if name == 'ground-r2' else name, before, after, changes)

    garden.check_stage = check_stage
    garden.main()
