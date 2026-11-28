/**
 * The animated sky behind a stage: nebulae, a star flight, drifting planet dots,
 * the sun of the current time of day, daylight dimming, grain, and a globe.
 * Everything is decorative and hidden from assistive technology.
 */
import { DEFAULT_OBSERVER, clamp, createGlobe, illumination, sunPosition, wrapLongitude } from './globe.js';

export const SCENE_INTENSITIES = Object.freeze(['full', 'calm', 'off']);

const PLANET_COLORS = 4;
const DEG = Math.PI / 180;

/**
 * Describe the sun glow as seen by the observer.
 * @returns {null | { left: number, top: number, size: number, color: number[], opacity: number }}
 *   null once the sun is well below the horizon. left and top are percentages,
 *   size is in vw. East is to the right, as on a map.
 */
export function describeSun(sun, observer = DEFAULT_OBSERVER) {
  const elevation = Math.asin(clamp(illumination(observer, sun), -1, 1)) / DEG;
  if (elevation < -8) return null;
  const hourAngle = wrapLongitude(sun.longitude - observer.longitude);
  const horizon = 88;
  // Near the horizon the glow is larger and deeper orange; high up it is smaller
  // and golden. It never turns white, so text in front stays readable.
  const low = clamp(1 - Math.max(0, elevation) / 35, 0, 1);
  return {
    left: clamp((hourAngle + 90) / 180, 0, 1) * 100,
    top: clamp(horizon - (Math.max(0, elevation) / 55) * 74, 6, horizon),
    size: 14 + low * 26,
    color: [255, Math.round(185 - low * 85), Math.round(90 - low * 65)],
    opacity: clamp((elevation + 8) / 14, 0, 1) * 0.7 + 0.08
  };
}

/** How strongly the sky darkens for the observer, from 0 to 1. */
export function daylightDimming(sun, observer = DEFAULT_OBSERVER) {
  return clamp(-illumination(observer, sun) * 0.6 + 0.15, 0, 1);
}

function element(documentRef, tag, className, parent) {
  const node = documentRef.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
}

/**
 * Build a scene inside a host element, which should be empty.
 *
 * @param {HTMLElement} host usually .pwf-scene inside a .pwf-stage
 * @param {object} [options]
 * @param {'full'|'calm'|'off'} [options.intensity] reduced motion always wins
 *   and shows a still picture
 * @param {number} [options.stars]
 * @param {boolean} [options.shootingStars]
 * @param {() => Date} [options.now]
 * @param {{longitude: number, latitude: number}} [options.observer]
 * @param {HTMLCanvasElement|null} [options.globeCanvas]
 * @param {string} [options.globeTexture]
 * @param {() => number} [options.random]
 * @returns {{ setIntensity: (value: string) => void, getIntensity: () => string,
 *   warp: () => void, shoot: () => void, refresh: () => void, destroy: () => void }}
 */
export function initSpaceScene(host, {
  intensity = 'full',
  stars: starCount = 260,
  shootingStars = true,
  now = () => new Date(),
  observer = DEFAULT_OBSERVER,
  globeCanvas = null,
  globeTexture = '',
  random = Math.random
} = {}) {
  if (!host) throw new TypeError('initSpaceScene requires a host element.');
  const documentRef = host.ownerDocument;
  const view = documentRef.defaultView;
  const root = documentRef.documentElement;
  const reducedQuery = view.matchMedia?.('(prefers-reduced-motion: reduce)');
  let level = SCENE_INTENSITIES.includes(intensity) ? intensity : 'full';

  const decoration = [];
  const layer = (className, tag = 'div') => {
    const node = element(documentRef, tag, className, host);
    decoration.push(node);
    return node;
  };
  const planets = layer('pwf-scene__planets');
  const canvas = layer('pwf-scene__stars', 'canvas');
  layer('pwf-scene__nebula pwf-scene__nebula--1');
  layer('pwf-scene__nebula pwf-scene__nebula--2');
  const glow = layer('pwf-scene__sun');
  for (const angle of [0, 90, 45, 135]) element(documentRef, 'span', `pwf-scene__ray pwf-scene__ray--${angle}`, glow);
  layer('pwf-scene__dim');
  host.setAttribute('aria-hidden', 'true');

  const globe = globeCanvas ? createGlobe(globeCanvas, { textureUrl: globeTexture, observer, now }) : null;
  const context = canvas.getContext('2d');
  let field = [];
  let width = 0;
  let height = 0;
  let starColor = 'rgb(244,242,236)';
  let frame = 0;
  let warpUntil = 0;
  let meteor = null;
  let timers = new Set();
  let destroyed = false;

  const motionReduced = () => {
    const choice = root.dataset.pwfMotion;
    return choice === 'reduce' || (choice !== 'full' && Boolean(reducedQuery?.matches));
  };
  const effective = () => (motionReduced() && level !== 'off' ? 'still' : level);

  const later = (callback, delay) => {
    const timer = view.setTimeout(() => {
      timers.delete(timer);
      callback();
    }, delay);
    timers.add(timer);
  };
  const clearTimers = () => {
    timers.forEach((timer) => view.clearTimeout(timer));
    timers = new Set();
  };

  const newStar = (z = random() * width) => ({ x: (random() * 2 - 1) * width, y: (random() * 2 - 1) * height, z });

  function sizeCanvas() {
    width = host.clientWidth;
    height = host.clientHeight;
    const ratio = Math.min(view.devicePixelRatio || 1, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    field = Array.from({ length: starCount }, () => newStar());
  }

  function readColors() {
    starColor = view.getComputedStyle(canvas).color || starColor;
  }

  const project = (star, z) => {
    const factor = 128 / z;
    return [width / 2 + star.x * factor, height / 2 + star.y * factor];
  };

  function paint(speed, time) {
    context.clearRect(0, 0, width, height);
    const warping = time < warpUntil;
    context.fillStyle = starColor;
    context.strokeStyle = starColor;
    for (const star of field) {
      const step = warping ? speed * 22 : speed;
      const previous = star.z;
      star.z -= step;
      if (star.z <= 1) Object.assign(star, newStar(width));
      const [x, y] = project(star, star.z);
      if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;
      const depth = 1 - star.z / width;
      const radius = Math.max(0.5, depth * 2.4);
      context.globalAlpha = Math.max(0.15, depth);
      context.beginPath();
      if (warping && previous > star.z) {
        const [fromX, fromY] = project(star, Math.min(width, previous + step * 2));
        context.lineWidth = radius;
        context.moveTo(fromX, fromY);
        context.lineTo(x, y);
        context.stroke();
      } else {
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (meteor) paintMeteor(time);
    context.globalAlpha = 1;
  }

  function paintMeteor(time) {
    const progress = (time - meteor.start) / meteor.duration;
    if (progress >= 1) {
      meteor = null;
      return;
    }
    if (progress < 0) return;
    const x = meteor.x + meteor.dx * progress;
    const y = meteor.y + meteor.dy * progress;
    const tail = context.createLinearGradient(x - meteor.dx * 0.28, y - meteor.dy * 0.28, x, y);
    tail.addColorStop(0, 'transparent');
    tail.addColorStop(1, starColor);
    context.globalAlpha = Math.sin(progress * Math.PI);
    context.strokeStyle = tail;
    context.lineWidth = 1.8;
    context.beginPath();
    context.moveTo(x - meteor.dx * 0.28, y - meteor.dy * 0.28);
    context.lineTo(x, y);
    context.stroke();
    context.strokeStyle = starColor;
  }

  function tick(time) {
    frame = view.requestAnimationFrame(tick);
    if (!host.clientWidth) return; // Hidden, for example behind the classic view.
    paint(effective() === 'calm' ? 0.25 : 0.6, time);
  }

  /** Send one shooting star across the upper sky. */
  function shoot() {
    if (effective() !== 'full' || !width) return;
    const direction = random() < 0.5 ? 1 : -1;
    meteor = {
      start: view.performance.now(),
      duration: 700 + random() * 500,
      x: width * (direction > 0 ? 0.05 + random() * 0.5 : 0.45 + random() * 0.5),
      y: height * (0.05 + random() * 0.3),
      dx: direction * width * (0.2 + random() * 0.2),
      dy: height * (0.08 + random() * 0.16)
    };
  }

  function scheduleMeteor() {
    if (!shootingStars) return;
    later(() => {
      shoot();
      scheduleMeteor();
    }, 9000 + random() * 16000);
  }

  function scheduleFlash(dot) {
    later(() => {
      if (!dot.isConnected) return;
      dot.animate?.([{ filter: 'brightness(1)' }, { filter: 'brightness(2.3)' }, { filter: 'brightness(1)' }], { duration: 320, easing: 'ease-in-out' });
      scheduleFlash(dot);
    }, 2500 + random() * 9000);
  }

  // A jittered grid keeps the planets evenly spread at every window size.
  function buildPlanets() {
    planets.replaceChildren();
    if (level === 'off') return;
    const columns = Math.max(3, Math.round(width / 260));
    const rows = Math.max(2, Math.round(height / 260));
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        if (random() < 0.7) continue;
        const dot = element(documentRef, 'span', 'pwf-scene__planet', planets);
        const size = 5 + random() * 6;
        dot.style.cssText = [
          `left:${((column + 0.15 + random() * 0.7) / columns) * 100}%`,
          `top:${((row + 0.15 + random() * 0.7) / rows) * 100}%`,
          `width:${size}px`,
          `height:${size}px`,
          `--pwf-planet-color:var(--pwf-scene-color-${1 + Math.floor(random() * PLANET_COLORS)})`,
          `--pwf-planet-opacity:${(0.25 + random() * 0.3).toFixed(2)}`,
          `--pwf-planet-pulse:${(1.5 + random() * 3).toFixed(2)}s`,
          `--pwf-planet-drift:${(6 + random() * 10).toFixed(2)}s`,
          `--pwf-planet-x:${(random() * 26 - 13).toFixed(1)}px`,
          `--pwf-planet-y:${(random() * 26 - 13).toFixed(1)}px`,
          `animation-delay:${(random() * 4).toFixed(2)}s,${(random() * 3).toFixed(2)}s`
        ].join(';');
        if (effective() === 'full' && random() < 0.5) scheduleFlash(dot);
      }
    }
  }

  function updateSun() {
    const sun = sunPosition(now());
    host.style.setProperty('--pwf-scene-dimming', daylightDimming(sun, observer).toFixed(2));
    const look = describeSun(sun, observer);
    if (!look) {
      glow.style.opacity = '0';
      return;
    }
    const [r, g, b] = look.color;
    Object.assign(glow.style, {
      opacity: look.opacity.toFixed(2),
      width: `${look.size}vw`,
      height: `${look.size}vw`,
      left: `${look.left}%`,
      top: `${look.top}%`,
      background: `radial-gradient(circle, rgba(${r},${g},${b},.9) 0%, rgba(${r},${Math.round(g * 0.7)},${Math.round(b * 0.4)},.35) 42%, transparent 72%)`
    });
    glow.style.setProperty('--pwf-scene-ray', `rgba(${r},${g},${b},.5)`);
  }

  function run() {
    view.cancelAnimationFrame(frame);
    clearTimers();
    meteor = null;
    host.dataset.pwfScene = effective();
    buildPlanets();
    readColors();
    if (effective() === 'full' || effective() === 'calm') {
      frame = view.requestAnimationFrame(tick);
      if (effective() === 'full') scheduleMeteor();
    } else {
      warpUntil = 0;
      if (effective() === 'still') paint(0, 0);
      else context.clearRect(0, 0, width, height);
    }
  }

  /** Rebuild after a resize, theme, or color scheme change. */
  function refresh() {
    if (destroyed) return;
    if (host.clientWidth !== width || host.clientHeight !== height) sizeCanvas();
    updateSun();
    run();
    globe?.draw();
  }

  let resizeTimer = 0;
  const onResize = () => {
    view.clearTimeout(resizeTimer);
    resizeTimer = view.setTimeout(refresh, 300);
  };
  view.addEventListener('resize', onResize);
  reducedQuery?.addEventListener?.('change', refresh);
  const schemeQuery = view.matchMedia?.('(prefers-color-scheme: dark)');
  const onScheme = () => view.requestAnimationFrame(refresh);
  schemeQuery?.addEventListener?.('change', onScheme);
  const observerOfRoot = view.MutationObserver ? new view.MutationObserver(onScheme) : null;
  observerOfRoot?.observe(root, { attributes: true, attributeFilter: ['data-pwf-color-scheme', 'data-pwf-theme', 'data-pwf-theme-variant', 'data-pwf-motion', 'data-pwf-contrast'] });
  // The sun moves slowly; every five minutes is enough.
  const clock = view.setInterval(() => {
    updateSun();
    globe?.draw();
  }, 5 * 60 * 1000);

  sizeCanvas();
  updateSun();
  run();

  return {
    setIntensity(value) {
      if (!SCENE_INTENSITIES.includes(value)) throw new RangeError(`Unknown scene intensity: ${value}`);
      level = value;
      run();
    },
    getIntensity: () => level,
    /** A short hyperspace stretch, for example while a panel opens. */
    warp() {
      if (effective() === 'full') warpUntil = view.performance.now() + 520;
    },
    shoot,
    refresh,
    destroy() {
      destroyed = true;
      view.cancelAnimationFrame(frame);
      view.clearTimeout(resizeTimer);
      view.clearInterval(clock);
      clearTimers();
      view.removeEventListener('resize', onResize);
      reducedQuery?.removeEventListener?.('change', refresh);
      schemeQuery?.removeEventListener?.('change', onScheme);
      observerOfRoot?.disconnect();
      decoration.forEach((node) => node.remove());
    }
  };
}
