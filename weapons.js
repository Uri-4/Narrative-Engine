import * as THREE from 'three';
import { scene, camera } from './core.js';

export const NPC_SWING_INTERVAL = 1.0;
export const NPC_SWING_DURATION = 0.28;

function makeClubMesh() {
  const group  = new THREE.Group();
  const wood   = new THREE.MeshLambertMaterial({ color: 0x5c3a1e });
  const headMat = new THREE.MeshLambertMaterial({ color: 0x7a4e28 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.70, 8), wood);
  const head   = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.07, 0.28, 8), headMat);
  head.position.y = 0.49;
  group.add(handle, head);
  return group;
}

function makeSpearMesh() {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 8), new THREE.MeshLambertMaterial({ color: 0x8b6914 }));
  const tip   = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 8), new THREE.MeshLambertMaterial({ color: 0xbbbbbb }));
  tip.position.y = 0.85;
  group.add(shaft, tip);
  return group;
}

function makeAxeMesh() {
  const group  = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8), new THREE.MeshLambertMaterial({ color: 0x5c3a1e }));
  const blade  = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.06), new THREE.MeshLambertMaterial({ color: 0x999999 }));
  blade.position.y = 0.48;
  group.add(handle, blade);
  return group;
}

function placeWorldWeapon(mesh, x, y, z) {
  mesh.position.set(x, y, z);
  mesh.rotation.z = Math.PI / 2;
  scene.add(mesh);
}

function mountHeldWeapon(mesh, px, py, pz, rx, ry, rz, scale) {
  mesh.visible = false;
  mesh.position.set(px, py, pz);
  mesh.rotation.set(rx, ry, rz);
  mesh.scale.setScalar(scale);
  camera.add(mesh);
}

function spearConfig() {
  return {
    worldMesh: makeSpearMesh(), heldMesh: makeSpearMesh(), inWorld: true,
    restPos: { x: 0.20, y: -0.35, z: -0.70 }, restRot: { x: -1.2, y: -0.15, z: -0.08 },
    swingType: 'thrust', thrustDist: -0.80, swingDuration: 0.20, weaponForce: 1.4, heldScale: 0.65,
    npcMesh: makeSpearMesh(), npcRestPos: { x: 0.35, y: 0.1, z: 0.0 }, npcRestRot: { x: 1.5, y: 0, z: 0.1 },
    npcSwingType: 'thrust', npcThrustDist: -0.55,
    npcHolder: null, npcSwingAccum: 0, npcSwingTimer: 0, npcSwinging: false, seekingNPC: null,
  };
}

export const WEAPONS = {
  club: {
    worldMesh: makeClubMesh(), heldMesh: makeClubMesh(), inWorld: true,
    restPos: { x: 0.28, y: -0.45, z: -0.75 }, restRot: { x: 0.15, y: -0.35, z: 0.20 },
    swingType: 'arcX', swingArc: -2.2, swingDuration: 0.22, weaponForce: 1.0, heldScale: 0.75,
    npcMesh: makeClubMesh(), npcRestPos: { x: 0.38, y: 0.0, z: 0.2 }, npcRestRot: { x: -0.2, y: 0.2, z: 0.1 },
    npcSwingType: 'arcX', npcHolder: null, npcSwingAccum: 0, npcSwingTimer: 0, npcSwinging: false, seekingNPC: null,
  },
  spear:  spearConfig(),
  spear2: spearConfig(),
  spear3: spearConfig(),
  axe: {
    worldMesh: makeAxeMesh(), heldMesh: makeAxeMesh(), inWorld: true,
    restPos: { x: 0.32, y: -0.40, z: -0.70 }, restRot: { x: 0.25, y: 1.5, z: 0.0 },
    swingType: 'arcX', swingArc: -2.2, swingDuration: 0.26, weaponForce: 0.9, heldScale: 0.75,
    npcMesh: makeAxeMesh(), npcRestPos: { x: 0.38, y: 0.0, z: 0.2 }, npcRestRot: { x: -0.2, y: 1.5, z: 0.1 },
    npcSwingType: 'arcX', npcHolder: null, npcSwingAccum: 0, npcSwingTimer: 0, npcSwinging: false, seekingNPC: null,
  },
};

const WEAPON_POSITIONS = {
  club:   [ 3, -1.65,  0],
  spear:  [-3, -1.65,  0],
  spear2: [ 6, -1.65,  3],
  spear3: [-6, -1.65,  3],
  axe:    [ 0, -1.65, -4],
};

for (const [name, w] of Object.entries(WEAPONS)) {
  placeWorldWeapon(w.worldMesh, ...WEAPON_POSITIONS[name]);
  mountHeldWeapon(w.heldMesh, w.restPos.x, w.restPos.y, w.restPos.z, w.restRot.x, w.restRot.y, w.restRot.z, w.heldScale);
}
