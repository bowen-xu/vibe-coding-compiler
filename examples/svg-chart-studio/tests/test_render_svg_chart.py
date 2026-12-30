import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src" / "chart"))
from render_svg_chart import render_svg_chart


class RenderSvgChartTest(unittest.TestCase):
    def test_tc_svg_01_renders_bars_trend_and_mean(self) -> None:
        """[TC-SVG-01] Renders bars, trend line, and mean badge."""
        pts = [
            {"label": "W1", "value": 40},
            {"label": "W2", "value": 65},
            {"label": "W3", "value": 55},
            {"label": "W4", "value": 90},
        ]
        svg = render_svg_chart("Weekly <Velocity>", pts)
        self.assertTrue(svg.startswith("<svg"))
        self.assertIn("<rect", svg)
        self.assertIn("<polyline", svg)
        self.assertIn("Weekly &lt;Velocity&gt;", svg)
        self.assertNotIn("NaN", svg)

    def test_tc_svg_02_handles_empty_and_non_finite(self) -> None:
        """[TC-SVG-02] Handles empty or non-finite input."""
        raw = [{"label": "Bad", "value": float("nan")}]
        snapshot = list(raw)
        svg = render_svg_chart("Empty", raw)
        self.assertIn("No valid numeric data", svg)
        self.assertEqual(raw, snapshot)


if __name__ == "__main__":
    unittest.main()
