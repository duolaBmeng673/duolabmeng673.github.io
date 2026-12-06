import { readKnowledgeCategory, writeKnowledgeCategory } from '../lib/knowledge-filter';

document.querySelectorAll<HTMLElement>('[data-knowledge-directory]').forEach((root) => {
  const chips = [...root.querySelectorAll<HTMLElement>('[data-t]')];
  const legends = [...root.querySelectorAll<HTMLButtonElement>('[data-knowledge-category]')];
  const allCategoryBtn = root.querySelector<HTMLButtonElement>('[data-knowledge-category-all]');
  const empty = root.querySelector<HTMLElement>('[data-knowledge-empty]');
  const chapterNavLinks = [...root.querySelectorAll<HTMLAnchorElement>('[data-chapter-nav-link]')];
  const chapterSections = chapterNavLinks
    .map((link) => root.querySelector<HTMLElement>(`#${link.dataset.chapterNavLink}`))
    .filter((el): el is HTMLElement => Boolean(el));
  const chapterNavContainer = chapterNavLinks[0]?.closest<HTMLElement>('nav') ?? null;
  let slideIndicator: HTMLSpanElement | null = null;
  if (chapterNavContainer && typeof document.createElement === 'function') {
    slideIndicator = document.createElement('span');
    slideIndicator.className = 'nav-slide-indicator';
    slideIndicator.setAttribute('aria-hidden', 'true');
    chapterNavContainer.prepend(slideIndicator);
    chapterNavContainer.classList.add('has-slide-indicator');
  }
  const syncSlideIndicator = () => {
    if (!slideIndicator || !chapterNavContainer) return;
    const activeLink = chapterNavLinks.find((link) => link.classList.contains('is-active') && !link.hidden);
    if (!activeLink || activeLink.offsetHeight === 0) {
      slideIndicator.classList.remove('is-ready');
      return;
    }
    slideIndicator.style.transform = `translateY(${activeLink.offsetTop}px)`;
    slideIndicator.style.height = `${activeLink.offsetHeight}px`;
    slideIndicator.classList.add('is-ready');
  };
  let activeChapterId = chapterNavLinks.find((link) => link.classList.contains('is-active'))?.dataset.chapterNavLink ?? '';
  const setNavActive = (id: string) => {
    activeChapterId = id;
    chapterNavLinks.forEach((link) => {
      link.classList.toggle('is-active', link.dataset.chapterNavLink === id);
    });
    syncSlideIndicator();
  };

  let category = readKnowledgeCategory(location.search);
  const apply = (writeUrl = true) => {
    chips.forEach((chip) => {
      chip.classList.toggle('is-muted', Boolean(category && chip.dataset.c !== category));
    });
    allCategoryBtn?.setAttribute('aria-pressed', String(!category));
    allCategoryBtn?.classList.toggle('is-active', !category);
    legends.forEach((button) => {
      const active = button.dataset.knowledgeCategory === category;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    });
    if (empty) empty.hidden = true;
    if (writeUrl) {
      const next = writeKnowledgeCategory(location.href, category);
      if (next !== location.pathname + location.search + location.hash) history.pushState(null, '', next);
    }
  };
  allCategoryBtn?.addEventListener('click', () => {
    category = '';
    apply();
  });
  legends.forEach((button) => button.addEventListener('click', () => {
    const clicked = button.dataset.knowledgeCategory ?? '';
    category = category === clicked ? '' : clicked;
    apply();
  }));
  window.addEventListener('popstate', () => { category = readKnowledgeCategory(location.search); apply(false); });
  let scrollLock = false;
  let scrollLockTimer = 0;
  let scrollEndHandler: (() => void) | null = null;
  const triggerArriveFlash = (id: string) => {
    const sec = root.querySelector<HTMLElement>(`#${id}`);
    const header = sec?.querySelector<HTMLElement>(':scope > header') ?? sec;
    if (!header) return;
    header.classList.remove('is-arrived');
    void header.offsetWidth;
    header.classList.add('is-arrived');
    window.setTimeout(() => header.classList.remove('is-arrived'), 680);
  };
  const clearScrollLock = () => {
    scrollLock = false;
    if (scrollLockTimer) {
      window.clearTimeout(scrollLockTimer);
      scrollLockTimer = 0;
    }
    if (scrollEndHandler) {
      window.removeEventListener('scrollend', scrollEndHandler);
      scrollEndHandler = null;
    }
  };
  const scrollToChapter = (id: string, push = true) => {
    const target = root.querySelector<HTMLElement>(`#${id}`);
    if (!target) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    clearScrollLock();
    scrollLock = !reduce;
    setNavActive(id);
    if (reduce) {
      target.scrollIntoView({ behavior: 'auto', block: 'start' });
    } else {
      let arrived = false;
      const finishArrival = () => {
        if (arrived) return;
        arrived = true;
        clearScrollLock();
        setNavActive(id);
        triggerArriveFlash(id);
      };
      scrollEndHandler = finishArrival;
      window.addEventListener('scrollend', finishArrival, { once: true });
      scrollLockTimer = window.setTimeout(finishArrival, 1400);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (push && typeof history !== 'undefined') {
      history.pushState(null, '', `${location.pathname}${location.search}#${id}`);
    }
  };
  chapterNavLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.dataset.chapterNavLink;
      if (!id) return;
      event.preventDefault();
      scrollToChapter(id, true);
    });
  });
  if (location.hash && chapterNavLinks.some((link) => `#${link.dataset.chapterNavLink}` === location.hash)) {
    requestAnimationFrame(() => scrollToChapter(location.hash.slice(1), false));
  }
  if (chapterNavLinks.length && chapterSections.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (scrollLock) return;
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) setNavActive(visible[0].target.id);
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0.01 },
    );
    chapterSections.forEach((sec) => io.observe(sec));
  }
  if (chapterNavContainer && 'ResizeObserver' in window) {
    new ResizeObserver(syncSlideIndicator).observe(chapterNavContainer);
  }
  if (activeChapterId) requestAnimationFrame(syncSlideIndicator);
  apply(false);
});
