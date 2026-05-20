/* =================================================================
   Skywatcher India · Contact — Interaction layer
   ----------------------------------------------------------------
   - Cosmic background (WebGPU compute shader, WebGL2/Canvas fallback)
   - Reveal-on-scroll (IntersectionObserver, no jank)
   - Magnetic buttons + cursor glow
   - 3D tilt on cards
   - Parallax for hero figure
   - Sticky nav state
   - Scroll progress bar
   - Form: validation, char counter, success state
   ================================================================= */

import { initCosmos } from './cosmos.js';

/* ---------- 1 · Cosmos ---------- */
const cosmos = document.getElementById('cosmos');
if (cosmos) initCosmos(cosmos);

/* ---------- 2 · Lucide icons ---------- */
window.addEventListener('load', () => {
  if (window.lucide) window.lucide.createIcons();
});

/* ---------- 3 · Reveal on scroll ---------- */
const revealEls = document.querySelectorAll('[data-reveal]');
const revealIO = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('in');
      revealIO.unobserve(entry.target);
    }
  }
}, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
revealEls.forEach(el => revealIO.observe(el));

/* ---------- 4 · Cursor glow ---------- */
const glow = document.querySelector('.cursor-glow');
let glowX = window.innerWidth / 2, glowY = window.innerHeight / 2;
let glowTargetX = glowX, glowTargetY = glowY;

window.addEventListener('mousemove', (e) => {
  glowTargetX = e.clientX;
  glowTargetY = e.clientY;
  if (glow && !glow.classList.contains('show')) glow.classList.add('show');
}, { passive: true });

function animateGlow() {
  glowX += (glowTargetX - glowX) * 0.16;
  glowY += (glowTargetY - glowY) * 0.16;
  if (glow) glow.style.transform = `translate(${glowX}px, ${glowY}px) translate(-50%, -50%)`;
  requestAnimationFrame(animateGlow);
}
animateGlow();

/* ---------- 5 · Magnetic interactive elements ---------- */
const magnets = document.querySelectorAll('[data-magnetic]');
magnets.forEach(el => {
  const strength = 18; // px max pull
  el.addEventListener('mousemove', (e) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = (e.clientX - cx) / r.width;
    const dy = (e.clientY - cy) / r.height;
    el.style.transform = `translate(${dx * strength}px, ${dy * strength}px)`;
  });
  el.addEventListener('mouseleave', () => {
    el.style.transform = '';
  });
});

/* ---------- 6 · 3D card tilt ---------- */
const tiltCards = document.querySelectorAll('[data-tilt]');
tiltCards.forEach(card => {
  let raf = 0;
  card.addEventListener('mousemove', (e) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      const rx = (py - 0.5) * -6; // tilt up/down
      const ry = (px - 0.5) *  6; // tilt left/right
      card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
      raf = 0;
    });
  });
  card.addEventListener('mouseleave', () => {
    card.style.transform = '';
  });
});

/* ---------- 7 · Hero parallax ---------- */
const parallaxEls = document.querySelectorAll('[data-parallax]');
function applyParallax() {
  const y = window.scrollY;
  parallaxEls.forEach(el => {
    const factor = parseFloat(el.dataset.parallax || '0.05');
    el.style.transform = `translateY(${-y * factor}px)`;
  });
}
window.addEventListener('scroll', () => requestAnimationFrame(applyParallax), { passive: true });
applyParallax();

/* ---------- 8 · Nav sticky state + scroll progress ---------- */
const nav = document.querySelector('.nav');
const progress = document.querySelector('.scroll-progress span');
function onScroll() {
  const y = window.scrollY;
  if (nav) nav.classList.toggle('is-stuck', y > 20);
  if (progress) {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.width = (max > 0 ? (y / max) * 100 : 0) + '%';
  }
}
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- 9 · Year in footer ---------- */
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

/* ---------- 10 · Form ---------- */
const form = document.getElementById('contactForm');
const status = document.getElementById('formStatus');
const message = document.getElementById('message');
const charcount = document.getElementById('charcount');
const MAX = 800;

if (message && charcount) {
  message.addEventListener('input', () => {
    const len = message.value.length;
    if (len > MAX) message.value = message.value.slice(0, MAX);
    charcount.textContent = `${Math.min(len, MAX)} / ${MAX}`;
  });
}

if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    status.className = 'form-status';
    status.textContent = '';

    const data = new FormData(form);
    const name = (data.get('name') || '').toString().trim();
    const email = (data.get('email') || '').toString().trim();
    const msg = (data.get('message') || '').toString().trim();

    const emailOK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!name || !emailOK || !msg) {
      status.classList.add('err');
      status.textContent = !name
        ? 'Please tell us your name.'
        : !emailOK
        ? 'That email looks a little off — mind double-checking?'
        : 'A short message helps us help you.';
      return;
    }

    // Simulate send. In production, POST to your backend.
    const btn = form.querySelector('.submit');
    const original = btn.querySelector('.btn-label').textContent;
    btn.querySelector('.btn-label').textContent = 'Sending…';
    btn.disabled = true;

    await new Promise(r => setTimeout(r, 900));

    btn.querySelector('.btn-label').textContent = 'Sent · we\'ll reply within a day';
    status.classList.add('ok');
    status.textContent = `Thanks ${name.split(' ')[0]} — your signal reached us. Look for a reply at ${email}.`;

    setTimeout(() => {
      btn.disabled = false;
      btn.querySelector('.btn-label').textContent = original;
      form.reset();
      if (charcount) charcount.textContent = `0 / ${MAX}`;
    }, 4200);
  });
}

/* ---------- 11 · Anchor smooth offset (for fixed nav) ---------- */
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (!id || id === '#') return;
    const target = document.querySelector(id);
    if (!target) return;
    e.preventDefault();
    const y = target.getBoundingClientRect().top + window.scrollY - 70;
    window.scrollTo({ top: y, behavior: 'smooth' });
  });
});
