import '../styles/app.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { $, $$ } from '../lib/dom';
import { mountPublic } from '../lib/layout';

/*
 * "Tentang" page: what the portal is for, the five-step flow, roles, features and how to try the demo.
 * All content is static HTML (tentang.html); this script adds the screenshot tabs and the GSAP motion.
 * prefers-reduced-motion: no animation at all, every element stays in its final state.
 */
mountPublic('tentang');
gsap.registerPlugin(ScrollTrigger);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Screenshot tabs (ARIA tabs: click, arrow keys, Home/End) ----------
const tabs = $$<HTMLButtonElement>('.ab-tab');
const panel = $('#ab-shot')!;
const shot = $<HTMLImageElement>('#ab-shot-img')!;
const caption = $('#ab-shot-cap')!;

function selectTab(tab: HTMLButtonElement, focus: boolean) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  }
  panel.setAttribute('aria-labelledby', tab.id);
  shot.src = tab.dataset.src ?? shot.src;
  shot.alt = tab.dataset.alt ?? '';
  caption.textContent = tab.dataset.caption ?? '';
  if (focus) tab.focus();
  if (!reduced) gsap.fromTo(panel, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', clearProps: 'opacity,transform' });
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectTab(tab, false));
  tab.addEventListener('keydown', (e) => {
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    selectTab(tabs[(next + tabs.length) % tabs.length]!, true);
  });
});

// ---------- Motion ----------
/** Elements fade up in small batches as they scroll into view. */
function reveal(selector: string) {
  const els = $$(selector);
  if (!els.length) return;
  gsap.set(els, { opacity: 0, y: 24 });
  ScrollTrigger.batch(els, {
    start: 'top 90%',
    once: true,
    onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: 'power2.out', clearProps: 'opacity,transform' }),
  });
}

if (!reduced) {
  // Hero: text rises line by line, the screenshot frame and phone slide in, the score badge pops.
  gsap
    .timeline({ defaults: { ease: 'power2.out' } })
    .from('.ab-hero-text > *', { opacity: 0, y: 18, duration: 0.55, stagger: 0.07, clearProps: 'opacity,transform' })
    .from('.ab-browser-hero', { opacity: 0, y: 32, scale: 0.96, duration: 0.8, clearProps: 'opacity,transform' }, 0.1)
    .from('.ab-phone', { opacity: 0, y: 48, duration: 0.7, clearProps: 'opacity,transform' }, 0.4)
    .from('.ab-float', { opacity: 0, scale: 0.6, duration: 0.5, ease: 'back.out(1.8)', clearProps: 'opacity,transform' }, 0.7)
    .to('.ab-phone', { y: -8, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 1.4);

  reveal('.ab-head');

  // Problem -> solution: "before" slides from the left, "after" from the right, the arrow pops between them.
  for (const pair of $$('.ab-pair')) {
    gsap
      .timeline({ scrollTrigger: { trigger: pair, start: 'top 88%', once: true }, defaults: { duration: 0.5, ease: 'power2.out' } })
      .from(pair.querySelector('.ab-before'), { opacity: 0, x: -28, clearProps: 'opacity,transform' })
      .from(pair.querySelector('.ab-arrow'), { opacity: 0, scale: 0.3, ease: 'back.out(2)', clearProps: 'opacity,transform' }, 0.15)
      .from(pair.querySelector('.ab-after'), { opacity: 0, x: 28, clearProps: 'opacity,transform' }, 0.25);
  }

  // Flow: the connecting line draws with the scroll and each step appears as the line reaches it.
  const line = $('.ab-flow-line');
  const steps = $$('.ab-flow > li');
  if (line && steps.length) {
    gsap.set(line, { '--draw': 0 });
    gsap.set(steps, { opacity: 0, y: 20 });
    const flow = gsap.timeline({ scrollTrigger: { trigger: '.ab-flow', start: 'top 80%', end: 'bottom 60%', scrub: 0.6 } });
    flow.to(line, { '--draw': 1, ease: 'none', duration: 1 }, 0);
    steps.forEach((step, i) => flow.to(step, { opacity: 1, y: 0, duration: 0.2, ease: 'power1.out' }, i * 0.2));
  }

  reveal('.ab-role');
  reveal('.ab-feat');
  reveal('.ab-gallery');
  reveal('.ab-try-steps > li');
}
