"""Apply the softer foot impressions to the original native lawn eligibility and LOD policy."""
from importlib import util
from pathlib import Path
from types import SimpleNamespace


HERE=Path(__file__).resolve().parent
spec=util.spec_from_file_location('private_native_turf_r1',HERE/'garden-natural-grass-native.py')
native=util.module_from_spec(spec)
spec.loader.exec_module(native)
wear=native.module('garden-natural-wear-r2')
select_root=native.basal_choice
WEAR_STRENGTH=.34


def selection_wear(x,y):
    # The frozen selector evaluates 1 - .96 * measure. Normalizing its input
    # gives 1 - .34 * the actual staggered foot impressions. The original
    # center hashing, distances, excluded footprints and variant stay identical.
    return wear.measure(x,y)*(WEAR_STRENGTH/.96)


response=SimpleNamespace(FRAME=wear.FRAME,smooth=wear.smooth,measure=selection_wear)


def basal_choice(x,y,scale,_r1_wear,pad,approach,radius):
    return select_root(x,y,scale,response,pad,approach,radius)


# This module instance is private to R2; other imports retain the original selector.
native.basal_choice=basal_choice


def apply(u,actors,namespace,folder,rows,sets,material):
    result=native.apply(u,actors,namespace,folder,rows,sets,material)
    result['basalWearStrength']=WEAR_STRENGTH
    return result


def verify(u,actors,report):
    native.require(report['basalWearStrength']==WEAR_STRENGTH,'Unexpected basal foot-traffic calibration')
    return {**native.verify(u,actors,report),'verifiedBasalWearStrength':WEAR_STRENGTH}
