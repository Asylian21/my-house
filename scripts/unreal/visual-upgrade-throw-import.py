"""Complete detail revision with a conforming wool throw on sculpted bedding."""
import importlib.util
import json
import os
from pathlib import Path

path = Path(__file__).with_name('visual-upgrade-detail-import.py')
spec = importlib.util.spec_from_file_location('visual_upgrade_throw_author', path)
author = importlib.util.module_from_spec(spec)
spec.loader.exec_module(author)
author.author.PASSES += ('visual-upgrade-throw.py',)

def main():
    own = Path(__file__).resolve()
    before = author.author.base.sha(own)
    author.main()
    author.author.base.require(author.author.base.sha(own) == before, 'Throw master changed during native import')
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    report_path = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve() / 'visual-import-report.json'
    report = json.loads(report_path.read_text())
    author.author.base.require(report['status'] == 'visual-upgrade-import-validated', 'Detail import failed')
    report['pipelineFiles'][str(own)] = before
    author.author.base.save(report_path, report)

if __name__ == '__main__':
    main()
