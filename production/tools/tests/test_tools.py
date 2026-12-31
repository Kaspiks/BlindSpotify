"""python3 -m unittest discover -s production/tools/tests"""
import io, json, subprocess, sys, tempfile, unittest, urllib.error
from pathlib import Path
from unittest import mock

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))
import audio_report, captions, eleven, manifest, mix, video_pacing  # noqa: E402

JOB = {"id": "a", "kind": "speech", "text": "Hello there", "voice_id": "v"}


def make(path, *filters):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *filters, str(path)], check=True)


class Eleven(unittest.TestCase):
    def run_tool(self, jobs, *args, env=None):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "j.json"
            f.write_text(json.dumps(jobs))
            return subprocess.run([sys.executable, TOOLS / "eleven.py", f, "--cache", Path(d) / "c", *args], capture_output=True, text=True, env=env or {"PATH": "/usr/bin"})

    def test_only_shows_the_price(self):
        out = self.run_tool([JOB, {**JOB, "id": "same"}])
        self.assertEqual(out.returncode, 0)
        self.assertIn("About 11 credits", out.stdout)

    def test_refuses_to_go_over(self):
        self.assertIn("more than the 5 allowed", self.run_tool([JOB], "--spend", "5").stderr)

    def test_needs_a_key(self):
        self.assertIn("is not set", self.run_tool([JOB], "--spend", "50").stderr)

    def test_a_changed_word_is_a_new_take(self):
        one, two = eleven.request_for(JOB), eleven.request_for({**JOB, "text": "Hello here"})
        self.assertNotEqual(eleven.cache_name(*one), eleven.cache_name(*two))

    def test_effect_price_and_limits(self):
        job = {"id": "e", "kind": "effect", "text": "knock", "seconds": 2}
        self.assertEqual(eleven.price(job, eleven.request_for(job)[1]), 80)
        with self.assertRaises(ValueError):
            eleven.request_for({**job, "seconds": 40})

    def test_waits_when_busy_and_stops_on_a_bad_key(self):
        def error(code):
            return urllib.error.HTTPError("u", code, "", {}, io.BytesIO())
        good = mock.MagicMock()
        good.__enter__.return_value.read.return_value = b"ok"
        with mock.patch("urllib.request.urlopen", side_effect=[error(429), good]):
            self.assertEqual(eleven.send("/x", {}, "k", sleep=lambda _: None), b"ok")
        with mock.patch("urllib.request.urlopen", side_effect=error(401)) as call, self.assertRaises(SystemExit) as stop:
            eleven.send("/x", {}, "secret", sleep=lambda _: None)
        self.assertEqual(call.call_count, 1)
        self.assertNotIn("secret", str(stop.exception))


class Media(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.d = Path(self.dir.name)
        self.addCleanup(self.dir.cleanup)

    def test_finds_dropped_pictures(self):
        smooth, choppy = self.d / "s.mp4", self.d / "c.mp4"
        make(smooth, "-f", "lavfi", "-i", "testsrc2=r=60:d=2:s=320x180", "-crf", "10")
        make(choppy, "-f", "lavfi", "-i", "testsrc2=r=60:d=2:s=320x180", "-vf", "select='not(eq(mod(n,10),5))',fps=60", "-crf", "10")
        self.assertEqual(video_pacing.dropped(video_pacing.differences(str(smooth))), [])
        self.assertGreater(len(video_pacing.dropped(video_pacing.differences(str(choppy)))), 6)

    def test_a_still_scene_is_not_stutter(self):
        make(self.d / "still.mp4", "-f", "lavfi", "-i", "color=red:r=60:d=1:s=320x180")
        self.assertEqual(video_pacing.dropped(video_pacing.differences(str(self.d / "still.mp4"))), [])

    def test_measures_silence_and_clipping(self):
        make(self.d / "quiet.wav", "-f", "lavfi", "-i", "anullsrc=d=1")
        make(self.d / "loud.wav", "-f", "lavfi", "-i", "sine=d=2", "-af", "volume=30dB")
        self.assertEqual(audio_report.problems(audio_report.measure(str(self.d / "quiet.wav")), "voice"), ["it is silent"])
        self.assertTrue(any("clip" in p for p in audio_report.problems(audio_report.measure(str(self.d / "loud.wav")), "film")))

    def dip(self, bus):
        """How many dB a tone in the middle of the music gives way to a high tone on that bus."""
        make(self.d / "k.wav", "-f", "lavfi", "-i", "sine=f=4000:d=2", *(["-af", "volume=15dB"] if bus == "effect" else []))  # The effects peak at -3 dB, this tone at -18.
        make(self.d / "m.wav", "-f", "lavfi", "-i", "sine=f=700:d=6")
        (self.d / "cues.json").write_text(json.dumps({"seconds": 6, "tracks": [{"file": "k.wav", "bus": bus, "at": 2}, {"file": "m.wav", "bus": "music", "at": 0}]}))
        subprocess.run([sys.executable, TOOLS / "mix.py", self.d / "cues.json", self.d / "o.wav"], check=True)

        def music(at):
            out = subprocess.run(["ffmpeg", "-hide_banner", "-ss", str(at), "-t", "0.8", "-i", self.d / "o.wav", "-af", "lowpass=900,lowpass=900,lowpass=900,lowpass=900,volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
            return float(out.split("mean_volume:")[1].split("dB")[0])
        return music(0.8) - music(2.8)

    def test_music_leans_back_a_little_for_a_voice_and_more_for_an_effect(self):
        voice, effect = self.dip("voice"), self.dip("effect")
        self.assertGreater(voice, 1)
        self.assertLess(voice, 4)  # Deeper than this the music audibly pumps.
        self.assertGreater(effect, voice + 1)
        self.assertAlmostEqual(audio_report.measure(str(self.d / "o.wav"))["seconds"], 6, places=1)

    def test_mix_names_a_missing_file(self):
        with self.assertRaisesRegex(ValueError, "nope.wav is missing"):
            mix.graph({"seconds": 1, "tracks": [{"file": "nope.wav", "bus": "voice", "at": 0}]}, self.d)


class Texts(unittest.TestCase):
    def test_captions_leave_tags_out(self):
        text = "[whispers] Not allowed. Rude."
        timing = {"characters": list(text), "character_start_times_seconds": [i / 10 for i in range(len(text))], "character_end_times_seconds": [(i + 1) / 10 for i in range(len(text))]}
        spoken = captions.words(timing)
        self.assertEqual([w[0] for w in spoken], ["Not", "allowed.", "Rude."])
        self.assertEqual(len(captions.lines(spoken)), 2)

    def test_the_games_manifest_is_complete(self):
        self.assertEqual(manifest.check(json.loads((TOOLS.parent / "audio-manifests/game.json").read_text())), [])
        self.assertTrue(manifest.check({"assets": [{"id": "Bad Name"}]}))


if __name__ == "__main__":
    unittest.main()
