"""Build the browser demo into docs/demo/ (served by GitHub Pages at /demo/).

It is the packaged app with only the public fonts, plus scripts/demo/demo.js loaded first: sample settings
and sample answers for Spotify, Alexa, Kifli, BKK and the calendar. Run after changing the app:
    python3 scripts/build-demo.py
"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from font_assets import font_overlay, is_runtime_source  # noqa: E402

OUT = ROOT / 'docs' / 'demo'


def main():
    app = ROOT / 'app'
    if OUT.exists():
        shutil.rmtree(OUT)
    overlay = font_overlay(ROOT, include_private=False)
    for source in sorted(app.rglob('*')):
        if source.is_symlink() or not source.is_file():
            continue
        name = source.relative_to(app).as_posix()
        if name in overlay or not is_runtime_source(name) or name == 'config.xml':
            continue
        target = OUT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    for name, source in overlay.items():
        target = OUT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(source.read_bytes() if isinstance(source, Path) else source)
    shutil.copyfile(ROOT / 'scripts' / 'demo' / 'demo.js', OUT / 'demo.js')
    index = OUT / 'index.html'
    html = index.read_text(encoding='utf-8')
    charset = '<meta charset="utf-8">'
    assert charset in html, 'index.html has no charset line'
    html = html.replace(charset, charset + '\n<meta name="robots" content="noindex">\n<script src="demo.js"></script>', 1)
    html = html.replace('<title>HomeDeck</title>', '<title>HomeDeck · demo</title>', 1)
    index.write_text(html, encoding='utf-8')
    size = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    print('Demo built in docs/demo/ (' + str(round(size / 1048576, 1)) + ' MB)')


if __name__ == '__main__':
    main()
