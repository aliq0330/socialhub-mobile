/** Runs inside the page: draws the watched scene once more from another place and gives the picture as a data URL. */
export function photograph(shot) {
  const d = globalThis.__drawn;
  const all = [...d.scenes.entries()];
  const [scene, camera] = all[Math.max(0, all.length - 1 - (shot.back ?? 0))];
  const r = d.renderer;
  const own = r.render;
  r.render = d.draw;
  // things that are not on the picture now (`show`: name, and where: `pos`, `turn`, or beside another thing: `to`)
  const back = [];
  try {
    const named = (name) => { let o = null; scene.traverse((x) => { if (!o && x.name === name) o = x; }); if (!o) throw new Error(`nothing called ${name}`); return o; };
    for (const { name, pos, turn, to, hide } of shot.show ?? []) {
      const o = named(name);
      const was = [o, o.visible, o.position.clone(), o.rotation.clone()];
      back.push(() => { was[0].visible = was[1]; was[0].position.copy(was[2]); was[0].rotation.copy(was[3]); was[0].updateMatrixWorld(true); });
      o.visible = !hide;
      if (pos) o.position.set(...pos);
      if (turn) o.rotation.set(...turn);
      if (to) o.position.copy(named(to).position);
      o.updateMatrixWorld(true);
    }
    const cam = camera.clone();
    cam.aspect = 4 / 3;
    cam.fov = shot.fov;
    cam.near = 0.01;
    cam.clearViewOffset?.();
    let from = shot.pos;
    let at = shot.at;
    let up = [0, 1, 0];
    if (shot.near !== undefined) {
      // Something that moves: a child of the scene by number, or the visible thing of that name; `turned` = seen from its own axes.
      let o = typeof shot.near === 'number' ? scene.children[shot.near] : null;
      if (!o) scene.traverse((x) => { let seen = true; for (let y = x; y; y = y.parent) seen = seen && y.visible; if (seen && !o && x.name === shot.near) o = x; });
      if (!o) throw new Error(`nothing called ${shot.near}`);
      while (shot.turned && o.parent && o.parent !== scene) o = o.parent;
      const e = o.matrixWorld.elements;
      const put = ([x, y, z]) => (shot.turned ? [0, 1, 2].map((k) => e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k]) : [e[12] + x, e[13] + y, e[14] + z]);
      from = put(from);
      at = put(at);
      if (shot.turned) up = [e[4], e[5], e[6]];
    }
    cam.removeFromParent?.();
    cam.position.set(...from);
    cam.up.set(...up);
    cam.lookAt(...at);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    r.setPixelRatio(1);
    r.setScissorTest(false);
    r.setSize(1280, 960, false);
    r.setViewport(0, 0, 1280, 960);
    r.autoClear = true;
    const light = r.toneMappingExposure;
    r.toneMappingExposure = light * (shot.light ?? 1);
    d.draw(scene, cam);
    r.toneMappingExposure = light;
    const out = document.createElement('canvas');
    out.width = 640;
    out.height = 480;
    const g = out.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(r.domElement, 0, 0, 640, 480);
    return out.toDataURL('image/webp', 0.92);
  } finally { r.render = own; for (const f of back) f(); }
}
