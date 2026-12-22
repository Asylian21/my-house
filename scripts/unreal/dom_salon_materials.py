"""Keep the house's measured surface scans and author finishes local to the new furniture."""
import dom_fittings as fittings

require = fittings.require

# Soft strata continue through the bevel of the slab. Fade individual pits
# under a pixel rather than sparkling at grazing angles or when walking past.
TRAVERTINE = """
float2 p=float2(P.x,P.y+.24*P.x+2.6*P.z);
float drift=1.5*sin(p.x*.081+p.y*.13)+.67*sin(p.x*.18-p.y*.27)
            +.13*sin(1.7*p.x+.13*p.y)+.11*sin(p.y*2.15-p.x*1.05);
float v=p.y+drift+.28*sin(.67*p.y-.45*p.x);
float cloud=.052*sin(.44*v+.15*sin(.71*p.x))+.034*sin(1.5*v+.47*sin(.28*p.x));
float lamina=smoothstep(.72,1.,sin(2.8*v+.38*sin(4.3*p.x)+.75*sin(1.2*p.y)));
float2 q=float2(p.x*2.15,v*4.85);
float2 cell=floor(q);
float3 h=frac(float3(cell.xyx)*float3(.1031,.1030,.0973));
h+=dot(h,h.yzx+33.33);
h=frac((h.xxy+h.yzz)*h.zyx);
float pit=(1.-smoothstep(.024,.20,length(frac(q)-.27-.46*h.xy)))*smoothstep(.67,1.,h.z);
float fade=1.-smoothstep(.18,.92,max(fwidth(q.x),fwidth(q.y)));
float mineral=1.+cloud-.048*lamina-.41*pit*fade;
float scan=dot(Src,float3(.26,.65,.09));
return saturate(Tint*Shade*min(1.23,.56+.74*scan)*mineral);
"""

# The scan carries large-scale variance. Yarn width is in millimetres, and
# the ambient occlusion along a seam is painted into the vertex stream.
WOVEN = """
float3 n=normalize(GeometricNormal), a=abs(n);
float3 p=Position-BoundsCenter;
float2 uv=a.x>a.y && a.x>a.z ? p.yz : (a.y>a.z ? p.xz : p.xy);
float2 q=uv/float2(.157,.213);
float2 w=fwidth(q);
float2 fade=exp(-11.*w*w);
float2 yarn=sin(6.2831853*(q+.066*sin(q.yx*2.8)))*fade;
float slub=sin(dot(p,float3(1.75,2.1,1.67)))*cos(dot(p,float3(1.13,-1.45,.95)));
return float4(yarn,slub*exp(-2.2*dot(w,w)),0.);
"""

def make(u, folder, model, sources):
    g = fittings.sibling('visual-upgrade-exterior').Writer(u, folder)
    mats = {'DriveGrate': sources['ManholeRims'], 'DriveSlot': sources['Keyholes']}
    require(mats['DriveSlot'].get_name() == 'M_Graphite' and
            mats['DriveGrate'].get_name() == 'M_trim_3a5bc6929d', 'Unknown driveway finish')
    for key, (hex_color, roughness, metallic) in model['finishes'].items():
        name = 'M_Salon' + key
        path = folder+'/'+name
        require(not g.assets.does_asset_exist(path), 'Expected a fresh material folder')
        cloth = key in ('Oat', 'Flax', 'Spice', 'Moss')
        source = sources.get('Cloth' if cloth else key)
        rgb = [(v/255.)**2.2 for v in bytes.fromhex(hex_color[1:])]
        if source:
            mat = g.assets.duplicate_asset(source.get_path_name().split('.')[0], path)
        else:
            mat = u.AssetToolsHelpers.get_asset_tools().create_asset(name,folder,u.Material,u.MaterialFactoryNew())
        require(mat, 'Could not author '+name)
        shade = g.node(mat,'cavity',u.MaterialExpressionVertexColor)
        if cloth:
            nodes = list(g.lib.get_material_expressions(mat))
            def role(key):
                result, = [v for v in nodes if str(v.get_editor_property('desc')).endswith(':'+key)]
                return result
            require(mat.get_editor_property('shading_model') == u.MaterialShadingModel.MSM_CLOTH, 'Expected Cloth')
            role('color').set_editor_property('constant',u.LinearColor(*rgb,1.))
            role('filtered-metric-woven-yarn').set_editor_property('code',WOVEN)
            role('retained-scan-BaseColor').set_editor_property('code',
                'return Source*(.95+.045*Signal.z+.043*Signal.x*Signal.y+.033*Signal.y);')
            role('retained-scan-Normal').set_editor_property('code',
                fittings.sibling('visual-upgrade-seating').WEAVE_NORMAL.replace('.013','.048').replace('.009','.037'))
            albedo = g.custom(mat,'upholstery-seam-shadow','return Src*Shade;',
                              {'Src':(role('retained-scan-BaseColor'),''),'Shade':(shade,'R')},3)
            attr = role('retained-cloth-attributes-with-woven-finish')
            pin, = [str(x) for x in g.lib.get_material_expression_input_names(attr)
                    if str(x).replace(' ','').lower() == 'basecolor']
            require(g.lib.connect_material_expressions(albedo,'',attr,pin), 'Cannot attach seam pigment')
        else:
            props = {'Tint':(g.vector(mat,'pigment',rgb),''), 'Shade':(shade,'R')}
            code = 'return Tint*Shade;'
            if source:
                props['Src'] = g.input(mat,'BASE_COLOR')
                if key == 'Stone':
                    props['P'] = (g.node(mat,'metric-strata',u.MaterialExpressionLocalPosition),'')
                    code = TRAVERTINE
                else:
                    code = 'return saturate(Tint*Shade*clamp(.17+.85*Src/float3(.30,.225,.155),.45,1.85));'
                rough = g.custom(mat,'satin-finish',f'return clamp({roughness}+.51*(R-.5),.23,.67);',
                                 {'R':g.input(mat,'ROUGHNESS')},1)
            else:
                rough = g.scalar(mat,'satin-finish',roughness)
                g.out(g.scalar(mat,'metal',metallic),'METALLIC')
            g.out(g.custom(mat,'tinted-finish',code,props,3),'BASE_COLOR')
            g.out(rough,'ROUGHNESS')
        errors = list(g.lib.recompile_material(mat) or [])
        require(not errors,'Material compiler '+name+': '+str(errors))
        g.assets.set_metadata_tag(mat,'BreziGeneratedBy','scripts/unreal/dom_salon_materials.py')
        require(g.assets.save_loaded_asset(mat,False), 'Cannot persist '+name)
        mats[key] = mat
    return mats
