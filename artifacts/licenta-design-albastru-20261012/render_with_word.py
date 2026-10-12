"""Use the packaged DOCX rasterizer with Word's native Windows PDF export.

The bundled runtime does not include LibreOffice on Windows. This replaces only
the conversion step; the canonical renderer still generates all page PNGs.
"""
from pathlib import Path
import importlib.util
import subprocess
import sys

SKILL = Path('C:/Users/MIHAI/.codex/plugins/cache/openai-primary-runtime/documents/26.1011.11113/skills/documents')
spec = importlib.util.spec_from_file_location('canonical_render_docx', SKILL/'render_docx.py')
renderer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(renderer)
ps_script = Path(__file__).with_name('export_with_word.ps1')
powershell = Path('C:/Users/MIHAI/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell/pwsh.exe')
if not powershell.exists():
    powershell = Path('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe')

def word_convert(doc_path, user_profile, convert_tmp_dir, stem, verbose):
    output = Path(convert_tmp_dir)/(stem+'.pdf')
    result = subprocess.run([str(powershell), '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', str(ps_script), '-InputDocx', str(Path(doc_path).resolve()), '-OutputPdf', str(output)], capture_output=True, text=True, timeout=180)
    log = result.stdout + result.stderr
    if verbose:
        print(log)
    if result.returncode == 0 and output.exists() and output.stat().st_size:
        return str(output), log
    return '', log

renderer.convert_to_pdf = word_convert
renderer.main()
