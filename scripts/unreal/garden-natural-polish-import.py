"""Use the lawn materials calibrated against the first native garden renders."""
from importlib import util
from pathlib import Path


if __name__ == '__main__':
    path = Path(__file__).with_name('garden-natural-import.py')
    spec = util.spec_from_file_location('garden_natural_import', path)
    garden = util.module_from_spec(spec)
    spec.loader.exec_module(garden)
    garden.STAGES = ('hedge', 'needles', 'ground-r2', 'grass-r2')
    garden.main()
