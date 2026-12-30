import unittest

import numpy as np
from PIL import Image

from backend.app import fill_garment_holes, suspicious_mask


class MaskTests(unittest.TestCase):
    def test_print_holes_are_filled_without_changing_outer_background(self):
        pixels = np.zeros((20, 20), dtype=np.uint8)
        pixels[3:17, 3:17] = 255
        pixels[7:12, 7:12] = 0
        result = np.asarray(fill_garment_holes(Image.fromarray(pixels)))
        self.assertTrue((result[7:12, 7:12] == 255).all())
        self.assertEqual(result[0, 0], 0)

    def test_small_or_almost_full_masks_are_flagged(self):
        self.assertTrue(suspicious_mask(Image.new("L", (20, 20), 0)))
        self.assertTrue(suspicious_mask(Image.new("L", (20, 20), 255)))
        pixels = np.zeros((20, 20), dtype=np.uint8)
        pixels[5:15] = 255
        self.assertFalse(suspicious_mask(Image.fromarray(pixels)))
