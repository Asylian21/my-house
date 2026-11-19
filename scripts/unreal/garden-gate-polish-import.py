"""Replant the former planting bed and stepping stones as one continuous lawn."""
from importlib import util
from pathlib import Path


if __name__ == '__main__':
    path = Path(__file__).with_name('garden-gate-import.py')
    spec = util.spec_from_file_location('garden_gate_import', path)
    gate = util.module_from_spec(spec)
    spec.loader.exec_module(gate)
    gate.STAGES = ('clear', 'ground', 'grass-r2', 'cabinets')
    gate.main()
