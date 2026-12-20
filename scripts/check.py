"""Check that the widget manifest and its referenced files are present."""
from pathlib import Path
import json
import xml.etree.ElementTree as XML
import re

root = Path(__file__).resolve().parents[1]
app = root / 'app'
manifest = XML.parse(app / 'config.xml').getroot()
ns = {'w': 'http://www.w3.org/ns/widgets', 't': 'http://tizen.org/ns/widgets'}
identity = manifest.find('t:application', ns)
assert identity is not None, 'Missing application identity'
assert identity.get('package') == 'AlexFrmH01', 'Keep the installed package identity stable'
assert identity.get('id') == 'AlexFrmH01.FrameHome', 'Keep the installed application ID stable'
version = manifest.get('version')
assert version == json.loads((root / 'package.json').read_text())['version'], 'Manifest/package versions differ'
app_version = re.search(r"var APP_VERSION = '([^']+)';", (app / 'main.js').read_text())
assert app_version and app_version.group(1) == version, 'main.js APP_VERSION differs from manifest'
for tag in ['content', 'icon']:
    node = manifest.find('w:' + tag, ns)
    assert node is not None and (app / node.get('src', '')).is_file(), 'Missing ' + tag + ' file'
assert all((app / name).is_file() for name in ['main.js', 'style.css'])
for reference in ['assets/wallpapers/catalog.js', 'assets/adaptive-ink.js', 'assets/font-catalog.js', 'assets/i18n.js', 'assets/custom-wallpaper.js']:
    assert (app / reference).is_file(), 'Missing runtime catalogue: ' + reference
for filename in ['index.html']:
    source = (app / filename).read_text()
    pattern = r'(?:src|href)=[\"\']([^\"\']+)' if filename.endswith('.html') else r'from\s+[\"\']([^\"\']+)'
    for reference in re.findall(pattern, source):
        if ':' in reference or reference.startswith('$'):
            continue
        assert (app / reference).is_file(), 'Missing bundled resource: ' + reference
        if filename.endswith('.js'):
            assert reference.startswith(('./', '../')), 'Module imports must be relative paths'
for css in app.rglob('*.css'):
    for reference in re.findall(r'url\([\"\']?([^\)\"\']+)', css.read_text()):
        if ':' not in reference:
            assert (css.parent / reference.split('?')[0]).is_file(), 'Missing CSS resource: ' + reference
# These resource names are constructed at runtime, so HTML/CSS reference checks cannot find them.
walls = json.loads((app / 'assets/wallpapers/SOURCES.json').read_text())
for wall in walls:
    for field in ['src', 'thumb']:
        assert (app / wall[field]).is_file(), 'Missing wallpaper: ' + wall[field]
    wall_id = wall['id']
    for suffix in ['study-soft', 'field-frost', 'field-clear']:
        assert (app / ('assets/materials/' + wall_id + '-' + suffix + '.jpg')).is_file(), 'Missing registered material: ' + wall_id + '/' + suffix
    assert (app / ('assets/wallpapers/' + wall_id + '-panel.jpg')).is_file(), 'Missing panel backdrop: ' + wall_id
for icon in ['xbox', 'nintendoswitch', 'nuvio', 'youtube', 'spotify', 'hbomax', 'smartthings', 'browser', 'art', 'apps', 'settings']:
    assert (app / ('assets/icons/' + icon + '.svg')).is_file(), 'Missing icon: ' + icon
for icon in ['youtube', 'spotify', 'hbomax', 'nintendoswitch', 'smartthings', 'browser']:
    assert (app / ('assets/icons/color/' + icon + '.svg')).is_file(), 'Missing color icon: ' + icon
for icon in ['xbox', 'nuvio']:
    assert (app / ('assets/icons/color/' + icon + '.png')).is_file(), 'Missing color icon: ' + icon
for icon in ['nuvio', 'hbomax', 'browser', 'smartthings']:
    assert (app / ('assets/icons/minimal/' + icon + '.svg')).is_file(), 'Missing minimal icon: ' + icon
assert (app / 'fork.js').is_file(), 'Missing fork branding file'
index_html = (app / 'index.html').read_text()
assert 'fork.js' in index_html, 'index.html must load fork.js before device.js'
# Every host the TV code talks to must be allowed in config.xml, or Tizen silently blocks the request
# (a browser preview does not). The GitHub Pages host only appears in QR codes for the phone.
allowed = set(re.findall(r'<access origin="https://([^"]+)"', (app / 'config.xml').read_text()))
used = set()
for js in list(app.glob('*.js')) + list((app / 'assets').glob('*.js')):
    used |= set(re.findall(r"https://([a-z0-9-]+(?:\.[a-z0-9-]+)+)", js.read_text()))
missing = sorted(h for h in used if h not in allowed and not h.endswith('.github.io') and not h.startswith('alexa.amazon'))
assert not missing, 'Hosts used by the app but not allowed in config.xml: ' + ', '.join(missing)
print('Widget identity, version and bundled resources are valid.')
# The phone pages send through the relay the TV names in the QR code (docs/relay.js), never ntfy.sh directly:
# ntfy.sh has refused messages from web pages since 16 December 2026 (docs/relay.md).
for page in sorted((root / 'docs').glob('*/index.html')):
    text = page.read_text(encoding='utf-8')
    if 'ntfy' not in text:
        continue
    assert '<script src="../relay.js"></script>' in text, page.name + ': loads ../relay.js'
    assert "'https://ntfy.sh/' +" not in text, str(page.relative_to(root)) + ': sends to ntfy.sh directly; use window.HomeDeckRelay'
assert "window.FrameRelay = '';" in (app / 'relay.js').read_text(encoding='utf-8'), 'app/relay.js must stay empty in the repository'
