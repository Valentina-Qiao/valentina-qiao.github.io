const tau = Math.PI * 2;
const night = { gold: '#ffcf71', pearl: '#fff6cd', ice: '#8abaff', haze: '#578afa' };
const trailLife = 300, rippleLife = 450, idleLife = 850;
const clamp = n => Math.min(1, Math.max(0, n));

export function star(ctx, x, y, size, color, alpha) {
  ctx.globalAlpha = alpha;
  if (size > 2) {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, size * 3);
    halo.addColorStop(0, color + 'aa');
    halo.addColorStop(.32, color + '38');
    halo.addColorStop(1, color + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(x - size * 3, y - size * 3, size * 6, size * 6);
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  if (size < 2) ctx.arc(x, y, size, 0, tau);
  else {
    ctx.moveTo(x, y - size * 1.25);
    ctx.quadraticCurveTo(x + .3, y - .3, x + size, y);
    ctx.quadraticCurveTo(x + .3, y + .3, x, y + size * 1.25);
    ctx.quadraticCurveTo(x - .3, y + .3, x - size, y);
    ctx.quadraticCurveTo(x - .3, y - .3, x, y - size * 1.25);
  }
  ctx.fill();
}

// Project a small moving window of an astrolabe. All coordinates are relative
// to its centre, so even on a 4K screen only the area near the mouse repaints.
export function atlas(ctx, view, color, time, energy, detail = 0) {
  const { x, y, radius, width, height } = view;
  const poleX = width / 2 - x, poleY = height * 1.2 - y;
  const distance = Math.hypot(poleX, poleY);
  const step = Math.max(42, Math.min(60, width / 29));
  const first = Math.max(1, Math.floor((distance - radius) / step));
  const last = Math.ceil((distance + radius) / step);
  const grid = new Path2D();
  const parallels = detail > 0 ? new Path2D() : null;
  const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  haze.addColorStop(0, color.gold + '25');
  haze.addColorStop(.42, color.haze + '19');
  haze.addColorStop(1, color.haze + '00');
  ctx.globalAlpha = 1;
  ctx.fillStyle = haze;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);

  // A little attraction and rotation bends both families of curves together.
  function point(ring, meridian) {
    const angle = meridian * Math.PI / 48;
    const dx = poleX + ring * step * Math.sin(angle);
    const dy = poleY - ring * step * Math.cos(angle);
    const weight = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius));
    const pull = weight ** 3;
    const scale = 1 - (.14 + energy * .09) * pull;
    const turn = (.05 + energy * .12) * pull;
    return { x: dx * scale - dy * turn, y: dy * scale + dx * turn, weight };
  }
  function curve(a, mid, b, path = grid) {
    path.moveTo(a.x, a.y);
    path.quadraticCurveTo(2 * mid.x - (a.x + b.x) / 2, 2 * mid.y - (a.y + b.y) / 2, b.x, b.y);
  }

  for (let ring = first; ring <= last; ring++) {
    const edge = radius + Math.max(step, ring * step * Math.PI / 48) / 2;
    for (let m = -24; m <= 24; m++) {
      const p = point(ring, m);
      if (Math.abs(p.x) > edge || Math.abs(p.y) > edge) continue;
      curve(point(ring, m - .5), p, point(ring, m + .5));
      // One normal cell may span the entire gap. Keep the original projection
      // and add a latitude halfway between its rings while crossing the gap.
      if (parallels) {
        const q = point(ring + .5, m);
        curve(point(ring + .5, m - .5), q, point(ring + .5, m + .5), parallels);
        if (q.weight > .1) {
          const pulse = .8 + .2 * Math.sin(time * .006 + ring + m);
          star(ctx, q.x, q.y, (m % 3 ? 1.6 : 4.2) * q.weight, color.pearl, q.weight * pulse * detail);
        }
      }
      if (ring < 7 && m % 2) continue;
      curve(point(ring - .5, m), p, point(ring + .5, m));
      if (p.weight < .06) continue;
      const phase = ring * 13 + m * 7;
      const shimmer = .5 + .5 * Math.sin(time * .005 + phase);
      const size = phase % 5 === 0 ? 5 + 3 * shimmer : phase % 3 === 0 ? 3.4 : 1.35;
      const tint = phase % 4 === 0 ? color.ice : color.pearl;
      star(ctx, p.x, p.y, size * p.weight, tint, p.weight * (.74 + .26 * shimmer));
    }
  }
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  light.addColorStop(0, color.pearl + 'ef');
  light.addColorStop(.32, color.gold + 'b5');
  light.addColorStop(.65, color.ice + '62');
  light.addColorStop(1, color.haze + '00');
  ctx.globalAlpha = 1;
  ctx.strokeStyle = light;
  ctx.lineWidth = 1;
  ctx.stroke(grid);
  if (parallels) {
    ctx.globalAlpha = .84 * detail;
    ctx.stroke(parallels);
  }
}

function comet(ctx, view, trail, color, now) {
  // Follow the actual path instead of connecting unrelated cursor positions.
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1], b = trail[i];
    const age = (now - b.time) / trailLife;
    const dx = b.x - view.x, dy = b.y - view.y;
    const fade = b.speed * clamp(1 - age) * clamp((view.radius - Math.hypot(dx, dy)) / 75);
    if (fade <= 0) continue;
    ctx.globalAlpha = .8 * fade;
    ctx.strokeStyle = color.pearl;
    ctx.lineWidth = 1.6 * fade;
    ctx.beginPath();
    ctx.moveTo(a.x - view.x, a.y - view.y);
    ctx.lineTo(dx, dy);
    ctx.stroke();
    const offset = 6 + 16 * age;
    const angle = b.time * .117;
    star(ctx, dx + offset * Math.cos(angle), dy + offset * Math.sin(angle),
      b.glint ? 4.2 * fade : 1.4 * fade, b.glint ? color.pearl : color.ice, fade);
  }
}

function ripple(ctx, click, view, color, now) {
  const t = clamp((now - click.time) / rippleLife);
  const r = 6 + 82 * (1 - (1 - t) ** 2);
  const x = click.x - view.x, y = click.y - view.y;
  const fade = (1 - t) * clamp((view.radius - r - Math.hypot(x,y)) / 55);
  if (!fade) return;
  ctx.globalAlpha = .72 * fade;
  ctx.strokeStyle = color.gold;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8 + t * .32;
    star(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, (i % 2 ? 3 : 6) * fade, color.pearl, fade);
  }
}

// Fade the pointer effect as it approaches content. Also cut the text and
// controls out of the glow, even when its centre is still in open sky.
function skyStrength(boxes, x, y) {
  let distance = 80;
  for (const b of boxes) {
    distance = Math.min(distance, Math.hypot(
      Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)
    ));
  }
  const t = clamp((distance - 3) / 64);
  return .70 * t * t * (3 - 2 * t);
}

/** @param {HTMLCanvasElement} canvas */
export function mountSkyGrid(canvas) {
  const cover = canvas.closest('.home');
  if (!cover) return;
  const motion = matchMedia('(any-hover:hover) and (any-pointer:fine) and (prefers-reduced-motion:no-preference) and (forced-colors:none)');
  const content = cover.querySelectorAll('.topbar,.eyebrow,#slogan span,.cta p,.actions,.constellations,.scroll-cue');
  const mask = document.createElement('canvas');
  const view = { x: 0, y: 0, radius: 0, width: 0, height: 0 };
  const trail = [];
  let boxes = [], gaps = [], ctx, click, press, frame = 0, lastTime = 0, moved = 0, strength = 0, detail = 0;
  let targetX = 0, targetY = 0, spark = 0, originX = 0, originY = 0;

  // Measure in cover coordinates only on layout changes. A small, soft mask
  // can be sampled from the same canvas throughout the pointer movement.
  function measure() {
    const bounds = cover.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    originX = bounds.left + window.scrollX;
    originY = bounds.top + window.scrollY;
    view.width = bounds.width;
    view.height = bounds.height;
    view.radius = Math.round(Math.max(160, Math.min(230, view.width * .15, view.height * .24)));
    const size = view.radius * 2;
    const pixels = Math.round(size * Math.min(window.devicePixelRatio, 2));
    canvas.width = canvas.height = pixels;
    canvas.style.width = canvas.style.height = size + 'px';
    boxes = Array.from(content, el => {
      const b = el.getBoundingClientRect();
      return { el, left: b.left - bounds.left, top: b.top - bounds.top,
        right: b.right - bounds.left, bottom: b.bottom - bounds.top };
    });
    // Base the active bands on the controls, not on full-width layout wrappers.
    // Keep hit testing separate from the mask: the name can wake the nearby
    // grid without the lines ever passing through its letters.
    const box = selector => boxes.find(b => b.el.matches(selector));
    const header = box('.topbar'), name = box('.eyebrow'), title = box('#slogan span');
    const actions = box('.actions'), cards = box('.constellations');
    const nav = header.el.querySelector('nav').getBoundingClientRect();
    if (nav.width) header.bottom = Math.min(header.bottom, nav.bottom - bounds.top);
    title.top += Math.min(9, (title.bottom - title.top) * .12);
    gaps = [
      { top: header.bottom, bottom: title.top, left: name.left, right: name.right },
      { top: actions.bottom, bottom: cards.top, left: actions.left, right: actions.right },
    ];
    mask.width = Math.ceil(view.width / 3);
    mask.height = Math.ceil(view.height / 3);
    const brush = mask.getContext('2d');
    if (!brush) return;
    brush.scale(mask.width / view.width, mask.height / view.height);
    brush.shadowColor = 'black';
    for (const b of boxes) {
      const compact = b === name || b === header || b === cards || b === actions || b === title;
      const pad = compact ? 1 : 6;
      brush.shadowBlur = compact ? 3 : 8;
      brush.fillRect(b.left - 8, b.top - pad, b.right - b.left + 16, b.bottom - b.top + pad * 2);
    }
    ctx = canvas.getContext('2d');
    ctx?.setTransform(pixels / size, 0, 0, pixels / size, pixels / 2, pixels / 2);
  }

  function updateStrength(x, y) {
    strength = skyStrength(boxes, x, y);
    detail = 0;
    for (const gap of gaps) {
      if (y < gap.top || y >= gap.bottom) continue;
      const side = Math.max(gap.left - x, x - gap.right, 0);
      const weight = clamp((108 - side) / 68);
      strength = Math.max(strength, .78 * weight);
      detail = weight * clamp((158 - (gap.bottom - gap.top)) / 95);
    }
  }

  function fadeOut() {
    cancelAnimationFrame(frame);
    frame = lastTime = 0;
    trail.length = 0;
    click = undefined;
    canvas.style.opacity = '0';
  }

  function reset() {
    press = undefined;
    fadeOut();
  }

  function invalidate() {
    reset();
    ctx = undefined;
  }

  function paint(now) {
    frame = 0;
    const idle = now - moved;
    // A pause in movement can end the glow between pointerdown and pointerup.
    if (!ctx || idle >= idleLife) return fadeOut();
    const dt = Math.max(1, now - lastTime);
    lastTime = now;
    const follow = 1 - Math.exp(-dt / 43);
    const dx = targetX - view.x, dy = targetY - view.y;
    const energy = Math.min(1, Math.hypot(dx, dy) / 88);
    view.x += dx * follow;
    view.y += dy * follow;
    const r = view.radius;
    const ratio = canvas.width / (2 * r);
    const left = Math.round((view.x - r) * ratio) / ratio;
    const top = Math.round((view.y - r) * ratio) / ratio;
    canvas.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
    ctx.clearRect(-r, -r, r * 2, r * 2);
    atlas(ctx, view, night, now, energy, detail);
    while (trail.length && now - trail[0].time > trailLife) trail.shift();
    comet(ctx, view, trail, night, now);
    if (click && now - click.time < rippleLife) ripple(ctx, click, view, night, now);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, -left - r, -top - r, view.width, view.height);
    ctx.globalCompositeOperation = 'source-over';
    canvas.style.opacity = String(strength * clamp((idleLife - idle) / 390));
    frame = requestAnimationFrame(paint);
  }

  function track(event) {
    if (!motion.matches || event.pointerType !== 'mouse' || !(event.target instanceof Element) ||
        event.target.closest('a,button,dialog,input,textarea,select,[contenteditable],.topbar nav,.constellations')) {
      return reset();
    }
    if (!ctx) measure();
    if (!ctx) return;
    const x = event.pageX - originX, y = event.pageY - originY;
    const now = performance.now();
    updateStrength(x, y);
    if (!strength) return reset();

    // Release in the same patch of sky. Selection, dragging and long presses
    // must not look like completed clicks.
    if (event.type === 'pointerdown') {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return reset();
      press = { x, y, time: now };
      return;
    }
    if (event.buttons) {
      if (!press || Math.hypot(x - press.x, y - press.y) > 5) reset();
      return;
    }
    if (event.type === 'pointerup') {
      const start = press;
      press = undefined;
      if (!start || event.button !== 0 || now - start.time > 450 ||
          Math.hypot(x - start.x, y - start.y) > 5 || window.getSelection()?.type === 'Range') return;
      click = { x, y, time: now };
    }

    const distance = Math.hypot(x - targetX, y - targetY);
    if (!lastTime || distance > view.radius * .75) {
      view.x = x;
      view.y = y;
      trail.length = 0;
    }
    targetX = x;
    targetY = y;
    moved = now;
    const last = trail.at(-1);
    const gap = last ? Math.hypot(last.x - x, last.y - y) : 0;
    if (!last || (now - last.time > 7 && gap > 6)) {
      const speed = last ? clamp((gap / (now - last.time) - .22) / .95) : 0;
      trail.push({ x, y, time: now, speed, glint: spark++ % 4 === 0 });
    }
    if (!frame) frame = requestAnimationFrame(paint);
  }

  const events = new AbortController();
  const options = { passive: true, signal: events.signal };
  for (const type of ['pointermove', 'pointerdown', 'pointerup']) cover.addEventListener(type, track, options);
  for (const type of ['pointercancel', 'pointerleave', 'dragstart']) cover.addEventListener(type, reset, options);
  window.addEventListener('scroll', reset, options);
  window.addEventListener('blur', reset, options);
  window.addEventListener('resize', invalidate, options);
  document.addEventListener('visibilitychange', reset, options);
  motion.addEventListener('change', () => { if (!motion.matches) invalidate(); }, options);
  // The first notification can arrive after the first pointer event. Refresh
  // the mask in place so a font load or that notification never cancels a click.
  const observer = new ResizeObserver(() => {
    if (!ctx) return;
    measure();
    if (frame) {
      updateStrength(targetX, targetY);
      if (!strength) fadeOut();
    }
  });
  observer.observe(cover);
  content.forEach(el => observer.observe(el));
  return () => { events.abort(); observer.disconnect(); reset(); };
}
