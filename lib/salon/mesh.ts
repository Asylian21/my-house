/** Local centimetres in the shared right-handed X / plan Y / up frame.
 * GeometryScript and Babylon each apply their axis change once at export. */
export type Point = [number, number, number];
export type Pair = [number, number];
export type Finish = 'Oat'|'Flax'|'Moss'|'Spice'|'Oak'|'Stone'|'Bronze'|'Cover'|'Page'|'Glaze'|'Coffee';
export type Profile = [number, number, number?]; // radius or inset, height, optional shade
export const tau = 2 * Math.PI;
export const { sin, cos, exp, sqrt, abs, pow } = Math;
export const bell = (x:number) => exp(-x*x);
export const unit = (p:Point) => mul(p,1/Math.hypot(...p));
export const mul = ([x,y,z]:Point,k:number):Point => [x*k,y*k,z*k];
export const add = (p:Point,q:Point,k=1):Point => [p[0]+k*q[0],p[1]+k*q[1],p[2]+k*q[2]];
export const cross = ([x,y,z]:Point,[i,j,k]:Point):Point => [y*k-z*j,z*i-x*k,x*j-y*i];
export const range = <T>(n:number,f:(i:number)=>T) => Array.from({length:n},(_,i)=>f(i));
export const rotate = (x:number,y:number,a:number):Pair => [x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)];

export class Part {
  vertices: Point[] = [];
  indices: number[] = [];
  uvs: Pair[] = [];
  shade: number[] = [];
  constructor(readonly label:string, readonly finish:Finish, readonly dense:boolean) {}
  vertex(p:Point, tone=1, uv:Pair=[p[0]/100,(p[1]+p[2])/100]){
    this.uvs.push(uv);
    this.shade.push(tone);
    return this.vertices.push(p)-1;
  }
  /** Join CCW rings from bottom to top. Share vertices along the wrap seam. */
  join(a:number[],b:number[],closed=true){
    for(let i=0;i<a.length-(closed?0:1);i++){
      const j=(i+1)%a.length;
      this.indices.push(a[i],a[j],b[j],a[i],b[j],b[i]);
    }
  }
  cap(ring:number[],center:number,up:boolean){
    for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length;
      this.indices.push(center,up?ring[i]:ring[j],up?ring[j]:ring[i]);
    }
  }
  /** Swept welts, turned mouldings and tassels. Parallel transport avoids
   * jumps in the section as the axis turns from horizontal to vertical. */
  cord(points:Point[],radius:number,tone:number,closed=true,sides=this.dense?10:6) {
    let v:Point = [0,0,1];
    const rings=points.map((p,i)=>{
      const next=points[i+1]??(closed?points[0]:p),prev=points[i-1]??(closed?points.at(-1)!:p);
      const t=unit(add(next,prev,-1));
      if(Math.hypot(...cross(v,t))<.01)v=abs(t[0])<.9?[1,0,0]:[0,1,0];
      const u=unit(cross(v,t));
      v=cross(t,u);
      return range(sides,j=>{
        const angle=tau*j/sides;
        return this.vertex(add(add(p,u,radius*cos(angle)),v,radius*sin(angle)),tone);
      });
    });
    for(let i=1;i<rings.length;i++)this.join(rings[i-1],rings[i]);
    if(closed)this.join(rings.at(-1)!,rings[0]);
    else{
      this.cap(rings[0],this.vertex(points[0],tone),false);
      this.cap(rings.at(-1)!,this.vertex(points.at(-1)!,tone),true);
    }
  }
  /** A closed plan with true circular corner fillets. A bevel changes the
   * corner radius by the same amount as the edge, so it remains constant. */
  slab(x:number,y:number,w:number,d:number,r:number,profile:Profile[],angle=0,n=this.dense?12:7){
    const halfX=w/2-r,halfY=d/2-r;
    const rings=profile.map(([inset,z,tone=1])=>range(4*(n+1),i=>{
      const q=Math.floor(i/(n+1)),t=(q+i%(n+1)/n)*Math.PI/2;
      const a=halfX*(q===0||q===3?1:-1)+(r-inset)*cos(t);
      const b=halfY*(q<2?1:-1)+(r-inset)*sin(t);
      const [u,v]=rotate(a,b,angle);
      return this.vertex([x+u,y+v,z],tone,[a/100,b/100]);
    }));
    this.cap(rings[0],this.vertex([x,y,profile[0][1]],profile[0][2],[0,0]),false);
    for(let i=1;i<rings.length;i++)this.join(rings[i-1],rings[i]);
    this.cap(rings.at(-1)!,this.vertex([x,y,profile.at(-1)![1]],profile.at(-1)![2],[0,0]),true);
  }
  turn(x:number,y:number,profile:Profile[],n=this.dense?80:48){
    const rings=profile.map(([r,z,tone=1])=>range(n,i=>{
      const u=r*cos(tau*i/n),v=r*sin(tau*i/n);
      return this.vertex([x+u,y+v,z],tone,[u/100,v/100]);
    }));
    this.cap(rings[0],this.vertex([x,y,profile[0][1]],profile[0][2],[0,0]),false);
    for(let i=1;i<rings.length;i++)this.join(rings[i-1],rings[i]);
    this.cap(rings.at(-1)!,this.vertex([x,y,profile.at(-1)![1]],profile.at(-1)![2],[0,0]),true);
  }
}

export function kit(dense:boolean){
  const parts:Record<string,Part>={};
  return {
    dense,parts,
    piece(id:string,label:string,finish:Finish){
      if(parts[id])throw new Error('Duplicate salon part '+id);
      return parts[id]=new Part(label,finish,dense);
    }
  };
}
export type Kit = ReturnType<typeof kit>;
