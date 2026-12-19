import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import {
  BindingPocket,
  ParsedStructure,
  ResidueRecord,
  ViewerColorMode,
  ViewerStyle,
} from '../types/protein';

export interface ProteinViewerHandle {
  captureSnapshot: () => string | null;
  resetCamera: () => void;
  focusPoint: (coord: [number, number, number]) => void;
}

interface ProteinViewer3DProps {
  structure: ParsedStructure;
  pockets?: BindingPocket[];
  selectedPocketId?: string | null;
  selectedResidueId?: string | null;
  onSelectResidue?: (residue: ResidueRecord) => void;
  initialStyle?: ViewerStyle;
  initialColorMode?: ViewerColorMode;
  compact?: boolean;
  autoSpin?: boolean;
  highlightNearbyIds?: string[];
  className?: string;
}

const CHAIN_COLORS = [
  '#22D3EE',
  '#38BDF8',
  '#818CF8',
  '#2DD4BF',
  '#F59E0B',
  '#FB7185',
];

const ELEMENT_COLORS: Record<string, string> = {
  C: '#94A3B8',
  N: '#387DFF',
  O: '#F43F5E',
  S: '#FACC15',
  P: '#F97316',
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getResidueColorHex(
  res: ResidueRecord,
  mode: ViewerColorMode,
  chainIndexMap: Map<string, number>,
  isPlddtScale: boolean
): string {
  if (mode === 'plddt') {
    if (!isPlddtScale) {
      // B-factor coloring (blue rigid -> cyan -> amber mobile)
      if (res.plddt < 20) return '#387DFF';
      if (res.plddt < 40) return '#65CBF3';
      if (res.plddt < 65) return '#FFDB13';
      return '#FF7D45';
    }
    if (res.plddt >= 90) return '#387DFF';
    if (res.plddt >= 70) return '#65CBF3';
    if (res.plddt >= 50) return '#FFDB13';
    return '#FF7D45';
  }
  if (mode === 'chain') {
    const idx = chainIndexMap.get(res.chainId) ?? 0;
    return CHAIN_COLORS[idx % CHAIN_COLORS.length];
  }
  if (mode === 'secondary') {
    if (res.secondaryStructure === 'helix') return '#22D3EE';
    if (res.secondaryStructure === 'sheet') return '#818CF8';
    return '#64748B';
  }
  // Hydrophobicity (Kyte-Doolittle: -4.5 polar blue -> +4.5 hydrophobic amber)
  if (res.hydrophobicity >= 2.5) return '#F59E0B';
  if (res.hydrophobicity >= 0.5) return '#FCD34D';
  if (res.hydrophobicity <= -2.5) return '#38BDF8';
  return '#64748B';
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
      else mesh.material.dispose();
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

export const ProteinViewer3D = React.forwardRef<ProteinViewerHandle, ProteinViewer3DProps>(
  function ProteinViewer3D(
    {
      structure,
      pockets = [],
      selectedPocketId = null,
      selectedResidueId = null,
      onSelectResidue,
      initialStyle = 'cartoon',
      initialColorMode = 'plddt',
      compact = false,
      autoSpin = false,
      highlightNearbyIds = [],
      className = '',
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [style, setStyle] = useState<ViewerStyle>(initialStyle);
    const [colorMode, setColorMode] = useState<ViewerColorMode>(initialColorMode);
    const [showPockets, setShowPockets] = useState<boolean>(true);
    const [activeChains, setActiveChains] = useState<string[]>(structure.chainIds);
    const [dockOpen, setDockOpen] = useState<boolean>(!compact);
    const [hoveredResidue, setHoveredResidue] = useState<ResidueRecord | null>(null);

    const onSelectRef = useRef(onSelectResidue);
    onSelectRef.current = onSelectResidue;

    const threeRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      modelGroup: THREE.Group;
      pocketGroup: THREE.Group;
      highlightGroup: THREE.Group;
      pickTargets: THREE.Object3D[];
      requestRender: () => void;
      isSoftwareGl: boolean;
      center: THREE.Vector3;
      radius: number;
      targetGoal: THREE.Vector3 | null;
      camGoal: THREE.Vector3 | null;
    } | null>(null);

    useEffect(() => {
      setActiveChains(structure.chainIds);
    }, [structure.id, structure.chainIds.join(',')]);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => {
        const ctx = threeRef.current;
        if (!ctx) return null;
        ctx.renderer.render(ctx.scene, ctx.camera);
        try {
          return ctx.renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
      resetCamera: () => {
        const ctx = threeRef.current;
        if (!ctx) return;
        const dist = Math.max(24, ctx.radius * 2.35);
        ctx.targetGoal = new THREE.Vector3(0, 0, 0);
        ctx.camGoal = new THREE.Vector3(dist * 0.65, dist * 0.25, dist * 0.78);
        ctx.requestRender();
      },
      focusPoint: (coord: [number, number, number]) => {
        const ctx = threeRef.current;
        if (!ctx) return;
        const local = new THREE.Vector3(
          coord[0] - ctx.center.x,
          coord[1] - ctx.center.y,
          coord[2] - ctx.center.z
        );
        const dir = ctx.camera.position.clone().sub(ctx.controls.target).normalize();
        const dist = Math.max(16, Math.min(34, ctx.radius * 0.95));
        ctx.targetGoal = local;
        ctx.camGoal = local.clone().addScaledVector(dir, dist);
        ctx.requestRender();
      },
    }));

    // Initialize Three.js once per mount
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#070C17');
      scene.fog = new THREE.FogExp2('#070C17', 0.0022);

      const width = container.clientWidth || 640;
      const height = container.clientHeight || 420;
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 1600);
      camera.position.set(42, 18, 54);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Studio environment reflections
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      // Balanced warm/cool scientific lighting rig
      const hemi = new THREE.HemisphereLight('#BFDBFE', '#0F172A', 1.15);
      scene.add(hemi);
      const key = new THREE.DirectionalLight('#FFF7ED', 1.9);
      key.position.set(60, 80, 70);
      scene.add(key);
      const rim = new THREE.DirectionalLight('#38BDF8', 1.15);
      rim.position.set(-70, -30, -60);
      scene.add(rim);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = true;
      controls.minDistance = 8;
      controls.maxDistance = 420;
      controls.autoRotate = Boolean(autoSpin && !isSoftwareGl);
      controls.autoRotateSpeed = 0.75;

      const modelGroup = new THREE.Group();
      const pocketGroup = new THREE.Group();
      const highlightGroup = new THREE.Group();
      scene.add(modelGroup);
      scene.add(pocketGroup);
      scene.add(highlightGroup);

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      };

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const ctx = threeRef.current;
          let keepMoving = false;
          if (ctx && ctx.targetGoal && ctx.camGoal) {
            ctx.controls.target.lerp(ctx.targetGoal, 0.14);
            ctx.camera.position.lerp(ctx.camGoal, 0.14);
            if (
              ctx.controls.target.distanceTo(ctx.targetGoal) < 0.08 &&
              ctx.camera.position.distanceTo(ctx.camGoal) < 0.15
            ) {
              ctx.targetGoal = null;
              ctx.camGoal = null;
            } else {
              keepMoving = true;
            }
          }
          controls.update();
          renderer.render(scene, camera);
          const done = () => {
            renderBusy = false;
            if (renderDirty || keepMoving || (controls.autoRotate && !isSoftwareGl)) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      controls.addEventListener('start', () => {
        if (threeRef.current) {
          threeRef.current.targetGoal = null;
          threeRef.current.camGoal = null;
        }
      });
      controls.addEventListener('change', requestRender);

      // Raycasting for residue click/hover
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let pointerDownPos = { x: 0, y: 0 };
      let lastHoverCheck = 0;

      const handlePointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
      };

      const pickAt = (e: PointerEvent): ResidueRecord | null => {
        const ctx = threeRef.current;
        if (!ctx || ctx.pickTargets.length === 0) return null;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(ctx.pickTargets, false);
        if (hits.length > 0) {
          const hit = hits[0];
          const inst = hit.object as THREE.InstancedMesh;
          if (inst.userData?.residues && typeof hit.instanceId === 'number') {
            return (inst.userData.residues as ResidueRecord[])[hit.instanceId] ?? null;
          }
        }
        return null;
      };

      const handlePointerUp = (e: PointerEvent) => {
        const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (moved > 5) return;
        const hitRes = pickAt(e);
        if (hitRes && onSelectRef.current) {
          onSelectRef.current(hitRes);
        }
      };

      const handlePointerMove = (e: PointerEvent) => {
        const now = Date.now();
        if (now - lastHoverCheck < 75) return;
        lastHoverCheck = now;
        const hitRes = pickAt(e);
        setHoveredResidue(hitRes);
        renderer.domElement.style.cursor = hitRes ? 'pointer' : 'grab';
      };

      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);
      renderer.domElement.addEventListener('pointermove', handlePointerMove);

      const ro = new ResizeObserver(() => {
        if (disposed || !container) return;
        const w = container.clientWidth || 1;
        const h = container.clientHeight || 1;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      });
      ro.observe(container);

      threeRef.current = {
        renderer,
        scene,
        camera,
        controls,
        modelGroup,
        pocketGroup,
        highlightGroup,
        pickTargets: [],
        requestRender,
        isSoftwareGl,
        center: new THREE.Vector3(),
        radius: 28,
        targetGoal: null,
        camGoal: null,
      };

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
        renderer.domElement.removeEventListener('pointerup', handlePointerUp);
        renderer.domElement.removeEventListener('pointermove', handlePointerMove);
        controls.dispose();
        disposeGroup(modelGroup);
        disposeGroup(pocketGroup);
        disposeGroup(highlightGroup);
        envTex.dispose();
        renderer.dispose();
        threeRef.current = null;
      };
    }, [autoSpin]);

    // Build real molecular geometry whenever structure, style, colorMode, or chain filter changes
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;

      disposeGroup(ctx.modelGroup);
      ctx.pickTargets = [];

      const { center: bCenter, size } = structure.boundingBox;
      const center = new THREE.Vector3(bCenter[0], bCenter[1], bCenter[2]);
      const radius = Math.max(12, size * 0.55);
      ctx.center.copy(center);
      ctx.radius = radius;

      const chainIndexMap = new Map<string, number>();
      structure.chainIds.forEach((cid, i) => chainIndexMap.set(cid, i));
      const allowedSet = new Set(activeChains);

      const visibleResidues = structure.residues.filter((r) => allowedSet.has(r.chainId));
      const tmpColor = new THREE.Color();
      const tmpMat = new THREE.Matrix4();
      const tmpQuat = new THREE.Quaternion();
      const tmpPos = new THREE.Vector3();
      const tmpScale = new THREE.Vector3();

      // Invisible CA pick proxy instanced mesh for fast click/hover residue selection
      if (visibleResidues.length > 0) {
        const pickGeo = new THREE.SphereGeometry(1.45, 6, 6);
        const pickMat = new THREE.MeshBasicMaterial({ visible: false });
        const pickMesh = new THREE.InstancedMesh(pickGeo, pickMat, visibleResidues.length);
        for (let i = 0; i < visibleResidues.length; i++) {
          const r = visibleResidues[i];
          tmpPos.set(r.x - center.x, r.y - center.y, r.z - center.z);
          tmpMat.makeTranslation(tmpPos.x, tmpPos.y, tmpPos.z);
          pickMesh.setMatrixAt(i, tmpMat);
        }
        pickMesh.instanceMatrix.needsUpdate = true;
        pickMesh.computeBoundingSphere();
        pickMesh.userData = { residues: visibleResidues };
        ctx.modelGroup.add(pickMesh);
        ctx.pickTargets.push(pickMesh);
      }

      // Group visible residues by chain for continuous cartoon splines
      const byChain = new Map<string, ResidueRecord[]>();
      for (const r of visibleResidues) {
        if (!byChain.has(r.chainId)) byChain.set(r.chainId, []);
        byChain.get(r.chainId)!.push(r);
      }

      if (style === 'cartoon' || style === 'ca-trace') {
        const baseRadius = style === 'cartoon' ? 0.58 : 0.24;
        const radialSegs = style === 'cartoon' ? 8 : 5;

        byChain.forEach((chainRes) => {
          if (chainRes.length < 2) return;
          // Break segments on large sequence gaps (>10 Å between consecutive CA atoms)
          const segments: ResidueRecord[][] = [[chainRes[0]]];
          for (let i = 1; i < chainRes.length; i++) {
            const prev = chainRes[i - 1];
            const cur = chainRes[i];
            const gap = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
            if (gap > 9.5) segments.push([cur]);
            else segments[segments.length - 1].push(cur);
          }

          for (const seg of segments) {
            if (seg.length < 2) continue;
            const pts = seg.map(
              (r) => new THREE.Vector3(r.x - center.x, r.y - center.y, r.z - center.z)
            );
            const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
            const tubularSegs = Math.min(seg.length * (ctx.isSoftwareGl ? 3 : 4), 1800);
            const geo = new THREE.TubeGeometry(curve, tubularSegs, baseRadius, radialSegs, false);

            // Paint per-vertex color from nearest residue along spline
            const posAttr = geo.attributes.position;
            const colors = new Float32Array(posAttr.count * 3);
            const ringStride = radialSegs + 1;
            for (let t = 0; t <= tubularSegs; t++) {
              const frac = t / Math.max(1, tubularSegs);
              const rIdx = Math.min(seg.length - 1, Math.round(frac * (seg.length - 1)));
              const hex = getResidueColorHex(seg[rIdx], colorMode, chainIndexMap, structure.isConfidenceScalePlddt);
              tmpColor.set(hex);
              for (let s = 0; s < ringStride; s++) {
                const vi = t * ringStride + s;
                if (vi < posAttr.count) {
                  colors[vi * 3] = tmpColor.r;
                  colors[vi * 3 + 1] = tmpColor.g;
                  colors[vi * 3 + 2] = tmpColor.b;
                }
              }
            }
            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

            const mat = new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: style === 'cartoon' ? 0.34 : 0.45,
              metalness: 0.12,
            });
            ctx.modelGroup.add(new THREE.Mesh(geo, mat));
          }
        });
      }

      if (style === 'ball-stick') {
        const resById = new Map<string, ResidueRecord>();
        for (const r of visibleResidues) resById.set(r.id, r);

        const atoms = structure.displayAtoms.filter((a) => allowedSet.has(a.chainId));
        if (atoms.length > 0) {
          const sphereGeo = new THREE.SphereGeometry(0.46, 8, 8);
          const sphereMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.2 });
          const mesh = new THREE.InstancedMesh(sphereGeo, sphereMat, atoms.length);
          for (let i = 0; i < atoms.length; i++) {
            const a = atoms[i];
            const s = a.element === 'C' ? 0.85 : a.element === 'S' ? 1.15 : 0.95;
            tmpPos.set(a.x - center.x, a.y - center.y, a.z - center.z);
            tmpScale.set(s, s, s);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            mesh.setMatrixAt(i, tmpMat);
            const r = resById.get(a.resId);
            const hex =
              colorMode === 'plddt' && r
                ? getResidueColorHex(r, 'plddt', chainIndexMap, structure.isConfidenceScalePlddt)
                : ELEMENT_COLORS[a.element] ?? '#94A3B8';
            tmpColor.set(hex);
            mesh.setColorAt(i, tmpColor);
          }
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
          mesh.computeBoundingSphere();
          ctx.modelGroup.add(mesh);
        }

        const bonds = structure.displayBonds.filter((b) => allowedSet.has(b.chainId));
        if (bonds.length > 0) {
          const cylGeo = new THREE.CylinderGeometry(0.14, 0.14, 1, 5);
          const cylMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.55, metalness: 0.15 });
          const bondMesh = new THREE.InstancedMesh(cylGeo, cylMat, bonds.length);
          const up = new THREE.Vector3(0, 1, 0);
          const pA = new THREE.Vector3();
          const pB = new THREE.Vector3();
          const dir = new THREE.Vector3();
          for (let i = 0; i < bonds.length; i++) {
            const b = bonds[i];
            pA.set(b.a[0] - center.x, b.a[1] - center.y, b.a[2] - center.z);
            pB.set(b.b[0] - center.x, b.b[1] - center.y, b.b[2] - center.z);
            dir.subVectors(pB, pA);
            const len = dir.length();
            if (len < 0.01) continue;
            tmpPos.copy(pA).addScaledVector(dir, 0.5);
            dir.normalize();
            tmpQuat.setFromUnitVectors(up, dir);
            tmpScale.set(1, len, 1);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            bondMesh.setMatrixAt(i, tmpMat);
          }
          bondMesh.instanceMatrix.needsUpdate = true;
          bondMesh.computeBoundingSphere();
          ctx.modelGroup.add(bondMesh);
        }
      }

      if (style === 'surface') {
        const surfCount = visibleResidues.length;
        if (surfCount > 0) {
          const sGeo = new THREE.SphereGeometry(2.55, 10, 10);
          const sMat = new THREE.MeshStandardMaterial({
            roughness: 0.65,
            metalness: 0.04,
            transparent: true,
            opacity: 0.86,
          });
          const sMesh = new THREE.InstancedMesh(sGeo, sMat, surfCount);
          for (let i = 0; i < surfCount; i++) {
            const r = visibleResidues[i];
            tmpPos.set(r.x - center.x, r.y - center.y, r.z - center.z);
            const scale = r.polarity === 'hydrophobic' ? 1.08 : 0.96;
            tmpScale.set(scale, scale, scale);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            sMesh.setMatrixAt(i, tmpMat);
            const hex = getResidueColorHex(r, colorMode, chainIndexMap, structure.isConfidenceScalePlddt);
            tmpColor.set(hex);
            sMesh.setColorAt(i, tmpColor);
          }
          sMesh.instanceMatrix.needsUpdate = true;
          if (sMesh.instanceColor) sMesh.instanceColor.needsUpdate = true;
          sMesh.computeBoundingSphere();
          ctx.modelGroup.add(sMesh);
        }
      }

      // Position camera cleanly on initial load of a new structure
      const camDist = Math.max(24, radius * 2.35);
      ctx.controls.target.set(0, 0, 0);
      ctx.camera.position.set(camDist * 0.65, camDist * 0.25, camDist * 0.78);
      ctx.controls.update();
      ctx.requestRender();
    }, [structure, style, colorMode, activeChains]);

    // Render binding pockets & selected residue highlights independently (never rebuilds protein!)
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;

      disposeGroup(ctx.pocketGroup);
      disposeGroup(ctx.highlightGroup);

      const { center } = ctx;
      const tmpMat = new THREE.Matrix4();

      if (showPockets && pockets.length > 0) {
        const list = selectedPocketId
          ? pockets.filter((p) => p.id === selectedPocketId)
          : pockets.slice(0, 3);

        for (const p of list) {
          const isSelected = p.id === selectedPocketId;
          const color = isSelected ? '#14B8A6' : '#A78BFA';

          // Center beacon sphere
          const cGeo = new THREE.SphereGeometry(isSelected ? 1.35 : 0.95, 14, 14);
          const cMat = new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: isSelected ? 0.65 : 0.3,
            roughness: 0.25,
          });
          const cMesh = new THREE.Mesh(cGeo, cMat);
          cMesh.position.set(
            p.center[0] - center.x,
            p.center[1] - center.y,
            p.center[2] - center.z
          );
          ctx.pocketGroup.add(cMesh);

          // Cavity envelope wireframe / translucent shell
          const shellGeo = new THREE.SphereGeometry(Math.max(2.6, Math.min(8.5, p.radiusA * 0.85)), 16, 16);
          const shellMat = new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: isSelected ? 0.16 : 0.08,
            depthWrite: false,
            wireframe: isSelected,
          });
          const shell = new THREE.Mesh(shellGeo, shellMat);
          shell.position.copy(cMesh.position);
          ctx.pocketGroup.add(shell);

          // Actual sampled cavity probe points
          if (p.cavityPoints.length > 0) {
            const ptGeo = new THREE.SphereGeometry(isSelected ? 1.0 : 0.72, 7, 7);
            const ptMat = new THREE.MeshStandardMaterial({
              color,
              transparent: true,
              opacity: isSelected ? 0.58 : 0.32,
              depthWrite: false,
              roughness: 0.4,
            });
            const inst = new THREE.InstancedMesh(ptGeo, ptMat, p.cavityPoints.length);
            for (let i = 0; i < p.cavityPoints.length; i++) {
              const pt = p.cavityPoints[i];
              tmpMat.makeTranslation(pt[0] - center.x, pt[1] - center.y, pt[2] - center.z);
              inst.setMatrixAt(i, tmpMat);
            }
            inst.instanceMatrix.needsUpdate = true;
            inst.computeBoundingSphere();
            ctx.pocketGroup.add(inst);
          }
        }
      }

      // Highlight nearby lining residues when active
      if (highlightNearbyIds.length > 0) {
        const set = new Set(highlightNearbyIds);
        const nearby = structure.residues.filter((r) => set.has(r.id));
        if (nearby.length > 0) {
          const geo = new THREE.SphereGeometry(1.1, 8, 8);
          const mat = new THREE.MeshStandardMaterial({
            color: '#F59E0B',
            emissive: '#D97706',
            emissiveIntensity: 0.4,
            roughness: 0.3,
            transparent: true,
            opacity: 0.85,
          });
          const inst = new THREE.InstancedMesh(geo, mat, nearby.length);
          for (let i = 0; i < nearby.length; i++) {
            const r = nearby[i];
            tmpMat.makeTranslation(r.x - center.x, r.y - center.y, r.z - center.z);
            inst.setMatrixAt(i, tmpMat);
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
          ctx.highlightGroup.add(inst);
        }
      }

      // Selected individual residue ring highlight
      if (selectedResidueId) {
        const res = structure.residues.find((r) => r.id === selectedResidueId);
        if (res) {
          const haloGeo = new THREE.SphereGeometry(2.0, 16, 16);
          const haloMat = new THREE.MeshBasicMaterial({
            color: '#FDE047',
            wireframe: true,
            transparent: true,
            opacity: 0.9,
          });
          const halo = new THREE.Mesh(haloGeo, haloMat);
          halo.position.set(res.x - center.x, res.y - center.y, res.z - center.z);
          ctx.highlightGroup.add(halo);
        }
      }

      ctx.requestRender();
    }, [pockets, selectedPocketId, selectedResidueId, showPockets, highlightNearbyIds, structure.residues]);

    const toggleChain = (cid: string) => {
      setActiveChains((prev) => {
        if (prev.includes(cid)) {
          return prev.length > 1 ? prev.filter((c) => c !== cid) : prev;
        }
        return [...prev, cid];
      });
    };

    const handleReset = () => {
      const ctx = threeRef.current;
      if (!ctx) return;
      const d = Math.max(24, ctx.radius * 2.35);
      ctx.targetGoal = new THREE.Vector3(0, 0, 0);
      ctx.camGoal = new THREE.Vector3(d * 0.65, d * 0.25, d * 0.78);
      ctx.requestRender();
    };

    const handleScreenshot = () => {
      const ctx = threeRef.current;
      if (!ctx) return;
      ctx.renderer.render(ctx.scene, ctx.camera);
      const url = ctx.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${structure.id}_3d_view.png`;
      a.click();
    };

    return (
      <div
        className={`relative w-full overflow-hidden rounded-lg border border-[#1E2B45] bg-[#070C17] ${
          compact ? 'h-[380px]' : 'h-[580px]'
        } ${className}`}
      >
        {/* Dedicated isolated WebGL canvas mount */}
        <div ref={mountRef} className="absolute inset-0 h-full w-full" />

        {/* Minimal Top-Left Structure Readout (solid rgba, zero backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute left-4 top-3 flex flex-wrap items-center gap-2 rounded-md border border-[#1E2B45] bg-[#09101E]/90 px-3 py-1.5 text-xs text-slate-200">
          <span className="font-data font-semibold text-cyan-300">{structure.id}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="tabular-nums">{structure.residueCount} aa</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="tabular-nums">{structure.atomCount.toLocaleString()} atoms</span>
          {structure.isDemoData && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-medium text-amber-300">Demo fallback</span>
            </>
          )}
        </div>

        {/* Hover residue readout */}
        {hoveredResidue && (
          <div className="pointer-events-none absolute right-4 top-3 rounded-md border border-[#1E2B45] bg-[#09101E]/95 px-3 py-1.5 text-xs text-slate-200">
            <span className="font-data font-semibold text-cyan-300">
              {hoveredResidue.resName} {hoveredResidue.resSeq}
            </span>
            <span className="mx-1.5 text-slate-600">·</span>
            <span>Chain {hoveredResidue.chainId}</span>
            <span className="mx-1.5 text-slate-600">·</span>
            <span className="font-data">
              {structure.isConfidenceScalePlddt ? 'pLDDT' : 'B'} {hoveredResidue.plddt.toFixed(1)}
            </span>
          </div>
        )}

        {/* Color Legend (bottom-left minimal strip) */}
        {!compact && (
          <div className="pointer-events-none absolute left-4 bottom-20 hidden sm:flex items-center gap-3 rounded-md border border-[#1E2B45] bg-[#09101E]/90 px-3 py-1.5 text-[11px] text-slate-300">
            {colorMode === 'plddt' ? (
              <>
                <span className="font-medium text-slate-400">
                  {structure.isConfidenceScalePlddt ? 'pLDDT' : 'B-factor'}
                </span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#387DFF]" /> &gt;90</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#65CBF3]" /> 70–90</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#FFDB13]" /> 50–70</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#FF7D45]" /> &lt;50</span>
              </>
            ) : colorMode === 'secondary' ? (
              <>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#22D3EE]" /> Helix</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#818CF8]" /> Sheet</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#64748B]" /> Coil</span>
              </>
            ) : colorMode === 'hydrophobicity' ? (
              <>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" /> Hydrophobic</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#64748B]" /> Neutral</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#38BDF8]" /> Hydrophilic</span>
              </>
            ) : (
              <span>Colored by Chain ({structure.chainIds.join(', ')})</span>
            )}
          </div>
        )}

        {/* Collapsible Unified Bottom Control Dock */}
        <div className="absolute bottom-3 left-1/2 z-10 flex w-[calc(100%-24px)] max-w-[920px] -translate-x-1/2 flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="mb-1 inline-flex items-center gap-1.5 rounded-md border border-[#1E2B45] bg-[#0B1222]/95 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap shrink-0"
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            {dockOpen ? 'Hide Controls' : 'Show Controls'}
          </button>

          {dockOpen && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E2B45] bg-[#09101E]/95 px-3 py-2 text-xs">
              {/* Representation Style */}
              <div className="flex items-center gap-1 rounded-md bg-[#111B30] p-0.5">
                {(['cartoon', 'ball-stick', 'surface', 'ca-trace'] as ViewerStyle[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStyle(s)}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      style === s
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {s === 'cartoon'
                      ? 'Ribbon'
                      : s === 'ball-stick'
                      ? 'Ball & Stick'
                      : s === 'surface'
                      ? 'Surface'
                      : 'Cα Trace'}
                  </button>
                ))}
              </div>

              {/* Color Mode */}
              <select
                aria-label="Color mode"
                value={colorMode}
                onChange={(e) => setColorMode(e.target.value as ViewerColorMode)}
                className="rounded-md border border-[#1E2B45] bg-[#111B30] px-2.5 py-1 text-[11px] font-medium text-slate-200 focus:border-cyan-500 focus:outline-none"
              >
                <option value="plddt">Color: {structure.isConfidenceScalePlddt ? 'pLDDT Confidence' : 'B-factor'}</option>
                <option value="chain">Color: Chain ID</option>
                <option value="secondary">Color: Secondary Structure</option>
                <option value="hydrophobicity">Color: Hydrophobicity</option>
              </select>

              {/* Chains toggle */}
              {structure.chainIds.length > 1 && (
                <div className="flex items-center gap-1">
                  {structure.chainIds.slice(0, 6).map((cid) => {
                    const active = activeChains.includes(cid);
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => toggleChain(cid)}
                        className={`rounded border px-2 py-0.5 font-data text-[11px] transition-colors ${
                          active
                            ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                            : 'border-[#1E2B45] text-slate-500'
                        }`}
                      >
                        {cid}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Pockets + Camera actions */}
              <div className="flex items-center gap-1.5">
                {pockets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPockets((v) => !v)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      showPockets
                        ? 'border-teal-500/50 bg-teal-500/15 text-teal-200'
                        : 'border-[#1E2B45] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {showPockets ? 'Pockets On' : 'Pockets Off'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  title="Reset camera view"
                  className="inline-flex items-center gap-1 rounded-md border border-[#1E2B45] px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-white whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleScreenshot}
                  title="Save 3D PNG snapshot"
                  className="inline-flex items-center gap-1 rounded-md border border-[#1E2B45] px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-white whitespace-nowrap shrink-0"
                >
                  <Camera className="h-3.5 w-3.5" />
                  PNG
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);
