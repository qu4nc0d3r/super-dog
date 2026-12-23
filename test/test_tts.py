import contextlib
import hashlib
import http.server
import io
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import types
import unittest
from unittest import mock
import wave


REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


class TestTtsPipeline(unittest.TestCase):
    def test_select_engine_routes_by_lang(self):
        from audio.tts import select_engine

        self.assertEqual(select_engine("vi"), "vieneu")
        self.assertEqual(select_engine("VI"), "vieneu")
        self.assertEqual(select_engine("en"), "kokoro")
        self.assertEqual(select_engine("EN"), "kokoro")

        for bad_lang in ("fr", "ja", "", "   ", None):
            with self.assertRaises(ValueError):
                select_engine(bad_lang)

    def test_verify_sha256_accepts_match_and_rejects_corruption(self):
        from audio.download_kokoro_models import KOKORO_FILES, verify_sha256

        self.assertIn("kokoro-v1.0.onnx", KOKORO_FILES)
        self.assertIn("voices-v1.0.bin", KOKORO_FILES)
        self.assertEqual(
            KOKORO_FILES["kokoro-v1.0.onnx"]["url"],
            "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx",
        )
        self.assertEqual(
            KOKORO_FILES["kokoro-v1.0.onnx"]["sha256"],
            "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a",
        )
        self.assertEqual(
            KOKORO_FILES["voices-v1.0.bin"]["url"],
            "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin",
        )
        self.assertEqual(
            KOKORO_FILES["voices-v1.0.bin"]["sha256"],
            "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
        )

        with tempfile.TemporaryDirectory() as tmp:
            sample_path = Path(tmp) / "model.bin"
            payload = b"kokoro-onnx-test-payload-v1.1"
            sample_path.write_bytes(payload)
            digest = hashlib.sha256(payload).hexdigest()

            self.assertTrue(verify_sha256(sample_path, digest))
            self.assertTrue(verify_sha256(sample_path, digest.upper()))

            # Tamper with file content -> must fail verification.
            sample_path.write_bytes(payload + b"corrupted")
            self.assertFalse(verify_sha256(sample_path, digest))

            # Missing file -> must return False rather than raising.
            self.assertFalse(verify_sha256(Path(tmp) / "does-not-exist.bin", digest))

    def test_synthesize_episode_stretches_beat_with_exact_padding(self):
        from audio.tts import (
            PAD_AFTER,
            PAD_BEFORE,
            TARGET_SAMPLE_RATE,
            synthesize_episode_tts,
        )

        self.assertEqual(PAD_BEFORE, 0.25)
        self.assertEqual(PAD_AFTER, 0.45)
        self.assertEqual(TARGET_SAMPLE_RATE, 48000)

        meta = {
            "slug": "tattoo-ink-skin",
            "lang": "vi",
            "fps": 30,
            "tts": {
                "enabled": True,
                "voice": "Hải Đăng",
                "speed": 1.0,
                "refAudio": None,
            },
        }
        episode_spec = {
            "episodeSlug": "tattoo-ink-skin",
            "lang": "vi",
            "fps": 30,
            "tts": meta["tts"],
            "scenes": [
                {
                    "id": "immune-response",
                    "beats": [
                        {
                            "id": "hour-2",
                            "text": "Cơ thể coi mực xăm là kẻ xâm nhập.",
                            "minDuration": 3.0,
                        }
                    ],
                }
            ],
        }

        calls = []

        def fake_synth(text):
            calls.append(text)
            # 4.0 seconds @ 48 kHz
            n = 48000 * 4
            samples = [0.25 * math.sin(2.0 * math.pi * 440.0 * i / 48000.0) for i in range(n)]
            return samples, 48000

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "tts"
            timing = synthesize_episode_tts(meta, episode_spec, out_dir, synth_fn=fake_synth)

            self.assertEqual(calls, ["Cơ thể coi mực xăm là kẻ xâm nhập."])
            self.assertEqual(timing["episodeSlug"], "tattoo-ink-skin")
            self.assertEqual(timing["fps"], 30)
            self.assertTrue(timing["ttsEnabled"])
            self.assertAlmostEqual(timing["totalDuration"], 4.7, places=6)

            scene = timing["scenes"][0]
            self.assertEqual(scene["id"], "immune-response")
            self.assertAlmostEqual(scene["start"], 0.0, places=6)
            self.assertAlmostEqual(scene["end"], 4.7, places=6)

            beat = scene["beats"][0]
            self.assertEqual(beat["id"], "hour-2")
            self.assertAlmostEqual(beat["start"], 0.0, places=6)
            self.assertAlmostEqual(beat["end"], 4.7, places=6)
            self.assertAlmostEqual(beat["end"] - beat["start"], 4.7, places=6)
            self.assertAlmostEqual(beat["speechStart"], beat["start"] + 0.25, places=6)
            self.assertAlmostEqual(beat["speechEnd"], beat["start"] + 4.25, places=6)
            self.assertEqual(beat["wavFile"], "immune-response__hour-2.wav")

            wav_path = out_dir / beat["wavFile"]
            self.assertTrue(wav_path.is_file())
            with wave.open(str(wav_path), "rb") as wf:
                self.assertEqual(wf.getnchannels(), 1)
                self.assertEqual(wf.getsampwidth(), 2)
                self.assertEqual(wf.getframerate(), 48000)
                self.assertEqual(wf.getnframes(), 48000 * 4)

            timing_file = out_dir / "timing.json"
            self.assertTrue(timing_file.is_file())
            self.assertEqual(json.loads(timing_file.read_text(encoding="utf-8")), timing)

    def test_empty_dialogue_transition_beat_skips_tts(self):
        from audio.tts import synthesize_episode_tts

        meta = {
            "slug": "transition-test",
            "lang": "en",
            "fps": 30,
            "tts": {"enabled": True, "voice": "af_heart", "speed": 1.0, "refAudio": None},
        }
        episode_spec = {
            "episodeSlug": "transition-test",
            "lang": "en",
            "fps": 30,
            "tts": meta["tts"],
            "scenes": [
                {
                    "id": "zoom-dive",
                    "beats": [
                        {"id": "dive", "text": "   ", "minDuration": 1.8},
                        {"id": "spoken", "text": "Inside the skin.", "minDuration": 2.0},
                        {"id": "rewind", "text": "", "minDuration": 1.2},
                    ],
                }
            ],
        }

        calls = []

        def fake_synth(text):
            calls.append(text)
            return [0.1] * 48000, 48000  # 1.0s audio

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "tts"
            timing = synthesize_episode_tts(meta, episode_spec, out_dir, synth_fn=fake_synth)

            self.assertEqual(calls, ["Inside the skin."])

            beats = timing["scenes"][0]["beats"]
            # Beat 0: whitespace-only transition beat skips TTS completely.
            b0 = beats[0]
            self.assertEqual(b0["id"], "dive")
            self.assertAlmostEqual(b0["start"], 0.0, places=6)
            self.assertAlmostEqual(b0["end"], 1.8, places=6)
            self.assertIsNone(b0["speechStart"])
            self.assertIsNone(b0["speechEnd"])
            self.assertIsNone(b0["wavFile"])
            self.assertFalse((out_dir / "zoom-dive__dive.wav").exists())

            # Beat 1: spoken beat with 1.0s speech + 0.7s pad < minDuration 2.0 -> stays 2.0s.
            b1 = beats[1]
            self.assertEqual(b1["id"], "spoken")
            self.assertAlmostEqual(b1["start"], 1.8, places=6)
            self.assertAlmostEqual(b1["end"], 3.8, places=6)
            self.assertAlmostEqual(b1["speechStart"], 2.05, places=6)
            self.assertAlmostEqual(b1["speechEnd"], 3.05, places=6)
            self.assertEqual(b1["wavFile"], "zoom-dive__spoken.wav")
            self.assertTrue((out_dir / b1["wavFile"]).is_file())

            # Beat 2: empty-string transition beat skips TTS completely.
            b2 = beats[2]
            self.assertEqual(b2["id"], "rewind")
            self.assertAlmostEqual(b2["start"], 3.8, places=6)
            self.assertAlmostEqual(b2["end"], 5.0, places=6)
            self.assertIsNone(b2["speechStart"])
            self.assertIsNone(b2["speechEnd"])
            self.assertIsNone(b2["wavFile"])
            self.assertFalse((out_dir / "zoom-dive__rewind.wav").exists())

            self.assertAlmostEqual(timing["totalDuration"], 5.0, places=6)

    def test_change_tempo_builds_atempo_chain_and_reports_failures(self):
        from audio import tts

        ok = subprocess.CompletedProcess([], 0, stdout=b"\0" * 8, stderr=b"")
        with mock.patch.object(tts.subprocess, "run", return_value=ok) as run:
            self.assertEqual(tts.change_tempo([0.5, 0.25], 48000, 1.0), [0.5, 0.25])
            run.assert_not_called()
            self.assertEqual(tts.change_tempo([0.5, 0.25], 48000, 0.4), [0.0, 0.0])
            args = run.call_args.args[0]
            self.assertEqual(args[args.index("-af") + 1], "atempo=0.500000,atempo=0.800000")

        failed = subprocess.CompletedProcess([], 1, stdout=b"", stderr=b"boom")
        with mock.patch.object(tts.subprocess, "run", return_value=failed):
            with self.assertRaisesRegex(RuntimeError, "boom"):
                tts.change_tempo([0.5], 48000, 1.2)

    def test_vieneu_adapter_applies_speed(self):
        from audio import tts

        class FakeVieneu:
            def __init__(self, **kwargs):
                pass

            def infer(self, text, **kwargs):
                return [0.1] * 480

        adapter = tts.VieNeuAdapter(vieneu_cls=FakeVieneu)
        with mock.patch.object(tts, "change_tempo", return_value=[0.0]) as tempo:
            adapter.synthesize("Xin chào.", speed=1.2)
        self.assertEqual(tempo.call_args.args[1:], (48000, 1.2))

    def test_vieneu_enforces_fp32_precision(self):
        from audio.tts import DEFAULT_VI_VOICE, VieNeuAdapter

        init_calls = []
        infer_calls = []

        class FakeVieneu:
            def __init__(self, **kwargs):
                init_calls.append(kwargs)

            def infer(self, text, **kwargs):
                infer_calls.append((text, kwargs))
                return [0.05] * 4800

        fake_module = types.ModuleType("vieneu")
        fake_module.Vieneu = FakeVieneu

        with mock.patch.dict(sys.modules, {"vieneu": fake_module}):
            adapter = VieNeuAdapter()
            self.assertEqual(init_calls, [{"mode": "v3turbo", "precision": "fp32"}])

            samples, sr = adapter.synthesize("Xin chào thế giới.")
            self.assertEqual(sr, 48000)
            self.assertEqual(len(samples), 4800)
            self.assertEqual(
                infer_calls[-1],
                ("Xin chào thế giới.", {"voice": DEFAULT_VI_VOICE}),
            )
            self.assertNotIn("ref_audio", infer_calls[-1][1])

            cloned_adapter = VieNeuAdapter(voice="Hải Đăng", ref_audio="audio/voices/cc0.wav")
            cloned_adapter.synthesize("Giọng tham chiếu.")
            self.assertEqual(
                infer_calls[-1],
                ("Giọng tham chiếu.", {"voice": "Hải Đăng", "ref_audio": "audio/voices/cc0.wav"}),
            )

    def test_kokoro_resamples_24k_to_48k(self):
        from audio.tts import DEFAULT_EN_VOICE, KokoroAdapter, resample_to_48k

        # 0.1s sine wave at 24 kHz -> must become 0.1s at 48 kHz (exact 2x length).
        src_len = 2400
        src = [math.sin(2.0 * math.pi * 440.0 * i / 24000.0) for i in range(src_len)]
        out = resample_to_48k(src, 24000)
        self.assertEqual(len(out), src_len * 2)
        self.assertAlmostEqual(out[0], src[0], places=3)
        self.assertAlmostEqual(out[100], src[50], places=2)
        self.assertAlmostEqual(max(out), max(src), delta=0.05)

        # Already 48 kHz -> exact pass-through.
        same = resample_to_48k([0.1, -0.2, 0.3], 48000)
        self.assertEqual(same, [0.1, -0.2, 0.3])

        # Invalid sample rates must fail loudly.
        for bad_sr in (0, -24000, 0.2, float("nan"), float("inf"), True):
            with self.assertRaises(ValueError):
                resample_to_48k([0.1, 0.2], bad_sr)

        # Verify KokoroAdapter lazy import + 24k -> 48k resample + create() kwargs + cache lookup.
        init_calls = []
        create_calls = []

        class FakeKokoro:
            def __init__(self, model_path, voices_path):
                init_calls.append((model_path, voices_path))

            def create(self, text, **kwargs):
                create_calls.append((text, kwargs))
                return [0.2] * 2400, 24000

        fake_kokoro_mod = types.ModuleType("kokoro_onnx")
        fake_kokoro_mod.Kokoro = FakeKokoro

        with tempfile.TemporaryDirectory() as tmp:
            m_path = Path(tmp) / "kokoro-v1.0.onnx"
            v_path = Path(tmp) / "voices-v1.0.bin"
            m_path.write_bytes(b"m")
            v_path.write_bytes(b"v")

            with mock.patch.dict(sys.modules, {"kokoro_onnx": fake_kokoro_mod}):
                with mock.patch(
                    "audio.download_kokoro_models.ensure_kokoro_models",
                    return_value=(m_path, v_path),
                ) as mock_ensure:
                    adapter = KokoroAdapter(cache_dir=tmp, speed=1.15)
                    samples, sr = adapter.synthesize("Black holes radiate.")
                    mock_ensure.assert_called_once_with(tmp)

            self.assertEqual(init_calls, [(str(m_path), str(v_path))])
            self.assertEqual(
                create_calls,
                [
                    (
                        "Black holes radiate.",
                        {"voice": DEFAULT_EN_VOICE, "speed": 1.15, "lang": "en-us"},
                    )
                ],
            )
            self.assertEqual(sr, 48000)
            self.assertEqual(len(samples), 4800)

    def test_ensure_kokoro_models_downloads_verifies_caches_and_retries(self):
        from audio.download_kokoro_models import ensure_kokoro_models

        model_bytes = b"fake-kokoro-onnx-binary" * 64
        voices_bytes = b"fake-voices-binary" * 32
        payloads = {
            "/kokoro-v1.0.onnx": model_bytes,
            "/voices-v1.0.bin": voices_bytes,
        }
        request_counts = {"/kokoro-v1.0.onnx": 0, "/voices-v1.0.bin": 0}
        corrupt_mode = {"enabled": False}

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path not in payloads:
                    self.send_response(404)
                    self.end_headers()
                    return
                request_counts[self.path] += 1
                data = b"BAD-DATA" if corrupt_mode["enabled"] else payloads[self.path]
                self.send_response(200)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def log_message(self, format, *args):
                pass

        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()

        try:
            test_files = {
                "kokoro-v1.0.onnx": {
                    "url": f"http://127.0.0.1:{port}/kokoro-v1.0.onnx",
                    "sha256": hashlib.sha256(model_bytes).hexdigest(),
                },
                "voices-v1.0.bin": {
                    "url": f"http://127.0.0.1:{port}/voices-v1.0.bin",
                    "sha256": hashlib.sha256(voices_bytes).hexdigest(),
                },
            }

            with contextlib.redirect_stderr(io.StringIO()):
                with tempfile.TemporaryDirectory() as tmp:
                    cache_dir = Path(tmp) / "kokoro-cache"
                    model_path, voices_path = ensure_kokoro_models(
                        cache_dir, files=test_files, sleep_fn=lambda _: None
                    )
                    self.assertEqual(model_path.read_bytes(), model_bytes)
                    self.assertEqual(voices_path.read_bytes(), voices_bytes)
                    self.assertEqual(request_counts["/kokoro-v1.0.onnx"], 1)
                    self.assertEqual(request_counts["/voices-v1.0.bin"], 1)
                    self.assertFalse((cache_dir / "kokoro-v1.0.onnx.part").exists())

                    # Second call skips verified cached files.
                    ensure_kokoro_models(cache_dir, files=test_files, sleep_fn=lambda _: None)
                    self.assertEqual(request_counts["/kokoro-v1.0.onnx"], 1)
                    self.assertEqual(request_counts["/voices-v1.0.bin"], 1)

                    # Tamper with cached file -> re-downloads and heals.
                    model_path.write_bytes(b"tampered")
                    ensure_kokoro_models(cache_dir, files=test_files, sleep_fn=lambda _: None)
                    self.assertEqual(model_path.read_bytes(), model_bytes)
                    self.assertEqual(request_counts["/kokoro-v1.0.onnx"], 2)

                # Corrupt downloads must retry 3x and raise without committing corrupt files.
                corrupt_mode["enabled"] = True
                request_counts["/kokoro-v1.0.onnx"] = 0
                sleeps = []
                with tempfile.TemporaryDirectory() as tmp:
                    cache_dir = Path(tmp) / "corrupt-cache"
                    with self.assertRaises(RuntimeError):
                        ensure_kokoro_models(
                            cache_dir,
                            files=test_files,
                            max_retries=3,
                            sleep_fn=sleeps.append,
                        )
                    self.assertEqual(request_counts["/kokoro-v1.0.onnx"], 3)
                    self.assertEqual(len(sleeps), 2)
                    self.assertFalse((cache_dir / "kokoro-v1.0.onnx").exists())
                    self.assertFalse((cache_dir / "kokoro-v1.0.onnx.part").exists())
        finally:
            server.shutdown()
            server.server_close()

    def test_node_export_and_synth_contract_roundtrip(self):
        from audio.tts import synthesize_episode_tts

        node_export = subprocess.run(
            [
                "node",
                "-e",
                (
                    "import { exportBeatsForTts } from './engine/core/timeline.mjs';"
                    "const meta = { slug: 'en-demo', lang: 'en', fps: 30, tts: { enabled: true, voice: 'af_heart', speed: 1.0, refAudio: null } };"
                    "const ep = { scenes: [{ id: 's1', beats: ["
                    "  { id: 'b1', dialogue: 'QUANTUM FLUCTUATIONS.', ttsText: 'Quantum fluctuations.', minDuration: 3.5 },"
                    "  { id: 'b2', dialogue: '   ', minDuration: 1.2 }"
                    "] }] };"
                    "process.stdout.write(JSON.stringify({ meta, manifest: exportBeatsForTts(meta, ep), ep }));"
                ),
            ],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            check=True,
        )
        bundle = json.loads(node_export.stdout)

        # Simulate Kokoro returning 1.0s @ 24 kHz (< minDuration=3.5s) -> resampled to 48 kHz WAV.
        def fake_24k_synth(text):
            return [0.15] * 24000, 24000

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "tts"
            timing_path = Path(tmp) / "timing.json"
            timing = synthesize_episode_tts(
                bundle["meta"],
                bundle["manifest"],
                out_dir,
                synth_fn=fake_24k_synth,
                timing_out=timing_path,
            )

            # Verify 24k -> 48k WAV frames and minDuration preservation.
            b1 = timing["scenes"][0]["beats"][0]
            self.assertAlmostEqual(b1["end"] - b1["start"], 3.5, places=6)
            self.assertAlmostEqual(b1["speechStart"], 0.25, places=6)
            self.assertAlmostEqual(b1["speechEnd"], 1.25, places=6)
            with wave.open(str(out_dir / b1["wavFile"]), "rb") as wf:
                self.assertEqual(wf.getframerate(), 48000)
                self.assertEqual(wf.getnframes(), 48000)

            # Verify Node timeline.mjs + synth16bit.mjs consume timing.json and resolve WAV path cleanly.
            node_check = subprocess.run(
                [
                    "node",
                    "-e",
                    (
                        "import fs from 'node:fs';"
                        "import { resolveTimelineState } from './engine/core/timeline.mjs';"
                        "import { collectTimingSpeechData } from './audio/synth16bit.mjs';"
                        "const timing = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));"
                        "const ttsDir = process.argv[2];"
                        "const ep = JSON.parse(process.argv[3]);"
                        "const { speechWindows, speechClips } = collectTimingSpeechData(timing, ttsDir);"
                        "if (speechWindows.length !== 1) throw new Error('expected 1 speech window');"
                        "if (speechClips.length !== 1 || !fs.existsSync(speechClips[0].wavPath)) throw new Error('missing resolved wav');"
                        "const mid = resolveTimelineState(ep, timing, 0.75);"
                        "if (!mid.isSpeaking || Math.abs(mid.speechProgress - 0.5) > 1e-6) throw new Error('bad speechProgress');"
                        "const silent = resolveTimelineState(ep, timing, 4.0);"
                        "if (silent.isSpeaking || silent.speechStart !== null) throw new Error('expected silent transition');"
                    ),
                    str(timing_path),
                    str(out_dir),
                    json.dumps(bundle["ep"]),
                ],
                cwd=str(REPO_ROOT),
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(node_check.returncode, 0, node_check.stderr)

    def test_cli_and_requirements_files(self):
        vi_reqs = (REPO_ROOT / "audio" / "requirements-vi.txt").read_text(encoding="utf-8")
        en_reqs = (REPO_ROOT / "audio" / "requirements-en.txt").read_text(encoding="utf-8")
        voices_readme = (REPO_ROOT / "audio" / "voices" / "README.md").read_text(encoding="utf-8")

        self.assertIn("vieneu==3.9.0", vi_reqs)
        self.assertIn("onnxruntime>=1.20.1,<2.0", vi_reqs)
        self.assertIn("soundfile>=0.12.1", vi_reqs)
        self.assertIn("tokenizers>=0.20,<1.0", vi_reqs)

        self.assertIn("kokoro-onnx==0.6.1", en_reqs)
        self.assertIn("onnxruntime>=1.20.1,<2.0", en_reqs)
        self.assertIn("soundfile>=0.12.1", en_reqs)
        self.assertIn("scipy>=1.13.0", en_reqs)

        self.assertIn("CC0", voices_readme)

        # Standalone script invocation must work with stdlib only (lazy ML imports).
        help_tts = subprocess.run(
            [sys.executable, str(REPO_ROOT / "audio" / "tts.py"), "--help"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(help_tts.returncode, 0, help_tts.stderr)

        help_dl = subprocess.run(
            [sys.executable, str(REPO_ROOT / "audio" / "download_kokoro_models.py"), "--help"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(help_dl.returncode, 0, help_dl.stderr)

        # CLI invocation with silent-only beats runs end-to-end without ML packages.
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            meta_path = tmp_path / "meta.json"
            beats_path = tmp_path / "beats.json"
            out_dir = tmp_path / "tts-out"
            timing_path = tmp_path / "custom-timing.json"

            meta = {
                "slug": "silent-cli-test",
                "lang": "vi",
                "fps": 30,
                "tts": {"enabled": True, "voice": "Hải Đăng", "speed": 1.0, "refAudio": None},
            }
            beats = {
                "episodeSlug": "silent-cli-test",
                "lang": "vi",
                "fps": 30,
                "tts": meta["tts"],
                "scenes": [
                    {
                        "id": "intro",
                        "beats": [{"id": "pause", "text": "   ", "minDuration": 1.5}],
                    }
                ],
            }
            meta_path.write_text(json.dumps(meta), encoding="utf-8")
            beats_path.write_text(json.dumps(beats), encoding="utf-8")

            proc = subprocess.run(
                [
                    sys.executable,
                    str(REPO_ROOT / "audio" / "tts.py"),
                    "--episode-json",
                    str(beats_path),
                    "--meta",
                    str(meta_path),
                    "--out-dir",
                    str(out_dir),
                    "--timing-out",
                    str(timing_path),
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertTrue(timing_path.is_file())
            data = json.loads(timing_path.read_text(encoding="utf-8"))
            self.assertEqual(data["episodeSlug"], "silent-cli-test")
            self.assertAlmostEqual(data["totalDuration"], 1.5, places=6)
            self.assertIsNone(data["scenes"][0]["beats"][0]["wavFile"])


if __name__ == "__main__":
    unittest.main()
