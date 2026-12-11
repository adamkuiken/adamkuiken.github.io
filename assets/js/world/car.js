import * as THREE from 'three';

/* A chunky comic coupe. Local +Z is forward. */
export function buildCar(gradientMap) {
  const toon = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap });
  const body = toon('#ef3e36'), dark = toon('#1d1d24'), glass = toon('#8fd3ff'), chrome = toon('#dfe3ec'), white = toon('#fff8ec');
  const head = new THREE.MeshBasicMaterial({ color: '#fff3a0' });
  const tail = new THREE.MeshBasicMaterial({ color: '#ff3b3b' });

  const car = new THREE.Group();
  const chassis = new THREE.Group();
  car.add(chassis);
  const box = (w, h, d, m, x, y, z, parent = chassis) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  box(2.2, 0.8, 4.5, body, 0, 0.85, 0);           // body
  box(2.1, 0.3, 1.5, body, 0, 1.35, 1.25);         // hood bulge
  box(1.86, 0.8, 2.1, glass, 0, 1.62, -0.45);      // cabin glass
  box(1.96, 0.16, 2.0, body, 0, 2.08, -0.5);       // roof
  box(0.16, 0.8, 0.16, body, 0.9, 1.62, 0.55);     // A pillars
  box(0.16, 0.8, 0.16, body, -0.9, 1.62, 0.55);
  box(0.18, 0.04, 4.52, white, 0.32, 1.26, 0);     // racing stripes
  box(0.18, 0.04, 4.52, white, -0.32, 1.26, 0);
  box(0.18, 0.03, 2.02, white, 0.32, 2.17, -0.5);
  box(0.18, 0.03, 2.02, white, -0.32, 2.17, -0.5);
  box(2.3, 0.32, 0.3, chrome, 0, 0.5, 2.3);         // bumpers
  box(2.3, 0.32, 0.3, chrome, 0, 0.5, -2.3);
  box(0.42, 0.26, 0.08, head, 0.68, 0.98, 2.27);    // headlights
  box(0.42, 0.26, 0.08, head, -0.68, 0.98, 2.27);
  box(0.4, 0.22, 0.08, tail, 0.72, 0.98, -2.27);    // taillights
  box(0.4, 0.22, 0.08, tail, -0.72, 0.98, -2.27);
  box(1.9, 0.12, 0.4, dark, 0, 2.2, -1.5);          // little spoiler
  box(0.12, 0.3, 0.12, dark, 0.7, 2.05, -1.5);
  box(0.12, 0.3, 0.12, dark, -0.7, 2.05, -1.5);

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.42, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.46, 8);
  hubGeo.rotateZ(Math.PI / 2);
  for (const [x, z] of [[1.05, 1.45], [-1.05, 1.45], [1.05, -1.45], [-1.05, -1.45]]) {
    const w = new THREE.Group();
    w.position.set(x, 0.5, z);
    const tyre = new THREE.Mesh(wheelGeo, dark);
    tyre.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chrome);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.1, 0.7), chrome);
    w.add(tyre, hub, spoke);
    car.add(w);
    wheels.push(w);
  }

  // headlight pool on the road, faded in at dusk/night
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
  const pool = new THREE.Shape();
  pool.moveTo(-0.9, 0);
  pool.lineTo(0.9, 0);
  pool.lineTo(4.2, 15);
  pool.quadraticCurveTo(0, 17.5, -4.2, 15);
  pool.closePath();
  const beamGeo = new THREE.ShapeGeometry(pool, 8);
  beamGeo.rotateX(Math.PI / 2);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, 0.08, 2.2);
  beam.renderOrder = 5;
  car.add(beam);

  // blob shadow (used when real shadows are off)
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.scale.set(1.5, 2.8, 1);
  blob.position.y = 0.05;
  car.add(blob);

  let spin = 0;
  return {
    object: car,
    blob,
    update(dt, speed, time, night) {
      spin += speed * dt / 0.5;
      for (const w of wheels) w.rotation.x = spin;
      chassis.position.y = Math.sin(time * 18) * 0.025 * Math.min(1, Math.abs(speed) / 20);
      beamMat.opacity = night * 0.3;
      beam.visible = night > 0.01;
    },
  };
}
