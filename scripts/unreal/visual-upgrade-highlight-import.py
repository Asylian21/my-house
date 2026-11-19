"""Final house detail import with measured highlight compression refinement."""
import importlib.util
import json
import os
from pathlib import Path

path = Path(__file__).with_name('visual-upgrade-throw-import.py')
spec = importlib.util.spec_from_file_location('visual_upgrade_highlight_author', path)
author = importlib.util.module_from_spec(spec)
spec.loader.exec_module(author)
author.author.author.PASSES += ('visual-upgrade-highlight-compression.py',)

def main():
    own = Path(__file__).resolve()
    before = author.author.author.base.sha(own)
    author.main()
    author.author.author.base.require(author.author.author.base.sha(own) == before, 'Highlight master changed during native import')
    if os.environ.get('DOM_VISUAL_AUDIT_ONLY') == '1':
        return
    report_path = Path(os.environ['DOM_VISUAL_OUTPUT']).resolve() / 'visual-import-report.json'
    report = json.loads(report_path.read_text())
    author.author.author.base.require(report['status'] == 'visual-upgrade-import-validated', 'Detail import failed')
    report['pipelineFiles'][str(own)] = before
    author.author.author.base.save(report_path, report)

if __name__ == '__main__':
    main()
