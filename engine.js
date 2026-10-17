import * as THREE from 'three';
import { scene, camera, renderer } from './core.js';
import { cubes, ramps, ground } from './world.js';
import { WEAPONS, NPC_SWING_INTERVAL, NPC_SWING_DURATION } from './weapons.js';
import { bubble, bubble2, bioPanel, interactPrompt, followEl } from './ui.js';
import { updateNPC, canSee, NPC_INTERACT_DIST, npcs } from './npc.js';
import { ps, keys, downRay, lookRay, hRay, _center, _forward, _right, _moveVec, _pushDir,
         PLAYER_HEIGHT, GRAVITY, JUMP_SPEED, frict, showBubble } from './player.js';

const collidables  = [ground, ...cubes, ...ramps];
const npcGroundRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 5);

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt  = (now - ps.lastTime) / 1000;
  ps.lastTime = now;

  if (ps.paused) { renderer.render(scene, camera); return; }

  camera.getWorldDirection(_forward);
  _forward.y = 0; _forward.normalize();
  _right.crossVectors(_forward, camera.up).normalize();

  const speed = keys['shift'] ? ps.MAX_SPEED * 2 : ps.MAX_SPEED;
  let desiredForward = 0, desiredRight = 0;
  if (keys['w']) desiredForward =  speed;
  if (keys['s']) desiredForward = -speed;
  if (keys['a']) desiredRight   = -speed;
  if (keys['d']) desiredRight   =  speed;

  //gravity & jump
  downRay.ray.origin.copy(camera.position);
  const groundHits = downRay.intersectObjects(collidables);
  const isGrounded = groundHits.length > 0 && ps.yVelocity <= 0;
  if (ps.flying) {
    if (keys[' '])     camera.position.y += speed * dt;
    if (keys['shift']) camera.position.y -= speed * dt;
    ps.yVelocity = 0;
  } else {
    ps.yVelocity += GRAVITY * dt;
    camera.position.y += ps.yVelocity * dt;
    if (isGrounded) {
      camera.position.y = groundHits[0].point.y + PLAYER_HEIGHT;
      ps.yVelocity = 0;
      if (keys[' ']) ps.yVelocity = JUMP_SPEED;
    }
  }

  //look ray
  lookRay.setFromCamera(_center, camera);
  ps.lookingAtWeapon = null;
  for (const [name, w] of Object.entries(WEAPONS)) {
    if (w.inWorld) {
      const hits = lookRay.intersectObject(w.worldMesh, true);
      if (hits.length > 0 && hits[0].distance < 3) { ps.lookingAtWeapon = name; break; }
    }
  }

  //horizontal movement with wall sliding
  ps.forwardVelocity += (desiredForward - ps.forwardVelocity) * frict;
  ps.rightVelocity   += (desiredRight   - ps.rightVelocity)   * frict;
  _moveVec.copy(_forward).multiplyScalar(ps.forwardVelocity).addScaledVector(_right, ps.rightVelocity);
  if (_moveVec.length() > 0.01) {
    hRay.ray.origin.set(camera.position.x, camera.position.y - 0.3, camera.position.z);
    hRay.ray.direction.copy(_moveVec).normalize();
    const hits = hRay.intersectObjects(cubes);
    if (hits.length > 0) {
      const wallNormal = hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld);
      wallNormal.y = 0;
      const dot = _moveVec.dot(wallNormal);
      if (dot < 0) _moveVec.addScaledVector(wallNormal, -dot);
      ps.forwardVelocity = _moveVec.dot(_forward);
      ps.rightVelocity   = _moveVec.dot(_right);
    }
  }
  camera.position.addScaledVector(_forward, ps.forwardVelocity * dt);
  camera.position.addScaledVector(_right,   ps.rightVelocity   * dt);

  //npc greeting trigger
  for (const a of npcs) {
    if (a.state.state !== 'wander' || a.state.greetCooldown > 0 || a.state.frozen) continue;
    for (const b of npcs) {
      if (a === b || b.state.frozen) continue;
      if (Object.values(WEAPONS).some(w => w.seekingNPC === b)) continue;
      if (a.mesh.position.distanceTo(b.mesh.position) < NPC_INTERACT_DIST * 3 && canSee(a.mesh, b.mesh, cubes)) {
        a.state.state      = 'greet';
        a.state.greetTarget = b;
        a.state.greetTimer  = 8;
        b.state.frozen = true;
        b.state.beingGreetedBy = a;
        if (!ps.bioNPC) showBubble(a.mesh, 'Hello!');
        break;
      }
    }
  }

  //ui follow
  if (ps.bioNPC) {
    const tooFar = camera.position.distanceTo(ps.bioNPC.mesh.position) > NPC_INTERACT_DIST * 4;
    if (!ps.bioNPC.state.frozen || ps.bioNPC.state.beingGreetedBy || tooFar) {
      if (tooFar) ps.bioNPC.state.frozen = false;
      bioPanel.style.display = 'none';
      ps.bioNPC = null;
    } else {
      followEl(bioPanel, ps.bioNPC.mesh.position, 1.5);
    }
  }
  if (ps.bubbleNPC) {
    const greeter = npcs.find(n => n.mesh === ps.bubbleNPC);
    const isGreeting     = greeter && greeter.state.state === 'greet';
    const isPlayerSpeech = ps.bioNPC && ps.bioNPC.mesh === ps.bubbleNPC;
    if (now > ps.bubbleExpiry)  bubble.style.display  = 'none';
    if (now > ps.bubble2Expiry) bubble2.style.display = 'none';
    const allHidden = bubble.style.display === 'none' && bubble2.style.display === 'none';
    if ((!isGreeting && !isPlayerSpeech) || allHidden) {
      ps.bubbleNPC = null;
    } else {
      let prevRect = null, prevLeft = null;
      for (const b of [bubble, bubble2]) {
        if (b.style.display === 'none') continue;
        if (!prevRect) {
          b.style.transform = 'translate(-50%, -140%)';
          followEl(b, ps.bubbleNPC.position, 1.5);
        } else {
          b.style.transform = 'translateX(-50%)';
          b.style.left = prevLeft;
          b.style.top  = (prevRect.bottom + 4) + 'px';
        }
        prevRect = b.getBoundingClientRect();
        prevLeft = b.style.left;
      }
    }
  }

  //interact prompt
  let showPrompt = false;
  let promptText = 'Press E to interact';
  let closestNPC = null, closestDist = Infinity;
  for (const n of npcs) {
    const d = camera.position.distanceTo(n.mesh.position);
    if (d < closestDist) { closestDist = d; closestNPC = n; }
  }
  if (closestNPC && !closestNPC.state.frozen && closestDist < NPC_INTERACT_DIST) showPrompt = true;
  if (ps.lookingAtWeapon) { showPrompt = true; promptText = `Press E to pick up ${ps.lookingAtWeapon}`; }
  interactPrompt.textContent = promptText;
  interactPrompt.style.display = showPrompt ? 'block' : 'none';

  //npc update + ground follow
  for (const n of npcs) {
    const d = camera.position.distanceTo(n.mesh.position);
    if (n.state.frozen) {
      if (n.state.beingGreetedBy) {
        _pushDir.subVectors(n.state.beingGreetedBy.mesh.position, n.mesh.position);
        _pushDir.y = 0;
        n.mesh.rotation.y = Math.atan2(_pushDir.x, _pushDir.z);
      } else if (d > NPC_INTERACT_DIST * 3 && ps.bioNPC?.mesh !== n.mesh) {
        n.state.frozen = false;
      } else if (d < NPC_INTERACT_DIST * 2) {
        _pushDir.subVectors(camera.position, n.mesh.position);
        _pushDir.y = 0;
        n.mesh.rotation.y = Math.atan2(_pushDir.x, _pushDir.z);
      }
    }
    updateNPC(n.mesh, n.state, dt, cubes);
    npcGroundRay.ray.origin.set(n.mesh.position.x, n.mesh.position.y + 3, n.mesh.position.z);
    const npcGround = npcGroundRay.intersectObjects(collidables);
    n.mesh.position.y = npcGround.length > 0 ? npcGround[0].point.y + 0.5 : -1.5;
    _pushDir.subVectors(camera.position, n.mesh.position);
    _pushDir.y = 0;
    const pnDist = _pushDir.length();
    if (pnDist < 0.9 && pnDist > 0) {
      _pushDir.normalize();
      camera.position.addScaledVector(_pushDir, 0.9 - pnDist);
    }
  }

  //player weapon swing
  if (ps.swinging && ps.equippedItem) {
    ps.swingTimer += dt;
    const w = WEAPONS[ps.equippedItem];
    const t = Math.min(ps.swingTimer / w.swingDuration, 1);
    const m = Math.sin(t * Math.PI);
    if (w.swingType === 'arcX')   w.heldMesh.rotation.set(w.restRot.x + m * w.swingArc, w.restRot.y, w.restRot.z);
    if (w.swingType === 'thrust') w.heldMesh.position.z = w.restPos.z + m * w.thrustDist;
    if (t >= 1) {
      ps.swinging = false;
      w.heldMesh.rotation.set(w.restRot.x, w.restRot.y, w.restRot.z);
      w.heldMesh.position.set(w.restPos.x, w.restPos.y, w.restPos.z);
    }
  }

  //npc weapon seeking + pickup
  for (const w of Object.values(WEAPONS)) {
    if (!w.seekingNPC) continue;
    const s = w.seekingNPC;
    if (s.state.frozen || s.state.biography.social.friendliness >= 50 ||
        Object.values(WEAPONS).some(ww => ww.npcHolder === s)) w.seekingNPC = null;
  }
  for (const n of npcs) {
    if (n.state.biography.social.friendliness >= 50) continue;
    if (Object.values(WEAPONS).some(ww => ww.npcHolder === n)) continue;
    if (n.state.frozen || n.state.state === 'greet') continue;
    let nearestW = null, nearestDist = Infinity;
    for (const w of Object.values(WEAPONS)) {
      if (!w.inWorld || w === WEAPONS[ps.equippedItem]) continue;
      if (w.seekingNPC && w.seekingNPC !== n) continue;
      const d = n.mesh.position.distanceTo(w.worldMesh.position);
      if (d < nearestDist) { nearestDist = d; nearestW = w; }
    }
    if (!nearestW) continue;
    if (nearestDist < 1.5) {
      nearestW.seekingNPC = null;
      scene.remove(nearestW.worldMesh);
      nearestW.inWorld = false;
      nearestW.npcHolder = n;
      nearestW.npcMesh.position.set(nearestW.npcRestPos.x, nearestW.npcRestPos.y, nearestW.npcRestPos.z);
      nearestW.npcMesh.rotation.set(nearestW.npcRestRot.x, nearestW.npcRestRot.y, nearestW.npcRestRot.z);
      n.mesh.add(nearestW.npcMesh);
    } else {
      nearestW.seekingNPC = n;
      _pushDir.subVectors(nearestW.worldMesh.position, n.mesh.position);
      _pushDir.y = 0; _pushDir.normalize();
      n.state.moveDir.copy(_pushDir);
      n.state.dirChangeTimer = 2;
      n.state.state = 'wander';
    }
  }

  //npc weapon swing
  for (const w of Object.values(WEAPONS)) {
    if (!w.npcHolder) continue;
    if (w.npcHolder.state.frozen) {
      const strength = w.npcHolder.state.biography.stats.strength || 50;
      const speedMult = (w.weaponForce * strength) / 50;
      const effectiveDuration = NPC_SWING_DURATION / speedMult;
      w.npcSwingAccum += dt;
      if (w.npcSwingAccum >= NPC_SWING_INTERVAL && !w.npcSwinging) {
        w.npcSwinging = true; w.npcSwingTimer = 0; w.npcSwingAccum = 0;
      }
      if (w.npcSwinging) {
        w.npcSwingTimer += dt;
        const t = Math.min(w.npcSwingTimer / effectiveDuration, 1);
        const m = Math.sin(t * Math.PI);
        if (w.npcSwingType === 'arcX')   w.npcMesh.rotation.x = w.npcRestRot.x + m * 2.4;
        if (w.npcSwingType === 'thrust') w.npcMesh.position.z  = w.npcRestPos.z - m * w.npcThrustDist;
        if (t >= 1) {
          w.npcSwinging = false;
          w.npcMesh.rotation.set(w.npcRestRot.x, w.npcRestRot.y, w.npcRestRot.z);
          w.npcMesh.position.set(w.npcRestPos.x, w.npcRestPos.y, w.npcRestPos.z);
        }
      }
    } else {
      w.npcSwingAccum = 0; w.npcSwinging = false;
      w.npcMesh.rotation.set(w.npcRestRot.x, w.npcRestRot.y, w.npcRestRot.z);
      w.npcMesh.position.set(w.npcRestPos.x, w.npcRestPos.y, w.npcRestPos.z);
    }
  }

  renderer.render(scene, camera);
}

animate();
