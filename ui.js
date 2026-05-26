import * as THREE from 'three';
import { camera } from './core.js';

function el(tag, className) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.style.display = 'none';
  return e;
}

const _followVec = new THREE.Vector3();
export function followEl(element, worldPos, yOffset = 0) {
  _followVec.copy(worldPos);
  _followVec.y += yOffset;
  _followVec.project(camera);
  element.style.left = ((_followVec.x * 0.5 + 0.5) * window.innerWidth)  + 'px';
  element.style.top  = ((-_followVec.y * 0.5 + 0.5) * window.innerHeight) + 'px';
}

//speech bubbles (up to 4 lines)
export const bubble  = el('div', 'bubble');
export const bubble2 = el('div', 'bubble');
export const bubble3 = el('div', 'bubble');
export const bubble4 = el('div', 'bubble');
[bubble2, bubble3, bubble4].forEach(b => { b.style.transform = 'translateX(-50%)'; });

//bio
const bioStats    = document.createElement('div'); bioStats.className = 'bio-stats';
const bioSocial   = document.createElement('div'); bioSocial.className = 'bio-social';
const bioDivider  = document.createElement('hr');  bioDivider.className = 'bio-divider';
export const bioTextarea = document.createElement('textarea'); bioTextarea.className = 'bio-textarea';
bioTextarea.placeholder = 'Biography...';
bioTextarea.addEventListener('keydown', e => e.stopPropagation());

export const chatInput = document.createElement('input'); chatInput.className = 'chat-input';
chatInput.type = 'text'; chatInput.placeholder = 'Say something...';
chatInput.addEventListener('keydown', e => e.stopPropagation());

export const bioPanel = el('div', 'bio-panel');
bioPanel.append(bioStats, bioSocial, bioDivider, bioTextarea, chatInput);

export function showBioPanel(npc) {
  const { stats, social, bio } = npc.state.biography;
  bioStats.innerHTML  = Object.entries(stats).map(([k, v])  => `<b>${k}</b>: ${v}`).join('&emsp;');
  bioSocial.innerHTML = Object.entries(social).map(([k, v]) => `<b>${k}</b>: ${v}`).join('&emsp;');
  bioTextarea.value = bio;
  bioPanel.style.display = 'block';
}

//interact
export const crosshair      = el('div', 'crosshair');
export const interactPrompt = el('div', 'interact-prompt');
interactPrompt.textContent  = 'Press E to interact';

//pause menu
export const pauseMenu = el('div', 'pause-menu');
pauseMenu.innerHTML = '<h2>PAUSED</h2>';
export const btnResume = document.createElement('button');
btnResume.textContent = 'Return to Simulation';
pauseMenu.appendChild(btnResume);

document.body.append(bubble, bubble2, bubble3, bubble4, bioPanel, crosshair, interactPrompt, pauseMenu);
