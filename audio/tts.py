r"""Bilingual CPU/ONNX TTS orchestrator for video16bit.

Routes episodes by language:
- `lang == "vi"` -> `VieNeu-TTS v3 Turbo` (`Vieneu(mode="v3turbo", precision="fp32")`, 48 kHz)
- `lang == "en"` -> `Kokoro-82M` (`kokoro_onnx.Kokoro`, 24 kHz resampled to 48 kHz)

All heavy ML/DSP libraries (`vieneu`, `kokoro_onnx`, `scipy`) are imported lazily
so this module and its unit tests run with Python stdlib alone on local devboxes.

CLI usage:
    python3 audio/tts.py \
      --episode-json <beats.json> \
      --meta <meta.json> \
      --out-dir <tts-dir> \
      --timing-out <timing.json> \
      [--kokoro-cache <dir>]
"""

from __future__ import annotations

import argparse
from array import array
import inspect
import json
import math
from pathlib import Path
import subprocess
import sys
from typing import Any, Callable, Iterable, Mapping
import wave


PAD_BEFORE = 0.25
PAD_AFTER = 0.45
TARGET_SAMPLE_RATE = 48000

DEFAULT_VI_VOICE = "Hải Đăng"
DEFAULT_EN_VOICE = "af_heart"
DEFAULT_KOKORO_LANG = "en-us"
DEFAULT_KOKORO_CACHE = Path.home() / ".cache" / "kokoro-v1.1"


def select_engine(lang: Any) -> str:
    """Route episode language code to the corresponding CPU/ONNX TTS engine."""
    if not isinstance(lang, str):
        raise ValueError(f"Unsupported TTS language: {lang!r}. Expected 'vi' or 'en'.")
    normalized = lang.strip().lower()
    if normalized == "vi":
        return "vieneu"
    if normalized == "en":
        return "kokoro"
    raise ValueError(f"Unsupported TTS language: {lang!r}. Expected 'vi' or 'en'.")


def _to_mono_floats(samples: Any) -> list[float]:
    """Normalize 1D/2D iterables or ndarray-like buffers to a 1D list of finite floats."""
    if samples is None:
        return []
    raw = samples.tolist() if hasattr(samples, "tolist") else list(samples)
    if not raw:
        return []

    first = raw[0]
    if isinstance(first, (list, tuple)):
        mono: list[float] = []
        for frame in raw:
            if not frame:
                mono.append(0.0)
                continue
            val = sum(float(ch) for ch in frame) / float(len(frame))
            mono.append(val if math.isfinite(val) else 0.0)
        return mono

    result: list[float] = []
    for sample in raw:
        val = float(sample)
        result.append(val if math.isfinite(val) else 0.0)
    return result


def resample_to_48k(
    samples: Iterable[float],
    orig_sr: int,
    target_sr: int = TARGET_SAMPLE_RATE,
) -> list[float]:
    """Resample mono float audio from `orig_sr` to `target_sr` (default 48 kHz).

    Uses `scipy.signal.resample_poly` when installed (CI environment) and falls
    back to pure-Python linear interpolation so local devbox tests run with
    stdlib only.
    """
    if not _is_positive_finite(orig_sr):
        raise ValueError(f"orig_sr must be a positive finite number, got {orig_sr!r}")
    if not _is_positive_finite(target_sr):
        raise ValueError(f"target_sr must be a positive finite number, got {target_sr!r}")

    src_sr = int(round(orig_sr))
    dst_sr = int(round(target_sr))
    if src_sr < 1:
        raise ValueError(f"orig_sr must round to at least 1 Hz, got {orig_sr!r}")
    if dst_sr < 1:
        raise ValueError(f"target_sr must round to at least 1 Hz, got {target_sr!r}")
    mono = _to_mono_floats(samples)
    if not mono or src_sr == dst_sr:
        return mono

    try:
        from scipy.signal import resample_poly  # type: ignore[import-not-found]

        divisor = math.gcd(dst_sr, src_sr)
        up = dst_sr // divisor
        down = src_sr // divisor
        resampled = resample_poly(mono, up, down)
        return [float(x) for x in resampled.tolist()]
    except ImportError:
        pass

    src_len = len(mono)
    out_len = max(1, int(round(src_len * dst_sr / src_sr)))
    if src_len == 1:
        return [mono[0]] * out_len

    scale = src_sr / float(dst_sr)
    last_idx = src_len - 1
    out: list[float] = []
    for i in range(out_len):
        pos = i * scale
        idx0 = int(pos)
        if idx0 >= last_idx:
            out.append(mono[last_idx])
        else:
            frac = pos - idx0
            out.append(mono[idx0] + (mono[idx0 + 1] - mono[idx0]) * frac)
    return out


def change_tempo(samples: Iterable[float], sample_rate: int, speed: float) -> list[float]:
    """Speed up (>1) or slow down (<1) mono audio with FFmpeg `atempo`, preserving pitch."""
    if not _is_positive_finite(speed):
        raise ValueError(f"speed must be a positive finite number, got {speed!r}")
    mono = _to_mono_floats(samples)
    if not mono or speed == 1.0:
        return mono

    # A single atempo filter accepts 0.5..100, so chain it for slower speeds.
    factors: list[float] = []
    remaining = float(speed)
    while remaining < 0.5:
        factors.append(0.5)
        remaining /= 0.5
    factors.append(remaining)

    pcm_format = ["-f", "f32le" if sys.byteorder == "little" else "f32be", "-ar", str(int(sample_rate)), "-ac", "1"]
    result = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-loglevel", "error",
            *pcm_format, "-i", "pipe:0",
            "-af", ",".join(f"atempo={f:.6f}" for f in factors),
            *pcm_format, "pipe:1",
        ],
        input=array("f", mono).tobytes(),
        capture_output=True,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg atempo failed: {result.stderr.decode('utf-8', 'replace').strip()}")
    return array("f", result.stdout).tolist()


def write_wav_16bit_mono(
    path: Path | str,
    samples: Iterable[float],
    sample_rate: int = TARGET_SAMPLE_RATE,
) -> int:
    """Write normalized float samples in [-1, 1] as 16-bit PCM mono WAV.

    Returns the exact number of PCM frames written.
    """
    if not _is_positive_finite(sample_rate) or int(round(sample_rate)) < 1:
        raise ValueError(f"sample_rate must be a positive finite number, got {sample_rate!r}")
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)

    mono = _to_mono_floats(samples)
    pcm = array("h")
    for s in mono:
        clamped = -1.0 if s < -1.0 else (1.0 if s > 1.0 else s)
        val = int(round(clamped * 32767.0))
        if val < -32768:
            val = -32768
        elif val > 32767:
            val = 32767
        pcm.append(val)

    if sys.byteorder == "big":
        pcm.byteswap()

    with wave.open(str(target), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(sample_rate))
        wf.writeframes(pcm.tobytes())

    return len(pcm)


class VieNeuAdapter:
    """Lazy wrapper around `vieneu.Vieneu(mode='v3turbo', precision='fp32')` (48 kHz)."""

    def __init__(
        self,
        voice: str | None = None,
        ref_audio: str | None = None,
        *,
        vieneu_cls: Any = None,
    ) -> None:
        if vieneu_cls is None:
            from vieneu import Vieneu as vieneu_cls  # type: ignore[import-not-found]

        cleaned_ref = ref_audio.strip() if isinstance(ref_audio, str) and ref_audio.strip() else None
        cleaned_voice = voice.strip() if isinstance(voice, str) and voice.strip() else None

        self.ref_audio: str | None = cleaned_ref
        self.voice: str | None = cleaned_voice if cleaned_voice is not None else (
            None if cleaned_ref is not None else DEFAULT_VI_VOICE
        )
        # Always enforce CPU fp32 precision to avoid int8 quantization instability.
        self._engine = vieneu_cls(mode="v3turbo", precision="fp32")

    def synthesize(
        self,
        text: str,
        *,
        voice: str | None = None,
        speed: float = 1.0,
        ref_audio: str | None = None,
    ) -> tuple[list[float], int]:
        eff_ref = (
            ref_audio.strip()
            if isinstance(ref_audio, str) and ref_audio.strip()
            else self.ref_audio
        )
        eff_voice = (
            voice.strip()
            if isinstance(voice, str) and voice.strip()
            else self.voice
        )
        if eff_ref is None and eff_voice is None:
            eff_voice = DEFAULT_VI_VOICE

        kwargs: dict[str, Any] = {}
        if eff_voice is not None:
            kwargs["voice"] = eff_voice
        if eff_ref is not None:
            kwargs["ref_audio"] = eff_ref

        raw = self._engine.infer(text, **kwargs)
        if (
            isinstance(raw, tuple)
            and len(raw) == 2
            and isinstance(raw[1], (int, float))
            and not isinstance(raw[1], bool)
        ):
            samples, sr = raw[0], raw[1]
        else:
            samples, sr = raw, TARGET_SAMPLE_RATE

        # VieNeu v3 Turbo has no speed control, so change the tempo of its output instead.
        resampled = resample_to_48k(samples, sr, TARGET_SAMPLE_RATE)
        return change_tempo(resampled, TARGET_SAMPLE_RATE, speed), TARGET_SAMPLE_RATE

    def __call__(
        self,
        text: str,
        *,
        voice: str | None = None,
        speed: float = 1.0,
        ref_audio: str | None = None,
    ) -> tuple[list[float], int]:
        return self.synthesize(text, voice=voice, speed=speed, ref_audio=ref_audio)


def _import_ensure_kokoro_models() -> Callable[..., tuple[Path, Path]]:
    try:
        from audio.download_kokoro_models import ensure_kokoro_models
    except ImportError:
        from download_kokoro_models import ensure_kokoro_models  # type: ignore[no-redef]
    return ensure_kokoro_models


class KokoroAdapter:
    """Lazy wrapper around `kokoro_onnx.Kokoro` (24 kHz resampled to 48 kHz)."""

    def __init__(
        self,
        voice: str | None = None,
        speed: float = 1.0,
        lang: str = DEFAULT_KOKORO_LANG,
        *,
        cache_dir: Path | str | None = None,
        model_path: Path | str | None = None,
        voices_path: Path | str | None = None,
        kokoro_cls: Any = None,
    ) -> None:
        if kokoro_cls is None:
            from kokoro_onnx import Kokoro as kokoro_cls  # type: ignore[import-not-found]

        if model_path is None or voices_path is None:
            ensure_models = _import_ensure_kokoro_models()
            resolved_model, resolved_voices = ensure_models(cache_dir or DEFAULT_KOKORO_CACHE)
            model_path = model_path or resolved_model
            voices_path = voices_path or resolved_voices

        self.voice: str = (
            voice.strip() if isinstance(voice, str) and voice.strip() else DEFAULT_EN_VOICE
        )
        self.speed: float = float(speed) if _is_positive_finite(speed) else 1.0
        self.lang: str = lang.strip() if isinstance(lang, str) and lang.strip() else DEFAULT_KOKORO_LANG
        self.model_path = Path(model_path)
        self.voices_path = Path(voices_path)
        self._engine = kokoro_cls(str(self.model_path), str(self.voices_path))

    def synthesize(
        self,
        text: str,
        *,
        voice: str | None = None,
        speed: float | None = None,
        ref_audio: str | None = None,
    ) -> tuple[list[float], int]:
        del ref_audio  # Kokoro uses bundled voice embeddings.
        eff_voice = (
            voice.strip() if isinstance(voice, str) and voice.strip() else self.voice
        )
        eff_speed = float(speed) if _is_positive_finite(speed) else self.speed
        samples, sr = self._engine.create(
            text,
            voice=eff_voice,
            speed=eff_speed,
            lang=self.lang,
        )
        return resample_to_48k(samples, sr, TARGET_SAMPLE_RATE), TARGET_SAMPLE_RATE

    def __call__(
        self,
        text: str,
        *,
        voice: str | None = None,
        speed: float | None = None,
        ref_audio: str | None = None,
    ) -> tuple[list[float], int]:
        return self.synthesize(text, voice=voice, speed=speed, ref_audio=ref_audio)


def _is_positive_finite(value: Any) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        and value > 0
    )


def _safe_non_negative_duration(value: Any) -> float:
    if (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        and value >= 0
    ):
        return float(value)
    return 0.0


def _safe_wav_filename(scene_id: str, beat_id: str) -> str:
    for label, part in (("scene id", scene_id), ("beat id", beat_id)):
        if (
            not isinstance(part, str)
            or not part.strip()
            or "/" in part
            or "\\" in part
            or ".." in part
        ):
            raise ValueError(f"Invalid {label} for WAV filename: {part!r}")
    return f"{scene_id}__{beat_id}.wav"


def _extract_beat_text(beat: Mapping[str, Any]) -> str:
    if "text" in beat:
        raw = beat["text"]
    elif "ttsText" in beat and beat["ttsText"] is not None:
        raw = beat["ttsText"]
    else:
        raw = beat.get("dialogue", "")
    return raw.strip() if isinstance(raw, str) else ""


def _invoke_synth_fn(
    synth_fn: Callable[..., Any],
    text: str,
    *,
    voice: str | None,
    speed: float,
    ref_audio: str | None,
    lang: str,
) -> list[float]:
    candidate_kwargs = {
        "voice": voice,
        "speed": speed,
        "ref_audio": ref_audio,
        "lang": lang,
    }
    try:
        sig = inspect.signature(synth_fn)
        params = sig.parameters
        accepts_var_kw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values())
        if accepts_var_kw:
            kwargs = candidate_kwargs
        else:
            kwargs = {
                k: v
                for k, v in candidate_kwargs.items()
                if k in params and params[k].kind != inspect.Parameter.POSITIONAL_ONLY
            }
    except (TypeError, ValueError):
        kwargs = {}

    raw = synth_fn(text, **kwargs) if kwargs else synth_fn(text)
    if (
        isinstance(raw, tuple)
        and len(raw) == 2
        and isinstance(raw[1], (int, float))
        and not isinstance(raw[1], bool)
    ):
        samples, sr = raw[0], raw[1]
    else:
        samples, sr = raw, TARGET_SAMPLE_RATE

    return resample_to_48k(samples, sr, TARGET_SAMPLE_RATE)


def _create_default_adapter(
    engine_name: str,
    *,
    voice: str | None,
    speed: float,
    ref_audio: str | None,
    kokoro_cache: Path | str | None,
) -> VieNeuAdapter | KokoroAdapter:
    if engine_name == "vieneu":
        return VieNeuAdapter(voice=voice, ref_audio=ref_audio)
    if engine_name == "kokoro":
        return KokoroAdapter(voice=voice, speed=speed, cache_dir=kokoro_cache)
    raise ValueError(f"Unknown TTS engine: {engine_name!r}")


def synthesize_episode_tts(
    meta: Mapping[str, Any] | None,
    episode_spec: Mapping[str, Any],
    out_dir: Path | str,
    synth_fn: Callable[..., Any] | None = None,
    *,
    kokoro_cache: Path | str | None = None,
    timing_out: Path | str | None = None,
) -> dict[str, Any]:
    """Synthesize per-beat 48 kHz mono WAV files and emit canonical `timing.json`.

    Beats with empty or whitespace-only dialogue skip TTS inference entirely,
    retain their exact `minDuration`, and emit `speechStart: None`,
    `speechEnd: None`, `wavFile: None`.
    """
    meta_map = meta or {}
    lang = meta_map.get("lang") or episode_spec.get("lang")
    engine_name = select_engine(lang)

    episode_slug = (
        meta_map.get("slug")
        or meta_map.get("episodeSlug")
        or episode_spec.get("episodeSlug")
        or "episode"
    )
    raw_fps = meta_map.get("fps") or episode_spec.get("fps") or 30
    fps = int(raw_fps) if _is_positive_finite(raw_fps) else 30

    meta_tts = meta_map.get("tts") if isinstance(meta_map.get("tts"), Mapping) else {}
    spec_tts = episode_spec.get("tts") if isinstance(episode_spec.get("tts"), Mapping) else {}

    voice = meta_tts.get("voice") or spec_tts.get("voice")
    raw_speed = meta_tts.get("speed") if meta_tts.get("speed") is not None else spec_tts.get("speed", 1.0)
    speed = float(raw_speed) if _is_positive_finite(raw_speed) else 1.0
    ref_audio = (
        meta_tts.get("refAudio")
        or meta_tts.get("ref_audio")
        or spec_tts.get("refAudio")
        or spec_tts.get("ref_audio")
    )

    out_path = Path(out_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    active_synth = synth_fn
    cursor = 0.0
    scenes_out: list[dict[str, Any]] = []

    for scene in episode_spec.get("scenes", []):
        scene_id = scene["id"]
        scene_start = round(cursor, 6)
        beats_out: list[dict[str, Any]] = []

        for beat in scene.get("beats", []):
            beat_id = beat["id"]
            start = round(cursor, 6)
            min_dur = _safe_non_negative_duration(beat.get("minDuration", 0.0))
            spoken_text = _extract_beat_text(beat)

            if not spoken_text:
                beat_duration = min_dur
                end = round(start + beat_duration, 6)
                speech_start: float | None = None
                speech_end: float | None = None
                wav_file: str | None = None
            else:
                if active_synth is None:
                    active_synth = _create_default_adapter(
                        engine_name,
                        voice=voice,
                        speed=speed,
                        ref_audio=ref_audio,
                        kokoro_cache=kokoro_cache,
                    )

                samples_48k = _invoke_synth_fn(
                    active_synth,
                    spoken_text,
                    voice=voice,
                    speed=speed,
                    ref_audio=ref_audio,
                    lang=str(lang).strip().lower(),
                )
                if not samples_48k:
                    raise RuntimeError(
                        f"TTS engine returned empty audio for scene={scene_id!r}, beat={beat_id!r}"
                    )

                wav_file = _safe_wav_filename(scene_id, beat_id)
                frame_count = write_wav_16bit_mono(
                    out_path / wav_file,
                    samples_48k,
                    TARGET_SAMPLE_RATE,
                )
                wav_duration = frame_count / float(TARGET_SAMPLE_RATE)
                padded_duration = wav_duration + PAD_BEFORE + PAD_AFTER
                beat_duration = max(min_dur, padded_duration)
                end = round(start + beat_duration, 6)
                speech_start = round(start + PAD_BEFORE, 6)
                speech_end = round(speech_start + wav_duration, 6)

            cursor = end
            beats_out.append(
                {
                    "id": beat_id,
                    "start": start,
                    "end": end,
                    "speechStart": speech_start,
                    "speechEnd": speech_end,
                    "wavFile": wav_file,
                }
            )

        scenes_out.append(
            {
                "id": scene_id,
                "start": scene_start,
                "end": round(cursor, 6),
                "beats": beats_out,
            }
        )

    timing: dict[str, Any] = {
        "episodeSlug": str(episode_slug),
        "fps": fps,
        "ttsEnabled": True,
        "totalDuration": round(cursor, 6),
        "scenes": scenes_out,
    }

    timing_path = Path(timing_out) if timing_out is not None else out_path / "timing.json"
    timing_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_timing = timing_path.with_name(f"{timing_path.name}.tmp")
    tmp_timing.write_text(
        json.dumps(timing, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    tmp_timing.replace(timing_path)

    return timing


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Synthesize bilingual CPU/ONNX TTS WAV clips and emit timing.json."
    )
    parser.add_argument(
        "--episode-json",
        required=True,
        help="Path to beat manifest JSON exported by exportBeatsForTts().",
    )
    parser.add_argument(
        "--meta",
        required=True,
        help="Path to episode meta.json (or meta-effective.json).",
    )
    parser.add_argument(
        "--out-dir",
        required=True,
        help="Output directory for 48 kHz mono 16-bit WAV clips.",
    )
    parser.add_argument(
        "--timing-out",
        required=True,
        help="Destination path for generated timing.json.",
    )
    parser.add_argument(
        "--kokoro-cache",
        default=str(DEFAULT_KOKORO_CACHE),
        help=f"Cache directory for Kokoro-82M ONNX model files (default: {DEFAULT_KOKORO_CACHE}).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)
    episode_spec = json.loads(Path(args.episode_json).read_text(encoding="utf-8"))
    meta = json.loads(Path(args.meta).read_text(encoding="utf-8"))

    timing = synthesize_episode_tts(
        meta,
        episode_spec,
        args.out_dir,
        kokoro_cache=args.kokoro_cache,
        timing_out=args.timing_out,
    )
    spoken_count = sum(
        1
        for scene in timing["scenes"]
        for beat in scene["beats"]
        if beat["wavFile"] is not None
    )
    print(
        f"[tts] episode={timing['episodeSlug']} spoken_beats={spoken_count} "
        f"total_duration={timing['totalDuration']:.3f}s timing={args.timing_out}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
