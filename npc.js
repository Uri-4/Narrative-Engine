import * as THREE from 'three';
import { scene } from './core.js';

export const NPC_INTERACT_DIST = 3;
const _dir = new THREE.Vector3();
const _sightDir = new THREE.Vector3();
const _sightRay = new THREE.Raycaster();

export function makeNPCMesh(bodyColor) {
  const fc = document.createElement('canvas');
  fc.width = 32; fc.height = 32;
  const ctx = fc.getContext('2d');
  ctx.fillStyle = '#ffcc88';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#222';
  ctx.fillRect(7, 10, 5, 5);
  ctx.fillRect(20, 10, 5, 5);
  ctx.fillRect(9, 21, 14, 3);
  const skin = new THREE.MeshLambertMaterial({ color: 0xffcc88 });
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 1.0, 0.4),
    new THREE.MeshLambertMaterial({ color: bodyColor })
  );
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.5, 0.5),
    [skin, skin, skin, skin, new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(fc) }), skin]
  );
  head.position.y = 0.75;
  const group = new THREE.Group();
  group.add(body);
  group.add(head);
  return group;
}

export function makeNPCState(cx, cz, perimeter, speed = 2, dirChangeInterval = 6) {
  return {
    center: new THREE.Vector3(cx, -1.5, cz),
    perimeter,
    speed,
    dirChangeInterval,
    dirChangeTimer: Math.random() * dirChangeInterval,
    state: 'wander',
    moveDir: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(),
    ray: new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(), 0, 0.8),
    frozen: false,
    greetTarget: null,
    beingGreetedBy: null,
    greetTimer: 0,
    greetCooldown: 0,
    biography: {
      stats: { hp: 100 },
      social: { friendliness: 50, mood: 'neutral' },
      bio: '',
      messages: [],
    },
  };
}

//state
export function updateNPC(mesh, state, dt, cubes) {
  if (state.greetCooldown > 0) state.greetCooldown -= dt;
  if (state.frozen) return;

  if (state.state === 'greet') {
    state.greetTimer -= dt;
    if (state.greetTimer <= 0) {
      if (state.greetTarget) {
        state.greetTarget.state.frozen = false;
        state.greetTarget.state.beingGreetedBy = null;
      }
      state.greetTarget = null;
      state.state = 'wander';
      state.greetCooldown = 15;
      return;
    }
    if (state.greetTarget) {
      _dir.subVectors(state.greetTarget.mesh.position, mesh.position);
      _dir.y = 0;
      const dist = _dir.length();
      _dir.normalize();
      mesh.rotation.y = Math.atan2(_dir.x, _dir.z);
      if (dist > NPC_INTERACT_DIST) {
        mesh.position.addScaledVector(_dir, state.speed * dt);
      }
    }
    return;
  }

  //movestate
  if (state.state === 'wander') {
    state.dirChangeTimer -= dt;
    if (state.dirChangeTimer <= 0) {
      state.moveDir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
      state.dirChangeTimer = state.dirChangeInterval;
    }
    state.ray.ray.origin.copy(mesh.position);
    state.ray.ray.direction.copy(state.moveDir);
    const blocked = state.ray.intersectObjects(cubes).length > 0;
    if (blocked || mesh.position.distanceTo(state.center) > state.perimeter) {
      state.state = 'return';
    } else {
      mesh.position.addScaledVector(state.moveDir, state.speed * dt);
      mesh.rotation.y = Math.atan2(state.moveDir.x, state.moveDir.z);
    }
  } else {
    _dir.subVectors(state.center, mesh.position);
    _dir.y = 0;
    if (_dir.length() < 0.5) {
      state.moveDir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
      state.dirChangeTimer = state.dirChangeInterval;
      state.state = 'wander';
    } else {
      _dir.normalize();
      mesh.position.addScaledVector(_dir, state.speed * dt);
      mesh.rotation.y = Math.atan2(_dir.x, _dir.z);
    }
  }
}

//see
export function canSee(observer, target, cubes, maxDist = 15) {
  const origin = observer.position.clone();
  origin.y += 0.75;
  const targetHead = target.position.clone();
  targetHead.y += 0.75;
  _sightDir.subVectors(targetHead, origin);
  const dist = _sightDir.length();
  if (dist > maxDist) return false;
  _sightDir.normalize();
  const facing = new THREE.Vector3(Math.sin(observer.rotation.y), 0, Math.cos(observer.rotation.y));
  if (facing.dot(_sightDir) < 0) return false;
  _sightRay.set(origin, _sightDir);
  _sightRay.far = dist;
  return _sightRay.intersectObjects(cubes).length === 0;
}

//entities
function spawnNPC(id, color, cx, cz, perimeter, speed, dirChange, stats, social, bio = '') {
  const mesh  = makeNPCMesh(color);
  const state = makeNPCState(cx, cz, perimeter, speed, dirChange);
  mesh.position.copy(state.center);
  scene.add(mesh);
  state.biography.id     = id;
  state.biography.stats  = stats;
  state.biography.social = social;
  state.biography.bio    = localStorage.getItem('bio_' + id) || bio;
  return { mesh, state };
}

export const npcs = [
  spawnNPC('npc_blue',    0x2255cc,  0,  -12, 18, 2.0,  6, { hp:  80, strength: 30 }, { friendliness: 70, mood: 'cheerful',          trust: 60 }),
  spawnNPC('npc_orange',  0xcc7722, 15,    5, 12, 2.5,  4, { hp: 120, strength: 80 }, { friendliness: 30, mood: 'suspicious',         trust: 20 }),
  spawnNPC('npc_green',   0x228833, -10,  -5, 14, 1.5,  8, { hp:  60, strength: 20 }, { friendliness: 90, mood: 'exuberant',          trust: 80 }),
  spawnNPC('npc_purple',  0x882288,  8,   15, 10, 3.0,  3, { hp: 150, strength: 95 }, { friendliness: 20, mood: 'hostile',            trust: 10 }),
  spawnNPC('npc_teal',    0x22aaaa, -18,  12, 16, 1.8, 10, { hp: 100, strength: 50 }, { friendliness: 55, mood: 'neutral',            trust: 50 }),
  spawnNPC('npc_red',     0xcc2244,  12,  -8, 14, 2.8,  5, { hp: 130, strength: 85 }, { friendliness: 15, mood: 'feral, aggressive',  trust:  5 }),
  spawnNPC('npc_brown',   0x884400,  -8,  18, 12, 2.2,  7, { hp: 110, strength: 75 }, { friendliness: 35, mood: 'hostile',            trust: 15 }, 'Recently widowed grieving 40 year old female seamstress'),
];
