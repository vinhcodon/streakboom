// The true moon over Hanoi (ADR-0214): from the moment alone, with no request. Low-precision series (Meeus, main terms; the two functions are the
// artist's, C5), checked against the US Naval Observatory in scripts/site/live-moon.test.mjs. Good to about half a degree; no refraction.
const R = Math.PI / 180, LAT = 21.03 * R, LON = 105.85;
const s = (d) => Math.sin(d * R), c = (d) => Math.cos(d * R), turn = (d) => ((d % 360) + 360) % 360;

/** Where a point of the ecliptic (longitude and latitude, degrees) stands over Hanoi: altitude, and azimuth from north through east. */
function horizon(jd, lon, lat) {
  const e = 23.4393 - 0.013 * ((jd - 2451545) / 36525);
  const ra = Math.atan2(s(lon) * c(e) - Math.tan(lat * R) * s(e), c(lon)), dec = Math.asin(s(lat) * c(e) + c(lat) * s(e) * s(lon));
  const H = (280.46062 + 360.98564737 * (jd - 2451545) + LON) * R - ra;
  return {
    alt: Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H)) / R,
    az: turn(Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)) / R + 180),
  };
}
function sun(jd) {
  const n = jd - 2451545, g = 357.528 + 0.9856003 * n, lon = 280.46 + 0.9856474 * n + 1.915 * s(g) + 0.02 * s(2 * g);
  return { lon, ...horizon(jd, lon, 0) };
}

/**
 * The moon as Hanoi sees it at `ms`: altitude and azimuth, the lit share, the phase (0 new, 0.25 first quarter, 0.5 full, 0.75 last), how it
 * leans, and how high the sun stands. Where that is in the window, and how it fades in, is the painter's.
 */
export function moonSky(ms) {
  const jd = ms / 864e5 + 2440587.5, T = (jd - 2451545) / 36525;
  const L = 218.316 + 481267.8813 * T, D = 297.85 + 445267.1115 * T, M = 357.529 + 35999.0503 * T, N = 134.963 + 477198.8676 * T, F = 93.272 + 483202.0175 * T;
  const lon = L + 6.289 * s(N) + 1.274 * s(2 * D - N) + 0.658 * s(2 * D) + 0.214 * s(2 * N) - 0.186 * s(M) - 0.114 * s(2 * F) + 0.059 * s(2 * D - 2 * N) + 0.057 * s(2 * D - M - N) + 0.053 * s(2 * D + N) + 0.046 * s(2 * D - M) - 0.041 * s(M - N) - 0.035 * s(D) - 0.03 * s(M + N);
  const lat = 5.128 * s(F) + 0.281 * s(N + F) + 0.278 * s(N - F) + 0.173 * s(2 * D - F) + 0.055 * s(2 * D - N + F) + 0.046 * s(2 * D - N - F) + 0.033 * s(2 * D + F);
  const moon = horizon(jd, lon, lat), u = sun(jd);
  moon.alt -= 0.95 * c(moon.alt); // seen from the ground, not from the middle of the earth
  // the way from the moon to another point of the sky, degrees clockwise from straight up as the viewer sees it
  const to = (az, alt) => turn(Math.atan2(c(alt) * s(az - moon.az), s(alt) * c(moon.alt) - c(alt) * s(moon.alt) * c(az - moon.az)) / R);
  return { ...moon, lit: (1 - c(lon - u.lon) * c(lat)) / 2, phase: turn(lon - u.lon) / 360, litTilt: to(u.az, u.alt), northTilt: to(0, LAT / R), sunAlt: u.alt };
}
