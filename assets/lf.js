// Lucky Find

// size each .fit line so it exactly fills its box's width
function fitAll() {
  document.querySelectorAll('.fit').forEach((el) => {
    if (!el.offsetParent) return;
    el.style.fontSize = '100px';
    const box = el.parentElement.classList.contains('row2') ? el.parentElement.parentElement : el.parentElement;
    const cs = getComputedStyle(box);
    const w = (box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) * (+el.dataset.share || 1);
    el.style.fontSize = (100 * w / el.scrollWidth).toFixed(2) + 'px';
  });
}
fitAll();
document.fonts.ready.then(fitAll);
document.fonts.load('900 100px "Big Shoulders Display"').then(fitAll);
addEventListener('load', fitAll);
addEventListener('resize', fitAll);

// header line once you scroll
const header = document.getElementById('top');
const onScroll = () => header.classList.toggle('is-scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

// finds drop onto their shelves, the tag swings, when each comes into view
const seen = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add(e.target.classList.contains('tagcard') ? 'swing' : 'in');
    seen.unobserve(e.target);
  });
}, { threshold: 0.25 });
document.querySelectorAll('.drop, .tagcard').forEach((el) => seen.observe(el));

// tap the tag to turn it over
const tag = document.getElementById('tag');
const flip = () => tag.classList.toggle('is-flipped');
tag.setAttribute('role', 'button'); tag.tabIndex = 0;
tag.addEventListener('click', (e) => { if (!e.target.closest('a')) flip(); });
tag.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('a')) { e.preventDefault(); flip(); } });

// English / Español
const langBtn = document.getElementById('lang');
function setLang(es) {
  document.documentElement.lang = es ? 'es' : 'en';
  document.querySelectorAll('[data-es]').forEach((el) => {
    if (el.dataset.en === undefined) el.dataset.en = el.textContent;
    el.textContent = es ? el.dataset.es : el.dataset.en;
  });
  const [en, sp] = langBtn.children;
  en.classList.toggle('on', !es); sp.classList.toggle('on', es);
  try { localStorage.setItem('lf-lang', es ? 'es' : 'en'); } catch (_) {}
}
langBtn.addEventListener('click', () => setLang(document.documentElement.lang !== 'es'));
try { if (localStorage.getItem('lf-lang') === 'es') setLang(true); } catch (_) {}
