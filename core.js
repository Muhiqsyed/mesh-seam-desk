"use strict";
const MeshSeam = (() => {
  const sample = `# Open-top box: 8 vertices, 10 outward-facing triangles
v 0 0 0
v 2 0 0
v 2 2 0
v 0 2 0
v 0 0 2
v 2 0 2
v 2 2 2
v 0 2 2
f 1 3 2
f 1 4 3
f 1 2 6
f 1 6 5
f 2 3 7
f 2 7 6
f 3 4 8
f 3 8 7
f 4 1 5
f 4 5 8`;
  const sub = (a,b) => a.map((v,i)=>v-b[i]);
  const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm = a => Math.hypot(...a);
  const edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
  function parse(text) {
    if(typeof text!=="string" || text.length>200000) throw Error("OBJ must be text under 200,000 characters.");
    const vertices=[], faces=[], used=new Set();
    for(const [i,raw] of text.split(/\r?\n/).entries()){
      const line=raw.split("#")[0].trim(); if(!line)continue;
      const [tag,...parts]=line.split(/\s+/);
      const fail=msg=>{throw Error("Line "+(i+1)+": "+msg)};
      if(tag==="v"){
        if(parts.length!==3 || parts.some(s=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(s)||!Number.isFinite(Number(s))||Math.abs(Number(s))>1e6))fail("A vertex needs three finite coordinates within ±1,000,000.");
        vertices.push(parts.map(Number)); if(vertices.length>2500)fail("Maximum 2,500 vertices.");
      } else if(tag==="f"){
        if(parts.length!==3||parts.some(s=>!/^\d+$/.test(s)))fail("Use triangular faces with three positive vertex indices (no slash attributes).");
        const f=parts.map(s=>Number(s)-1);
        if(f.some(n=>!Number.isSafeInteger(n)||n<0||n>=vertices.length)||new Set(f).size!==3)fail("Face indices must refer to three distinct previously declared vertices.");
        const id=f.slice().sort((a,b)=>a-b).join(":"); if(used.has(id))fail("Duplicate triangle.");
        const a=sub(vertices[f[1]],vertices[f[0]]), b=sub(vertices[f[2]],vertices[f[0]]);
        if(norm(cross(a,b))<=1e-12*norm(a)*norm(b)||!norm(a)||!norm(b))fail("Degenerate triangle.");
        used.add(id); faces.push(f); if(faces.length>5000)fail("Maximum 5,000 faces.");
      } else fail("Only v and triangular f records are supported.");
    }
    if(!vertices.length||!faces.length)throw Error("At least one triangular face and its vertices are required.");
    return {vertices,faces};
  }
  function audit(mesh){
    const edges=new Map();
    mesh.faces.forEach((f,i)=>f.forEach((a,j)=>{
      const b=f[(j+1)%3], key=edgeKey(a,b);
      if(!edges.has(key))edges.set(key,{key,a:Math.min(a,b),b:Math.max(a,b),uses:[]});
      edges.get(key).uses.push({from:a,to:b,face:i});
    }));
    const boundary=[], winding=[], nonmanifold=[];
    for(const e of edges.values()){
      if(e.uses.length===1)boundary.push(e);
      else if(e.uses.length>2)nonmanifold.push(e);
      else if(e.uses[0].from===e.uses[1].from)winding.push(e);
    }
    const adjacency=new Map();
    for(const e of boundary){
      for(const [x,y] of [[e.a,e.b],[e.b,e.a]]){
        if(!adjacency.has(x))adjacency.set(x,[]);
        adjacency.get(x).push(y);
      }
    }
    const visited=new Set(), loops=[], open=[];
    for(const start of adjacency.keys()){
      if(visited.has(start))continue;
      const stack=[start], comp=[]; visited.add(start);
      while(stack.length){const a=stack.pop();comp.push(a);for(const b of adjacency.get(a))if(!visited.has(b)){visited.add(b);stack.push(b);}}
      if(comp.length<3||comp.some(a=>adjacency.get(a).length!==2)){open.push(comp);continue;}
      // Follow the boundary orientation used by existing triangles.
      const directed=new Map();
      for(const e of boundary)if(comp.includes(e.a)){const u=e.uses[0];if(!directed.has(u.from))directed.set(u.from,[]);directed.get(u.from).push(u.to);}
      if(comp.some(a=>(directed.get(a)||[]).length!==1)){open.push(comp);continue;}
      const ordered=[start]; let current=directed.get(start)[0]; const seen=new Set(ordered);
      while(current!==start&&!seen.has(current)){seen.add(current);ordered.push(current);current=directed.get(current)[0];}
      if(current!==start||ordered.length!==comp.length){open.push(comp);continue;}
      loops.push(ordered);
    }
    return {edges,boundary,winding,nonmanifold,loops,open};
  }
  function plan(mesh,loopIndex){
    const a=audit(mesh);
    if(a.winding.length||a.nonmanifold.length||a.open.length)throw Error("Resolve winding, nonmanifold or branching boundaries before capping.");
    const loop=a.loops[loopIndex];
    if(!loop)throw Error("Select an existing directed boundary loop.");
    if(loop.length>128)throw Error("Capping is limited to 128 boundary vertices.");
    const p=loop.map(i=>mesh.vertices[i]);
    const scale=Math.max(...p.map(v=>norm(sub(v,p[0]))));
    if(!scale)throw Error("Coincident boundary vertices.");
    // Select an initial non-collinear triple.
    let n=null;
    for(let i=1;i<p.length-1&&!n;i++){
      const v=cross(sub(p[i],p[0]),sub(p[i+1],p[0])); if(norm(v)>scale*scale*1e-10)n=v.map(x=>x/norm(v));
    }
    if(!n)throw Error("Collinear boundary.");
    if(p.some(v=>Math.abs(dot(sub(v,p[0]),n))>scale*1e-8))throw Error("Boundary is not planar within relative tolerance 1e-8.");
    // Project onto basis, then require strict convexity (no star order).
    const u=sub(p[1],p[0]); if(norm(u)<scale*1e-10)throw Error("Coincident boundary vertices.");
    const x=u.map(v=>v/norm(u)), y=cross(n,x);
    const q=p.map(v=>[dot(sub(v,p[0]),x)/scale,dot(sub(v,p[0]),y)/scale]);
    const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    // All other vertices must lie strictly to one side of each directed edge.
    // This rejects concave, self-crossing and collinear projected loops.
    const sign=Math.sign(orient(q[0],q[1],q[2]));
    if(!sign)throw Error("Collinear boundary vertices.");
    for(let i=0;i<q.length;i++)for(let j=0;j<q.length;j++){
      if(j===i||j===(i+1)%q.length)continue;
      if(sign*orient(q[i],q[(i+1)%q.length],q[j])<=1e-10)throw Error("Only simple, strictly convex planar boundaries can be capped.");
    }
    // Reverse direction so each original boundary edge has opposite incidence.
    const order=loop.slice().reverse(), added=[];
    for(let i=1;i<order.length-1;i++)added.push([order[0],order[i],order[i+1]]);
    if(mesh.faces.length+added.length>5000)throw Error("Cap would exceed the 5,000-face model limit.");
    const next={vertices:mesh.vertices.map(v=>v.slice()),faces:[...mesh.faces.map(f=>f.slice()),...added]};
    // Refuse duplicate triangles, reused diagonals, or other introduced topology defects.
    const uniq=new Set(next.faces.map(f=>f.slice().sort((a,b)=>a-b).join(":")));
    if(uniq.size!==next.faces.length)throw Error("Cap would duplicate an existing face.");
    const after=audit(next);
    if(after.nonmanifold.length||after.winding.length||after.open.length||after.boundary.length!==a.boundary.length-loop.length)throw Error("Cap would introduce a topology defect.");
    return {mesh:next,added,after};
  }
  function toOBJ(mesh){return "# Mesh Seam Desk — triangle OBJ\n"+mesh.vertices.map(v=>"v "+v.join(" ")).join("\n")+"\n"+mesh.faces.map(f=>"f "+f.map(i=>i+1).join(" ")).join("\n")+"\n";}
  return {sample,parse,audit,plan,toOBJ};
})();
if(typeof module==="object"&&module.exports)module.exports=MeshSeam;
