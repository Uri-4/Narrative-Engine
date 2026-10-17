import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { scene, camera, renderer } from './core.js';
import { WEAPONS } from './weapons.js';
import { crosshair, pauseMenu, bioPanel, bioTextarea, showBioPanel, btnResume, bubble, bubble2, chatInput } from './ui.js';
import { npcSpeak, npcChat } from './llm.js';
import { npcs, NPC_INTERACT_DIST } from './npc.js';

export const PLAYER_HEIGHT = 1.35;
export const PLAYER_RADIUS = 0.5;
export const GRAVITY       = -20;
export const JUMP_SPEED    = 8;
export const frict         = 0.2;
const DEFAULT_SPEED        = 7;

export const ps = {
  MAX_SPEED: DEFAULT_SPEED,
  equippedItem: null,
  lookingAtWeapon: null,
  flying: true,
  yVelocity: 0, forwardVelocity: 0, rightVelocity: 0,
  swingTimer: 0, swinging: false,
  bioNPC: null, bubbleNPC: null, bubbleExpiry: Infinity, bubble2Expiry: Infinity,
  paused: false,
  lastTime: performance.now(),
};

const BUBBLE_CHAR_LIMIT = 120;

export function showBubble(npcMesh, text) {
  let p1 = text, p2 = '';
  if (text.length > BUBBLE_CHAR_LIMIT) {
    const cut = text.lastIndexOf(' ', BUBBLE_CHAR_LIMIT);
    p1 = text.slice(0, cut > 0 ? cut : BUBBLE_CHAR_LIMIT);
    p2 = text.slice(p1.length).trim();
  }
  ps.bubbleNPC         = npcMesh;
  bubble.textContent   = p1;
  bubble.style.display = 'block';
  bubble2.textContent   = p2;
  bubble2.style.display = p2 ? 'block' : 'none';
  const p1Words = p1.trim().split(/\s+/).length;
  ps.bubbleExpiry  = performance.now() + Math.max(4000, p1Words * 500);
  ps.bubble2Expiry = p2 ? ps.bubbleExpiry + 2000 : ps.bubbleExpiry;
}

export const keys = {};
document.addEventListener('keydown', e => keys[e.key.toLowerCase()] = true);
document.addEventListener('keyup',   e => keys[e.key.toLowerCase()] = false);

export const controls = new PointerLockControls(camera, renderer.domElement);

export const downRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, PLAYER_HEIGHT + 0.3);
export const lookRay = new THREE.Raycaster();
export const hRay    = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(), 0, PLAYER_RADIUS);
export const _center  = new THREE.Vector2(0, 0);
export const _forward = new THREE.Vector3();
export const _right   = new THREE.Vector3();
export const _moveVec = new THREE.Vector3();
export const _pushDir = new THREE.Vector3();

export function closePanel() {
  if (ps.bioNPC) { ps.bioNPC.state.frozen = false; ps.bioNPC = null; }
  bioPanel.style.display = 'none';
  bubble.style.display   = 'none';
  bubble2.style.display  = 'none';
  ps.bubbleNPC = null;
  chatInput.blur();
}

chatInput.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key !== 'Enter') return;
  if (!chatInput.value.trim()) { closePanel(); return; }
  if (!ps.bioNPC) return;
  const text = chatInput.value.trim();
  chatInput.value = '';
  bubble.textContent    = '...';
  bubble.style.display  = 'block';
  bubble2.style.display = 'none';
  ps.bubbleNPC    = ps.bioNPC.mesh;
  ps.bubbleExpiry = Infinity;
  ps.bubble2Expiry = Infinity;
  const chatMesh = ps.bubbleNPC;
  npcChat(ps.bioNPC, text).then(reply => { showBubble(chatMesh, reply); });
});

bioTextarea.addEventListener('input', () => {
  if (ps.bioNPC) {
    ps.bioNPC.state.biography.bio = bioTextarea.value;
    localStorage.setItem('bio_' + ps.bioNPC.state.biography.id, bioTextarea.value);
  }
});

btnResume.addEventListener('click', () => controls.lock());

document.addEventListener('click', () => {
  if (!controls.isLocked) { if (!ps.paused) controls.lock(); return; }
  if (ps.equippedItem) { ps.swinging = true; ps.swingTimer = 0; return; }
  const npcHit = lookRay.intersectObjects(npcs.map(n => n.mesh), true)[0];
  if (npcHit) {
    const hit = npcs.find(n => n.mesh === npcHit.object || n.mesh.children.includes(npcHit.object));
    if (hit && !hit.state.frozen && camera.position.distanceTo(hit.mesh.position) < NPC_INTERACT_DIST) {
      hit.state.frozen = true;
      ps.bioNPC = hit;
      showBioPanel(hit);
    }
  }
});

document.addEventListener('pointerlockchange', () => {
  const locked = !!document.pointerLockElement;
  crosshair.style.display = locked ? 'block' : 'none';
  pauseMenu.style.display = locked ? 'none'  : 'block';
  ps.paused = !locked;
  if (locked) { bioPanel.style.display = 'none'; ps.bioNPC = null; }
});

document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'f') ps.flying = !ps.flying;
  if (k === 'g') ps.MAX_SPEED += 5;
  if (k === 'r') ps.MAX_SPEED = DEFAULT_SPEED;

  // focus chat input on Enter when panel is open
  if (e.key === 'Enter' && ps.bioNPC && document.activeElement !== chatInput) {
    chatInput.focus();
    return;
  }

  if (k === 'e') {
    if (ps.lookingAtWeapon && ps.equippedItem === null) {
      const w = WEAPONS[ps.lookingAtWeapon];
      scene.remove(w.worldMesh);
      w.inWorld = false;
      ps.equippedItem = ps.lookingAtWeapon;
      w.heldMesh.visible = true;
    } else if (!ps.bioNPC) {
      for (const n of npcs) {
        if (!n.state.frozen && camera.position.distanceTo(n.mesh.position) < NPC_INTERACT_DIST) {
          n.state.frozen = true;
          ps.bioNPC = n;
          showBioPanel(n);
          chatInput.value = '';
          bubble.textContent    = '...';
          bubble.style.display  = 'block';
          bubble2.style.display = 'none';
          ps.bubbleNPC     = n.mesh;
          ps.bubbleExpiry  = Infinity;
          ps.bubble2Expiry = Infinity;
          npcSpeak(n).then(text => { showBubble(n.mesh, text); });
          break;
        }
      }
    }
  }

  if (k === 'q' && ps.equippedItem) {
    const w = WEAPONS[ps.equippedItem];
    w.heldMesh.visible = false;
    w.heldMesh.position.set(w.restPos.x, w.restPos.y, w.restPos.z);
    w.worldMesh.position.set(camera.position.x + _forward.x * 1.5, -1.65, camera.position.z + _forward.z * 1.5);
    w.worldMesh.rotation.set(0, 0, Math.PI / 2);
    scene.add(w.worldMesh);
    w.inWorld = true;
    ps.equippedItem = null;
  }
});
