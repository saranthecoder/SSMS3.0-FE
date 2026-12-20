import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ChristmasTree3D, SantaSleigh3D } from './Christmas3DModels';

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

const makeColor = (hex, fallback = 0xfacc15) => {
  try {
    return new THREE.Color(hex || fallback);
  } catch {
    return new THREE.Color(fallback);
  }
};

const buildStarGeo = (outerR = 0.72, innerR = 0.3, depth = 0.16) => {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 2
  });
  geo.center();
  return geo;
};

/**
 * Builds one of the procedural glossy Three.js 3D festival archetypes.
 * Returns { group, animate(t) } so a single lightweight WebGL wrapper renders any festival.
 */
const buildArchetype = (modelType, primaryHex, accentHex, bulbColors = []) => {
  const pCol = makeColor(primaryHex, 0x9333ea);
  const aCol = makeColor(accentHex, 0xfacc15);
  const paletteCols = (bulbColors.length ? bulbColors : [primaryHex, accentHex, '#facc15'])
    .map((c) => makeColor(c, 0xfacc15));
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.88,
    roughness: 0.16,
    emissive: 0x78350f,
    emissiveIntensity: 0.25
  });
  const primaryMat = new THREE.MeshStandardMaterial({
    color: pCol,
    metalness: 0.6,
    roughness: 0.2,
    emissive: pCol,
    emissiveIntensity: 0.18
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: aCol,
    metalness: 0.68,
    roughness: 0.18,
    emissive: aCol,
    emissiveIntensity: 0.24
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.15,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.12
  });

  const group = new THREE.Group();
  let animateFn = (t) => {
    group.rotation.y = t * 0.65;
    group.position.y = Math.sin(t * 2.2) * 0.1;
  };

  switch (modelType) {
    case 'diya': {
      // Tiered Brass Diya with glowing flickering flame & lotus saucer
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.82, 0.28, 24), primaryMat);
      saucer.position.y = -0.35;
      group.add(saucer);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.08, 12, 28), goldMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.22;
      group.add(rim);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.36, 0.42, 20), goldMat);
      bowl.position.y = 0.0;
      group.add(bowl);
      const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0x3b2f2f }));
      wick.position.y = 0.28;
      group.add(wick);
      const flameMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf97316,
        emissiveIntensity: 1.4,
        roughness: 0.15
      });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 16), flameMat);
      flame.position.y = 0.66;
      group.add(flame);
      const glow = new THREE.PointLight(0xfacc15, 2.8, 6);
      glow.position.y = 0.8;
      group.add(glow);
      animateFn = (t) => {
        group.rotation.y = t * 0.55;
        flame.scale.set(1 + Math.sin(t * 9) * 0.08, 1 + Math.cos(t * 11) * 0.12, 1);
        flameMat.emissiveIntensity = 1.2 + Math.sin(t * 10) * 0.35;
      };
      break;
    }

    case 'lantern': {
      // Ornate glowing sky/mosque lantern with hanging tassel
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.46, 1.38, 12), primaryMat);
      group.add(body);
      const inner = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 14, 14),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.5 })
      );
      group.add(inner);
      const topCap = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.36, 12), goldMat);
      topCap.position.y = 0.86;
      group.add(topCap);
      const botRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 10, 20), goldMat);
      botRing.rotation.x = Math.PI / 2;
      botRing.position.y = -0.68;
      group.add(botRing);
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.42, 10), accentMat);
      tassel.position.y = -0.96;
      group.add(tassel);
      const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 16), goldMat);
      topRing.position.y = 1.12;
      group.add(topRing);
      const light = new THREE.PointLight(0xfbbf24, 2.5, 6);
      group.add(light);
      animateFn = (t) => {
        group.rotation.y = t * 0.6;
        group.position.y = Math.sin(t * 2.0) * 0.14;
        group.rotation.z = Math.sin(t * 1.8) * 0.08;
      };
      break;
    }

    case 'moon': {
      // Glowing 3D Crescent Moon with orbiting stars
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.22, 16, 36, Math.PI * 1.45), accentMat);
      outer.rotation.z = Math.PI * 0.4;
      group.add(outer);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.12, 0.028, 8, 48),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.7 })
      );
      halo.rotation.x = 0.55;
      group.add(halo);
      const starGeo = buildStarGeo(0.28, 0.12, 0.08);
      const star = new THREE.Mesh(starGeo, goldMat);
      star.position.set(0.45, 0.35, 0.15);
      group.add(star);
      animateFn = (t) => {
        group.rotation.y = Math.sin(t * 0.85) * 0.42;
        halo.rotation.z = t * 0.9;
        star.rotation.y = -t * 1.8;
        star.scale.setScalar(1 + Math.sin(t * 3.5) * 0.12);
      };
      break;
    }

    case 'lotus': {
      // Multi-layered blooming 3D Lotus flower on golden base
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.72, 0.16, 24), goldMat);
      base.position.y = -0.52;
      group.add(base);
      const petalGeo = new THREE.ConeGeometry(0.28, 0.88, 12);
      for (let ring = 0; ring < 2; ring += 1) {
        const count = ring === 0 ? 8 : 6;
        const tilt = ring === 0 ? 1.05 : 0.62;
        const mat = ring === 0 ? primaryMat : accentMat;
        for (let i = 0; i < count; i += 1) {
          const angle = (i / count) * Math.PI * 2 + ring * 0.4;
          const pivot = new THREE.Group();
          pivot.rotation.y = angle;
          pivot.position.y = -0.25;
          const p = new THREE.Mesh(petalGeo, mat);
          p.position.set(0.42 - ring * 0.12, 0.28, 0);
          p.rotation.z = -tilt;
          pivot.add(p);
          group.add(pivot);
        }
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 16), goldMat);
      core.position.y = -0.02;
      group.add(core);
      animateFn = (t) => {
        group.rotation.y = t * 0.55;
        group.position.y = Math.sin(t * 2.1) * 0.1;
      };
      break;
    }

    case 'kite': {
      // Diamond Patang Kite with cross-spars & fluttering tail
      const kShape = new THREE.Shape();
      kShape.moveTo(0, 0.95);
      kShape.lineTo(0.75, 0.1);
      kShape.lineTo(0, -0.82);
      kShape.lineTo(-0.75, 0.1);
      kShape.closePath();
      const kGeo = new THREE.ExtrudeGeometry(kShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02 });
      kGeo.center();
      group.add(new THREE.Mesh(kGeo, primaryMat));
      const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.8, 8), goldMat);
      spine.position.z = 0.04;
      group.add(spine);
      const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.5, 8), goldMat);
      cross.rotation.z = Math.PI / 2;
      cross.position.set(0, 0.08, 0.04);
      group.add(cross);
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.88, 0),
        new THREE.Vector3(-0.22, -1.18, 0.06),
        new THREE.Vector3(0.2, -1.45, -0.04)
      ]);
      const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.04, 6, false), accentMat);
      group.add(tail);
      group.scale.setScalar(0.88);
      animateFn = (t) => {
        group.rotation.y = Math.sin(t * 1.1) * 0.35;
        group.rotation.z = Math.sin(t * 2.2) * 0.14;
        tail.rotation.z = Math.sin(t * 4.5) * 0.16;
      };
      break;
    }

    case 'bonfire': {
      // Stacked glowing Lohri bonfire logs + animated flames
      for (let i = 0; i < 4; i += 1) {
        const log = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.13, 1.45, 10),
          new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
        );
        log.position.y = -0.45;
        log.rotation.z = Math.PI / 2.25;
        log.rotation.y = (i * Math.PI) / 2;
        group.add(log);
      }
      const flames = [];
      const fColors = [pCol, aCol, new THREE.Color(0xfef08a)];
      fColors.forEach((c, idx) => {
        const f = new THREE.Mesh(
          new THREE.ConeGeometry(0.55 - idx * 0.14, 1.35 - idx * 0.22, 12),
          new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.0, roughness: 0.2 })
        );
        f.position.y = 0.25 - idx * 0.08;
        group.add(f);
        flames.push(f);
      });
      animateFn = (t) => {
        group.rotation.y = t * 0.5;
        flames.forEach((f, idx) => {
          f.scale.set(1 + Math.sin(t * 8 + idx) * 0.1, 1 + Math.cos(t * 10 + idx) * 0.18, 1);
        });
      };
      break;
    }

    case 'pot': {
      // Traditional decorated Pongal / Navratri / Garba clay pot
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.76, 22, 18), primaryMat);
      body.scale.set(1, 0.88, 1);
      body.position.y = -0.15;
      group.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.34, 20), primaryMat);
      neck.position.y = 0.45;
      group.add(neck);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.06, 10, 22), goldMat);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = 0.6;
      group.add(lip);
      const foam = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), whiteMat);
      foam.scale.set(1, 0.52, 1);
      foam.position.y = 0.68;
      group.add(foam);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.055, 10, 28), accentMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = -0.12;
      group.add(band);
      break;
    }

    case 'chakra': {
      // Rotating Ashoka / Chariot golden wheel on pedestal
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.09, 14, 36), goldMat);
      group.add(ring);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), primaryMat);
      group.add(hub);
      for (let i = 0; i < 12; i += 1) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.66, 6), i % 2 === 0 ? primaryMat : accentMat);
        spoke.rotation.z = (i * Math.PI) / 6;
        group.add(spoke);
      }
      animateFn = (t) => {
        group.rotation.y = Math.sin(t * 0.7) * 0.45;
        group.rotation.z = t * 0.75;
      };
      break;
    }

    case 'colorbowls': {
      // Holi / festival vibrant color powder bowls driven directly by palette bulbColors
      const cols = [
        paletteCols[0] || pCol,
        paletteCols[1] || aCol,
        paletteCols[2] || new THREE.Color(0xfacc15)
      ];
      const pos = [
        { x: -0.58, z: 0.25 },
        { x: 0.58, z: 0.25 },
        { x: 0, z: -0.45 }
      ];
      pos.forEach((p, idx) => {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.28, 0.34, 18), goldMat);
        bowl.position.set(p.x, -0.25, p.z);
        group.add(bowl);
        const mound = new THREE.Mesh(
          new THREE.ConeGeometry(0.42, 0.48, 18),
          new THREE.MeshStandardMaterial({ color: cols[idx], emissive: cols[idx], emissiveIntensity: 0.35, roughness: 0.45 })
        );
        mound.position.set(p.x, 0.14, p.z);
        group.add(mound);
      });
      break;
    }

    case 'egg': {
      // Decorated pastel Easter eggs nestled on golden ring
      const eggRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.07, 10, 28), goldMat);
      eggRing.rotation.x = Math.PI / 2;
      eggRing.position.y = -0.35;
      group.add(eggRing);
      const eColors = [
        paletteCols[0] || pCol,
        paletteCols[1] || aCol,
        paletteCols[2] || new THREE.Color(0xfde047)
      ];
      eColors.forEach((c, i) => {
        const a = (i * Math.PI * 2) / 3;
        const egg = new THREE.Mesh(
          new THREE.SphereGeometry(0.34, 18, 16),
          new THREE.MeshStandardMaterial({ color: c, metalness: 0.4, roughness: 0.22, emissive: c, emissiveIntensity: 0.16 })
        );
        egg.scale.set(0.82, 1.24, 0.82);
        egg.position.set(Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42);
        group.add(egg);
      });
      break;
    }

    case 'peacock': {
      // Iridescent Janmashtami peacock feather crest + golden flute
      const plume = new THREE.Mesh(
        new THREE.ConeGeometry(0.56, 1.35, 16),
        new THREE.MeshStandardMaterial({ color: paletteCols[2] || 0x059669, metalness: 0.65, roughness: 0.22, emissive: paletteCols[2] || 0x064e3b, emissiveIntensity: 0.35 })
      );
      plume.scale.set(1, 1, 0.25);
      plume.rotation.x = Math.PI;
      plume.position.y = 0.28;
      group.add(plume);
      const eyeOuter = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 18), primaryMat);
      eyeOuter.scale.set(1, 1.15, 0.42);
      eyeOuter.position.set(0, 0.45, 0.1);
      group.add(eyeOuter);
      const eyeInner = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), accentMat);
      eyeInner.position.set(0, 0.46, 0.22);
      group.add(eyeInner);
      const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.85, 14), goldMat);
      flute.rotation.z = Math.PI / 2.6;
      flute.position.set(0, -0.42, 0.14);
      group.add(flute);
      break;
    }

    case 'sun': {
      // Radiant pulsing sunrise golden disc with rotating rays
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.05, metalness: 0.3, roughness: 0.18 })
      );
      group.add(core);
      const rays = new THREE.Group();
      for (let i = 0; i < 12; i += 1) {
        const ray = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.46, 8), i % 2 === 0 ? goldMat : primaryMat);
        const a = (i * Math.PI * 2) / 12;
        ray.position.set(Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0);
        ray.rotation.z = a - Math.PI / 2;
        rays.add(ray);
      }
      group.add(rays);
      animateFn = (t) => {
        rays.rotation.z = t * 0.9;
        core.scale.setScalar(1 + Math.sin(t * 3.0) * 0.06);
        group.rotation.y = Math.sin(t * 0.7) * 0.25;
      };
      break;
    }

    case 'dove': {
      // Graceful gliding white/silver peace dove with flapping wings
      const dBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.56, 8, 16), whiteMat);
      dBody.rotation.z = Math.PI / 2;
      group.add(dBody);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), whiteMat);
      head.position.set(0.45, 0.14, 0);
      group.add(head);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 8), goldMat);
      beak.rotation.z = -Math.PI / 2;
      beak.position.set(0.64, 0.14, 0);
      group.add(beak);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.92), whiteMat);
      wingL.position.set(0, 0.16, 0.52);
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.92), whiteMat);
      wingR.position.set(0, 0.16, -0.52);
      group.add(wingL, wingR);
      animateFn = (t) => {
        wingL.rotation.x = Math.sin(t * 6.5) * 0.45;
        wingR.rotation.x = -Math.sin(t * 6.5) * 0.45;
        group.position.y = Math.sin(t * 2.6) * 0.14;
      };
      break;
    }

    case 'bell': {
      // Swinging golden temple bell
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.85, 1.12, 24), goldMat);
      cone.position.y = -0.1;
      group.add(cone);
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), primaryMat);
      clapper.position.y = -0.78;
      group.add(clapper);
      const cap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 10, 20), primaryMat);
      cap.position.y = 0.58;
      group.add(cap);
      animateFn = (t) => {
        group.rotation.z = Math.sin(t * 3.8) * 0.22;
        group.rotation.y = t * 0.45;
      };
      break;
    }

    case 'arrow': {
      // Golden bow & glowing victory arrow
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.065, 10, 28, Math.PI * 1.15), goldMat);
      bow.rotation.z = -Math.PI * 0.57;
      group.add(bow);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.85, 8), primaryMat);
      shaft.rotation.z = Math.PI / 2;
      group.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 10), goldMat);
      tip.rotation.z = -Math.PI / 2;
      tip.position.x = 1.02;
      group.add(tip);
      animateFn = (t) => {
        group.rotation.y = Math.sin(t * 0.9) * 0.3;
        group.position.y = Math.sin(t * 2.4) * 0.1;
      };
      break;
    }

    case 'sparkler': {
      // Festive glowing celebration orb with dual orbiting metallic rings
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 22, 22), primaryMat);
      group.add(orb);
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.045, 10, 42), goldMat);
      r1.rotation.x = 0.7;
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.035, 10, 42), accentMat);
      r2.rotation.y = 0.9;
      group.add(r1, r2);
      const topStar = new THREE.Mesh(buildStarGeo(0.28, 0.12, 0.08), goldMat);
      topStar.position.y = 1.02;
      group.add(topStar);
      animateFn = (t) => {
        r1.rotation.z = t * 1.4;
        r2.rotation.x = -t * 1.1;
        topStar.rotation.y = t * 2.1;
        group.position.y = Math.sin(t * 2.2) * 0.09;
      };
      break;
    }

    case 'star':
    default: {
      // Radiant extruded 3D golden festival star with orbiting shimmer ring
      const star = new THREE.Mesh(buildStarGeo(0.76, 0.32, 0.18), goldMat);
      group.add(star);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.032, 8, 42), accentMat);
      ring.rotation.x = 0.8;
      group.add(ring);
      animateFn = (t) => {
        star.rotation.y = t * 1.2;
        ring.rotation.z = -t * 1.1;
        star.scale.setScalar(1 + Math.sin(t * 3.0) * 0.07);
      };
      break;
    }
  }

  return { group, animate: animateFn };
};

export const FestivalProp3D = ({
  modelType = 'star',
  primary = '#9333ea',
  accent = '#facc15',
  bulbColors = [],
  width = 96,
  height = 122,
  className = ''
}) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (modelType === 'christmas-tree' || modelType === 'santa-sleigh') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let renderer;
    try {
      renderer = createRenderer(canvas, width, height);
    } catch {
      return undefined;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 0.65, 5.4);
    camera.lookAt(0, 0.02, 0);

    scene.add(new THREE.AmbientLight(0xe0f2fe, 1.0));
    const key = new THREE.DirectionalLight(0xfffbeb, 2.2);
    key.position.set(4, 5, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(makeColor(accent, 0xfacc15), 1.35);
    rim.position.set(-4, 2, -3);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(makeColor(primary, 0x9333ea), 0.75);
    fill.position.set(3, -2, -2);
    scene.add(fill);

    const { group, animate: animateFn } = buildArchetype(modelType, primary, accent, bulbColors);
    scene.add(group);

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    const clock = new THREE.Clock();

    const tick = () => {
      animateFn(clock.getElapsedTime());
      renderer.render(scene, camera);
      if (!prefersReduced) rafId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      disposeScene(scene, renderer);
    };
  }, [modelType, primary, accent, bulbColors, width, height]);

  if (modelType === 'christmas-tree') {
    return <ChristmasTree3D width={width} height={height} className={className} />;
  }
  if (modelType === 'santa-sleigh') {
    return <SantaSleigh3D width={width} height={height} className={className} />;
  }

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

export default FestivalProp3D;
