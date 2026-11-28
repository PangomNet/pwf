/**
 * A day/night globe drawn on a canvas, plus the small amount of astronomy it
 * needs. No dependencies; importing this module has no side effects.
 */

const DEG = Math.PI / 180;

/** A neutral default; applications pass the place their sky should belong to. */
export const DEFAULT_OBSERVER = Object.freeze({ longitude: 0, latitude: 45 });

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const wrapLongitude = (longitude) => ((((longitude + 180) % 360) + 360) % 360) - 180;

/**
 * Approximate the point on Earth where the sun stands overhead. Good to about a
 * degree, which is plenty for lighting a decorative globe.
 * @param {Date} date
 * @returns {{ longitude: number, latitude: number }}
 */
export function sunPosition(date) {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = (date.getTime() - startOfYear) / 86400000;
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  return {
    longitude: wrapLongitude((12 - hours) * 15),
    latitude: 23.44 * Math.sin(DEG * (360 / 365) * (dayOfYear - 81))
  };
}

/** Cosine of the angle between a place and the sun: 1 is zenith, below 0 is night. */
export function illumination(place, sun) {
  return Math.sin(place.latitude * DEG) * Math.sin(sun.latitude * DEG) +
    Math.cos(place.latitude * DEG) * Math.cos(sun.latitude * DEG) *
    Math.cos((place.longitude - sun.longitude) * DEG);
}

/**
 * Parse a "demo hour" such as 14.5 (14:30 UTC) for previews and tests.
 * @returns {Date} today at that hour, or the unchanged date without a number
 */
export function dateAtUtcHour(hour, date = new Date()) {
  const value = Number.parseFloat(hour);
  if (!Number.isFinite(value)) return date;
  const result = new Date(date.getTime());
  result.setUTCHours(Math.floor(value), Math.round((value % 1) * 60), 0, 0);
  return result;
}

// ---- procedural stand-in texture ------------------------------------------

function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const mix = (a, b, t) => a + (b - a) * t;

function valueNoise(x, y, z) {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [x - ix, y - iy, z - iz].map((t) => t * t * (3 - 2 * t));
  const corner = (dx, dy, dz) => hash(ix + dx, iy + dy, iz + dz);
  return mix(
    mix(mix(corner(0, 0, 0), corner(1, 0, 0), fx), mix(corner(0, 1, 0), corner(1, 1, 0), fx), fy),
    mix(mix(corner(0, 0, 1), corner(1, 0, 1), fx), mix(corner(0, 1, 1), corner(1, 1, 1), fx), fy),
    fz
  );
}

function fractal(x, y, z, octaves) {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0, scale = 1; i < octaves; i += 1, scale *= 2.1, amplitude *= 0.52) {
    sum += amplitude * valueNoise(x * scale, y * scale, z * scale);
  }
  return sum;
}

/** Generate an equirectangular planet so the scene works without any image asset. */
export function createProceduralTexture(width = 1024, height = 512) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const latitude = (0.5 - (y + 0.5) / height) * Math.PI;
    for (let x = 0; x < width; x += 1) {
      const longitude = ((x + 0.5) / width - 0.5) * Math.PI * 2;
      const px = Math.cos(latitude) * Math.cos(longitude);
      const py = Math.sin(latitude);
      const pz = Math.cos(latitude) * Math.sin(longitude);
      const land = fractal(px * 2.2 + 11, py * 2.2 + 7, pz * 2.2 + 3, 5);
      let color;
      if (land > 0.52) {
        const dry = fractal(px * 5 + 31, py * 5, pz * 5, 3);
        color = [mix(26, 118, dry), mix(62, 104, dry), mix(34, 62, dry)];
      } else {
        const depth = clamp((0.52 - land) * 7, 0, 1);
        color = [mix(28, 8, depth), mix(78, 30, depth), mix(116, 68, depth)];
      }
      const ice = clamp((Math.abs(latitude) / DEG - 70 + (land - 0.5) * 24) / 6, 0, 1);
      const cloud = clamp((fractal(px * 3.4 + 53, py * 6.8 + 5, pz * 3.4, 5) - 0.52) * 3.6, 0, 0.82);
      const index = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        data[index + channel] = mix(mix(color[channel], 226, ice), 236, cloud);
      }
      data[index + 3] = 255;
    }
  }
  return { data, width, height };
}

function loadTexture(url, documentRef) {
  return new Promise((resolve, reject) => {
    const image = new documentRef.defaultView.Image();
    image.onload = () => {
      const canvas = documentRef.createElement('canvas');
      canvas.width = image.naturalWidth || 2048;
      canvas.height = image.naturalHeight || 1024;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve({ data: context.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height });
    };
    image.onerror = () => reject(new Error(`Globe texture could not be loaded: ${url}`));
    image.src = url;
  });
}

/**
 * Project a texture orthographically and shade it for the time of day.
 *
 * The projection center lies viewOffset degrees south of the observer, so the
 * observer sits near the upper rim: the part that stays visible when most of the
 * globe is below the page edge.
 *
 * The custom property --pwf-scene-globe-night (0 to 1) on the canvas sets how
 * bright the night side stays.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} [options]
 * @param {string} [options.textureUrl] same-origin equirectangular image; without
 *   it, or when loading fails, a procedural planet is used
 * @param {{longitude: number, latitude: number}} [options.observer]
 * @param {number} [options.viewOffset]
 * @param {() => Date} [options.now]
 * @param {number} [options.maxSize] upper bound of the render resolution
 * @returns {{ ready: Promise<void>, draw: () => void }}
 */
export function createGlobe(canvas, {
  textureUrl = '',
  observer = DEFAULT_OBSERVER,
  viewOffset = 58,
  now = () => new Date(),
  maxSize = 2200
} = {}) {
  const documentRef = canvas.ownerDocument;
  const view = documentRef.defaultView;
  let texture = null;
  let lastKey = '';

  function draw() {
    if (!texture || !canvas.clientWidth) return;
    const ratio = Math.min(view.devicePixelRatio || 1, 2);
    const size = Math.min(maxSize, Math.round(canvas.clientWidth * ratio));
    const night = clamp(Number.parseFloat(view.getComputedStyle(canvas).getPropertyValue('--pwf-scene-globe-night')) || 0.12, 0, 1);
    const sun = sunPosition(now());
    // Rendering millions of pixels again for an identical picture is wasted work.
    const key = `${size}|${night}|${sun.longitude.toFixed(1)}|${sun.latitude.toFixed(1)}`;
    if (key === lastKey) return;
    lastKey = key;

    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    const image = context.createImageData(size, size);
    const radius = size / 2 - 1;
    const center = size / 2;
    const lat0 = (observer.latitude - viewOffset) * DEG;
    const lon0 = observer.longitude * DEG;
    const sinLat0 = Math.sin(lat0);
    const cosLat0 = Math.cos(lat0);
    const sunLon = sun.longitude * DEG;
    const sinSun = Math.sin(sun.latitude * DEG);
    const cosSun = Math.cos(sun.latitude * DEG);

    // Only the upper part is ever visible, but a small globe may show more of
    // itself, so the whole disc is rendered.
    for (let y = 0; y < size; y += 1) {
      const ny = (y - center) / radius;
      for (let x = 0; x < size; x += 1) {
        const nx = (x - center) / radius;
        const rho = Math.hypot(nx, ny);
        if (rho > 1) continue;
        const c = Math.asin(rho);
        const sinC = Math.sin(c);
        const cosC = Math.cos(c);
        let latitude = lat0;
        let longitude = lon0;
        if (rho > 1e-6) {
          latitude = Math.asin(cosC * sinLat0 + (-ny * sinC * cosLat0) / rho);
          longitude = lon0 + Math.atan2(nx * sinC, rho * cosC * cosLat0 + ny * sinC * sinLat0);
        }
        const light = Math.sin(latitude) * sinSun + Math.cos(latitude) * cosSun * Math.cos(longitude - sunLon);
        // A soft twilight band instead of a hard terminator.
        const brightness = night + (1 - night) * clamp((light / 0.15) * 0.5 + 0.5, 0, 1);
        const u = Math.min(texture.width - 1, Math.floor(((wrapLongitude(longitude / DEG) + 180) / 360) * texture.width));
        const v = clamp(Math.floor(((90 - latitude / DEG) / 180) * texture.height), 0, texture.height - 1);
        const source = (v * texture.width + u) * 4;
        const target = (y * size + x) * 4;
        image.data[target] = texture.data[source] * brightness;
        image.data[target + 1] = texture.data[source + 1] * brightness;
        image.data[target + 2] = texture.data[source + 2] * brightness;
        image.data[target + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    context.beginPath();
    context.arc(center, center, radius, 0, Math.PI * 2);
    context.strokeStyle = 'rgba(244,242,236,0.25)';
    context.lineWidth = Math.max(1, size / 700);
    context.stroke();
  }

  const ready = (textureUrl ? loadTexture(textureUrl, documentRef) : Promise.reject(new Error('no texture')))
    .catch(() => createProceduralTexture())
    .then((loaded) => {
      texture = loaded;
      draw();
    });

  return { ready, draw };
}
