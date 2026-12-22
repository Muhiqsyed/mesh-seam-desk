# Mesh Seam Desk

A dependency-free, offline inspection bench for a small triangulated OBJ model. It highlights open edges, inconsistent face winding and edges shared by more than two faces. A maker can cap a simple convex planar boundary without silently rewriting the original triangles.

**AI-assisted portfolio demonstration.** The included open-top box is synthetic; the tool is not a full mesh editor or a solid-validity checker.

## Run on Windows

1. Download or clone the repository and extract it.
2. Double-click `index.html` in File Explorer. It opens directly in Chrome, Edge or Firefox; no server, Python or Node is needed for the demo.
3. Inspect the loaded box. Four orange open edges form a single directed boundary loop, with 10 triangles and no winding or nonmanifold faults.
4. Select the loop (already selected) and press **Apply planar cap**. The cap adds two green triangles, preserving the original faces. There are now 12 triangles and zero open edges.
5. Rotate the view and press **Download OBJ** to save the modified model. Load the model in a 3D editor for further review.
6. Replace the text with a restricted triangle OBJ and click **Inspect mesh**. Invalid input disables export and capping. **Load sample** resets the bench.

## Input and scope

- Supported records: comments, blank lines, `v x y z`, and `f a b c` with positive one-based indices referring to previously declared vertices. No normals, textures, slash attributes, materials, polygons, or negative indices.
- Limit: 200,000 text characters, 2,500 vertices, 5,000 triangles, absolute coordinate values up to 1,000,000. The model is processed in memory only; paste synthetic or non-sensitive data.
- The inspector keys each edge by its unordered vertex-index pair. One incident face means open edge; two with identical direction means winding fault; more than two means nonmanifold edge.
- A boundary qualifies only when its graph is a directed cycle. Capping requires clean winding and nonmanifold edge counts, no branching boundaries, at most 128 vertices in the selected loop, planarity within relative tolerance 1e-8 and a strict convex half-plane test. This rejects concave, self-crossing, collinear and nonplanar boundaries.
- A reversed fan of triangles closes the selected loop while maintaining orientation. The projected strict-convexity check and post-cap incidence audit ensure the proposed patch does not duplicate an existing triangle or create an edge topology defect.
- **Limitations:** this is indexed-edge topology, not a geometric intersection test or vertex-manifold check. It does not weld coincident vertices, repair duplicate geometric triangles, check inward/outward orientation globally, detect disconnected shells or prove watertight solid validity. A convex cap can intersect geometry elsewhere; inspect the resulting model before use. SVG view is a fixed-elevation wire/face projection, not a full renderer.

## Rebuild or test

Node.js 18+ is needed only for development. No packages are required.

```powershell
node build.js
node --test core.test.js
```

The tests cover the box before/after and OBJ round-trip, 120 independently checked convex cone cases using directed incidence, Euler characteristic and projected area, malformed input, degenerate faces, winding, nonmanifold and branching boundaries, and refusal of inappropriate cap shapes.

## Files

- `index.html`: standalone offline demo, generated.
- `app.html`: browser interface template.
- `core.js`: parser, audit, safe-limited cap planner and serializer.
- `build.js`: embeds the core into the template.
- `core.test.js`: Node test suite.
