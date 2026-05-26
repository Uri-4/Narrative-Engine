import * as THREE from 'three';
import { scene } from './core.js';

export const cubes = [];
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const boxMat = new THREE.MeshLambertMaterial({ color: 0xcc8844 });

function spawnCube(x, y, z) {
  const cube = new THREE.Mesh(boxGeo, boxMat);
  cube.position.set(x, y, z);
  scene.add(cube);
  cubes.push(cube);
}

function addBuilding(bx, bz, width, depth, floors, doorX = 1) {
  for (let h = 0; h < floors; h++) {
    const y = -1.5 + h;
    for (let x = 0; x < width; x++) {
      for (let z = 0; z < depth; z++) {
        if (x !== 0 && x !== width - 1 && z !== 0 && z !== depth - 1) continue;
        if (z === 0 && h < 2 && (x === doorX || x === doorX + 1)) continue;
        spawnCube(bx + x, y, bz + z);
      }
    }
  }
}

//buildings
addBuilding(  0, -25, 5, 5, 4, 2);
addBuilding( 15, -20, 4, 4, 6, 1);
addBuilding(-15, -18, 3, 3, 5, 1);
addBuilding( 22,   2, 6, 4, 3, 2);
addBuilding(-22,   2, 5, 5, 4, 2);
addBuilding(  5,  22, 4, 4, 5, 1);
addBuilding(-12,  28, 3, 6, 7, 1);
addBuilding( -5,   8, 4, 4, 3, 1);
addBuilding( 28, -12, 5, 3, 4, 2);
addBuilding(-30,  -8, 4, 4, 5, 1);
addBuilding( 12,  28, 3, 5, 4, 1);
addBuilding(-22,  24, 4, 4, 4, 2);
addBuilding(  8, -18, 3, 3, 5, 1);

function addWall(x, z, length, axis) {
  for (let i = 0; i < length; i++) {
    if (axis === 'x') spawnCube(x + i, -1.5, z);
    else              spawnCube(x, -1.5, z + i);
  }
}

//walls
addWall(-18,  -6, 14, 'x');
addWall(  6, -10, 12, 'z');
addWall(-25,  12, 10, 'x');
addWall( 20,   4, 12, 'z');
addWall( -5,  16,  9, 'x');
addWall( 14, -18,  8, 'x');

//ramps
export const ramps = [];
const rampMat = new THREE.MeshLambertMaterial({ color: 0x8b7355 });

function addRamp(x, z, axis, dir, run = 3, depth = 2.5) {
  const rise  = 1.0;
  const len   = Math.sqrt(run * run + rise * rise);
  const angle = Math.atan2(rise, run);
  const geo   = axis === 'x'
    ? new THREE.BoxGeometry(len, 0.2, depth)
    : new THREE.BoxGeometry(depth, 0.2, len);
  const mesh = new THREE.Mesh(geo, rampMat);
  if (axis === 'x') {
    mesh.position.set(x + (run / 2) * dir, -1.5, z);
    mesh.rotation.z = angle * dir;
  } else {
    mesh.position.set(x, -1.5, z + (run / 2) * dir);
    mesh.rotation.x = -angle * dir;
  }
  scene.add(mesh);
  ramps.push(mesh);
}

addRamp(-18, -9, 'z', +1);  addRamp(-5, -9, 'z', +1);
addRamp(-18, -3, 'z', -1);  addRamp(-5, -3, 'z', -1);
addRamp(3,  -10, 'x', +1);  addRamp(3,   1, 'x', +1);
addRamp(9,  -10, 'x', -1);  addRamp(9,   1, 'x', -1);
addRamp(-25,  9, 'z', +1);  addRamp(-17,  9, 'z', +1);
addRamp(-25, 15, 'z', -1);  addRamp(-17, 15, 'z', -1);
addRamp(17,   4, 'x', +1);  addRamp(17,  14, 'x', +1);
addRamp(23,   4, 'x', -1);  addRamp(23,  14, 'x', -1);
addRamp(-5,  13, 'z', +1);  addRamp(3,   13, 'z', +1);
addRamp(-5,  19, 'z', -1);  addRamp(3,   19, 'z', -1);
addRamp(14, -21, 'z', +1);  addRamp(21, -21, 'z', +1);
addRamp(14, -15, 'z', -1);  addRamp(21, -15, 'z', -1);

//ground
const groundCanvas = document.createElement('canvas');
groundCanvas.width = 64; groundCanvas.height = 64;
const gctx = groundCanvas.getContext('2d');
gctx.fillStyle = '#558844';
gctx.fillRect(0, 0, 64, 64);
gctx.strokeStyle = '#336633';
gctx.lineWidth = 2;
gctx.strokeRect(1, 1, 62, 62);
const groundTex = new THREE.CanvasTexture(groundCanvas);
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
groundTex.repeat.set(50, 50);

export const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshLambertMaterial({ map: groundTex })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -2;
scene.add(ground);
