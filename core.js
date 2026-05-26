import * as THREE from 'three';

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 5;

const headLight = new THREE.SpotLight(0xffffff, 2, 100);
headLight.position.set(0, 0, 0);
headLight.target.position.set(0, 0, -1);
camera.add(headLight, headLight.target);
scene.add(camera);

const skyLight = new THREE.DirectionalLight(0xffffff, 2);
skyLight.position.set(20, 40, 10);
scene.add(skyLight);

export const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 40, 120);
document.body.appendChild(renderer.domElement);
