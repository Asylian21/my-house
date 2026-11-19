"""Prepare the colour and two artist-derived relief maps of a photographed turf swatch.

Run with uv run --with numpy --with pillow before native authoring.
The generated PNGs are linear-parameter maps except for the sRGB base colour.
"""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
import json


ROOT=Path(__file__).resolve().parents[2]
ASSETS=ROOT/'output/unreal/garden-natural-turf-inputs-20261118'
ORIGINAL='https://upload.wikimedia.org/wikipedia/commons/0/09/Mowed_fresh_green_seamless_healthy_lawn_grass_turf_texture.jpg'
DIGEST='8f583d90b92e520aa523fed7ae0bef0d801b521d5ae7e02f1e44c20dc8d8b0c9'
ARTIST='Sisters.seamless'
PAGE='https://commons.wikimedia.org/wiki/File:Mowed_fresh_green_seamless_healthy_lawn_grass_turf_texture.jpg'


def prepare():
    import numpy as np
    from PIL import Image,ImageFilter
    folder=ASSETS
    folder.mkdir(parents=True,exist_ok=True)
    photo=folder/'mowed.jpg'
    if not photo.is_file():
        reference=ROOT/'output/unreal/garden-natural-20261118/reference-turf/mowed.jpg'
        photo.write_bytes(reference.read_bytes() if reference.is_file() else urlopen(ORIGINAL,timeout=60).read())
    assert sha256(photo.read_bytes()).hexdigest()==DIGEST
    im=Image.open(photo).convert('RGB')
    assert im.size==(1556,1556)
    rgb=np.asarray(im).astype('float32')/255.
    rgb=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    lum=rgb@np.array([.2126,.7152,.0722],dtype='float32')
    # Periodic edges matter on the normal map as well as colour. Remove only the
    # broad illumination of the photograph, keeping blade/leaf identity aligned.
    def wrapped_blur(plane,radius):
        pad=int(radius*4+1)
        plane=np.pad(plane,pad,mode='wrap')
        image=Image.fromarray((np.clip(plane,0,1)*255+.5).astype('uint8'))
        blurred=np.asarray(image.filter(ImageFilter.GaussianBlur(radius))).astype('float32')/255.
        return blurred[pad:-pad,pad:-pad]
    broad=wrapped_blur(lum,34)
    corrected=rgb*(np.median(broad)/np.maximum(.013,broad))[:,:,None]**.55
    average=corrected.mean((0,1))
    ratio=corrected/average
    # Open the deep inter-blade photograph shadows and roll off the reflected
    # daylight of pale blades. The local grass can then receive in-game shadows.
    graded=(.125+.875*np.power(np.clip(ratio,.012,3.0),.71))
    target=np.array([.048,.078,.033],dtype='float32')
    albedo=graded/graded.mean((0,1))*target
    surface=(.73*np.maximum(0.,rgb[:,:,1]-rgb[:,:,0]*.59)+.27*lum)
    structure=np.clip(.5+(surface-wrapped_blur(surface,8.))*.95,0.,1.)
    filtered=wrapped_blur(structure,.77)
    dx=(np.roll(filtered,-1,1)-np.roll(filtered,1,1))*.5
    dy=(np.roll(filtered,-1,0)-np.roll(filtered,1,0))*.5
    # Soft, shallow optical relief. Maps are artistic approximations from
    # the same patch; Y is encoded for the Unreal/DirectX normal convention.
    nx=-dx*2.85
    ny=dy*2.85
    length=np.sqrt(nx*nx+ny*ny+1.)
    normal=np.stack((nx/length,ny/length,1./length),axis=-1)*.5+.5
    rough=np.clip(.85-(structure-.5)*.51+(wrapped_blur(surface,13.)-.09)*.12,.75,.935)
    srgb=np.where(albedo<.0031308,albedo*12.92,1.055*albedo**(1/2.4)-.055)
    paths={}
    for key,arr in [('TurfColor',srgb),('TurfNormalDX',normal),('TurfRoughness',rough)]:
        image=Image.fromarray((np.clip(arr,0,1)*255+.5).astype('uint8')).resize((2048,2048),Image.Resampling.LANCZOS)
        if key=='TurfRoughness':
            image=image.convert('RGB')
        out=folder/(key+'.png')
        image.save(out,optimize=False,compress_level=4)
        paths[key]=sha256(out.read_bytes()).hexdigest()
    manifest=dict(photoSha256=DIGEST,maps=paths,targetMeanLinearRGB=list(map(float,target)),source=PAGE)
    (folder/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(json.dumps(manifest))


if __name__=='__main__':
    prepare()
