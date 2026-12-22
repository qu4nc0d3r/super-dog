"""Pinned Kokoro-82M ONNX model downloader with streaming SHA-256 verification.

Downloads `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the pinned
`thewh1teagle/kokoro-onnx` `model-files-v1.1` GitHub Release into a local cache
directory. Files are streamed to `.part` temporaries, verified against pinned
SHA-256 digests before atomic `os.replace`, and skipped on cache hits.

CLI usage:
    python3 audio/download_kokoro_models.py --cache-dir ~/.cache/kokoro-v1.1
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import http.client
import os
from pathlib import Path
import sys
import time
from typing import Callable, Mapping
import urllib.error
import urllib.request


CHUNK_SIZE = 1024 * 1024  # 1 MiB
DEFAULT_CACHE_DIR = Path.home() / ".cache" / "kokoro-v1.1"
USER_AGENT = "video16bit-kokoro-downloader/1.0"

KOKORO_FILES: dict[str, dict[str, str]] = {
    "kokoro-v1.0.onnx": {
        "url": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx",
        "sha256": "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a",
    },
    "voices-v1.0.bin": {
        "url": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin",
        "sha256": "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
    },
}


def verify_sha256(path: Path | str, expected: str) -> bool:
    """Return True iff `path` exists as a regular file matching `expected` SHA-256."""
    if not isinstance(expected, str) or not expected.strip():
        return False
    target = Path(path)
    if not target.is_file():
        return False

    digest = hashlib.sha256()
    with target.open("rb") as fh:
        while True:
            chunk = fh.read(CHUNK_SIZE)
            if not chunk:
                break
            digest.update(chunk)

    return hmac.compare_digest(digest.hexdigest().lower(), expected.strip().lower())


def _download_with_retry(
    url: str,
    dest_path: Path,
    expected_sha256: str,
    *,
    max_retries: int = 3,
    backoff_base: float = 1.5,
    timeout: int = 120,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> Path:
    """Download `url` to `<dest>.part`, verify SHA-256, and atomically move to `dest`."""
    if max_retries < 1:
        raise ValueError(f"max_retries must be >= 1, got {max_retries}")

    part_path = dest_path.with_name(f"{dest_path.name}.part")
    last_error: Exception | None = None

    for attempt in range(1, max_retries + 1):
        try:
            if part_path.exists():
                part_path.unlink()

            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp, part_path.open("wb") as out:
                while True:
                    chunk = resp.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    out.write(chunk)
                out.flush()

            if not verify_sha256(part_path, expected_sha256):
                raise ValueError(
                    f"SHA-256 checksum mismatch for {dest_path.name} downloaded from {url}"
                )

            os.replace(part_path, dest_path)
            return dest_path
        except (
            urllib.error.URLError,
            http.client.HTTPException,
            OSError,
            TimeoutError,
            ValueError,
        ) as exc:
            last_error = exc
            try:
                if part_path.exists():
                    part_path.unlink()
            except OSError:
                pass

            if attempt < max_retries:
                delay = backoff_base * (2 ** (attempt - 1))
                print(
                    f"[kokoro-download] attempt {attempt}/{max_retries} failed for "
                    f"{dest_path.name}: {exc}; retrying in {delay:.1f}s...",
                    file=sys.stderr,
                )
                sleep_fn(delay)

    raise RuntimeError(
        f"Failed to download and verify {dest_path.name} after {max_retries} attempts: {last_error}"
    ) from last_error


def ensure_kokoro_models(
    cache_dir: Path | str = DEFAULT_CACHE_DIR,
    *,
    files: Mapping[str, Mapping[str, str]] | None = None,
    max_retries: int = 3,
    backoff_base: float = 1.5,
    timeout: int = 120,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> tuple[Path, Path]:
    """Ensure both Kokoro ONNX model files exist in `cache_dir` and pass SHA-256.

    Returns `(model_path, voices_path)`.
    """
    cache_path = Path(cache_dir).expanduser().resolve()
    cache_path.mkdir(parents=True, exist_ok=True)

    spec = files if files is not None else KOKORO_FILES
    ordered_names = ("kokoro-v1.0.onnx", "voices-v1.0.bin")
    resolved: dict[str, Path] = {}

    for filename in ordered_names:
        if filename not in spec:
            raise KeyError(f"Missing required Kokoro asset spec: {filename}")
        entry = spec[filename]
        url = entry["url"]
        expected_sha256 = entry["sha256"]
        dest_path = cache_path / filename

        if verify_sha256(dest_path, expected_sha256):
            resolved[filename] = dest_path
            continue

        if dest_path.exists():
            print(
                f"[kokoro-download] cached {filename} failed SHA-256 verification; re-downloading...",
                file=sys.stderr,
            )

        resolved[filename] = _download_with_retry(
            url,
            dest_path,
            expected_sha256,
            max_retries=max_retries,
            backoff_base=backoff_base,
            timeout=timeout,
            sleep_fn=sleep_fn,
        )

    return resolved["kokoro-v1.0.onnx"], resolved["voices-v1.0.bin"]


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Download and SHA-256 verify pinned Kokoro-82M ONNX model files."
    )
    parser.add_argument(
        "--cache-dir",
        default=str(DEFAULT_CACHE_DIR),
        help=f"Directory to cache verified model files (default: {DEFAULT_CACHE_DIR})",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)
    model_path, voices_path = ensure_kokoro_models(args.cache_dir)
    print(f"Verified Kokoro model:  {model_path}")
    print(f"Verified Kokoro voices: {voices_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
