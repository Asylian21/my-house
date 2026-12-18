"""Offline contract for the boiler, cabinet, repurposed shelf box and unchanged neighbours."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

import dom_boiler_walking as walking


def hull(identity, name, x0, y0, x1, y1):
    return dict(id=identity, instances=1, nativeRole='blocking-only-never-a-floor',
                sourceId='TECHNICAL-PLUS15-DBOS800 · WOOD-PELLET-ASSEMBLY · navigačný obrys ' + name,
                nativeBoundsCm=dict(min=[x0, y0, -195], max=[x1, y1, 405]))


class HeatingWalking(unittest.TestCase):
    def setUp(self):
        self.data = dict(coordinateSystem='unreal-centimeters', objects=[
            hull('COLL_2218509183f0a718e00e', 'teleso', 1005.1, 176.1, 1070.7, 224.9),
            hull('COLL_f9a4e922db0463a5268d', 'zásobník', 998.1, 233.5, 1059.5, 294.9),
            hull('COLL_8750659d5166d0369a36', 'horák', 1070.7, 189.5, 1113.6, 211.5),
            {**hull(walking.CABINET,'',1203.9,232.9,1230.,304.9),
             'sourceId':'TECHNICAL-STORAGE-COMPACT-RESERVE · STORAGE-CABINET · navigačný obrys'},
            {**hull(walking.SHELF,'',1200.,10.8,1230.,85.8),
             'sourceId':'TECHNICAL-SHELVING-B · OPEN-SHELVING · navigačný obrys',
             'nativeBoundsCm':dict(min=[1200.,10.8,-200], max=[1230.,85.8,400])},
            dict(id='unrelated',sourceId='unchanged'),
        ])

    def test_only_five_world_bounds_change_and_final_geometry_matches_content(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder)
            source, content = out / 'geometry', out / 'Content'
            source.mkdir()
            (content / 'Data').mkdir(parents=True)
            path = content / walking.FILE
            before = json.dumps(self.data).encode()
            path.write_bytes(before)
            (source / path.name).write_bytes(before)
            for name in ('walking.json', 'scene.json'):
                (source / name).write_bytes(name.encode())
            receipt = walking.update(out, content)
            self.assertEqual(receipt['beforeSha256'], hashlib.sha256(before).hexdigest())
            self.assertEqual(receipt['afterSha256'], hashlib.sha256(path.read_bytes()).hexdigest())
            self.assertEqual((source / path.name).read_bytes(), before)
            for original in source.iterdir():
                expected = path if original.name == path.name else original
                self.assertEqual((out / 'final-geometry' / original.name).read_bytes(), expected.read_bytes())
            actual = json.loads(path.read_bytes())
            boxes = [(1181.1, 201.3, 1229.9, 266.9), (1111.1, 212.5, 1172.5, 273.9),
                     (1194.5, 158.4, 1216.5, 201.3), (1203.9, 11.9, 1230., 83.9)]
            for row, (x0, y0, x1, y1) in zip(actual['objects'], boxes):
                bounds = row['nativeBoundsCm']
                self.assertEqual(receipt['nativeBoundsCm'][row['id']], bounds)
                self.assertEqual([round(v, 6) for v in bounds['min'] + bounds['max']],
                                 [x0, y0, -195, x1, y1, 405])
            stack = actual['objects'][4]
            self.assertEqual(stack['id'], 'COLL_'+hashlib.sha256(stack['sourceId'].encode()).hexdigest()[:20])
            self.assertNotIn(walking.SHELF,receipt['nativeBoundsCm'])
            self.assertEqual(stack['runtimeTags'], walking.STACK_TAGS)
            box = stack['nativeBoundsCm']
            self.assertEqual([round(v,5) for v in box['min']+box['max']], [1284,272.8,0,1329,308.8,618])
            self.assertEqual(actual['objects'][-1], self.data['objects'][-1])
            with self.assertRaises(ValueError):
                walking.update(out, content)

    def test_reject_missing_duplicate_or_unrelated_hull(self):
        rows = self.data['objects']
        with self.assertRaises(ValueError):
            walking.relocate({**self.data, 'objects': rows[1:]})
        with self.assertRaises(ValueError):
            walking.relocate({**self.data, 'objects': rows + [rows[0]]})
        rows[0]['sourceId'] = 'SHELVING'
        with self.assertRaises(ValueError):
            walking.relocate(self.data)

    def test_shutter_follows_cabinet_and_both_doors_stay_clear(self):
        data = [dict(id='TECH-STORE',point=[1203,269,87],parts=[
            dict(tag=f'BreziFitting=TECH-STORE-{i}',pivot=[1204,269,175]) for i in range(18)])]
        walking.move_shutter(data)
        self.assertEqual(data[0]['point'],[1203,48,87])
        self.assertTrue(all(p['pivot']==[1204,48,175] for p in data[0]['parts']))
        bounds = walking.relocate(self.data)
        self.assertGreater(bounds[walking.CABINET]['min'][0],1168.1)
        self.assertLess(bounds[walking.CABINET]['max'][1],90.)
        # Clear the 22 cm UE walker both at the centre of the passage and
        # at the outer door's interaction point.
        for y in (130.2,135.):
            self.assertLess(bounds[walking.CABINET]['max'][1],y-22)
            self.assertGreater(bounds['COLL_8750659d5166d0369a36']['min'][1],y+22)


if __name__ == '__main__':
    unittest.main()
