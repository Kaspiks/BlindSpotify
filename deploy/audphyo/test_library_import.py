"""Run Audphyo's actual HTTP handler and playlist worker offline."""
import json
from pathlib import Path
import sys
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "audphyo"))
from research.stems import test_relay_playlist_import as audphyo


class LibraryImportTests(unittest.TestCase):
    setUp = audphyo.RelayPlaylistImportTests.setUp
    request = audphyo.RelayPlaylistImportTests.request
    link = "https://open.spotify.com/playlist/" + "a" * 22

    def test_owner_scoped_import(self):
        importer = audphyo.relay.playlist_import
        tracks = [{"artist": "Artist", "title": title, "duration": 66}
                  for title in ("Recording", "Other", "Link")]
        self.enterContext(patch.object(importer, "read_spotify", return_value=("Playlist", tracks, "test")))
        search = self.enterContext(patch.object(importer, "search_youtube"))
        download = self.enterContext(patch.object(importer, "download_mp3"))
        folder = self.root / "recordings" / "7"
        folder.mkdir(parents=True)
        other = folder.parent / "8"
        other.mkdir()
        original = folder / "Artist - Recording.mp3"
        original.write_bytes(b"test MP3")
        hidden = other / "Artist - Other.mp3"
        hidden.write_bytes(b"another owner's audio")
        (folder / "Artist - Link.mp3").symlink_to(hidden)

        self.assertTrue(json.loads(self.request("GET", "/health")[2])["library_import"])
        payload = {"url": self.link, "library_owner": 7, "limit": 100}
        self.assertEqual(self.request("POST", "/import", payload, authorised=False)[0], 401)
        code, _, body = self.request("POST", "/import", payload)
        self.assertEqual(code, 202)
        job = "/jobs/" + json.loads(body)["job"]
        deadline = time.monotonic() + 3
        while time.monotonic() < deadline:
            state = json.loads(self.request("GET", job)[2])
            if state["status"] in ("done", "error"):
                break
            time.sleep(0.01)
        self.assertEqual(state["status"], "done")
        self.assertEqual([t["status"] for t in state["tracks"]], ["done", "error", "error"])
        self.assertEqual(self.request("GET", job + "/000.mp3")[2], original.read_bytes())
        self.assertEqual(self.request("GET", job + "/001.mp3")[0], 404)
        self.assertEqual(self.request("DELETE", job)[0], 200)
        self.assertEqual(self.request("GET", job)[0], 404)
        self.assertEqual(original.read_bytes(), b"test MP3")
        search.assert_not_called()
        download.assert_not_called()
        self.runtime.request.assert_not_called()

    def test_bad_owner_never_starts_an_import(self):
        for value in (True, 0, None, "../8"):
            payload = {"url": self.link, "library_owner": value}
            self.assertEqual(self.request("POST", "/import", payload)[0], 400)
        self.assertFalse(self.playlists.jobs)


if __name__ == "__main__":
    unittest.main()
