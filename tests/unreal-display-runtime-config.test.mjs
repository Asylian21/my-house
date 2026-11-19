import assert from 'node:assert/strict';
import test from 'node:test';
import { patchDisplayGameConfig } from '../scripts/unreal/display-runtime-repair.mjs';

const section = '[/Script/EngineSettings.GeneralProjectSettings]';
const donor = section + '\nbAllowWindowResize=True\nbAllowMaximize=True\n\n'
  + '[/Script/UnrealEd.ProjectPackagingSettings]\nBuildConfiguration=PPBC_Shipping\n'
  + '+DirectoriesToAlwaysCook=(Path="/Game/Brezi/Avatar")\n\n[BreziFloorCaustics]\nMode=off\n';

test('display configuration changes only the window setting on installed donor', () => {
  const result = patchDisplayGameConfig(donor);
  assert.equal(result, donor.replace('bAllowMaximize=True\n', 'bAllowMaximize=True\nbShouldWindowPreserveAspectRatio=False\n'));
  assert.equal(patchDisplayGameConfig(result), result);
});

test('existing window setting is replaced without touching another section', () => {
  const original = donor.replace('bAllowMaximize=True', 'bAllowMaximize=True\nbShouldWindowPreserveAspectRatio=True')
    + '\n[Unrelated]\nbShouldWindowPreserveAspectRatio=True\n';
  assert.equal(patchDisplayGameConfig(original), original.replace('bShouldWindowPreserveAspectRatio=True', 'bShouldWindowPreserveAspectRatio=False'));
});

test('Windows line endings and the donor trailing newline remain exact', () => {
  const original = donor.replaceAll('\n', '\r\n');
  assert.equal(patchDisplayGameConfig(original), patchDisplayGameConfig(donor).replaceAll('\n', '\r\n'));
});

test('ambiguous duplicate sections, keys and mixed newlines fail closed', () => {
  assert.throws(() => patchDisplayGameConfig(donor + '\n' + section + '\n'), /Exactly one/);
  assert.throws(() => patchDisplayGameConfig(donor.replace('bAllowMaximize=True',
    'bShouldWindowPreserveAspectRatio=True\nbShouldWindowPreserveAspectRatio=False')), /Duplicate/);
  assert.throws(() => patchDisplayGameConfig(donor.replace('\n', '\r\n')), /Mixed/);
  assert.throws(() => patchDisplayGameConfig('[Unknown]\nbAllowWindowResize=True\n'), /Exactly one/);
});
