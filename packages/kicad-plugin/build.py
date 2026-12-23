"""Builds the ZIP file for the Plugin and Content Manager of KiCad, with its checksum.

python packages/kicad-plugin/build.py [folder]
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PARTS = (
    "metadata.json",
    "resources/icon.png",
    "plugins/*.json",
    "plugins/*.py",
    "plugins/*.txt",
    "plugins/icons/*.png",
)


def plugin_version() -> str:
    """The version that a release writes into the plugin."""
    source = (ROOT / "plugins/project_check.py").read_text(encoding="utf-8")
    return re.search(r'^VERSION = "([^"]+)"', source, re.MULTILINE).group(1)


def content(file: Path, version: str) -> bytes:
    """The bytes of a file in the package: the metadata with the version, and every text with the same line ends."""
    if file.name == "metadata.json":
        metadata = json.loads(file.read_text(encoding="utf-8"))
        metadata["versions"][0]["version"] = version
        return json.dumps(metadata, indent=2).encode()
    data = file.read_bytes()
    return data if file.suffix == ".png" else data.replace(b"\r\n", b"\n")


def build(folder: Path) -> Path:
    """Writes the package. The same files always give the same bytes."""
    version = plugin_version()
    folder.mkdir(parents=True, exist_ok=True)
    package = folder / f"boardreadyops-kicad-plugin-{version}.zip"
    files = sorted(file for part in PARTS for file in ROOT.glob(part))
    with zipfile.ZipFile(package, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in files:
            entry = zipfile.ZipInfo(file.relative_to(ROOT).as_posix(), date_time=(2020, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, content(file, version))
    digest = hashlib.sha256(package.read_bytes()).hexdigest()
    package.with_name(f"{package.name}.sha256").write_bytes(f"{digest}  {package.name}\n".encode())
    return package


if __name__ == "__main__":
    print(build(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist"))
