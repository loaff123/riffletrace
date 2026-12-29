// A drawn section with broad terraces, and a deliberately pooled stress case.
export const bench={q:20,energy:1.785,points:[
  [0,4.25],[3,1.5],[12,1.5],[13.5,0],[17.5,0],[19,1.5],[30,1.5],[34,4.25]
]}
export const shoal={q:8,energy:1.7,points:[
  [0,3],[2,1.2],[5,1.2],[6,0],[8,0],[10,1.5],[13,.85],[15,.85],[18,3]
]}
// UK Flood Channel Facility series 01 dimensions, ideal outer walls,
// illustrative discharge and energy. See REPORT.md.
export const flume={q:.2,energy:.18,points:[
  [0,.35],[0,.15],[4.1,.15],[4.25,0],[5.75,0],[5.9,.15],[10,.15],[10,.35]
]}
// A stress case where the sampled minimum is on the wrong branch.
export const high={q:21.9,energy:1.785,points:bench.points.map(([x,z])=>[x,z===4.25?10:z])}
