const test=require("node:test");
const assert=require("node:assert/strict");
const M=require("./core");
const asOBJ=(vertices,faces)=>M.toOBJ({vertices,faces});
function cone(points){return M.parse(asOBJ([...points,[0,0,1]],points.map((_,i)=>[i,(i+1)%points.length,points.length])));}
function regular(n,r=2,shift=0){
 return Array.from({length:n},(_,i)=>{let a=2*Math.PI*i/n+shift;return [r*Math.cos(a),r*Math.sin(a),0]});
}
test("box sample closes exactly four edges, preserves original triangles, and round-trips exported model",()=>{
 const m=M.parse(M.sample),a=M.audit(m);assert.equal(a.boundary.length,4);assert.equal(a.loops.length,1);assert.equal(a.winding.length,0);
 const cap=M.plan(m,0);assert.equal(cap.added.length,2);assert.equal(cap.mesh.faces.length,12);assert.deepEqual(cap.mesh.faces.slice(0,10),m.faces);assert.equal(m.faces.length,10);
 assert.equal(cap.after.boundary.length,0);assert.deepEqual(M.parse(M.toOBJ(cap.mesh)),cap.mesh);
});
test("convex cone caps satisfy independent directed incidence, Euler characteristic, and projected area",()=>{
 // Independent oracle: closed orientable cone+bases has Euler characteristic 2,
 // every pair of ordered directed edges balances, and triangles cover shoelace area.
 for(let n=3;n<=32;n++)for(let k=0;k<4;k++){
  const points=regular(n,1+k*.9,k*.27);
  const cap=M.plan(cone(points),0),{vertices,faces}=cap.mesh;
  const directed=new Map();
  for(const f of faces)for(let i=0;i<3;i++){let key=f[i]+","+f[(i+1)%3];directed.set(key,(directed.get(key)||0)+1)}
  for(const [key,count] of directed){let [x,y]=key.split(",");assert.equal(count,1);assert.equal(directed.get(y+","+x),1)}
  assert.equal(vertices.length-directed.size/2+faces.length,2);
  const polygonArea=Math.abs(points.reduce((s,p,i)=>{let q=points[(i+1)%n];return s+p[0]*q[1]-p[1]*q[0]},0))/2;
  let triArea=0;
  for(const f of cap.added){const [a,b,c]=f.map(i=>vertices[i]);triArea+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2}
  assert.ok(Math.abs(triArea-polygonArea)<1e-8);
 }
});
test("refuses concave or crossing planar boundaries",()=>{
 const concave=cone([[0,0,0],[2,0,0],[1,.5,0],[2,2,0],[0,2,0]]);
 assert.throws(()=>M.plan(concave,0),/convex/);
 const star=regular(5);const crossed=cone([star[0],star[2],star[4],star[1],star[3]]);
 assert.throws(()=>M.plan(crossed,0),/convex/);
});
test("refuses collinear boundary points and nonplanar caps",()=>{
 assert.throws(()=>M.plan(cone([[0,0,0],[1,0,0],[2,0,0],[2,2,0],[0,2,0]]),0),/convex|Collinear/);
 const p=regular(5);p[2][2]=.1;assert.throws(()=>M.plan(cone(p),0),/not planar/);
});
test("reports inconsistent winding and prevents capping",()=>{
 const m=M.parse(M.sample);m.faces[0].reverse();
 assert.ok(M.audit(m).winding.length>0);assert.throws(()=>M.plan(m,0),/winding/);
});
test("reports three incident triangles and prevents capping",()=>{
 const m=M.parse(M.sample);m.vertices.push([1,1,3]);m.faces.push([0,1,8]);
 assert.equal(M.audit(m).nonmanifold.length,1);assert.throws(()=>M.plan(m,0),/nonmanifold/);
});
test("reports branching boundary graph",()=>{
 const m=M.parse("v 0 0 0\nv 1 0 0\nv 0 1 0\nv -1 0 0\nv 0 -1 0\nf 1 2 3\nf 1 4 5");
 assert.equal(M.audit(m).open.length,1);assert.equal(M.audit(m).loops.length,0);assert.throws(()=>M.plan(m,0),/branching/);
});
test("refuses a cap coinciding with a single existing triangle",()=>{
 const m=M.parse("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3");assert.throws(()=>M.plan(m,0),/duplicate/);
});
test("parser rejects unsupported or invalid face and vertex records",()=>{
 for(const bad of ["v NaN 0 0","v 1e7 0 0","f 1 2 99","f 1/1 2 3","f 1 2 2","f 1 2 3 4","v 0 0 0\nf 1 2 9","vt 0 1","f 1 2 3"]){
 assert.throws(()=>M.parse(M.sample+"\n"+bad));
 }
 assert.throws(()=>M.parse("v 0 0 0\nv 1 0 0\nv 2 0 0\nf 1 2 3"),/Degenerate/);
});
