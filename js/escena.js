import * as THREE from 'three';
import { $ } from './util.js';

export const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0, 0);
document.body.insertBefore(renderer.domElement, $('#ui'));
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.01, 400);

const cielo = new THREE.HemisphereLight(0xdfe9f5, 0x243a2c, 1.4);
const sol = new THREE.DirectionalLight(0xffffff, 1.6);
sol.position.set(2, 3, 1.5);
scene.add(cielo, sol);

export const anchor = new THREE.Group();
export const world = new THREE.Group();
scene.add(anchor);
anchor.add(world);
