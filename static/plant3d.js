/* Plant Care hero: a glossy 3D potted plant that turns slowly and follows the mouse (three.js, offline). Cosmetic only. */
(function () {
  if (typeof THREE === 'undefined') return;
  var host = document.querySelector('.hero .badge-big'); if (!host) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canvas = document.createElement('canvas'), renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); } catch (e) { return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setClearColor(0x000000, 0); renderer.outputEncoding = THREE.sRGBEncoding;
  host.appendChild(canvas); host.closest('.hero').classList.add('has3d');
  var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 50); cam.position.set(0, 2.0, 5.6); cam.lookAt(0, 1.55, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7fa8ff, .55));
  var key = new THREE.DirectionalLight(0xffffff, .95); key.position.set(3, 6, 5); scene.add(key);
  var rim = new THREE.PointLight(0xff6fa0, 1.2, 14); rim.position.set(-3, 3, -2); scene.add(rim);
  var fill = new THREE.PointLight(0x6fd8ff, 1.0, 14); fill.position.set(3, 1, 3); scene.add(fill);
  var plant = new THREE.Group(); scene.add(plant);

  // pot (lathe) + rim + soil
  var prof = [[.001, 0], [.5, 0], [.58, .06], [.76, .95], [.8, 1.02], [.74, 1.05], [.001, 1.05]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
  var potMat = new THREE.MeshPhysicalMaterial({ color: 0xe8502f, roughness: .35, clearcoat: 1, clearcoatRoughness: .15, emissive: 0xff5a3a, emissiveIntensity: .02 });
  plant.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48), potMat));
  var rimM = new THREE.Mesh(new THREE.TorusGeometry(.78, .07, 16, 56), new THREE.MeshPhysicalMaterial({ color: 0xff9a7d, roughness: .25, clearcoat: 1 }));
  rimM.rotation.x = Math.PI / 2; rimM.position.y = 1.03; plant.add(rimM);
  var soil = new THREE.Mesh(new THREE.CylinderGeometry(.72, .72, .06, 40), new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 1 })); soil.position.y = .98; plant.add(soil);
  var band = new THREE.Mesh(new THREE.TorusGeometry(.66, .035, 12, 48), new THREE.MeshPhysicalMaterial({ color: 0xffe27a, roughness: .3, clearcoat: 1 }));
  band.rotation.x = Math.PI / 2; band.position.y = .62; band.scale.set(1.0, 1.0, 1.0); plant.add(band);

  // stem
  var curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1, 0), new THREE.Vector3(.06, 1.6, .02), new THREE.Vector3(-.05, 2.2, 0), new THREE.Vector3(0, 2.7, 0)]);
  plant.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, .055, 10, false), new THREE.MeshPhysicalMaterial({ color: 0x2fbf6b, roughness: .4, clearcoat: .6 })));

  // leaf geometry with its base at the origin
  var sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(.12, .34, .6, .4, 1, 0); sh.bezierCurveTo(.6, -.4, .12, -.34, 0, 0);
  var lg = new THREE.ExtrudeGeometry(sh, { depth: .04, bevelEnabled: true, bevelThickness: .03, bevelSize: .025, bevelSegments: 3, curveSegments: 20 });
  var pos = lg.attributes.position;
  for (var k = 0; k < pos.count; k++) { var x = pos.getX(k), y = pos.getY(k); pos.setZ(k, pos.getZ(k) + .22 * x * x + .3 * y * y); }
  lg.computeVertexNormals();
  var cv = document.createElement('canvas'); cv.width = cv.height = 128; var g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(10,90,50,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke(); g.lineWidth = 1.4;
  for (var i = 1; i < 7; i++) { var xx = i * 17; [-1, 1].forEach(function (s) { g.beginPath(); g.moveTo(xx, 64); g.quadraticCurveTo(xx + 12, 64 + s * 18, xx + 28, 64 + s * 46); g.stroke(); }); }
  var tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.repeat.set(1, 1 / .7); tex.offset.set(0, .5);
  var greens = [0x3ddc84, 0x7ee05a, 0x19c7a0, 0x56d364, 0x2fd3a0, 0x9be85a], leaves = [];
  for (var n = 0; n < 9; n++) {
    var t = n / 8, piv = new THREE.Group(); piv.position.set(0, 1.25 + t * 1.35, 0); piv.rotation.y = n * 2.4;
    var m = new THREE.MeshPhysicalMaterial({ color: greens[n % greens.length], map: tex, roughness: .35, clearcoat: 1, clearcoatRoughness: .2, side: THREE.DoubleSide, emissive: greens[n % greens.length], emissiveIntensity: .02 });
    var lf = new THREE.Mesh(lg, m), sc = 1.15 - t * .45; lf.scale.set(sc, sc, sc); lf.rotation.z = .55 - t * .35; piv.add(lf); plant.add(piv); leaves.push({ g: piv, lf: lf, ph: n, base: .55 - t * .35 });
  }
  // flower on top
  var fl = new THREE.Group(); fl.position.set(0, 2.78, 0); fl.rotation.x = -.35;
  var pm = [0xff5d8f, 0xff8fb0]; 
  for (var q = 0; q < 8; q++) { var pt = new THREE.Mesh(lg, new THREE.MeshPhysicalMaterial({ color: pm[q % 2], roughness: .3, clearcoat: 1, side: THREE.DoubleSide, emissive: 0xff3d7a, emissiveIntensity: .1 }));
    var ph = new THREE.Group(); ph.rotation.z = q * Math.PI / 4; pt.scale.set(.5, .6, .6); pt.rotation.z = 0; ph.add(pt); fl.add(ph); }
  var core = new THREE.Mesh(new THREE.SphereGeometry(.14, 24, 18), new THREE.MeshPhysicalMaterial({ color: 0xffd23f, roughness: .3, clearcoat: 1, emissive: 0xffb000, emissiveIntensity: .3 })); core.position.z = .05; fl.add(core);
  plant.add(fl);
  // orbiting glass orbs
  var orbs = [], ocol = [0x5cc8ff, 0xffe27a, 0xb79bff, 0x8affc1];
  for (var o = 0; o < 4; o++) { var ob = new THREE.Mesh(new THREE.SphereGeometry(.13 + o * .02, 24, 18), new THREE.MeshPhysicalMaterial({ color: ocol[o], transparent: true, opacity: .7, roughness: .05, clearcoat: 1, emissive: ocol[o], emissiveIntensity: .3 })); scene.add(ob); orbs.push({ m: ob, a: o * 1.57, r: 1.5 + (o % 2) * .35, y: 1.2 + o * .5 }); }

  var tx = 0, ty = 0, mx = 0, my = 0;
  addEventListener('pointermove', function (e) { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; }, { passive: true });
  function size() { var w = host.clientWidth || 160, h = host.clientHeight || 160; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  size(); addEventListener('resize', size);
  function frame(ms) {
    var t = ms * .001; mx += (tx - mx) * .06; my += (ty - my) * .06;
    plant.rotation.y = t * .55 + mx * 1.2; plant.rotation.x = my * .18; plant.position.y = Math.sin(t * 1.4) * .06 - .1;
    for (var i = 0; i < leaves.length; i++) { var L = leaves[i]; L.lf.rotation.z = L.base + Math.sin(t * 1.3 + L.ph) * .06; }
    fl.rotation.z = t * .4;
    for (var j = 0; j < orbs.length; j++) { var b = orbs[j]; b.m.position.set(Math.cos(t * .8 + b.a) * b.r, b.y + Math.sin(t * 1.1 + b.a) * .15, Math.sin(t * .8 + b.a) * b.r); }
    renderer.render(scene, cam);
  }
  window.PLANT3D = { frame: frame };
  frame(1500);
  if (reduce || window.PC3D_NOLOOP) return;
  var raf = 0, visible = true, last = 0;
  function loop(ts) { raf = requestAnimationFrame(loop); if (ts - last < 28) return; last = ts; frame(ts); }
  function sync() { cancelAnimationFrame(raf); if (visible && !document.hidden) raf = requestAnimationFrame(loop); }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; sync(); }).observe(host);
  document.addEventListener('visibilitychange', sync); sync();
})();
