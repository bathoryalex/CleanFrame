#!/usr/bin/env python3
"""Build HomeDeck for Android TV / Google TV: dist/HomeDeck-<version>.apk.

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
DIST = ROOT / 'dist'
# A WebView widens the page to fit the 1920 px stage before main.js scales it, and then scales it for
# that width: the app shows zoomed in and runs off the screen. A fixed scale keeps the viewport the screen's.
VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no">'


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


def main():
    v, code = version()
    sdk, gradle = tools()
    www()
    key = keystore()
    env = dict(os.environ, ANDROID_HOME=sdk, ANDROID_SDK_ROOT=sdk)
    subprocess.run([gradle, '-p', str(PROJECT), '--no-daemon', '-q', 'assembleRelease',
                    '-PhdVersionName=' + v, '-PhdVersionCode=' + str(code),
                    '-PhdKeystore=' + key['store'], '-PhdKeyAlias=' + key['alias'],
                    '-PhdStorePassword=' + key['password'], '-PhdKeyPassword=' + key['password']], check=True, env=env)
    apk = PROJECT / 'app' / 'build' / 'outputs' / 'apk' / 'release' / 'app-release.apk'
    DIST.mkdir(exist_ok=True)
    out = DIST / ('HomeDeck-' + v + '.apk')
    shutil.copyfile(apk, out)
    print(out.relative_to(ROOT), out.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
