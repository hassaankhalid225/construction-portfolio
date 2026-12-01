(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Rotate the "Client" line on the project board.
  const el = document.querySelector('.typed');
  if (el && !reduce) {
    const words = el.dataset.words.split('|');
    let w = 0;
    const type = (text, i = 0) => {
      el.textContent = text.slice(0, i);
      if (i < text.length) setTimeout(() => type(text, i + 1), 55);
      else setTimeout(erase, 1900);
    };
    const erase = () => {
      const t = el.textContent;
      if (t.length) { el.textContent = t.slice(0, -1); setTimeout(erase, 28); }
      else { w = (w + 1) % words.length; type(words[w]); }
    };
    setTimeout(erase, 2400);
  }

  // Reveal sections on scroll.
  if (!reduce && 'IntersectionObserver' in window) {
    const items = document.querySelectorAll('.proj, .why-grid > div, .stages li, .pk, .contact-card');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach((n) => { n.classList.add('reveal'); io.observe(n); });
  }
})();
