"""EAST-03 R6 donor to R7, in native cm. No editor or generated assets needed."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parent))
try:
    import dom_door as door
finally:
    sys.path.pop(0)


class ServiceDoor(unittest.TestCase):
    def test_reveals_follow_door_and_preserve_far_edges(self):
        for i, original, expected in (
            (132, (180,339.85), (165,339.85)), (133, (180,339.85), (165,339.85)),
            (136, (-100,90), (-100,75)), (137, (-100,90), (-100,75)),
            (1617, (180,305.9), (165,305.9)), (1618, (8.8,90), (8.8,75)),
        ):
            dy, sy = door.POSES[i]
            for before, after in zip(original,expected):
                self.assertAlmostEqual(dy + sy*before, after)
        for i in (134,135,*range(381,390)):
            self.assertEqual(door.POSES[i], (-15.,1.))
        self.assertEqual(len(door.LABELS),24)

    def test_walking_moves_once_and_keeps_captured_geometry(self):
        def blocker(i, lo, hi):
            return dict(objectId=f'DOM_{i:05}', doorId='EAST-03' if i >= 384 else None,
                        sourceBoundsMm=dict(min=[0,-10*hi,0],max=[10,-10*lo,10]),
                        nativeBoundsCm=dict(min=[0,lo,0],max=[1,hi,1]))
        walls = [blocker(i,*pair) for i,pair in enumerate(
            [(180,339.85)]*2 + [(90,180)]*2 + [(-100,90)]*2, 132)]
        members = [blocker(384,98.1,171.9), *(blocker(i,104,107.6) for i in range(385,389))]
        unrelated = blocker(138,-200,-100)
        walk = dict(staticBlockers=[*walls,unrelated], capturedClosedBlockers=members)
        moved = door.change_bounds(walk)
        self.assertEqual(len(moved),11)
        self.assertEqual(unrelated,blocker(138,-200,-100))
        self.assertAlmostEqual(moved['DOM_00132']['min'][1],165)
        self.assertAlmostEqual(moved['DOM_00136']['max'][1],75)
        self.assertAlmostEqual(moved['DOM_00384']['min'][1],83.1)
        self.assertAlmostEqual(moved['DOM_00384']['max'][1],156.9)
        self.assertAlmostEqual(members[0]['sourceBoundsMm']['min'][1],-1719)
        with self.assertRaisesRegex(ValueError,'Already adjusted'):
            door.change_bounds(walk)


if __name__ == '__main__':
    unittest.main()
