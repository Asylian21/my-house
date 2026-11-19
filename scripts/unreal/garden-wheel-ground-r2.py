"""Match the private frontage to its actual neighbouring soil at the old render-layer handoff."""
from importlib import util
from pathlib import Path


def sibling(name):
    spec=util.spec_from_file_location(name.replace('-','_'),Path(__file__).with_name(name+'.py'))
    file=util.module_from_spec(spec)
    spec.loader.exec_module(file)
    return file


base=sibling('garden-wheel-ground')
require=base.require
PROPERTIES=(('base_color','Colour',3),('normal','Normal',3),('roughness','Roughness',1),
            ('specular','Specular',1),('ambient_occlusion','Occlusion',1))
DOMAIN="""
float side=smoothstep(-1527.,-1469.,P.x)*(1.-smoothstep(-875.,-871.,P.x));
return side*smoothstep(774.,793.,P.y)*(1.-smoothstep(1069.,1080.,P.y));"""
ZONE="""
float s=6.2*sin(P.y*.032)+3.8*sin(P.y*.061);
float across=smoothstep(-1464.+s,-1315.+s,P.x)*(1.-smoothstep(-888.,-871.,P.x));
float wave=6.*sin(P.x*.019+P.y*.007)+4.*cos(P.x*.036-P.y*.009);
float d=saturate((P.y-(808.+wave))/(264.+.35*wave));
float ease=lerp(d,d*d*(3.-2.*d),.40);
return float3(lerp(Established.x,across*(1.-ease),Private),Established.yz);"""


def inputs(lib,material,node):
    names=list(map(str,lib.get_material_expression_input_names(node)))
    parents=list(lib.get_inputs_for_material_expression(material,node))
    require(len(names)==len(parents),'Incomplete commissioned material graph')
    return dict(zip(names,parents))


def channel(lib,child,parent):
    result=lib.get_input_node_output_name_for_material_expression(child,parent)
    require(isinstance(result,str),'Could not read original material connection')
    return result


def make_reference(u,src,namespace):
    """Keep the live verge's world projection, aerial image, textures, BRDF and camera-distance curve together."""
    lib=u.MaterialEditingLibrary
    fn=u.AssetToolsHelpers.get_asset_tools().create_asset('MF_PrivateFrontVerge',namespace+'/Ground',u.MaterialFunction,u.MaterialFunctionFactoryNew())
    require(fn,'Cannot author the private frontage reference')
    lib.delete_all_material_expressions_in_function(fn)
    nodes=base.old.r2.nodes(u,src)
    clones={}
    def transfer(n):
        if n in clones:
            return clones[n]
        origin=inputs(lib,src,n)
        dependencies={name:transfer(p) for name,p in origin.items() if p}
        copy=lib.duplicate_material_expression(None,fn,n)
        require(copy and copy.get_outer()==fn,'Cannot transfer verge expression')
        for name,p in dependencies.items():
            require(lib.connect_material_expressions(p,channel(lib,n,origin[name]),copy,name),'Cannot register original verge pin '+name)
        clones[n]=copy
        return copy
    for i,(prop,output,_) in enumerate(PROPERTIES):
        root=nodes['natural-'+prop]
        original=inputs(lib,src,root)['Old']
        end=lib.create_material_expression_in_function(fn,u.MaterialExpressionFunctionOutput,2550,200*i)
        end.set_editor_property('output_name',output)
        end.set_editor_property('sort_priority',i)
        require(lib.connect_material_expressions(transfer(original),channel(lib,root,original),end,''),'Cannot bind true verge '+prop)
    lib.update_material_function(fn)
    require(u.EditorAssetLibrary.save_loaded_asset(fn,False),'Cannot save verge function')
    return fn,len(clones)


def polish(u,actors,namespace):
    lib=u.MaterialEditingLibrary
    owners=base.old.r2.base.owners(u,actors)
    materials={k:c.get_material(0) for k,(_,c) in owners.items()}
    fn,registered=make_reference(u,materials['edge'],namespace)
    for key,m in materials.items():
        nodes=base.old.r2.nodes(u,m)
        g=base.exterior.Writer(u,namespace)
        zone=nodes['lawn-blend-world-cm']
        position=next(n for n in lib.get_inputs_for_material_expression(m,zone) if isinstance(n,u.MaterialExpressionWorldPosition))
        domain=g.custom(m,'frontage-blend-area',DOMAIN,{'P':(position,'')},1)
        ramp=g.custom(m,'frontage-lightness-profile',ZONE,{'P':(position,''),'Private':(domain,''),'Established':(zone,'')},3)
        if key=='parcel':
            fn_call=g.node(m,'true-street-side-verge',u.MaterialExpressionMaterialFunctionCall)
            require(fn_call.set_material_function(fn),'Cannot attach source-matched roadside response')
        for prop,output,width in PROPERTIES:
            node=nodes['natural-'+prop]
            if key=='parcel':
                original=inputs(lib,m,node)['Old']
                mix=g.custom(m,'original-verge-'+prop,'return lerp(Base,Frontage,Private);',
                             {'Base':(original,channel(lib,node,original)),'Frontage':(fn_call,output),'Private':(domain,'')},width)
                require(lib.connect_material_expressions(mix,'',node,'Old'),'Cannot interpolate source-matched verge response')
            require(lib.connect_material_expressions(ramp,'',node,'Zone'),'Cannot bind graduated private apron')
        require(not list(lib.recompile_material(m)) and u.EditorAssetLibrary.save_loaded_asset(m,False),'New private frontage material did not compile')
    return {'vergeFunction':fn.get_path_name(),'originalVergeExpressions':registered}


def apply(u,actors,output,namespace):
    report=base.apply(u,actors,output,namespace)
    report['frontage']=polish(u,actors,namespace)
    return report


def verify(u,actors,report):
    result=base.verify(u,actors,report)
    lib=u.MaterialEditingLibrary
    fn=u.EditorAssetLibrary.load_asset(report['frontage']['vergeFunction'])
    require(fn and len(lib.get_material_function_expressions(fn))==report['frontage']['originalVergeExpressions']+len(PROPERTIES),
            'Reopened original frontage response is incomplete')
    for key,(_,c) in base.old.r2.base.owners(u,actors).items():
        m=c.get_material(0); nodes=base.old.r2.nodes(u,m)
        require(nodes['frontage-blend-area'].get_editor_property('code')==DOMAIN and
                nodes['frontage-lightness-profile'].get_editor_property('code')==ZONE,'Reopened frontage profile differs')
        for prop,output,_ in PROPERTIES:
            node=nodes['natural-'+prop];ins=inputs(lib,m,node)
            require(ins['Zone']==nodes['frontage-lightness-profile'],'Graduated verge input missing')
            if key=='parcel':
                mix=nodes['original-verge-'+prop];ref=inputs(lib,m,mix)['Frontage']
                require(ins['Old']==mix and ref.get_editor_property('material_function')==fn and channel(lib,mix,ref)==output,
                        'Actual field sample missing from the opaque apron')
    return dict(result,registeredVergeExpressions=report['frontage']['originalVergeExpressions'],
                privateBlendLengthCm=264,calibratedFromActualRoughFrontage=True)
