#!/usr/bin/env python3
"""Build HomeDeck for Android TV / Google TV: dist/HomeDeck-<version>.apk, and HomeDeck Live TV for phones
and tablets: dist/HomeDeck-LiveTV-<version>.apk (the same app with android/web/mobile.js: only Live TV and
its settings, by touch). `--only tv` or `--only mobile` builds one of them.

The web app is the same as the Samsung widget's (the files write_widget_archive packs, private
fonts from .local/ included), with android/web/device.js in place of app/device.js and
android/web/android.js loaded before fork.js. The Android SDK and Gradle are looked for in
.local/android/ (sdk/, gradle-*/) unless ANDROID_HOME and GRADLE are set. The signing key is made
once in .local/android/ and reused, so a new APK installs over the last one; it is never committed.
"""
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
from font_assets import write_widget_archive  # noqa: E402

LOCAL = ROOT / '.local' / 'android'
PROJECT = ROOT / 'android'
WWW = PROJECT / 'app' / 'src' / 'main' / 'assets' / 'www'
MOBILE_WWW = PROJECT / 'app' / 'src' / 'mobile' / 'assets' / 'www'
DIST = ROOT / 'dist'
# A WebView widens the page to fit the 1920 px stage before main.js scales it, and then scales it for
# that width: the app shows zoomed in and runs off the screen. A fixed scale keeps the viewport the screen's.
VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no">'
MOBILE_HEAD = '<style>.home,.bg{visibility:hidden!important}</style>'


def version():
    v = json.loads((ROOT / 'package.json').read_text())['version']
    m = re.fullmatch(r'(\d+)\.(\d+)\.(\d+)', v)
    if not m:
        raise SystemExit('package.json version is not x.y.z: ' + v)
    a, b, c = (int(x) for x in m.groups())
    return v, a * 10000 + b * 100 + c


def www():
    if WWW.exists():
        shutil.rmtree(WWW)
    WWW.mkdir(parents=True)
    with tempfile.TemporaryDirectory() as tmp:
        archive = Path(tmp) / 'app.zip'
        write_widget_archive(archive)
        with zipfile.ZipFile(archive) as z:
            z.extractall(WWW)
    (WWW / 'config.xml').unlink(missing_ok=True)
    shutil.copyfile(PROJECT / 'web' / 'device.js', WWW / 'device.js')
    shutil.copyfile(PROJECT / 'web' / 'android.js', WWW / 'android.js')
    index = WWW / 'index.html'
    html = index.read_text()
    tag = '<script src="fork.js"></script>'
    if html.count(tag) != 1:
        raise SystemExit('index.html: fork.js script tag not found once')
    html, n = re.subn(r'<meta name="viewport"[^>]*>', VIEWPORT, html)
    if n != 1:
        raise SystemExit('index.html: viewport meta not found once')
    index.write_text(html.replace(tag, '<script src="android.js"></script>\n' + tag))
    # The phone app: the same files, its own index.html with mobile.js after android.js (it takes the
    # place of the main one in that APK) and mobile.js.
    if MOBILE_WWW.exists():
        shutil.rmtree(MOBILE_WWW)
    MOBILE_WWW.mkdir(parents=True)
    shutil.copyfile(PROJECT / 'web' / 'mobile.js', MOBILE_WWW / 'mobile.js')
    # No Home in it, not even drawn for the moment before the scripts run (MOBILE_HEAD, in <head>).
    mhtml = index.read_text()
    if mhtml.count('</head>') != 1:
        raise SystemExit('index.html: </head> not found once')
    mhtml = mhtml.replace('</head>', MOBILE_HEAD + '\n</head>')
    (MOBILE_WWW / 'index.html').write_text(mhtml.replace('<script src="android.js"></script>', '<script src="android.js"></script>\n<script src="mobile.js"></script>'))


def keystore():
    LOCAL.mkdir(parents=True, exist_ok=True)
    store, props = LOCAL / 'homedeck-release.jks', LOCAL / 'signing.json'
    if store.exists() and props.exists():
        return json.loads(props.read_text()) | {'store': str(store)}
    password = secrets.token_urlsafe(24)
    subprocess.run(['keytool', '-genkeypair', '-keystore', str(store), '-storetype', 'PKCS12', '-alias', 'homedeck',
                    '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000', '-dname', 'CN=HomeDeck',
                    '-storepass', password, '-keypass', password], check=True, stdout=subprocess.DEVNULL)
    props.write_text(json.dumps({'alias': 'homedeck', 'password': password}))
    os.chmod(props, 0o600)
    return {'alias': 'homedeck', 'password': password, 'store': str(store)}


def tools():
    sdk = os.environ.get('ANDROID_HOME') or str(LOCAL / 'sdk')
    gradle = os.environ.get('GRADLE')
    if not gradle:
        found = sorted(LOCAL.glob('gradle-*/bin/gradle'))
        gradle = str(found[-1]) if found else shutil.which('gradle')
    if not gradle or not Path(sdk).is_dir():
        raise SystemExit('Android SDK or Gradle missing: see docs/android.md (Building).')
    return sdk, gradle


APPS = {'tv': 'HomeDeck-', 'mobile': 'HomeDeck-LiveTV-'}


def mobile_build():
    """The phone app's own build number (android/mobile-build), raised for each of its releases."""
    return (PROJECT / 'mobile-build').read_text().strip()


def main():
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    flavors = [only] if only else list(APPS)
    v, code = version()
    sdk, gradle = tools()
    www()
    key = keystore()
    env = dict(os.environ, ANDROID_HOME=sdk, ANDROID_SDK_ROOT=sdk)
    subprocess.run([gradle, '-p', str(PROJECT), '--no-daemon', '-q'] + ['assemble' + f.capitalize() + 'Release' for f in flavors] + [
                    '-PhdVersionName=' + v, '-PhdVersionCode=' + str(code), '-PhdMobileBuild=' + mobile_build(),
                    '-PhdKeystore=' + key['store'], '-PhdKeyAlias=' + key['alias'],
                    '-PhdStorePassword=' + key['password'], '-PhdKeyPassword=' + key['password']], check=True, env=env)
    DIST.mkdir(exist_ok=True)
    for f in flavors:
        apk = PROJECT / 'app' / 'build' / 'outputs' / 'apk' / f / 'release' / ('app-' + f + '-release.apk')
        out = DIST / (APPS[f] + v + ('-m' + mobile_build() if f == 'mobile' else '') + '.apk')
        shutil.copyfile(apk, out)
        print(out.relative_to(ROOT), out.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
