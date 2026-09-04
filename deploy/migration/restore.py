#!/usr/bin/env python3
"""Restore the encrypted full-site release to a fresh Ubuntu 22.04 x86_64 VPS.

The key is supplied separately. Existing installations are never overwritten.
Use --verify-only to inspect integrity without installing; --no-start is for QA.
"""
import argparse
import hashlib
import ipaddress
import json
import os
from pathlib import Path, PurePosixPath
import platform
import pwd
import re
import shutil
import sqlite3
import ssl
import subprocess
import tarfile
import tempfile
import time
import urllib.request
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
NODE = '/opt/deep-agg-runtime/bin/node'
BACKEND = Path('/opt/deep-agg')
FRONTEND = Path('/opt/deep-agg-frontend')
STATE = Path('/var/lib/deep-agg')
CONFIG = Path('/etc/deep-agg')
TARGETS = [BACKEND, FRONTEND, STATE, CONFIG, Path('/opt/deep-agg-runtime')]


def digest(path):
    result = hashlib.sha256()
    with Path(path).open('rb') as f:
        while block := f.read(1024 * 1024):
            result.update(block)
    return result.hexdigest()


def extract(archive, target):
    """Extract data first and symlinks last; never follow links from an archive."""
    links = []
    hardlinks = []
    seen = set()
    with tarfile.open(archive, 'r:gz') as tar:
        for member in tar:
            name = PurePosixPath(member.name)
            if name.is_absolute() or '..' in name.parts or str(name) in seen:
                raise ValueError('Unsafe or duplicate archive path')
            if name.parts[0] not in {'payload', 'manifest.json'}:
                raise ValueError('Unexpected archive root')
            seen.add(str(name))
            out = target.joinpath(*name.parts)
            if member.isdir():
                out.mkdir(parents=True, exist_ok=True)
            elif member.isfile():
                out.parent.mkdir(parents=True, exist_ok=True)
                with tar.extractfile(member) as src, out.open('xb') as dst:
                    shutil.copyfileobj(src, dst)
                os.chmod(out, member.mode & 0o777)
            elif member.issym():
                links.append((out, member.linkname))
            elif member.islnk():
                link = PurePosixPath(member.linkname)
                if link.is_absolute() or '..' in link.parts or link.parts[0] != 'payload':
                    raise ValueError('Unsafe hard-link target')
                hardlinks.append((out, target.joinpath(*link.parts)))
            else:
                raise ValueError('Unsupported archive member type')
    while hardlinks:
        pending = []
        for out, original in hardlinks:
            if not original.is_file() or original.is_symlink():
                pending.append((out, original))
                continue
            out.parent.mkdir(parents=True, exist_ok=True)
            os.link(original, out)
        if len(pending) == len(hardlinks):
            raise ValueError('Unresolved hard links')
        hardlinks = pending
    for out, link in links:
        out.parent.mkdir(parents=True, exist_ok=True)
        if Path(link).is_absolute():
            permitted = {
                target / 'payload/backend/var': '/var/lib/deep-agg/var',
                target / 'payload/backend/artifacts': '/var/lib/deep-agg/artifacts',
            }
            if permitted.get(out) != link:
                raise ValueError('Unexpected absolute symlink')
        elif not (out.parent / link).resolve().is_relative_to(target):
            raise ValueError('Symlink escapes snapshot')
        out.symlink_to(link)


def verify(target):
    manifest = json.loads((target / 'manifest.json').read_text())
    if manifest['format'] != 1:
        raise ValueError('Unsupported snapshot format')
    for record in manifest['files']:
        path = target / record['path']
        if 'symlink' in record:
            if not path.is_symlink() or os.readlink(path) != record['symlink']:
                raise ValueError('Symlink integrity failed: ' + record['path'])
        elif path.is_symlink() or path.stat().st_size != record['size'] or digest(path) != record['sha256']:
            raise ValueError('File integrity failed: ' + record['path'])
    for record in manifest['database_snapshots']:
        path = target / record['path']
        with sqlite3.connect(path.as_uri() + '?mode=ro', uri=True) as db:
            if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise ValueError('Database integrity failed')
            for table, expected in record['tables'].items():
                if expected is None:  # External-content virtual index, not data.
                    continue
                actual = db.execute('SELECT count(*) FROM "' + table.replace('"', '""') + '"').fetchone()[0]
                if actual != expected:
                    raise ValueError('Database row-count mismatch')
    print('Verified encrypted archive, all file hashes and all database snapshots.', flush=True)
    return manifest


def private_write(path, text, mode=0o600):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    os.chmod(path, mode)


def load_env(path):
    values = {}
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def update_env(path, changes):
    lines = path.read_text().splitlines() if path.exists() else []
    names = set(changes)
    lines = [l for l in lines if l.split('=', 1)[0].strip() not in names]
    lines += [key + '=' + value for key, value in changes.items()]
    private_write(path, '\n'.join(lines) + '\n')


def wait_http(url, process=None, timeout=90):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if process and process.poll() is not None:
            raise RuntimeError('Application exited; inspect the private restore log')
        try:
            with urllib.request.urlopen(url, timeout=3) as response:
                if response.status == 200:
                    return
        except (OSError, urllib.error.URLError):
            time.sleep(1)
    raise RuntimeError('Application did not become healthy: ' + url)


def run_as_app(command, env, cwd, log):
    return subprocess.Popen(['runuser', '-u', 'deepagg', '--'] + command,
                            env=env, cwd=cwd, stdout=log, stderr=subprocess.STDOUT,
                            start_new_session=True)


def stop(process):
    import signal
    if process.poll() is None:
        os.killpg(process.pid, signal.SIGTERM)
        try:
            process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()


def nginx_config(host):
    forwarding = '''proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 90s;'''
    routes = '\n'.join('    location ' + location + ' {\n        proxy_pass http://127.0.0.1:9201;\n        ' + forwarding + '\n    }'
                       for location in ['^~ /api/', '^~ /auth/', '= /admin', '^~ /admin/', '^~ /uploads/'])
    return '''server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name HOSTNAME;
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_name HOSTNAME;
    server_tokens off;
    client_max_body_size 10m;
    ssl_certificate /etc/nginx/ssl/deep-agg.crt;
    ssl_certificate_key /etc/nginx/ssl/deep-agg.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    location = /api/digikey/selftest {
        allow 127.0.0.1;
        allow ::1;
        deny all;
        proxy_pass http://127.0.0.1:9201;
    }
    location = /api/diag { return 404; }
    location ^~ /api/diag/ { return 404; }
ROUTES
    location / {
        proxy_pass http://127.0.0.1:3000;
        FORWARDING
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
'''.replace('HOSTNAME', host).replace('ROUTES', routes).replace('FORWARDING', forwarding)


def install(target, manifest, url, no_start, logdir):
    payload = target / 'payload'
    destinations = {'backend': BACKEND, 'frontend': FRONTEND, 'state': STATE,
                    'config': CONFIG, 'runtime': Path('/opt/deep-agg-runtime')}
    for name, dest in destinations.items():
        shutil.move(str(payload / name), str(dest))
    # Host originals are retained privately for reference; do not apply unrelated host config.
    shutil.move(str(payload / 'host'), str(CONFIG / 'original-host-config'))
    shutil.copy2(target / 'manifest.json', CONFIG / 'snapshot-manifest.json')
    for binary in ['npm', 'npx']:
        link = Path('/opt/deep-agg-runtime/bin') / binary
        link.symlink_to('../lib/node_modules/npm/bin/' + ('npm-cli.js' if binary == 'npm' else 'npx-cli.js'))
    # Extraction is private by default. The root-owned runtime must be readable
    # and traversable by the unprivileged service account, without being writable.
    for folder, dirs, files in os.walk('/opt/deep-agg-runtime'):
        os.chmod(folder, 0o755)
        for name in files:
            path = Path(folder) / name
            if not path.is_symlink():
                os.chmod(path, (path.stat().st_mode & 0o755) | 0o644)

    try:
        pwd.getpwnam('deepagg')
    except KeyError:
        subprocess.run(['useradd', '--system', '--home-dir', str(STATE), '--shell', '/usr/sbin/nologin', 'deepagg'], check=True)
    Path('/var/log/deep-agg').mkdir(exist_ok=True)
    (BACKEND / '.adminjs').mkdir(exist_ok=True)
    # Both applications listen only on loopback; only Nginx is exposed.
    server = BACKEND / 'server.js'
    before = server.read_text()
    old = "app.listen(PORT, '0.0.0.0',"
    if before.count(old) != 1:
        raise RuntimeError('Unexpected backend listen statement; do not guess a patch')
    server.write_text(before.replace(old, "app.listen(PORT, '127.0.0.1',"))
    overrides = {'NODE_ENV': 'production', 'PORT': '9201', 'DATA_DIR': str(STATE / 'var'),
                 'RATES_FILE_PATH': str(STATE / 'rates.json'),
                 'DEEP_AGG_ARTIFACTS_DIR': str(STATE / 'artifacts'),
                 'SESSION_COOKIE_SECURE': '1', 'BEHIND_PROXY': '1', 'BASE_URL': url}
    update_env(CONFIG / 'deep-agg.env', overrides)
    shutil.copy2(CONFIG / 'deep-agg.env', BACKEND / '.env')
    update_env(FRONTEND / '.env.local', {'NEXT_PUBLIC_SITE_URL': url, 'API_BASE_URL': 'http://127.0.0.1:9201'})
    for root in [BACKEND, FRONTEND, STATE, Path('/var/log/deep-agg')]:
        subprocess.run(['chown', '-R', 'deepagg:deepagg', str(root)], check=True)
    subprocess.run(['chgrp', '-R', 'deepagg', str(CONFIG)], check=True)
    os.chmod(CONFIG, 0o750)
    os.chmod(CONFIG / 'deep-agg.env', 0o640)

    env = dict(os.environ, **load_env(CONFIG / 'deep-agg.env'))
    env['PATH'] = '/opt/deep-agg-runtime/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'
    env['HOME'] = str(STATE)
    env['NEXT_TELEMETRY_DISABLED'] = '1'
    with (logdir / 'backend-build.log').open('w') as backend_log:
        backend = run_as_app([NODE, 'server.js'], env, BACKEND, backend_log)
        try:
            wait_http('http://127.0.0.1:9201/api/health', backend)
            # NEXT_PUBLIC_* is baked into the build. Rebuild against the new origin,
            # using the exact bundled dependencies and the restored local API.
            buildenv = {k:v for k,v in os.environ.items() if k in ['LANG','TERM']}
            buildenv.update({'PATH': env['PATH'], 'HOME': str(STATE), 'NODE_ENV': 'production',
                             'NEXT_TELEMETRY_DISABLED': '1', 'NEXT_PUBLIC_SITE_URL': url,
                             'API_BASE_URL': 'http://127.0.0.1:9201'})
            print('Rebuilding the frontend for the new public URL using bundled dependencies...', flush=True)
            with (logdir / 'frontend-build.log').open('w') as build_log:
                build = run_as_app([NODE, 'node_modules/next/dist/bin/next', 'build'], buildenv, FRONTEND, build_log)
                try:
                    code = build.wait(timeout=1800)
                finally:
                    stop(build)
                if code != 0:
                    raise RuntimeError('Frontend build failed; see private frontend-build.log')
        finally:
            stop(backend)

    units = CONFIG / 'original-host-config/etc/systemd/system'
    for source in units.iterdir():
        dest = Path('/etc/systemd/system') / source.name
        if source.is_dir():
            shutil.copytree(source, dest)
        else:
            text = source.read_text().replace('/usr/bin/node', NODE)
            text = text.replace('/usr/bin/npm start -- -p 3000', NODE + ' /opt/deep-agg-frontend/node_modules/next/dist/bin/next start -p 3000 --hostname 127.0.0.1')
            private_write(dest, text, 0o644)
    # Retained currency/translation timers use the same data and credentials.
    host = urlparse(url).hostname
    try:
        ipaddress.ip_address(host)
        san = 'IP:' + host
    except ValueError:
        san = 'DNS:' + host
    sslpath = Path('/etc/nginx/ssl')
    sslpath.mkdir(mode=0o700, exist_ok=True)
    subprocess.run(['openssl', 'req', '-x509', '-nodes', '-newkey', 'rsa:3072', '-days', '90',
                    '-keyout', str(sslpath / 'deep-agg.key'), '-out', str(sslpath / 'deep-agg.crt'),
                    '-subj', '/CN=' + host, '-addext', 'subjectAltName=' + san],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.chmod(sslpath / 'deep-agg.key', 0o600)
    private_write(Path('/etc/nginx/sites-available/deep-agg'), nginx_config(host), 0o644)
    default = Path('/etc/nginx/sites-enabled/default')
    if default.is_symlink():
        default.unlink()
    Path('/etc/nginx/sites-enabled/deep-agg').symlink_to('/etc/nginx/sites-available/deep-agg')
    subprocess.run(['nginx', '-t'], check=True)
    if not no_start:
        subprocess.run(['systemctl', 'daemon-reload'], check=True)
        subprocess.run(['systemctl', 'enable', '--now', 'deep-agg.service', 'deep-agg-ui.service',
                        'deep-agg-rates.timer', 'deep-agg-translation.timer', 'nginx.service'], check=True)
        subprocess.run(['systemctl', 'reload', 'nginx'], check=True)
        wait_http('http://127.0.0.1:9201/api/health')
        wait_http('http://127.0.0.1:3000')
        with urllib.request.urlopen('https://127.0.0.1/api/health', context=ssl._create_unverified_context()) as response:
            if response.status != 200:
                raise RuntimeError('HTTPS proxy health check failed')
    result = {'snapshot_utc': manifest['created_utc'], 'public_url': url,
              'files_verified': len(manifest['files']), 'databases_verified': len(manifest['database_snapshots']),
              'started': not no_start, 'tls': 'temporary self-signed; replace before public cutover',
              'application_changes': ['loopback backend bind', 'new origin environment and frontend build']}
    private_write(CONFIG / 'restore-result.json', json.dumps(result, indent=2) + '\n')
    print(json.dumps(result), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--key-file', required=True, type=Path)
    parser.add_argument('--bundle', type=Path, help='Use a previously downloaded encrypted release asset')
    parser.add_argument('--public-url', help='New HTTPS origin, e.g. https://parts.example.com')
    parser.add_argument('--verify-only', action='store_true')
    parser.add_argument('--no-start', action='store_true', help='Install and build, but do not start systemd (QA only)')
    args = parser.parse_args()
    if os.geteuid() != 0:
        parser.error('Run as root so recovered secrets are protected')
    if not args.key_file.is_file():
        parser.error('Recovery key file not found')
    os.umask(0o077)
    if not args.verify_only:
        origin = urlparse(args.public_url or '')
        if origin.scheme != 'https' or not origin.hostname or origin.username or origin.password or origin.port or origin.path not in ['', '/'] or origin.query or origin.fragment or not re.fullmatch(r'[A-Za-z0-9.-]+', origin.hostname):
            parser.error('--public-url must be an HTTPS origin without a path or port')
        args.public_url = args.public_url.rstrip('/')
        osinfo = Path('/etc/os-release').read_text()
        if platform.machine() != 'x86_64' or 'ID=ubuntu\n' not in osinfo or 'VERSION_ID="22.04"' not in osinfo:
            parser.error('This snapshot is verified for Ubuntu 22.04 x86_64')
        for executable in ['gpg', 'nginx', 'openssl', 'runuser', 'useradd']:
            if not shutil.which(executable):
                parser.error('Install the documented OS packages first: missing ' + executable)
        if not args.no_start and not shutil.which('systemctl'):
            parser.error('Normal installation requires a VPS running systemd')
        existing = [str(p) for p in TARGETS if p.exists() or p.is_symlink()]
        existing += [str(p) for p in Path('/etc/systemd/system').glob('deep-agg*')]
        existing += [str(p) for p in Path('/etc/nginx/sites-enabled').iterdir() if p.name != 'default']
        if Path('/etc/nginx/sites-available/deep-agg').exists():
            existing.append('/etc/nginx/sites-available/deep-agg')
        if existing:
            parser.error('Fresh VPS required; refusing to overwrite: ' + ', '.join(existing))
        if shutil.disk_usage('/').free < 6 * 1024**3:
            parser.error('At least 6 GiB of free disk is required')
    metadata = json.loads((HERE / 'snapshot.json').read_text())
    logdir = Path(tempfile.mkdtemp(prefix='deep-agg-restore-', dir='/var/tmp'))
    os.chmod(logdir, 0o700)
    print('Private work directory: ' + str(logdir), flush=True)
    with tempfile.TemporaryDirectory(prefix='payload-', dir=logdir) as temporary:
        work = Path(temporary)
        bundle = args.bundle
        if bundle is None:
            bundle = work / metadata['asset']
            print('Downloading the encrypted full-site release...', flush=True)
            with urllib.request.urlopen(metadata['url'], timeout=120) as src, bundle.open('wb') as out:
                shutil.copyfileobj(src, out)
        if digest(bundle) != metadata['sha256']:
            raise ValueError('Encrypted archive SHA-256 mismatch; nothing installed')
        gnupg = work / 'gnupg'
        gnupg.mkdir(mode=0o700)
        archive = work / 'snapshot.tar.gz'
        subprocess.run(['gpg', '--homedir', str(gnupg), '--batch', '--pinentry-mode', 'loopback',
                        '--no-symkey-cache', '--passphrase-file', str(args.key_file.resolve()),
                        '--output', str(archive), '--decrypt', str(bundle.resolve())], check=True)
        recovered = work / 'recovered'
        recovered.mkdir(mode=0o700)
        extract(archive, recovered)
        manifest = verify(recovered)
        if args.verify_only:
            print('Verification complete. No application was installed.', flush=True)
            return
        try:
            install(recovered, manifest, args.public_url, args.no_start, logdir)
        except BaseException:
            print('Restore incomplete. Existing production was not touched. Logs: ' + str(logdir), flush=True)
            print('Do not cut over DNS. Use a fresh VPS or inspect the partially installed files before retrying.', flush=True)
            raise
    print('Restore finished. Keep the recovery key separate from the repository.', flush=True)


if __name__ == '__main__':
    main()
