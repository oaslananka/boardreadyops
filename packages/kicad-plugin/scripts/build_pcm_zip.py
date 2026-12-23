"""Build a KiCad Plugin and Content Manager ZIP for the BoardReadyOps plugin."""

from __future__ import annotations

import argparse
import hashlib
import json
import zipfile
from pathlib import Path

PLUGIN_ROOT = Path(__file__).resolve().parents[1]
METADATA_PATH = PLUGIN_ROOT / "metadata.json"
DEFAULT_OUTPUT_DIR = PLUGIN_ROOT / "dist"

INCLUDE_PATHS = [
    Path("metadata.json"),
    Path("resources/icon.png"),
    Path("plugins/plugin.json"),
    Path("plugins/boardreadyops_check.py"),
    Path("plugins/boardreadyops_backend.py"),
    Path("plugins/requirements.txt"),
    Path("plugins/icons/check-light-24.png"),
    Path("plugins/icons/check-light-48.png"),
    Path("plugins/icons/check-dark-24.png"),
    Path("plugins/icons/check-dark-48.png"),
]


def read_metadata() -> dict[str, object]:
    """Load package metadata."""
    return json.loads(METADATA_PATH.read_text(encoding="utf-8"))


def version_from_metadata(metadata: dict[str, object]) -> str:
    """Return the first declared package version."""
    versions = metadata.get("versions")
    if not isinstance(versions, list) or not versions:
        raise ValueError("metadata.json must contain at least one version")
    first = versions[0]
    if not isinstance(first, dict) or not isinstance(first.get("version"), str):
        raise ValueError("metadata.json version entry is invalid")
    return first["version"]


def output_zip_path(output_dir: Path, version: str) -> Path:
    """Return the output ZIP path."""
    return output_dir / f"boardreadyops-kicad-plugin-{version}.zip"


def checksum_path(zip_path: Path) -> Path:
    """Return the checksum file path for a ZIP."""
    return zip_path.with_suffix(zip_path.suffix + ".sha256")


def sha256_bytes(data: bytes) -> str:
    """Return a hex SHA-256 digest."""
    return hashlib.sha256(data).hexdigest()


def file_sha256(path: Path) -> str:
    """Return the SHA-256 digest of a file."""
    return sha256_bytes(path.read_bytes())


def add_file(archive: zipfile.ZipFile, source: Path, arcname: str) -> None:
    """Add a file to the ZIP with a stable timestamp."""
    info = zipfile.ZipInfo(arcname)
    info.date_time = (2020, 1, 1, 0, 0, 0)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.create_system = 3
    info.external_attr = 0o644 << 16
    archive.writestr(info, source.read_bytes())


def build_zip(output_dir: Path) -> tuple[Path, Path]:
    """Build the PCM ZIP and its SHA-256 checksum file."""
    metadata = read_metadata()
    version = version_from_metadata(metadata)
    output_dir.mkdir(parents=True, exist_ok=True)
    zip_path = output_zip_path(output_dir, version)
    for relative in INCLUDE_PATHS:
        source = PLUGIN_ROOT / relative
        if not source.is_file():
            raise FileNotFoundError(f"Missing required package file: {relative}")

    with zipfile.ZipFile(zip_path, "w") as archive:
        for relative in INCLUDE_PATHS:
            add_file(archive, PLUGIN_ROOT / relative, relative.as_posix())

    digest = file_sha256(zip_path)
    checksum = checksum_path(zip_path)
    checksum.write_text(f"{digest}  {zip_path.name}\n", encoding="utf-8")
    return zip_path, checksum


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output-dir",
        default=str(DEFAULT_OUTPUT_DIR),
        help="Directory where the ZIP and checksum are written.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    """CLI entry point."""
    args = parse_args(argv)
    zip_path, checksum = build_zip(Path(args.output_dir))
    print(zip_path)
    print(checksum)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
