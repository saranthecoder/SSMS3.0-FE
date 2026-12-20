import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const createRenderer = (canvas, width, height) => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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

/**
 * Real Three.js 3D Christmas Tree with snow-tipped pine tiers, twinkling ornaments,
 * spiral golden garland, glowing rotating topper star, and wrapped gift boxes.
 */
export const ChristmasTree3D = ({ width = 96, height = 122, className = '' }) => {
  const canvasRef = useRef(null);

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
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 2.35, 8.9);
    camera.lookAt(0, 1.88, 0);

    // Three-point festive lighting
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.95));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.0);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xfb7185, 1.1);
    rimLight.position.set(-4, 3, -3);
    scene.add(rimLight);
    const warmPoint = new THREE.PointLight(0xfacc15, 2.6, 8);
    warmPoint.position.set(0, 3.3, 1.2);
    scene.add(warmPoint);

    const treeGroup = new THREE.Group();
    scene.add(treeGroup);

    // Subtle snow mound base
    const snowBaseGeo = new THREE.CylinderGeometry(1.55, 1.72, 0.22, 32);
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72, metalness: 0.05 });
    const snowBase = new THREE.Mesh(snowBaseGeo, snowMat);
    snowBase.position.y = 0.04;
    treeGroup.add(snowBase);

    // Wooden trunk
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.7, 16),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
    );
    trunk.position.y = 0.42;
    treeGroup.add(trunk);

    // Sculpted layered pine tiers + snow caps
    const tiers = [
      { r: 1.42, h: 1.25, y: 1.18, c: 0x065f46 },
      { r: 1.12, h: 1.15, y: 1.92, c: 0x047857 },
      { r: 0.84, h: 1.02, y: 2.58, c: 0x059669 },
      { r: 0.56, h: 0.86, y: 3.16, c: 0x10b981 }
    ];
    tiers.forEach((t, idx) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(t.r, t.h, 24),
        new THREE.MeshStandardMaterial({ color: t.c, roughness: 0.62, metalness: 0.08 })
      );
      cone.position.y = t.y;
      cone.rotation.y = idx * 0.4;
      treeGroup.add(cone);

      // Subtle frosted snow ring along tier edge
      const snowRim = new THREE.Mesh(
        new THREE.TorusGeometry(t.r * 0.86, 0.055, 10, 28),
        snowMat
      );
      snowRim.rotation.x = Math.PI / 2;
      snowRim.position.y = t.y - t.h * 0.37;
      treeGroup.add(snowRim);
    });

    // Spiral golden tinsel garland
    const garlandPts = [];
    for (let i = 0; i <= 90; i += 1) {
      const p = i / 90;
      const angle = p * Math.PI * 7.5;
      const radius = 1.38 * (1 - p * 0.86) + 0.06;
      const y = 0.72 + p * 2.55;
      garlandPts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
    const garland = new THREE.Mesh(
      new THREE.TubeGeometry(garlandCurve, 96, 0.032, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2, emissive: 0x713f12, emissiveIntensity: 0.35 })
    );
    treeGroup.add(garland);

    // Glossy twinkling ornament baubles
    const ornamentPalette = [0xef4444, 0xfacc15, 0x38bdf8, 0xf43f5e, 0xfef08a, 0xa855f7];
    const ornaments = [];
    for (let i = 0; i < 24; i += 1) {
      const p = (i + 0.5) / 24;
      const angle = i * 2.399; // golden angle spiral
      const radius = 1.28 * (1 - p * 0.78) + 0.04;
      const y = 0.78 + p * 2.38;
      const color = ornamentPalette[i % ornamentPalette.length];
      const mat = new THREE.MeshStandardMaterial({
        color,
        metalness: 0.72,
        roughness: 0.18,
        emissive: color,
        emissiveIntensity: 0.35
      });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), mat);
      ball.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      treeGroup.add(ball);
      ornaments.push({ mat, phase: i * 0.65 });
    }

    // 3D Star topper (extruded 5-point star)
    const starShape = new THREE.Shape();
    const outerR = 0.34;
    const innerR = 0.14;
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();
    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2
    });
    starGeo.center();
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      metalness: 0.85,
      roughness: 0.16,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85
    });
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.y = 3.68;
    treeGroup.add(star);

    // 3D Wrapped Gift Boxes around the base
    const gifts = [
      { x: -0.92, z: 0.72, w: 0.44, h: 0.36, d: 0.44, box: 0xdc2626, ribbon: 0xfacc15, ry: 0.35 },
      { x: 0.88, z: 0.68, w: 0.38, h: 0.42, d: 0.38, box: 0x10b981, ribbon: 0xfef08a, ry: -0.4 },
      { x: 0.22, z: 1.05, w: 0.34, h: 0.26, d: 0.34, box: 0xf59e0b, ribbon: 0xdc2626, ry: 0.2 }
    ];
    gifts.forEach((g) => {
      const gg = new THREE.Group();
      gg.position.set(g.x, 0.12 + g.h / 2, g.z);
      gg.rotation.y = g.ry;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(g.w, g.h, g.d),
        new THREE.MeshStandardMaterial({ color: g.box, roughness: 0.38, metalness: 0.18 })
      );
      gg.add(body);
      const rMat = new THREE.MeshStandardMaterial({ color: g.ribbon, metalness: 0.7, roughness: 0.22 });
      gg.add(new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.02, g.h + 0.02, 0.06), rMat));
      gg.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, g.h + 0.02, g.d + 0.02), rMat));
      treeGroup.add(gg);
    });

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const t = clock.getElapsedTime();
      treeGroup.rotation.y = t * 0.48;
      star.rotation.y = -t * 1.6;
      star.scale.setScalar(1 + Math.sin(t * 3.5) * 0.06);
      ornaments.forEach((o) => {
        o.mat.emissiveIntensity = 0.28 + Math.max(0, Math.sin(t * 3.2 + o.phase)) * 0.78;
      });
      renderer.render(scene, camera);
      if (!prefersReduced) rafId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      disposeScene(scene, renderer);
    };
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={`pointer-events-none select-none ${className}`}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
};

/**
 * Real Three.js 3D Santa Claus & Sleigh with waving arm, gift sack, golden runners,
 * and lead reindeer Rudolph with a pulsing glowing red nose.
 */
export const SantaSleigh3D = ({ width = 260, height = 115, className = '' }) => {
  const canvasRef = useRef(null);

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
    camera.position.set(0, 1.35, 7.6);
    camera.lookAt(0.2, 0.35, 0);

    scene.add(new THREE.AmbientLight(0xe0f2fe, 1.05));
    const key = new THREE.DirectionalLight(0xfffbeb, 2.1);
    key.position.set(5, 6, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x34d399, 0.9);
    rim.position.set(-5, 2, -2);
    scene.add(rim);

    const rig = new THREE.Group();
    scene.add(rig);

    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.25 });
    const darkRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.38, metalness: 0.2 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.18, emissive: 0x78350f, emissiveIntensity: 0.25 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.65 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });

    // ─── 3D Sleigh ───
    const sleigh = new THREE.Group();
    sleigh.position.set(-1.35, 0.1, 0);
    rig.add(sleigh);

    const sleighBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.58, 0.96), redMat);
    sleighBody.position.y = 0.22;
    sleigh.add(sleighBody);

    const sleighBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.75, 0.96), darkRedMat);
    sleighBack.position.set(-0.78, 0.58, 0);
    sleighBack.rotation.z = 0.22;
    sleigh.add(sleighBack);

    // Golden runners (left & right)
    [-0.44, 0.44].forEach((z) => {
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.02, -0.22, z),
        new THREE.Vector3(0.0, -0.22, z),
        new THREE.Vector3(0.95, -0.2, z),
        new THREE.Vector3(1.18, 0.12, z)
      ]);
      sleigh.add(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 24, 0.05, 8, false), goldMat));
      // Struts
      [-0.55, 0.5].forEach((x) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), goldMat);
        strut.position.set(x, -0.09, z);
        sleigh.add(strut);
      });
    });

    // Emerald Gift Sack behind Santa
    const sack = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.6 })
    );
    sack.scale.set(1, 1.12, 0.92);
    sack.position.set(-0.46, 0.68, 0);
    sleigh.add(sack);

    // ─── 3D Santa Claus ───
    const santa = new THREE.Group();
    santa.position.set(0.18, 0.42, 0);
    sleigh.add(santa);

    // Torso
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 18), redMat);
    torso.scale.set(1.02, 1.12, 0.95);
    torso.position.y = 0.24;
    santa.add(torso);

    // Belt + Gold Buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.385, 0.12, 18), beltMat);
    belt.position.y = 0.2;
    santa.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.16), goldMat);
    buckle.position.set(0.34, 0.2, 0);
    santa.add(buckle);

    // Head + Beard + Eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 18), skinMat);
    head.position.y = 0.78;
    santa.add(head);

    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), whiteMat);
    beard.scale.set(0.95, 0.92, 0.92);
    beard.position.set(0.12, 0.66, 0);
    santa.add(beard);

    // Hat Brim + Cone + Pom-pom
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 10, 20), whiteMat);
    brim.rotation.x = Math.PI / 2;
    brim.position.y = 0.95;
    santa.add(brim);

    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 16), redMat);
    hatCone.position.set(-0.06, 1.15, 0);
    hatCone.rotation.z = 0.26;
    santa.add(hatCone);

    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), whiteMat);
    pom.position.set(-0.14, 1.38, 0);
    santa.add(pom);

    // Waving Right Arm
    const wavingArm = new THREE.Group();
    wavingArm.position.set(0.08, 0.52, 0.34);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.42, 12), redMat);
    sleeve.position.set(0.12, 0.16, 0);
    sleeve.rotation.z = -0.65;
    wavingArm.add(sleeve);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), whiteMat);
    glove.position.set(0.28, 0.34, 0);
    wavingArm.add(glove);
    santa.add(wavingArm);

    // ─── 3D Reindeer (Rudolph) ───
    const deer = new THREE.Group();
    deer.position.set(1.55, 0.24, 0);
    rig.add(deer);

    const furMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.72 });
    const darkFurMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.8 });

    const dBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.68, 8, 16), furMat);
    dBody.rotation.z = Math.PI / 2;
    deer.add(dBody);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.52, 12), furMat);
    neck.position.set(0.42, 0.32, 0);
    neck.rotation.z = -0.35;
    deer.add(neck);

    const dHead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.22), darkFurMat);
    dHead.position.set(0.62, 0.56, 0);
    deer.add(dHead);

    // Glowing red Rudolph nose
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
      roughness: 0.2
    });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), noseMat);
    nose.position.set(0.84, 0.56, 0);
    deer.add(nose);
    const noseLight = new THREE.PointLight(0xef4444, 2.2, 2.5);
    noseLight.position.set(0.95, 0.58, 0);
    deer.add(noseLight);

    // Antlers
    [-0.1, 0.1].forEach((z) => {
      const a1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.42, 8), goldMat);
      a1.position.set(0.5, 0.84, z);
      a1.rotation.z = 0.28;
      a1.rotation.x = z > 0 ? 0.32 : -0.32;
      deer.add(a1);
    });

    // Animated legs
    const legs = [];
    const legPos = [
      { x: 0.32, z: 0.16, phase: 0 },
      { x: 0.32, z: -0.16, phase: Math.PI },
      { x: -0.32, z: 0.16, phase: Math.PI },
      { x: -0.32, z: -0.16, phase: 0 }
    ];
    legPos.forEach((lp) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.55, 8), darkFurMat);
      leg.position.set(lp.x, -0.32, lp.z);
      deer.add(leg);
      legs.push({ mesh: leg, phase: lp.phase });
    });

    // Magic Golden Reins connecting sleigh to Rudolph
    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78, 0.72, 0),
      new THREE.Vector3(0.45, 0.48, 0),
      new THREE.Vector3(1.92, 0.62, 0)
    ]);
    rig.add(new THREE.Mesh(new THREE.TubeGeometry(reinCurve, 24, 0.022, 6, false), goldMat));

    // Slightly angle rig toward viewer for dramatic 3D depth
    rig.rotation.y = 0.18;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const t = clock.getElapsedTime();
      rig.position.y = Math.sin(t * 2.4) * 0.14;
      rig.rotation.z = Math.sin(t * 2.4) * 0.045;
      rig.rotation.y = 0.16 + Math.sin(t * 0.9) * 0.12;
      wavingArm.rotation.z = Math.sin(t * 5.2) * 0.38;
      noseMat.emissiveIntensity = 1.1 + Math.sin(t * 6.0) * 0.6;
      legs.forEach((l) => {
        l.mesh.rotation.z = Math.sin(t * 7.5 + l.phase) * 0.52;
      });
      renderer.render(scene, camera);
      if (!prefersReduced) rafId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      disposeScene(scene, renderer);
    };
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={`pointer-events-none select-none ${className}`}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
};
