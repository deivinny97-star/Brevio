/**
 * Controlador leve de animações exclusivo das rotas públicas.
 * Carregado por importação dinâmica apenas fora do painel autenticado,
 * sem dependências externas e respeitando prefers-reduced-motion e aparelhos simples.
 */

export function shouldReduceMotion(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  return false;
}

export function isWeakOrNarrowDevice(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.innerWidth <= 480) return true;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2) {
    return true;
  }
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) {
    return true;
  }
  return false;
}

export interface PublicMotionOptions {
  root: HTMLElement;
  onActiveStepChange?: (index: number) => void;
}

export function initPublicMotion({ root, onActiveStepChange }: PublicMotionOptions): () => void {
  const reduced = shouldReduceMotion();
  const revealNodes = Array.from(root.querySelectorAll<HTMLElement>('.pub-reveal-line'));
  const counterNodes = Array.from(root.querySelectorAll<HTMLElement>('[data-count-to]'));
  const parallaxNodes = Array.from(root.querySelectorAll<HTMLElement>('[data-parallax]'));
  const spotlightNodes = Array.from(root.querySelectorAll<HTMLElement>('.pub-spotlight'));
  const stepNodes = Array.from(root.querySelectorAll<HTMLElement>('[data-story-step]'));

  const markAllVisible = () => {
    for (const el of revealNodes) {
      el.classList.add('is-visible');
    }
  };

  const setFinalCounters = () => {
    for (const el of counterNodes) {
      const target = el.dataset.countTo ?? '';
      el.textContent = target;
    }
  };

  if (reduced) {
    root.dataset.motion = 'reduced';
    markAllVisible();
    setFinalCounters();
    return () => {
      delete root.dataset.motion;
    };
  }

  const cleanups: Array<() => void> = [];

  // 1. Revelação de texto linha por linha (desfocado -> nítido)
  // Conteúdo permanece visível por padrão se o JS de animação falhar.
  if ('IntersectionObserver' in window) {
    root.classList.add('pub-motion-ready');
    cleanups.push(() => root.classList.remove('pub-motion-ready'));

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -40px 0px' }
    );

    for (const el of revealNodes) {
      revealObserver.observe(el);
    }
    cleanups.push(() => revealObserver.disconnect());

    // 2. Contagem dos fatos reais ao entrar na tela
    const animateCounter = (el: HTMLElement) => {
      const targetNum = Number(el.dataset.countTo ?? '0');
      if (!Number.isFinite(targetNum) || targetNum <= 0) {
        el.textContent = el.dataset.countTo ?? '0';
        return;
      }
      const duration = 680;
      const start = performance.now();
      let rafId = 0;

      const tick = (now: number) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const value = Math.round(eased * targetNum);
        el.textContent = String(value);
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          el.textContent = String(targetNum);
        }
      };
      rafId = window.requestAnimationFrame(tick);
      cleanups.push(() => window.cancelAnimationFrame(rafId));
    };

    const counterObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            animateCounter(entry.target as HTMLElement);
            counterObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.35 }
    );

    for (const el of counterNodes) {
      counterObserver.observe(el);
    }
    cleanups.push(() => counterObserver.disconnect());

    // 3. Troca das telas do celular conforme a pessoa rola "Como funciona"
    if (onActiveStepChange && stepNodes.length > 0) {
      const stepObserver = new IntersectionObserver(
        (entries) => {
          let bestIdx = -1;
          let bestRatio = 0;
          for (const entry of entries) {
            if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
              const idx = Number((entry.target as HTMLElement).dataset.storyStep ?? '-1');
              if (idx >= 0) {
                bestIdx = idx;
                bestRatio = entry.intersectionRatio;
              }
            }
          }
          if (bestIdx >= 0) {
            onActiveStepChange(bestIdx);
          }
        },
        { threshold: [0.25, 0.5, 0.75], rootMargin: '-22% 0px -32% 0px' }
      );

      for (const el of stepNodes) {
        stepObserver.observe(el);
      }
      cleanups.push(() => stepObserver.disconnect());
    }
  } else {
    markAllVisible();
    setFinalCounters();
  }

  // 4. Parallax leve nos objetos de vidro decorativos (apenas desktop/aparelho capaz)
  if (parallaxNodes.length > 0 && !isWeakOrNarrowDevice()) {
    let rafScroll = 0;
    const updateParallax = () => {
      rafScroll = 0;
      const y = window.scrollY;
      for (const el of parallaxNodes) {
        const factor = Number(el.dataset.parallax ?? '0.06');
        const shift = Math.max(-44, Math.min(44, y * factor));
        el.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
      }
    };
    const onScroll = () => {
      if (!rafScroll) {
        rafScroll = window.requestAnimationFrame(updateParallax);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    updateParallax();
    cleanups.push(() => {
      window.removeEventListener('scroll', onScroll);
      if (rafScroll) window.cancelAnimationFrame(rafScroll);
    });
  }

  // 5. Brilho suave que acompanha o cursor (apenas dispositivos com mouse fino)
  const hasFinePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  if (hasFinePointer && spotlightNodes.length > 0) {
    for (const el of spotlightNodes) {
      const onMove = (event: MouseEvent) => {
        const rect = el.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        el.style.setProperty('--spot-x', `${x.toFixed(0)}px`);
        el.style.setProperty('--spot-y', `${y.toFixed(0)}px`);
      };
      el.addEventListener('mousemove', onMove, { passive: true });
      cleanups.push(() => el.removeEventListener('mousemove', onMove));
    }
  }

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}
