"""Calibrate the two photographed lawn surfaces against the first packaged camera frames."""
from importlib import util
from pathlib import Path


def module(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    value=util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


base=module('garden-natural-ground')
wear=module('garden-natural-wear-r2')
COLOR="""
float3 photo=lerp(A,B,Zone.y);
float3 r1mean=float3(.048,.078,.033);
float3 mean=float3(.033,.057,.011);
float3 relative=max(float3(.02,.02,.02),photo/r1mean);
// The source photograph has dark shaded interstices and broader warm blade
// highlights. Recover this distribution without baking the light direction.
float3 turf=mean*pow(relative,float3(1.13,1.16,1.13));
float3 field=float3(1.+.121*Zone.z,1.+.080*Zone.z,1.-.053*Zone.z);
turf*=field;
float luma=dot(D,float3(.2126,.7152,.0722));
float3 earth=lerp(D*float3(.91,.91,.61),luma*float3(1.13,.93,.43),.20);
float patch=Wear*(.34+.17*smoothstep(.028,.11,luma));
return lerp(Old,lerp(turf,earth,patch),Zone.x);"""
SPECULAR='return lerp(Old,.155-.022*Wear,Zone.x);'
ROUGH='return lerp(Old,clamp(lerp(lerp(A,B,Zone.y),.70+.22*D,Wear*.42)+.021+Zone.z*.017,.73,.96),Zone.x);'
MEASURED=dict(photoMedian=[88,111,53],r1SunMedian=[122,154,117],r1ShadeMedian=[75,112,103],
              r1PerformanceMean=[125.85,152.61,122.29],r1MeanLinearDiffuse=[.048,.078,.033],
              targetMeanLinearDiffuse=[.033,.057,.011],maxTraffic=.55)


def nodes(u,m):
    return {str(n.get_editor_property('description')).split(':')[-1]:n
            for n in u.MaterialEditingLibrary.get_material_expressions(m)
            if isinstance(n,u.MaterialExpressionCustom)}


def calibrated(u,actors,report):
    for _,(_,c) in base.owners(u,actors).items():
        m=c.get_material(0)
        stage=nodes(u,m)
        for key,code in [('natural-base_color',COLOR),('natural-specular',SPECULAR),('natural-roughness',ROUGH),
                         ('door-traffic-centimetres',wear.code())]:
            n=stage[key]
            n.modify()
            n.set_editor_property('code',code)
        n=stage['natural-normal']
        old=n.get_editor_property('code')
        base.require('Wear*.56' in old,'Missing matched scan normals')
        n.modify()
        n.set_editor_property('code',old.replace('Wear*.56','Wear*.34'))
        errors=list(u.MaterialEditingLibrary.recompile_material(m))
        base.require(not errors,'Calibrated ground material failed: '+str(errors))
        base.require(u.EditorAssetLibrary.save_loaded_asset(m,False),'Could not save photographic turf tonal calibration')
    report['renderCalibration']=MEASURED
    return report


def apply(u,actors,output,namespace):
    return calibrated(u,actors,base.apply(u,actors,output,namespace))


def verify(u,actors,report):
    result=base.verify(u,actors,report)
    for _,(_,c) in base.owners(u,actors).items():
        stage=nodes(u,c.get_material(0))
        base.require(all(stage[k].get_editor_property('code')==v for k,v in [
            ('natural-base_color',COLOR),('natural-specular',SPECULAR),('natural-roughness',ROUGH),
            ('door-traffic-centimetres',wear.code())]),'Saved turf grade or worn approach differs')
    return dict(result,photographAndTwoLightingRegions=report['renderCalibration'],staggeredContactPatches=len(wear.PATCHES))
