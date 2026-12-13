import re
import unittest
import tempfile
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from app import create_app


class RoutesTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.app = create_app({"TESTING": True, "DATABASE": str(Path(temporary.name) / "routes.sqlite3")})
        self.client = self.app.test_client()

    def test_portfolio_and_magic_navigation(self):
        home = self.client.get("/")
        self.assertEqual(home.status_code, 200)
        self.assertIn('href="/magic/start"', home.text)
        self.assertIn('id="dark-theme"', home.text)
        self.assertIn('id="contacts"', home.text)
        magic = self.client.get("/magic")
        self.assertEqual(magic.status_code, 200)
        self.assertIn('href="/"', magic.text)
        self.assertIn("Таро онлайн", magic.text)
        self.assertIn('class="magic-card"', magic.text)
        self.assertNotIn("Раздел пока в разработке", magic.text)
        self.assertNotIn("<form", magic.text)

    def test_short_tarot_link(self):
        for path in ("/taro", "/taro/"):
            with self.subTest(path=path):
                result = self.client.get(path)
                self.assertEqual(result.status_code, 308)
                self.assertEqual(result.headers["Location"], "/magic")

    def test_all_template_resources_are_served(self):
        for route in ("/", "/magic"):
            html = self.client.get(route).text
            for src in re.findall(r'(?:src|href)="(/static/[^"]+)"', html):
                with self.subTest(resource=src):
                    result = self.client.get(src)
                    self.assertEqual(result.status_code, 200)
                    self.assertTrue(result.data)
                    result.close()

    def test_css_images_and_fonts_are_served(self):
        for css in Path(self.app.static_folder).joinpath("css").glob("*.css"):
            for reference in re.findall(r"url\(['\"]?([^)'\"]+)", css.read_text(encoding="utf-8")):
                url = urljoin("/static/css/" + css.name, reference)
                if urlsplit(url).scheme or reference.startswith("data:"):
                    continue
                with self.subTest(resource=url):
                    result = self.client.get(url)
                    self.assertEqual(result.status_code, 200)
                    result.close()

    def test_unknown_route_returns_404(self):
        self.assertEqual(self.client.get("/missing").status_code, 404)


if __name__ == "__main__":
    unittest.main()
