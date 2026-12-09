import * as THREE from 'three'

// Placeholder scene: confirms Vite + Three.js build and deploy work.
const FOG_COLOR = 0x1a1c1a

const renderer = new THREE.WebGLRenderer({ antialias: false })
renderer.setPixelRatio(1)
renderer.setSize(window.innerWidth, window.innerHeight)
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(FOG_COLOR)
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.15)

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 100)
camera.position.set(0, 1.6, 4)

scene.add(new THREE.AmbientLight(0xffffff, 0.3))
const bulb = new THREE.PointLight(0xffd9a0, 4, 10)
bulb.position.set(0, 3, 0)
scene.add(bulb)

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshLambertMaterial({ color: 0x4a463c }),
)
floor.rotation.x = -Math.PI / 2
scene.add(floor)

const box = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshLambertMaterial({ color: 0x7a3b2e }),
)
box.position.y = 0.5
scene.add(box)

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

renderer.setAnimationLoop((t) => {
  box.rotation.y = t * 0.0003
  bulb.intensity = 4 + Math.sin(t * 0.02) * Math.sin(t * 0.007) * 0.6
  renderer.render(scene, camera)
})
