let hourSlider;
let hourLastVal = -10;

let daySlider;
let dayLastVal = -10;

function getDaysSinceJan1(date = new Date()) {
  const currentUTC = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );

  const startOfYearUTC = Date.UTC(date.getFullYear(), 0, 1);

  const msPerDay = 1000 * 60 * 60 * 24;
  //return 262.5;
  return Math.floor((currentUTC - startOfYearUTC) / msPerDay);
}

function sunDeclination(dayV) {
  return (
    23.44 * (Math.PI / 180) * Math.sin(((Math.PI * 2) / maxDays) * (dayV - 80))
  );
}

function hourAngle(dayV, lat) {
  const latRad = (lat * Math.PI) / 180;
  const h = -Math.tan(latRad) * Math.tan(sunDeclination(dayV));

  return h >= 1 ? 0 : h <= -1 ? Math.PI : Math.acos(h);
}

function sunrise(dayV, lat) {
  const u = 12 * (1 - hourAngle(dayV, lat) / Math.PI);
  return u > 24 ? u - 24 : u;
}

function sunset(dayV, lat) {
  const u = 12 * (1 + hourAngle(dayV, lat) / Math.PI);
  return u > 24 ? u - 24 : u;
}

function smoothstepf(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));

  return t * t * (3 - 2 * t);
}

function getTimeAtLongitude(longitude, date = new Date()) {
  const offset = longitude * 4; // Minutes
  const time = new Date(date.getTime() + offset * 60000);

  return time.toISOString().slice(11, 19);
}

function canvasIndex(x, y) {
  return (x + y * width * pixelDensity()) * 4;
}

let maxDays = 0;

let dayEarth;
let nightEarth;

async function setup() {
  // Force 2D contexts to optimize for frequent pixel reads
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attributes) {
    if (type === '2d') {
      attributes = { ...attributes, willReadFrequently: true };
    }
    return originalGetContext.call(this, type, attributes);
  };

  [dayEarth, nightEarth] = await Promise.all([
    loadImage("data/2k_earth_daymap.jpg"),
    loadImage("data/2k_earth_nightmap.jpg"),
  ]);

  const cnvHeight = Math.floor(
    windowWidth / 2 > windowHeight ? windowHeight : windowWidth / 2
  );

  const cnvWidth = cnvHeight * 2;

  const d = pixelDensity();

  dayEarth.resize(cnvWidth * d, cnvHeight * d);
  nightEarth.resize(cnvWidth * d, cnvHeight * d);

  createCanvas(cnvWidth, cnvHeight);

  describe(
    `A ${cnvWidth} by ${cnvHeight} pixel world map showing day and night.`
  );

  const now = new Date();
  const utcHour =
    now.getUTCHours() +
    now.getUTCMinutes() / 60 +
    now.getUTCSeconds() / 3600 +
    now.getUTCMilliseconds() / 3600000;

  hourSlider = createSlider(0, 24, utcHour, 0);
  hourSlider.position(10, cnvHeight - 25);
  hourSlider.size(cnvWidth - 20);

  const currentYear = new Date().getFullYear();

  const isCurrentLeapYear =
    (currentYear % 4 === 0 && currentYear % 100 !== 0) ||
    currentYear % 400 === 0;

  maxDays = isCurrentLeapYear ? 366 : 365;

  daySlider = createSlider(0, maxDays, getDaysSinceJan1() + (utcHour / 24), 0);

  daySlider.position(10, 10);
  daySlider.size(cnvWidth - 20);

  console.log(daySlider.value(), hourSlider.value());

  console.log(getTimeAtLongitude(120)); 
}

function draw() {
  const hourSliderVal = hourSlider.value();
  const daySliderVal = daySlider.value();

  if (hourSliderVal === hourLastVal && daySliderVal === dayLastVal) return;

  hourLastVal = hourSliderVal;
  dayLastVal = daySliderVal;

  const d = pixelDensity();

  loadPixels();
  dayEarth.loadPixels();
  nightEarth.loadPixels();

  const transitionWidth = 0.1;

  const adjustedWidth = width * d;
  const adjustedHeight = height * d;

  // Latitude with 12 hours of daylight
  const equatorY = Math.round(adjustedHeight / 2);

  // Longitude positions of midnight and noon
  const midnightX =
    Math.round((((12 - hourSliderVal) / 24 * adjustedWidth) % adjustedWidth
      + adjustedWidth) % adjustedWidth);

  const noonX =
    Math.round((((24 - hourSliderVal) / 24 * adjustedWidth) % adjustedWidth
      + adjustedWidth) % adjustedWidth);

  const lineAlpha = 0.25;
  const lineThreshold = d / 2;

  for (let y = 0; y < adjustedHeight; ++y) {
    const lat = 90 - (y / (adjustedHeight)) * 180;
    const latRad = (lat * Math.PI) / 180;

    for (let x = 0; x < adjustedWidth; ++x) {
      const hourRaw = (x / (adjustedWidth)) * 24 - 12 + hourSliderVal;

      const dayOffset = Math.floor(hourRaw / 24);
      const dayVal =
        (((daySliderVal + dayOffset) % maxDays) + maxDays) % maxDays;

      const hourVal = ((hourRaw % 24) + 24) % 24;

      const dec = sunDeclination(dayVal);
      const hourAngleRad = ((hourVal - 12) * Math.PI) / 12;

      const sun =
        Math.sin(latRad) * Math.sin(dec) +
        Math.cos(latRad) * Math.cos(dec) * Math.cos(hourAngleRad);

      const t = Math.max(
        0,
        Math.min(1, (sun + transitionWidth) / (2 * transitionWidth))
      );

      const dayIntensity = t * t * (3 - 2 * t);

      const index = canvasIndex(x, y);

      pixels[index] = lerp(
        nightEarth.pixels[index],
        dayEarth.pixels[index],
        dayIntensity
      );

      pixels[index + 1] = lerp(
        nightEarth.pixels[index + 1],
        dayEarth.pixels[index + 1],
        dayIntensity
      );

      pixels[index + 2] = lerp(
        nightEarth.pixels[index + 2],
        dayEarth.pixels[index + 2],
        dayIntensity
      );

      pixels[index + 3] = 255;

      const lineY = y >= equatorY - lineThreshold && y <= equatorY + lineThreshold;
      const lineNightX = x >= midnightX - lineThreshold && x <= midnightX + lineThreshold;
      const lineNoonX = x >= noonX - lineThreshold && x <= noonX + lineThreshold;

      if (lineY && !lineNightX && !lineNoonX) {
        pixels[index + 0] = (255 - pixels[index + 0]) * lineAlpha + pixels[index + 0];
        pixels[index + 1] = (255 - pixels[index + 1]) * lineAlpha + pixels[index + 1];
        pixels[index + 2] = (255 - pixels[index + 2]) * lineAlpha + pixels[index + 2];
        continue;
      }
      if (lineNightX || lineNoonX) {
        pixels[index + 0] = (255 - pixels[index + 0]) * lineAlpha + pixels[index + 0];
        pixels[index + 1] = (255 - pixels[index + 1]) * lineAlpha + pixels[index + 1];
        pixels[index + 2] = (255 - pixels[index + 2]) * lineAlpha + pixels[index + 2];
        continue;
      }
    }
  }

  updatePixels();
}

let startDate = Date.now();
const reloadMinutes = 13.9;
let dateReloadAt = Math.ceil(startDate / (reloadMinutes * 60 * 1000)) * (reloadMinutes * 60 * 1000);
const update = setInterval(() => {
  const now = new Date();
  if (now < dateReloadAt) return;

  startDate = Date.now();
  dateReloadAt = Math.ceil(startDate / (reloadMinutes * 60 * 1000)) * (reloadMinutes * 60 * 1000);

  const utcHour =
    now.getUTCHours() +
    now.getUTCMinutes() / 60 +
    now.getUTCSeconds() / 3600 +
    now.getUTCMilliseconds() / 3600000;

  hourSlider.value(utcHour);
  daySlider.value(getDaysSinceJan1() + (utcHour / 24));
}, 60 * 1000);
