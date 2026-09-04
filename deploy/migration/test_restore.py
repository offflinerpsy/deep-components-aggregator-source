"""Archive safety checks. Run: python3 -B -m unittest discover -s deploy/migration."""
import importlib.util
import io
from pathlib import Path
import tarfile
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('restore', Path(__file__).with_name('restore.py'))
restore = importlib.util.module_from_spec(spec)
spec.loader.exec_module(restore)


class ArchiveTests(unittest.TestCase):
    def unpack(self, members):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        root = Path(self.directory.name)
        archive = root / 'test.tar.gz'
        with tarfile.open(archive, 'w:gz') as tar:
            for name, kind, value in members:
                item = tarfile.TarInfo(name)
                item.type = kind
                if kind == tarfile.REGTYPE:
                    data = value.encode()
                    item.size = len(data)
                    tar.addfile(item, io.BytesIO(data))
                else:
                    item.linkname = value
                    tar.addfile(item)
        out = root / 'out'
        out.mkdir()
        restore.extract(archive, out)
        return out

    def test_regular_file(self):
        out = self.unpack([('payload/backend/server.js', tarfile.REGTYPE, 'content')])
        self.assertEqual((out / 'payload/backend/server.js').read_text(), 'content')

    def test_hardlink_to_verified_data(self):
        out = self.unpack([('payload/a', tarfile.REGTYPE, 'content'),
                           ('payload/b', tarfile.LNKTYPE, 'payload/a')])
        self.assertEqual((out / 'payload/a').stat().st_ino, (out / 'payload/b').stat().st_ino)

    def test_relative_symlink(self):
        out = self.unpack([('payload/a', tarfile.REGTYPE, 'content'),
                           ('payload/b', tarfile.SYMTYPE, 'a')])
        self.assertEqual((out / 'payload/b').read_text(), 'content')

    def test_permitted_state_link(self):
        out = self.unpack([('payload/backend/var', tarfile.SYMTYPE, '/var/lib/deep-agg/var')])
        self.assertTrue((out / 'payload/backend/var').is_symlink())

    def test_parent_traversal(self):
        with self.assertRaises(ValueError):
            self.unpack([('../outside', tarfile.REGTYPE, 'bad')])

    def test_absolute_member(self):
        with self.assertRaises(ValueError):
            self.unpack([('/etc/unsafe', tarfile.REGTYPE, 'bad')])

    def test_duplicate_member(self):
        with self.assertRaises(ValueError):
            self.unpack([('payload/a', tarfile.REGTYPE, 'one'), ('payload/a', tarfile.REGTYPE, 'two')])

    def test_symlink_escape(self):
        with self.assertRaises(ValueError):
            self.unpack([('payload/a', tarfile.SYMTYPE, '../../outside')])

    def test_absolute_symlink_escape(self):
        with self.assertRaises(ValueError):
            self.unpack([('payload/a', tarfile.SYMTYPE, '/etc')])

    def test_hardlink_escape(self):
        with self.assertRaises(ValueError):
            self.unpack([('payload/a', tarfile.LNKTYPE, '../outside')])

    def test_hardlink_to_unavailable_data(self):
        with self.assertRaises(ValueError):
            self.unpack([('payload/a', tarfile.LNKTYPE, 'payload/missing')])


if __name__ == '__main__':
    unittest.main()
