"""Heating B placement checks, independent of the Unreal Editor."""
from pathlib import Path
import runpy
import unittest
from unittest.mock import Mock

boiler = runpy.run_path(str(Path(__file__).with_name('dom-boiler-import.py')))


def move(identity, xyz, clipped=False):
    key = 'DOM_%05d' % identity
    label = ('VU_Clipped_' + key + ' · ' if clipped else '') + key + ' · TECHNICAL-PLUS15-DBOS800 · '
    pose = boiler['pose_for'](label)
    return tuple(round(v, 5) for v in boiler['placed'](pose, xyz)) if pose else None


class BoilerLayout(unittest.TestCase):
    def test_rear_at_shower_front_toward_kitchen(self):
        rear = move(782, (1005.1, 200.5, 50.))
        front = move(783, (1070.7, 200.5, 50.), clipped=True)
        self.assertEqual(rear, (1205.5, 266.9, 50.))
        self.assertEqual(front, (1205.5, 201.3, 50.))
        self.assertAlmostEqual(304.9-rear[1], 38.)
        self.assertAlmostEqual(1230. - (rear[0] + 24.4), .1)
        self.assertIsNone(move(822, (981.2, 200.5, 260.)))
        self.assertEqual(move(821, (991.2, 200.5, 101.4)), (1205.5, 280.8, 101.4))
        self.assertGreater(rear[0]-7.95, 1109.1)  # shower's west edge
        self.assertLess(rear[0]+7.95, 1234.1)
        self.assertEqual(move(793, (1075.2, 200.5, 137.)), (1205.5, 196.8, 137.))
        self.assertLess(move(785, (1075., 181.9, 89.))[0], front[0])

    def test_swapped_feed_still_meets_burner(self):
        for identity in (809, 810, 811, 824):
            with self.subTest(identity=identity):
                self.assertEqual(move(identity, (1028.8, 264.2, 100.), clipped=identity==809),
                                 (1141.8, 243.2, 100.))
        self.assertEqual(move(813, (1028.8, 264.2, 40.)), move(809, (1028.8, 264.2, 40.)))
        self.assertEqual(move(819, (1090.2, 200.5, 54.)), move(816, (1090.2, 200.5, 54.)))
        self.assertLess(move(814, (1106., 221.7, 112.8))[0], 1205.5)
        for identity in (825, 826, 833, 836):
            self.assertIsNone(move(identity, (1021., 67.7, 50.)))

    def test_collision_and_visible_geometry_move_together(self):
        for key, identity in [('COLL_2218509183f0a718e00e', 782),
                              ('COLL_8750659d5166d0369a36', 816),
                              ('COLL_f9a4e922db0463a5268d', 810)]:
            pose = boiler['pose_for'](key)
            for point in [(998.1, 233.5, 0), (1059.5, 294.9, 145)]:
                self.assertEqual(tuple(round(v, 5) for v in boiler['placed'](pose, point)), move(identity, point))


class SwitchableLayouts(unittest.TestCase):
    def setUp(self):
        self.scene = {}
        self.donor = {}
        self.copies = {}
        for role, count in dict(Unit=50, Cabinet=42, Proxy=5, Old=26, Wall=9).items():
            for index in range(count):
                path = role + str(index)
                component = dict(path=path + '.Mesh', visible=role != 'Proxy', hiddenInGame=role == 'Proxy',
                                 collision='BLOCK_ALL' if role == 'Proxy' else 'NO_COLLISION')
                self.scene[path] = dict(tags=['BreziTechMove=' + role], components=[component],
                                        hidden=role in ('Old', 'Proxy'))
        for index, key in enumerate(boiler['KEYS']):
            source, copy = 'Wall' + str(index), 'Old' + str(index)
            self.copies[source] = copy
            component, = self.scene[copy]['components']
            component['mesh'] = 'Original' + key
            self.donor[source] = dict(components=[{**component, 'path': source + '.Mesh'}])

    def verify(self):
        return boiler['verify_layouts'](self.scene, self.donor, self.copies)

    def test_wall_is_default_and_only_one_layout_is_visible(self):
        self.assertEqual(self.verify()['default'], 'Wall')
        self.scene['Old25']['hidden'] = False
        with self.assertRaisesRegex(RuntimeError, 'visibility'):
            self.verify()

    def test_duplicate_role_and_visible_proxy_are_rejected(self):
        self.scene['Cabinet0']['tags'].append('BreziTechMove=Unit')
        with self.assertRaisesRegex(RuntimeError, 'layout tags'):
            self.verify()
        self.scene['Cabinet0']['tags'].pop()
        self.scene['Proxy1']['components'][0]['visible'] = True
        with self.assertRaisesRegex(RuntimeError, 'visibility'):
            self.verify()

    def test_old_fittings_must_keep_original_mesh(self):
        self.scene['Old0']['components'][0]['mesh'] = 'ReplacementSteel'
        with self.assertRaisesRegex(RuntimeError, 'original hardware'):
            self.verify()

    def test_exclusive_parts_cannot_cast_shadows_when_hidden(self):
        for role in ('Old', 'Wall'):
            actor = Mock()
            actor.get_actor_label.return_value = 'Heating B | Steel'
            actor.get_editor_property.return_value = ['BreziVisualUpgrade20261008']
            component = actor.get_component_by_class.return_value
            boiler['tag_layout'](Mock(), actor, role)
            component.set_editor_property.assert_called_once_with('cast_hidden_shadow', False)
            component.set_affect_indirect_lighting_while_hidden.assert_called_once_with(False)
            actor.set_editor_property.assert_called_once_with(
                'tags', ['BreziTechMove=' + role, 'BreziVisualUpgrade20261008'])
            if role == 'Old':
                actor.set_actor_hidden_in_game.assert_called_once_with(True)
            else:
                actor.set_actor_hidden_in_game.assert_not_called()


if __name__ == '__main__':
    unittest.main()
