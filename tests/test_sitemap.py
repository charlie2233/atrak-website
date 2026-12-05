import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
NS = {"site": "http://www.sitemaps.org/schemas/sitemap/0.9"}


class SitemapTests(unittest.TestCase):
    def test_covers_public_pages_and_every_article_in_the_feed(self):
        feed = ET.parse(ROOT / "blog/feed.xml")
        articles = {entry.text for entry in feed.findall("./channel/item/link")}
        self.assertTrue(articles, "The public blog feed should contain articles")
        expected = articles | {
            "https://atrak.dev/purpose.html",
            "https://atrak.dev/demos.html",
            "https://atrak.dev/accesscourt/coach.html",
        }
        entries = ET.parse(ROOT / "sitemap.xml").findall("site:url/site:loc", NS)
        published = {entry.text for entry in entries}
        self.assertEqual(expected - published, set(), "Public pages missing from the sitemap")
        self.assertEqual(len(entries), len(published), "Duplicate sitemap entries")
        for url in published:
            with self.subTest(url=url):
                parts = urlsplit(url)
                self.assertEqual((parts.scheme, parts.netloc), ("https", "atrak.dev"))
                path = ROOT / parts.path.lstrip("/")
                self.assertTrue((path / "index.html" if path.is_dir() else path).is_file())


if __name__ == "__main__":
    unittest.main()
