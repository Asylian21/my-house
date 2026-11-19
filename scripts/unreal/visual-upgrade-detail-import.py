"""Final visual detail pass with the pinned complete composition verifier."""
import importlib.util
import json
import os
from pathlib import Path

path = Path(__file__).with_name('visual-upgrade-complete-import.py')
spec = importlib.util.spec_from_file_location('visual_upgrade_detail_author', path)
author = importlib.util.module_from_spec(spec)
spec.loader.exec_module(author)
author.PASSES = tuple('visual-upgrade-bedding-sculpture.py' if name == 'visual-upgrade-textiles.py' else name
                      for name in author.PASSES) + ('visual-upgrade-seating.py', 'visual-upgrade-fireplace.py')

def main():
    # These helpers are used transitively by the new stages and full witness.
    # Keep the pinned complete master unchanged while extending source coverage.
    extras = ('visual-upgrade-detail-import.py', 'visual-upgrade-textiles.py', 'performance-optimize.py')
    pins = {str(path.parent / name): author.base.sha(path.parent / name) for name in extras}
    author.main()
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        author.base.require(all(author.base.sha(file) == sha for file, sha in pins.items()), 'Audit helper source changed')
        return
    report_path = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve() / 'visual-import-report.json'
    report = json.loads(report_path.read_text())
    try:
        author.base.require(report['status'] == 'visual-upgrade-import-validated', 'Complete import failed')
        author.base.require(all(author.base.sha(file) == sha for file, sha in pins.items()),
                            'Transitive authoring helper changed during native import')
        report['pipelineFiles'].update(pins)
        report['transitiveHelperPinsVerified'] = True
    except Exception as error:
        report.update(status='failed', error=str(error))
        raise
    finally:
        author.base.save(report_path, report)


if __name__ == '__main__':
    main()
