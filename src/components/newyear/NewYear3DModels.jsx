import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const createRenderer = (canvas, width, height) => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
};

const disposeScene = (scene, renderer) => {
  scene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });
  renderer.dispose();
};

const buildDigitTexture = (digit, primary = '#FFD700', accent = '#FF8C32') => {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  const bg = ctx.createLinearGradient(0, 0, 256, 320);
  bg.addColorStop(0, '#25104A');
  bg.addColorStop(0.5, '#0F0A28');
  bg.addColorStop(1, '#3B1464');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 292, 42);
  ctx.fill();

  const border = ctx.createLinearGradient(0, 0, 256, 320);
  border.addColorStop(0, '#FFFBEB');
  border.addColorStop(0.45, primary);
  border.addColorStop(1, accent);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.shadowColor = 'rgba(255, 215, 0, 0.78)';
  ctx.shadowBlur = 22;
  const textGrad = ctx.createLinearGradient(0, 50, 0, 260);
  textGrad.addColorStop(0, '#FFFFFF');
  textGrad.addColorStop(0.55, primary);
  textGrad.addColorStop(1, accent);
  ctx.fillStyle = textGrad;
  ctx.font = '900 212px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(digit, 128, 168);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

/**
 * Interactive Three.js 3D "2027" Model:
 * - Tracks mouse cursor with smooth spring tilt & dynamic moving golden light
 * - Nearest digit block lifts forward & glows as cursor sweeps across
 * - Click to trigger a celebratory 360° spin + fireworks burst!
 */
export const NewYear2027Model3D = ({
  width = 250,
  height = 96,
  paused = false,
  onClickBurst = null,
  className = ''
}) => {
  const canvasRef = useRef(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const pointerRef = useRef({ x: 0, y: 0, hovered: false });
  const spinBoostRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let renderer;
    try {
      renderer = createRenderer(canvas, width, height);
    } catch {
      return undefined;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 40);
    camera.position.set(0, 0.04, 5.2);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.92));
    const key = new THREE.DirectionalLight(0xfffbeb, 1.9);
    key.position.set(4, 5, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xff4d8d, 1.3);
    rim.position.set(-4, -2, 3);
    scene.add(rim);

    // Dynamic spotlight follows the user's cursor across the metallic digits!
    const cursorLight = new THREE.PointLight(0xffd700, 3.8, 12);
    cursorLight.position.set(0, 0.3, 3.4);
    scene.add(cursorLight);

    const group = new THREE.Group();
    scene.add(group);

    const digits = ['2', '0', '2', '7'];
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      metalness: 0.9,
      roughness: 0.2,
      emissive: 0xff8c32,
      emissiveIntensity: 0.24
    });

    const textures = [];
    const blocks = digits.map((ch, idx) => {
      const tex = buildDigitTexture(
        ch,
        idx === 3 ? '#FFE066' : '#FFD700',
        idx === 3 ? '#FF4D8D' : '#FF8C32'
      );
      textures.push(tex);
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        metalness: 0.38,
        roughness: 0.24,
        emissive: 0x3b1464,
        emissiveIntensity: 0.2
      });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 1.52, 0.28),
        [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]
      );
      mesh.position.x = (idx - 1.5) * 1.38;
      group.add(mesh);
      return mesh;
    });

    const sparkles = Array.from({ length: 8 }, (_, i) => {
      const dot = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.088),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xffd700 : 0xff4d8d,
          emissive: i % 2 === 0 ? 0xffd700 : 0xff4d8d,
          emissiveIntensity: 1.05
        })
      );
      group.add(dot);
      return { mesh: dot, phase: (i * Math.PI * 2) / 8, rx: 3.1, ry: 0.7 };
    });

    let curRotX = 0;
    let curRotY = 0;
    let spinAngle = 0;
    let rafId = null;
    const clock = new THREE.Clock();

    let inViewport = true;
    let io = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          inViewport = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.05 }
      );
      io.observe(canvas);
    }

    let lastRenderTs = 0;
    const animate = (ts = 0) => {
      rafId = requestAnimationFrame(animate);
      if (pausedRef.current || document.hidden || !inViewport) return;
      // Full 60fps when hovering/spinning, gentle 30fps while idle to save laptop GPU/CPU
      const active = pointerRef.current.hovered || spinBoostRef.current > 0.005;
      if (!active && ts && lastRenderTs && ts - lastRenderTs < 32) return;
      lastRenderTs = ts;
      const t = clock.getElapsedTime();
      const ptr = pointerRef.current;

      // Decay click spin boost smoothly
      if (spinBoostRef.current > 0.005) {
        spinAngle += spinBoostRef.current;
        spinBoostRef.current *= 0.92;
      } else {
        spinBoostRef.current = 0;
        spinAngle *= 0.9;
      }

      // Target tilt tracks cursor smoothly when hovered, gentle idle wave otherwise
      const targetRotY = ptr.hovered ? ptr.x * 0.42 : Math.sin(t * 0.7) * 0.14;
      const targetRotX = ptr.hovered ? -ptr.y * 0.26 : Math.cos(t * 0.55) * 0.04;
      curRotY += (targetRotY - curRotY) * 0.11;
      curRotX += (targetRotX - curRotX) * 0.11;
      group.rotation.y = curRotY + spinAngle;
      group.rotation.x = curRotX;

      // Move golden spotlight with cursor
      const targetLX = ptr.hovered ? ptr.x * 3.4 : Math.sin(t * 1.1) * 1.4;
      const targetLY = ptr.hovered ? ptr.y * 1.8 : Math.cos(t * 0.9) * 0.5;
      cursorLight.position.x += (targetLX - cursorLight.position.x) * 0.14;
      cursorLight.position.y += (targetLY - cursorLight.position.y) * 0.14;
      cursorLight.intensity = ptr.hovered ? 5.2 : 2.6;

      // Individual digit blocks pop forward & scale gently near cursor
      blocks.forEach((b, i) => {
        const bxNorm = (i - 1.5) / 1.5; // -1 .. +1
        const dist = Math.abs(ptr.x - bxNorm);
        const hoverBoost = ptr.hovered ? Math.max(0, 1 - dist * 1.25) : 0;

        const targetZ = hoverBoost * 0.55;
        const baseScale = i === 3 ? 1.04 + Math.sin(t * 3.0) * 0.04 : 1.0;
        const targetScale = baseScale + hoverBoost * 0.14;

        b.position.y = Math.sin(t * 2.1 + i * 0.55) * 0.1 + hoverBoost * 0.12;
        b.position.z += (targetZ - b.position.z) * 0.15;
        b.scale.x += (targetScale - b.scale.x) * 0.15;
        b.scale.y += (targetScale - b.scale.y) * 0.15;
        b.rotation.x = Math.cos(t * 1.5 + i * 0.4) * 0.07 + hoverBoost * -ptr.y * 0.18;
        b.rotation.y = Math.sin(t * 1.1 + i * 0.5) * 0.1 + hoverBoost * ptr.x * 0.18;
      });

      sparkles.forEach((sp, i) => {
        const speedMult = ptr.hovered ? 2.1 : 1.0;
        const a = sp.phase + t * 0.9 * speedMult;
        sp.mesh.position.set(
          Math.cos(a) * (sp.rx + (ptr.hovered ? 0.25 : 0)),
          Math.sin(a * 1.4 + i) * sp.ry,
          Math.sin(a) * 0.75
        );
        sp.mesh.rotation.y = t * 2.4;
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (io) io.disconnect();
      textures.forEach((tx) => tx.dispose());
      disposeScene(scene, renderer);
    };
  }, [width, height]);

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    pointerRef.current = { x: nx, y: ny, hovered: true };
  };

  const handleLeave = () => {
    pointerRef.current = { x: 0, y: 0, hovered: false };
  };

  const handleClick = () => {
    spinBoostRef.current = 0.52;
    if (onClickBurst) onClickBurst();
  };

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onPointerMove={handleMove}
      onPointerEnter={handleMove}
      onPointerLeave={handleLeave}
      onClick={handleClick}
      title="Move cursor over 2027 to tilt • Click to celebrate!"
      className={`cursor-pointer select-none transition-transform ${className}`}
      aria-label="Interactive 3D 2027"
    />
  );
};

const buildExtrudedGlyphTexture = (digit, isFront = true, depthRatio = 0, isAccent = false) => {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 300;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.font = '900 250px Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (isFront) {
    // Crisp bright beveled metallic gold front face
    const faceGrad = ctx.createLinearGradient(0, 42, 0, 258);
    if (isAccent) {
      faceGrad.addColorStop(0, '#FFFFFF');
      faceGrad.addColorStop(0.28, '#FFF099');
      faceGrad.addColorStop(0.62, '#FFD700');
      faceGrad.addColorStop(1, '#FF8C32');
    } else {
      faceGrad.addColorStop(0, '#FFFFFF');
      faceGrad.addColorStop(0.32, '#FFF7D6');
      faceGrad.addColorStop(0.7, '#FFD700');
      faceGrad.addColorStop(1, '#F59E0B');
    }
    ctx.fillStyle = faceGrad;
    ctx.shadowColor = 'rgba(255, 215, 0, 0.72)';
    ctx.shadowBlur = 18;
    ctx.fillText(digit, 128, 158);

    // Subtle sharp inner specular rim
    ctx.shadowBlur = 0;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.strokeText(digit, 128, 158);
  } else {
    // Metallic bronze/amber side extrusion slice (darkens smoothly toward back)
    const r = Math.round(215 - depthRatio * 125);
    const g = Math.round(145 - depthRatio * 105);
    const b = Math.round(32 - depthRatio * 20);
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillText(digit, 128, 158);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

/**
 * Full-Screen Grand Celebration Hero:
 * True floating multi-slice extruded 3D metallic "2027" LETTERS (no box frames!)
 * - Smooth spring tilt tracks cursor across the entire hero stage
 * - Dynamic moving golden spotlight reflects across every beveled digit
 * - Individual digits pop forward & brighten on hover proximity
 * - Click anywhere on 2027 to trigger a 360° spin + fireworks salvo!
 */
export const NewYear2027Letters3D = ({
  width = 680,
  height = 200,
  paused = false,
  onClickBurst = null,
  className = ''
}) => {
  const canvasRef = useRef(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const pointerRef = useRef({ x: 0, y: 0, hovered: false });
  const spinBoostRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let renderer;
    try {
      renderer = createRenderer(canvas, width, height);
    } catch {
      return undefined;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 40);
    camera.position.set(0, 0.04, 5.45);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.72));

    const cursorLight = new THREE.PointLight(0xfff3b0, 3.2, 16);
    cursorLight.position.set(0, 0.4, 4.2);
    scene.add(cursorLight);

    const group = new THREE.Group();
    scene.add(group);

    const digits = ['2', '0', '2', '7'];
    const layers = 14;
    const totalDepth = 0.44;
    const planeGeo = new THREE.PlaneGeometry(1.56, 1.84);
    const textures = [];
    const digitGroups = [];

    digits.forEach((ch, idx) => {
      const dg = new THREE.Group();
      dg.position.x = (idx - 1.5) * 1.46;

      // Build back-to-front solid extruded glyph stack
      for (let l = layers - 1; l >= 0; l -= 1) {
        const isFront = l === 0;
        const depthRatio = l / (layers - 1);
        const tex = buildExtrudedGlyphTexture(ch, isFront, depthRatio, idx === 3);
        textures.push(tex);

        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.18,
          side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(planeGeo, mat);
        mesh.position.z = -depthRatio * totalDepth + totalDepth * 0.5;
        dg.add(mesh);
      }

      group.add(dg);
      digitGroups.push(dg);
    });

    // Orbiting luxury champagne diamond sparkles around the floating letters
    const sparkles = Array.from({ length: 12 }, (_, i) => {
      const sGeo = new THREE.OctahedronGeometry(i % 3 === 0 ? 0.09 : 0.06);
      const sMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xfff6cc : 0xffd700,
        emissive: i % 3 === 0 ? 0xff4d8d : 0xffd700,
        emissiveIntensity: 1.25
      });
      const mesh = new THREE.Mesh(sGeo, sMat);
      group.add(mesh);
      return {
        mesh,
        phase: (i * Math.PI * 2) / 12,
        rx: 3.35 + (i % 2) * 0.35,
        ry: 0.92 + (i % 3) * 0.14
      };
    });

    let curRotX = 0;
    let curRotY = 0;
    let spinAngle = 0;
    let rafId = null;
    const clock = new THREE.Clock();

    let inViewport = true;
    let io = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          inViewport = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.05 }
      );
      io.observe(canvas);
    }

    let lastRenderTs = 0;
    const animate = (ts = 0) => {
      rafId = requestAnimationFrame(animate);
      if (pausedRef.current || document.hidden || !inViewport) return;
      // Full 60fps when hovering/spinning, gentle 30fps while idle to save laptop GPU/CPU
      const active = pointerRef.current.hovered || spinBoostRef.current > 0.005;
      if (!active && ts && lastRenderTs && ts - lastRenderTs < 32) return;
      lastRenderTs = ts;
      const t = clock.getElapsedTime();
      const ptr = pointerRef.current;

      // Decay click spin boost smoothly
      if (spinBoostRef.current > 0.004) {
        spinAngle += spinBoostRef.current;
        spinBoostRef.current *= 0.925;
      } else {
        spinBoostRef.current = 0;
        spinAngle *= 0.9;
      }

      const targetRotY = ptr.hovered ? ptr.x * 0.44 : Math.sin(t * 0.72) * 0.2;
      const targetRotX = ptr.hovered ? -ptr.y * 0.28 : Math.cos(t * 0.56) * 0.08;
      curRotY += (targetRotY - curRotY) * 0.1;
      curRotX += (targetRotX - curRotX) * 0.1;
      group.rotation.y = curRotY + spinAngle;
      group.rotation.x = curRotX;

      cursorLight.position.x += ((ptr.hovered ? ptr.x * 3.8 : Math.sin(t * 1.1) * 1.6) - cursorLight.position.x) * 0.14;
      cursorLight.position.y += ((ptr.hovered ? ptr.y * 2.0 : Math.cos(t * 0.9) * 0.6) - cursorLight.position.y) * 0.14;

      digitGroups.forEach((dg, i) => {
        const bxNorm = (i - 1.5) / 1.5;
        const dist = Math.abs(ptr.x - bxNorm);
        const hoverBoost = ptr.hovered ? Math.max(0, 1 - dist * 1.15) : 0;

        const targetZ = hoverBoost * 0.62;
        const baseScale = i === 3 ? 1.05 + Math.sin(t * 2.6) * 0.035 : 1.0;
        const targetScale = baseScale + hoverBoost * 0.16;

        dg.position.y = Math.sin(t * 2.0 + i * 0.6) * 0.09 + hoverBoost * 0.14;
        dg.position.z += (targetZ - dg.position.z) * 0.15;
        dg.scale.x += (targetScale - dg.scale.x) * 0.15;
        dg.scale.y += (targetScale - dg.scale.y) * 0.15;
        dg.rotation.y = Math.sin(t * 1.15 + i * 0.55) * 0.09 + hoverBoost * ptr.x * 0.22;
        dg.rotation.x = Math.cos(t * 1.45 + i * 0.4) * 0.06 + hoverBoost * -ptr.y * 0.18;
      });

      sparkles.forEach((sp, i) => {
        const speedMult = ptr.hovered ? 1.9 : 1.0;
        const a = sp.phase + t * 0.78 * speedMult;
        sp.mesh.position.set(
          Math.cos(a) * sp.rx,
          Math.sin(a * 1.35 + i) * sp.ry,
          Math.sin(a) * 0.9
        );
        sp.mesh.rotation.y = t * 2.2 + i;
        sp.mesh.rotation.x = t * 1.4;
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (io) io.disconnect();
      planeGeo.dispose();
      textures.forEach((tx) => tx.dispose());
      disposeScene(scene, renderer);
    };
  }, [width, height]);

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    pointerRef.current = { x: nx, y: ny, hovered: true };
  };

  const handleLeave = () => {
    pointerRef.current = { x: 0, y: 0, hovered: false };
  };

  const handleClick = () => {
    spinBoostRef.current = 0.5;
    if (onClickBurst) onClickBurst();
  };

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onPointerMove={handleMove}
      onPointerEnter={handleMove}
      onPointerLeave={handleLeave}
      onClick={handleClick}
      title="Move cursor over 2027 to rotate • Click to celebrate more!"
      className={`cursor-pointer select-none max-w-full h-auto block ${className}`}
      aria-label="Interactive 3D 2027"
    />
  );
};
