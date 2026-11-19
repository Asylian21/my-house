import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const reviewedViews = JSON.parse(readFileSync(new URL('./interior-review-views.json', import.meta.url), 'utf8'));

// A composition belongs to the tested physical arrival point. A later layout
// with a different arrival uses the ray survey calculated by the generator.
export function applyInteriorReviewViews(views, overrides = reviewedViews) {
  return views.map(view => {
    const shot = overrides[view.id];
    if (!shot) return view;
    assert(shot.eyeCm.length === 3 && shot.eyeCm.every(Number.isFinite));
    if (!shot.eyeCm.every((value, i) => Math.abs(value - view.eyeCm[i]) < 0.01)) return view;
    assert(shot.targetCm.length === 3 && shot.targetCm.every(Number.isFinite));
    assert(shot.horizontalFovDegrees >= 45 && shot.horizontalFovDegrees <= 100);
    const { presentation } = view;
    return {
      ...view,
      targetCm: [...shot.targetCm],
      horizontalFovDegrees: shot.horizontalFovDegrees,
      presentation: {
        ...presentation,
        intent: 'Frame the room furnishings from the physical walking arrival',
        targetElevationMm: shot.targetCm[2] * 10,
        arrivalRaySurvey: presentation.arrivalRaySurvey ?? presentation.derivation,
        derivation: {
          method: 'Room composition from the existing walkthrough eye',
          sceneSha256: presentation.derivation.sceneSha256,
          visitStepId: presentation.derivation.visitStepId,
          source: 'scripts/unreal/interior-review-views.json',
        },
      },
    };
  });
}
