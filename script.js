const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const bounce = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;

// ---------- The two towns ----------
const heroText = $('hero-text');
const day = new Town($('town'), {
  sign: 'Your business',
  layout(w, h) {
    if (w > 900) {
      const u = clamp(w * .098, 92, 172);
      return { u, ox: w * .735, oy: h * .6, keep: (x) => x > w * .53 + u * .55 };
    }
    const u = clamp(w * .25, 84, 170);
    const top = heroText.offsetTop + heroText.offsetHeight;
    return { u, ox: w * .5, oy: h - 74 - u * 1.5, keep: (x, y) => y > top + u * 1.25 };
  },
});

const night = new Town($('night-town'), {
  night: true,
  sign: 'Your business',
  layout(w, h) {
    if (w > 900 || h > w * 1.2) {
      const u = clamp(w * .105, 96, 180);
      return { u, ox: w * .74, oy: h * .58, keep: (x) => x > w * .5 + u * .55 };
    }
    return { u: clamp(w * .27, 88, 180), ox: w * .5, oy: h * .66, keep: () => true };
  },
});
night.height = .95;
document.fonts?.ready.then(() => { day.draw(); night.draw(); });

// ---------- "Without a website / With one" switch ----------
function setLifted(on) {
  day.gathering = on;
  day.to('lift', on ? 1 : 0, on ? 900 : 550, on ? bounce : undefined);
  $('with').setAttribute('aria-pressed', on);
  $('without').setAttribute('aria-pressed', !on);
  $('town').setAttribute('aria-label', on
    ? 'A small town of plain buildings. One shop, yours, is bright orange and white, lifted above the rest, and people are walking over to it.'
    : 'A small town of plain buildings. Your shop looks like all the others and people walk past it.');
}
$('with').addEventListener('click', () => setLifted(true));
$('without').addEventListener('click', () => setLifted(false));

// ---------- One sun for the whole page ----------
// Each stop is a time of day: sky, shadow, softer shadow, shadow direction
const stops = [
  { at: 'top', bg: '#B7BDF2', shade: '#4448AE', soft: '#8E95E4', sx: 1, sy: .8 },
  { at: 'work', bg: '#E4EDFF', shade: '#93A6F0', soft: '#B9C6F7', sx: .55, sy: .9 },
  { at: 'samples', bg: '#FFD873', shade: '#DE8420', soft: '#F0AE45', sx: -.65, sy: .8 },
  { at: 'steps', bg: '#FF8A66', shade: '#B0315F', soft: '#E0604F', sx: -1.25, sy: .7 },
].map((s) => ({ ...s, el: $(s.at), bg: rgb(s.bg), shade: rgb(s.shade), soft: rgb(s.soft) }));

const message = $('message');
const nav = $('nav');
const offer = $('steps');
const tours = [...document.querySelectorAll('.tour')];
const smooth = (t) => t * t * (3 - 2 * t);
let sunrise = still ? 1 : 0;           // the shadows grow in when the page opens
let pointer = { x: .3, y: .35 };       // the pointer is the sun over the hero
let sun = { ...pointer };

function light() {
  const view = innerHeight;
  let now = stops[0];
  for (let i = 1; i < stops.length; i++) {
    const top = stops[i].el.getBoundingClientRect().top;
    const t = smooth(clamp((view * .85 - top) / (view * .6), 0, 1));
    if (!t) break;
    const next = stops[i];
    now = {
      bg: mix(now.bg, next.bg, t), shade: mix(now.shade, next.shade, t), soft: mix(now.soft, next.soft, t),
      sx: now.sx + (next.sx - now.sx) * t, sy: now.sy + (next.sy - now.sy) * t,
    };
  }
  const inHero = clamp(1 - scrollY / (view * .6), 0, 1);
  const sx = now.sx + (.5 - sun.x) * .7 * inHero;
  const sy = now.sy + (.35 - sun.y) * -.9 * inHero;
  root.style.setProperty('--bg', css(now.bg));
  root.style.setProperty('--shade', css(now.shade));
  root.style.setProperty('--soft', css(now.soft));
  root.style.setProperty('--sx', (sx * sunrise).toFixed(3));
  root.style.setProperty('--sy', (sy * sunrise).toFixed(3));
  root.style.setProperty('--day', clamp(scrollY / Math.max(1, root.scrollHeight - view), 0, 1).toFixed(4));
  nav.classList.toggle('is-night', message.getBoundingClientRect().top < 80);

  if (still) return;
  // The big sun sinks as the night section comes up
  const dusk = clamp((view - offer.getBoundingClientRect().bottom) / view + .55, 0, 1);
  root.style.setProperty('--set', dusk.toFixed(3));

  // The screens scroll through each real site
  for (const tour of tours) {
    const frame = tour.parentElement;
    const box = frame.getBoundingClientRect();
    if (box.bottom < -100 || box.top > view + 100) continue;
    const t = clamp((view * .42 - box.top) / (view * .75), 0, 1);
    tour.style.transform = `translateY(${-(tour.offsetHeight - frame.clientHeight) * smooth(t)}px)`;
  }
}

let waiting = false;
const relight = () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; light(); });
};
addEventListener('scroll', relight, { passive: true });
addEventListener('resize', relight);
addEventListener('load', relight);

if (matchMedia('(hover: hover)').matches && !still) {
  $('top').addEventListener('pointermove', (event) => {
    const box = $('top').getBoundingClientRect();
    pointer = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  });
}
day.onframe = () => {
  const moved = Math.abs(pointer.x - sun.x) + Math.abs(pointer.y - sun.y);
  if (moved > .001) {
    sun.x += (pointer.x - sun.x) * .07;
    sun.y += (pointer.y - sun.y) * .07;
    relight();
  }
  day.angle = -18 - sun.x * 46;
  day.height = 1.15 - sun.y * .62;
  if (sunrise < 1) { sunrise = day.sun; relight(); }
};

// The opening: overcast and flat, then the sun comes out and your shop lifts
if (!still) {
  day.sun = 0;
  day.lift = 0;
  day.to('sun', 1, 1500);
  setTimeout(() => setLifted(true), 650);
  setTimeout(() => { sunrise = 1; day.sun = 1; relight(); }, 2600);
}
light();

// ---------- Things lift off the page when you reach them ----------
const seen = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    seen.unobserve(target);
    target.classList.add('up');
    if (target.matches('.sample')) setTimeout(() => play(target), 350);
    if (target.id === 'price') countDown();
  }
}, { threshold: .35 });
document.querySelectorAll('.lift:not(.up)').forEach((el) => seen.observe(el));

// ---------- Sample homepages ----------
function play(card) {
  if (still || card.classList.contains('playing')) return;
  card.classList.add('playing');
  setTimeout(() => card.classList.remove('playing'), 1750);
}
document.querySelectorAll('.sample').forEach((card) => {
  card.addEventListener('click', () => play(card));
  card.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') play(card); });
});

// ---------- Price drops from 150,000 to 80,000 ----------
function countDown() {
  if (still) return;
  const begin = performance.now();
  const tick = (now) => {
    const t = clamp((now - begin - 500) / 900, 0, 1);
    const value = 150000 - 70000 * (1 - (1 - t) ** 3);
    $('price-number').textContent = (Math.round(value / 1000) * 1000).toLocaleString('en-US');
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---------- WhatsApp message builder ----------
const PHONE = '2347053856515'; // your WhatsApp number, with no + or spaces

const trades = [...document.querySelectorAll('.trade')];
const business = $('business');
const preview = $('preview');
const other = $('other');
const otherField = $('other-field');

// Turns "hair styling" into "I'm into hair styling", and leaves "I bake cakes" as it is
function ownWords() {
  const typed = other.value.trim().replace(/[.\s]+$/, '');
  if (!typed) return '';
  if (/^(i|we)\b/i.test(typed)) return typed.replace(/^i\b/, 'I').replace(/^we\b/i, 'we');
  const lower = /^[A-Z][a-z]/.test(typed) ? typed[0].toLowerCase() + typed.slice(1) : typed;
  return "I'm into " + lower;
}

function updateMessage() {
  const picked = trades.find((button) => button.getAttribute('aria-pressed') === 'true');
  const name = business.value.trim();

  const isOther = picked.dataset.line === 'run a small business';
  otherField.hidden = !isOther;

  let text = 'Hello Dropshadow, ' + ((isOther && ownWords()) || 'I ' + picked.dataset.line);
  if (name) text += ' and my business is called ' + name;
  text += ". I'd like to see a sample homepage.";

  preview.textContent = text;
  $('send').href = 'https://wa.me/' + PHONE + '?text=' + encodeURIComponent(text);

  // Paint the shop and put the name on its sign
  night.sign = name || 'Your business';
  night.accentGoal = rgb(picked.dataset.colour);
  if (still) { night.accent = night.accentGoal; night.draw(); }
}

trades.forEach((button) => {
  button.addEventListener('click', () => {
    trades.forEach((other) => other.setAttribute('aria-pressed', other === button));
    updateMessage();
    if (!otherField.hidden) other.focus({ preventScroll: true });
    preview.classList.remove('pop');
    void preview.offsetWidth;
    preview.classList.add('pop');
    if (!still) { night.lift = .82; night.to('lift', 1, 600, bounce); }
  });
});
business.addEventListener('input', updateMessage);
other.addEventListener('input', updateMessage);
updateMessage(); // in case the browser kept what you typed
