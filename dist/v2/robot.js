import * as T from '../t.js'

// Synthetic reference for the nine-camera experiment. +Y is up, +Z is front.
// All detail is geometry so the silhouette and depth survive a material override.
export function createRobot() {
  const root = new T.Group()
  root.name = 'Surveyor'
  const finish = color => new T.MeshStandardMaterial({color, roughness: .54, metalness: .36})
  const shell = finish(0xc8d6d8), trim = finish(0x42617a), joint = finish(0x263645)
  const edge = finish(0x91a6ae), recess = finish(0x132432), marker = finish(0xf69b47)

  function mesh(name, geometry, material, x, y, z, parent = root) {
    const part = new T.Mesh(geometry, material)
    part.name = name
    part.position.set(x, y, z)
    parent.add(part)
    return part
  }
  function drum(name, x, y, z, radius, length, material, axis = 'y', parent) {
    const part = mesh(name, new T.CylinderGeometry(radius, radius, length, 12), material, x, y, z, parent)
    if (axis === 'x') part.rotation.z = Math.PI / 2
    if (axis === 'z') part.rotation.x = Math.PI / 2
    return part
  }
  // Draw in the front plane. The specified thickness includes both bevels.
  function plate(name, contour, z, thickness, material, bevel = .009, hole, parent) {
    const points = path => path.map(([x, y]) => new T.Vector2(x, y))
    const shape = new T.Shape(points(contour))
    if (hole) shape.holes.push(new T.Path(points(hole)))
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: thickness - 2 * bevel, bevelSize: bevel, bevelThickness: bevel,
      bevelSegments: 1, steps: 1
    })
    return mesh(name, geometry, material, 0, 0, z - thickness / 2 + bevel, parent)
  }
  function casework(name, x, y, z, width, height, depth, material, bevel = .008, parent) {
    const w = width / 2 - bevel, h = height / 2 - bevel, c = Math.min(w, h) * .36
    return plate(name, [
      [x-w+c,y+h],[x+w-c,y+h],[x+w,y+h-c],[x+w,y-h+c],
      [x+w-c,y-h],[x-w+c,y-h],[x-w,y-h+c],[x-w,y+h-c]
    ], z, depth, material, bevel, null, parent)
  }

  // The aperture passes through the entire breastplate. The sunken radiator
  // behind it is visible head-on and occluded at grazing angles.
  casework('spine', 0, .444, -.075, .413, .395, .23, joint)
  casework('flight-pack', 0, .458, -.235, .37, .435, .18, trim, .018)
  plate('intake-rim', [
    [-.19,.625],[.19,.625],[.244,.546],[.155,.335],
    [.084,.301],[-.084,.301],[-.155,.335],[-.244,.546]
  ], .152, .25, shell, .016, [
    [-.134,.563],[-.169,.522],[-.104,.381],[.104,.381],[.169,.522],[.134,.563]
  ])
  casework('radiator', 0, .47, .04, .349, .211, .028, recess, .005)
  for (let i = -2; i <= 2; i++) {
    casework('radiator-fin', i * .049, .478, .064, .023, .177, .035, edge, .004)
  }
  drum('waist', 0, .218, -.013, .115, .274, joint)
  for (const y of [.167, .237, .306]) drum('waist-ring', 0, y, -.013, .136, .043, edge)
  casework('pelvis', 0, .068, 0, .41, .176, .244, trim, .018)
  plate('belt', [[-.105,.134],[.105,.134],[.069,-.031],[-.069,-.031]], .134, .077, shell)
  casework('buckle', 0, .082, .175, .086, .042, .032, marker, .005)

  drum('neck', 0, .679, 0, .084, .161, joint)
  drum('collar', 0, .662, 0, .121, .04, edge)
  casework('sensor-housing', 0, .839, .01, .286, .28, .221, trim, .022)
  plate('hood', [
    [-.124,.935],[-.065,.986],[.065,.986],[.124,.935],[.144,.857],[0,.887],[-.144,.857]
  ], .046, .285, shell, .014)
  casework('sensor-band', 0, .827, .13, .241, .096, .054, recess)
  drum('optical-ring', 0, .822, .159, .066, .048, edge, 'z')
  drum('lens', 0, .822, .183, .045, .021, marker, 'z')
  casework('jaw', 0, .741, .102, .151, .071, .126, shell, .011)

  for (const s of [-1, 1]) {
    const side = (name, outline, ...args) => plate(name, outline.map(([x, y]) => [s*x, y]), ...args)
    drum('receiver', s*.143, .818, 0, .073, .061, edge, 'x')
    drum('receiver-cap', s*.174, .818, 0, .044, .015, joint, 'x')
    // Independent swept vanes leave a wedge of free space between them.
    drum('wing-hinge', s*.186, .467, -.265, .092, .179, edge, 'z')
    side('upper-wing', [
      [.177,.501],[.336,.636],[.94,.94],[1.032,.966],
      [.956,.828],[.492,.527],[.219,.412]
    ], -.258, .04, shell, .006)
    side('lower-wing', [
      [.18,.42],[.455,.468],[1.078,.602],[.996,.503],[.458,.351],[.23,.349]
    ], -.293, .04, trim, .006)
    side('wing-spar', [[.19,.504],[.346,.631],[.719,.813],[.343,.568],[.22,.465]],
      -.236, .031, trim, .005)
    casework('thruster', s*.13, .44, -.331, .137, .376, .135, joint)
    drum('nozzle', s*.13, .255, -.33, .073, .098, edge)
    drum('exhaust', s*.13, .2, -.33, .054, .03, recess)

    drum('clavicle', s*.286, .527, 0, .082, .273, joint, 'x')
    side('pectoral', [[.18,.63],[.28,.559],[.206,.381],[.148,.34],[.226,.54]],
      .083, .25, trim)
    side('shoulder', [
      [.315,.606],[.41,.66],[.518,.608],[.589,.442],[.456,.414],[.329,.471]
    ], 0, .325, shell, .016)
    side('shoulder-inset', [[.374,.564],[.49,.575],[.542,.46],[.465,.45],[.376,.492]],
      .167, .04, trim, .005)
    drum('shoulder-bolt', s*.442, .517, .19, .037, .027, marker, 'z')
    side('upper-arm', [[.352,.482],[.487,.471],[.525,.263],[.404,.24]],
      -.004, .154, joint)
    side('bicep', [[.373,.419],[.497,.412],[.525,.304],[.399,.292]],
      .022, .19, edge)
    drum('elbow', s*.473, .216, .01, .095, .175, joint, 'x')
    drum('elbow-cap', s*.563, .216, .01, .059, .032, edge, 'x')
    side('forearm', [[.396,.15],[.501,.178],[.58,.123],[.593,-.059],[.467,-.074]],
      .068, .232, shell, .014)
    side('gauntlet', [[.466,.108],[.536,.111],[.569,-.029],[.503,-.04]],
      .19, .049, trim)
    drum('wrist', s*.535, -.086, .085, .069, .081, edge)
    casework('hand', s*.546, -.17, .118, .166, .163, .186, joint, .012)
    for (const y of [-.146, -.199]) casework('knuckles', s*.564, y, .197, .124, .043, .069, edge)

    drum('hip', s*.156, -.035, 0, .093, .174, joint, 'x')
    side('thigh', [[.079,-.057],[.228,-.068],[.267,-.365],[.115,-.37]],
      -.009, .194, trim, .014)
    side('thigh-plate', [[.088,-.081],[.209,-.084],[.233,-.275],[.124,-.324]],
      .095, .077, shell, .012)
    drum('knee', s*.198, -.421, .015, .11, .179, joint, 'x')
    drum('knee-cap', s*.295, -.421, .015, .067, .023, edge, 'x')
    side('knee-guard', [[.105,-.423],[.151,-.351],[.246,-.351],[.292,-.423],[.203,-.522]],
      .13, .136, shell, .012)
    side('shin', [[.111,-.507],[.295,-.46],[.346,-.599],[.32,-.804],[.16,-.804]],
      -.01, .281, shell, .016)
    side('greave', [[.143,-.512],[.279,-.51],[.302,-.76],[.206,-.71]],
      .145, .085, trim)
    drum('ankle', s*.245, -.844, 0, .098, .152, joint)
    casework('boot', s*.247, -.912, .048, .262, .135, .377, trim, .016)
    casework('toe', s*.247, -.924, .243, .264, .1, .146, shell, .012)
    casework('sole', s*.247, -.973, .075, .279, .054, .492, joint)
  }

  // A single off-axis lance tests thin geometry and left/right consistency.
  const lance = new T.Group()
  lance.name = 'lance'
  lance.position.set(.546, -.17, .118)
  lance.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(.44, -.49, .75).normalize())
  root.add(lance)
  drum('grip', 0, 0, 0, .045, .445, joint, 'z', lance)
  casework('breech', 0, 0, .244, .124, .159, .253, trim, .016, lance)
  drum('barrel', 0, 0, .661, .023, .66, edge, 'z', lance)
  for (const z of [.401, .947]) drum('band', 0, 0, z, .046, .069, marker, 'z', lance)
  drum('muzzle', 0, 0, 1.011, .04, .076, joint, 'z', lance)
  root.updateMatrixWorld(true)
  return root
}
