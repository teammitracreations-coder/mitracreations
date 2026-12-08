/**
 * =========================================================================
 * MITRA CREATIONS - APP USER INTERFACE INTERACTIONS
 * =========================================================================
 * Lightbox, gallery tabs, and UPI clipboard copy
 * =========================================================================
 */

document.addEventListener('DOMContentLoaded', function() {
  // Lead with the products after the hero; keep the brand story below them.
  const aboutSection = document.getElementById('about');
  const calendarsSection = document.getElementById('calendars');
  if (aboutSection && calendarsSection && aboutSection.parentNode === calendarsSection.parentNode) {
    const dividerAfterAbout = aboutSection.nextElementSibling;
    aboutSection.parentNode.insertBefore(calendarsSection, aboutSection);
    if (dividerAfterAbout && dividerAfterAbout.classList.contains('heritage-divider')) {
      aboutSection.parentNode.insertBefore(dividerAfterAbout, aboutSection);
    }
    if (window.location.hash === '#calendars') {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const previousScrollBehavior = document.documentElement.style.scrollBehavior;
        document.documentElement.style.scrollBehavior = 'auto';
        calendarsSection.scrollIntoView({ block: 'start' });
        document.documentElement.style.scrollBehavior = previousScrollBehavior;
      }));
    }
  }

  // Initialize Order Logic
  if (typeof OrderManager !== 'undefined') {
    OrderManager.init();
  }

  // Lightweight 3D product preview using the transparent calendar mockups.
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReducedMotion) {
    document.querySelectorAll('.shop-product-card .product-card-header').forEach(viewer => {
      const control = viewer.querySelector('.product-3d-control');
      let animationFrame = null;
      let resetTimer = null;
      let tapStep = 0;

      const applyTilt = (tiltX, tiltY) => {
        viewer.style.setProperty('--tilt-x', tiltX.toFixed(2) + 'deg');
        viewer.style.setProperty('--tilt-y', tiltY.toFixed(2) + 'deg');
        viewer.style.setProperty('--shadow-x', (-tiltY * 0.7).toFixed(2) + 'px');
        viewer.classList.add('is-tilting');
      };

      const resetTilt = () => {
        viewer.style.setProperty('--tilt-x', '0deg');
        viewer.style.setProperty('--tilt-y', '0deg');
        viewer.style.setProperty('--shadow-x', '0px');
        viewer.classList.remove('is-tilting');
      };

      viewer.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
        const rect = viewer.getBoundingClientRect();
        const normalizedX = ((event.clientX - rect.left) / rect.width) - 0.5;
        const normalizedY = ((event.clientY - rect.top) / rect.height) - 0.5;
        if (animationFrame) cancelAnimationFrame(animationFrame);
        animationFrame = requestAnimationFrame(() => {
          applyTilt(normalizedY * -9, normalizedX * 14);
        });
      });

      viewer.addEventListener('pointerleave', () => {
        if (animationFrame) cancelAnimationFrame(animationFrame);
        resetTilt();
      });

      if (control) {
        control.addEventListener('click', event => {
          event.stopPropagation();
          window.clearTimeout(resetTimer);
          tapStep = (tapStep + 1) % 3;
          if (tapStep === 1) applyTilt(-3, 12);
          else if (tapStep === 2) applyTilt(2, -12);
          else resetTilt();
          resetTimer = window.setTimeout(() => {
            tapStep = 0;
            resetTilt();
          }, 1800);
        });
      }
    });
  }

  // 1. Mobile Menu Toggle
  const mobileToggle = document.getElementById('mobile-nav-toggle');
  const navLinks = document.getElementById('nav-links');
  if (mobileToggle && navLinks) {
    mobileToggle.addEventListener('click', function() {
      navLinks.classList.toggle('show');
      mobileToggle.setAttribute('aria-expanded', navLinks.classList.contains('show') ? 'true' : 'false');
    });

    // Close when clicking any nav item
    navLinks.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('show');
        mobileToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Reveal the mobile order bar only after the focused hero leaves view.
  const mobileStickyBar = document.querySelector('.mobile-sticky-bar');
  const heroSection = document.getElementById('home');
  if (mobileStickyBar && heroSection) {
    if ('IntersectionObserver' in window) {
      const heroObserver = new IntersectionObserver(([entry]) => {
        mobileStickyBar.classList.toggle('is-visible', !entry.isIntersecting);
      }, { threshold: 0.12 });
      heroObserver.observe(heroSection);
    } else {
      mobileStickyBar.classList.add('is-visible');
    }
  }

  // 2. Photo Gallery Tab Switching
  const galleryTabs = document.querySelectorAll('.gallery-tab-btn');
  const galleryItems = document.querySelectorAll('.gallery-item-card');

  galleryTabs.forEach(tab => {
    tab.addEventListener('click', function() {
      galleryTabs.forEach(t => t.classList.remove('active'));
      this.classList.add('active');

      const filter = this.getAttribute('data-filter');
      galleryItems.forEach(item => {
        const category = item.getAttribute('data-category');
        if (filter === 'all' || category === filter) {
          item.style.display = 'block';
        } else {
          item.style.display = 'none';
        }
      });
    });
  });

  // 3. Image Lightbox Modal
  const lightboxModal = document.getElementById('image-lightbox-modal');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxTitle = document.getElementById('lightbox-title');
  const lightboxSub = document.getElementById('lightbox-sub');

  window.openLightbox = function(imgSrc, title, subtitle) {
    if (!lightboxModal) return;
    lightboxImg.src = imgSrc;
    lightboxTitle.textContent = title || 'Mitra Creations Calendar Showcase';
    lightboxSub.textContent = subtitle || 'Royal Collector Edition 2026-2027';
    lightboxModal.classList.add('active');
  };

  // Swap product card main image when clicking thumbnail
  window.swapProductImage = function(productId, imgSrc, title, subtitle, thumbEl) {
    const mainImg = document.getElementById(productId + '-main-img');
    if (mainImg) {
      mainImg.src = imgSrc;
      const parentWrap = mainImg.closest('.product-image-wrap');
      if (parentWrap) {
        parentWrap.onclick = function() {
          openLightbox(imgSrc, title, subtitle);
        };
      }
    }
    // Update active thumb styling
    if (thumbEl && thumbEl.parentElement) {
      thumbEl.parentElement.querySelectorAll('.product-thumb-item').forEach(el => el.classList.remove('active'));
      thumbEl.classList.add('active');
    }
  };

  // Close modals when clicking close button or background overlay
  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', function(e) {
      if (e.target === this || e.target.closest('.modal-close-btn')) {
        this.classList.remove('active');
      }
    });
  });

  // Privacy Policy Modal Handler
  const openPrivacyBtn = document.getElementById('open-privacy-policy');
  const privacyModal = document.getElementById('privacy-policy-modal');
  if (openPrivacyBtn && privacyModal) {
    openPrivacyBtn.addEventListener('click', function(e) {
      e.preventDefault();
      privacyModal.classList.add('active');
    });
  }

  // 4. Copy UPI ID with Toast Notification
  const copyUpiBtn = document.getElementById('btn-copy-upi');
  if (copyUpiBtn) {
    copyUpiBtn.addEventListener('click', function() {
      const upiId = CONFIG.payment.upiId;
      navigator.clipboard.writeText(upiId).then(() => {
        showToast('✓ UPI आयडी कॉपी केला: ' + upiId, 'success');
      }).catch(() => {
        prompt('UPI आयडी कॉपी करा:', upiId);
      });
    });
  }

  // 6. Toast Notification Helper
  window.showToast = function(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => toast.classList.add('show'), 50);
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  };

  // 7. Product Card Page Deck (Bottom-Left Motion Blur Transitions)
  const productDecks = Array.from(document.querySelectorAll('.product-image-deck[data-deck]'));
  if (productDecks.length > 0) {
    const deckStates = new Map();

    const switchDeckSlide = (deck, targetRole) => {
      const state = deckStates.get(deck);
      if (!state) return;

      const currentActive = deck.querySelector('.deck-slide.is-active');
      const nextSlide = targetRole
        ? deck.querySelector(`.deck-slide[data-slide-role="${targetRole}"]`)
        : deck.querySelector('.deck-slide:not(.is-active)');

      if (!nextSlide || nextSlide === currentActive) return;

      window.clearTimeout(state.cleanupTimer);
      deck.querySelectorAll('.deck-slide').forEach(slide => {
        slide.classList.remove('is-exiting', 'is-entering');
      });

      if (currentActive) {
        currentActive.classList.remove('is-active');
        currentActive.classList.add('is-exiting');
      }

      nextSlide.classList.remove('is-standby');
      nextSlide.classList.add('is-active', 'is-entering');
      deck.classList.add('is-moving');

      const header = deck.closest('.product-card-header');
      const toggleBtn = header && header.querySelector('[data-deck-toggle]');
      if (toggleBtn) {
        const labelEl = toggleBtn.querySelector('[data-toggle-text]');
        const nextRole = nextSlide.getAttribute('data-slide-role') || 'cover';
        toggleBtn.setAttribute('data-showing', nextRole);
        if (labelEl) {
          labelEl.textContent = nextSlide.getAttribute('data-toggle-label') || 'पान पहा';
        }
      }

      state.cleanupTimer = window.setTimeout(() => {
        if (currentActive) {
          currentActive.classList.remove('is-exiting');
          currentActive.classList.add('is-standby');
        }
        nextSlide.classList.remove('is-entering');
        deck.classList.remove('is-moving');
      }, 620);
    };

    productDecks.forEach((deck, index) => {
      const header = deck.closest('.product-card-header');
      const toggleBtn = header && header.querySelector('[data-deck-toggle]');
      const state = {
        hovered: false,
        manualUntil: 0,
        cleanupTimer: null,
        staggerMs: index * 900
      };
      deckStates.set(deck, state);

      deck.addEventListener('click', () => {
        const activeSlide = deck.querySelector('.deck-slide.is-active');
        if (activeSlide && typeof window.openLightbox === 'function') {
          window.openLightbox(
            activeSlide.currentSrc || activeSlide.getAttribute('src'),
            activeSlide.getAttribute('data-lightbox-title'),
            activeSlide.getAttribute('data-lightbox-sub')
          );
        }
      });

      if (toggleBtn) {
        toggleBtn.addEventListener('click', event => {
          event.stopPropagation();
          state.manualUntil = Date.now() + 10000;
          switchDeckSlide(deck);
        });
      }

      if (!prefersReducedMotion) {
        deck.addEventListener('pointerenter', event => {
          if (event.pointerType !== 'mouse') return;
          state.hovered = true;
          if (Date.now() > state.manualUntil) {
            switchDeckSlide(deck, 'inner');
          }
        });
        deck.addEventListener('pointerleave', event => {
          if (event.pointerType !== 'mouse') return;
          state.hovered = false;
          if (Date.now() > state.manualUntil) {
            switchDeckSlide(deck, 'cover');
          }
        });
      }
    });

    if (!prefersReducedMotion) {
      let decksInView = true;
      if ('IntersectionObserver' in window && calendarsSection) {
        const deckObserver = new IntersectionObserver(([entry]) => {
          decksInView = entry.isIntersecting;
        }, { threshold: 0.15 });
        deckObserver.observe(calendarsSection);
      }

      productDecks.forEach(deck => {
        const state = deckStates.get(deck);
        window.setTimeout(() => {
          window.setInterval(() => {
            if (!decksInView || document.hidden || state.hovered || Date.now() < state.manualUntil) {
              return;
            }
            switchDeckSlide(deck);
          }, 4200);
        }, 1600 + state.staggerMs);
      });
    }
  }

  // 8. Open Instagram Reels Directly in the Instagram Mobile App
  document.querySelectorAll('.reel-app-link[data-reel-id]').forEach(link => {
    link.addEventListener('click', event => {
      const reelId = link.getAttribute('data-reel-id');
      if (!reelId) return;
      const canonicalUrl = `https://www.instagram.com/reel/${encodeURIComponent(reelId)}/`;
      const ua = navigator.userAgent || '';
      const isAndroid = /Android/i.test(ua);
      const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

      if (isAndroid) {
        event.preventDefault();
        window.location.href = `intent://www.instagram.com/reel/${encodeURIComponent(reelId)}/#Intent;package=com.instagram.android;scheme=https;S.browser_fallback_url=${encodeURIComponent(canonicalUrl)};end`;
      } else if (isIOS) {
        event.preventDefault();
        window.location.href = canonicalUrl;
      }
    });
  });

  // 9. Customer Reviews — Seamless Auto-Slide + Manual Drag / Swipe / Buttons
  const reviewsViewport = document.getElementById('reviews-viewport');
  const reviewsTrack = document.getElementById('reviews-track');
  const reviewsSection = document.getElementById('reviews');
  if (reviewsViewport && reviewsTrack) {
    const originalCards = Array.from(reviewsTrack.children);
    if (originalCards.length > 0) {
      const firstOriginal = originalCards[0];
      const cloneCount = Math.min(
        originalCards.length,
        Math.max(3, Math.ceil((window.innerWidth || 1280) / 280) + 1)
      );
      for (let i = 0; i < cloneCount; i++) {
        const clone = originalCards[i].cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');
        reviewsTrack.appendChild(clone);
      }
      const firstClone = reviewsTrack.children[originalCards.length];

      let loopWidth = 0;
      const measureLoop = () => {
        if (firstOriginal && firstClone) {
          loopWidth = firstClone.offsetLeft - firstOriginal.offsetLeft;
        }
      };
      measureLoop();
      if ('ResizeObserver' in window) {
        new ResizeObserver(measureLoop).observe(reviewsTrack);
      } else {
        window.addEventListener('resize', measureLoop);
      }

      let virtualScroll = reviewsViewport.scrollLeft;
      let lastAppliedScroll = virtualScroll;
      let isHovered = false;
      let isTouching = false;
      let isDragging = false;
      let pauseUntil = 0;
      let settleTimer = null;
      let inView = false;
      let rafId = null;
      let lastTs = 0;

      const pauseAuto = ms => {
        pauseUntil = Math.max(pauseUntil, Date.now() + ms);
      };

      const wrapScroll = pos => {
        if (!loopWidth) return pos;
        let next = pos % loopWidth;
        if (next < 0) next += loopWidth;
        return next;
      };

      const setScrollImmediate = pos => {
        const wrapped = wrapScroll(pos);
        virtualScroll = wrapped;
        lastAppliedScroll = wrapped;
        reviewsViewport.scrollLeft = wrapped;
      };

      // Sync manual thumb swipe / trackpad / wheel scrolling without interrupting momentum
      reviewsViewport.addEventListener('scroll', () => {
        const current = reviewsViewport.scrollLeft;
        if (Math.abs(current - lastAppliedScroll) <= 1.5) return;
        virtualScroll = current;
        lastAppliedScroll = current;
        pauseAuto(1200);

        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
          if (!isTouching && !isDragging && loopWidth > 0 && reviewsViewport.scrollLeft >= loopWidth) {
            setScrollImmediate(reviewsViewport.scrollLeft);
          }
        }, 160);
      }, { passive: true });

      reviewsViewport.addEventListener('wheel', () => {
        pauseAuto(1400);
      }, { passive: true });

      reviewsViewport.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse') isHovered = true;
      });
      reviewsViewport.addEventListener('pointerleave', event => {
        if (event.pointerType === 'mouse') {
          isHovered = false;
          pauseAuto(600);
        }
      });
      reviewsViewport.addEventListener('focusin', () => {
        if (reviewsViewport.matches(':focus-visible')) isHovered = true;
      });
      reviewsViewport.addEventListener('focusout', () => {
        isHovered = false;
        pauseAuto(800);
      });

      // Mobile thumb swipe pause/resume
      reviewsViewport.addEventListener('touchstart', () => {
        isTouching = true;
        pauseAuto(1500);
      }, { passive: true });
      const endTouch = () => {
        isTouching = false;
        virtualScroll = reviewsViewport.scrollLeft;
        lastAppliedScroll = virtualScroll;
        pauseAuto(1200);
      };
      reviewsViewport.addEventListener('touchend', endTouch, { passive: true });
      reviewsViewport.addEventListener('touchcancel', endTouch, { passive: true });

      // Desktop mouse click-and-drag sliding
      let dragStartX = 0;
      let dragStartScroll = 0;
      reviewsViewport.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        isDragging = true;
        dragStartX = event.clientX;
        dragStartScroll = reviewsViewport.scrollLeft;
        reviewsViewport.classList.add('is-dragging');
        reviewsViewport.setPointerCapture(event.pointerId);
        pauseAuto(2400);
      });
      reviewsViewport.addEventListener('pointermove', event => {
        if (!isDragging) return;
        const deltaX = event.clientX - dragStartX;
        setScrollImmediate(dragStartScroll - deltaX);
      });
      const stopDrag = event => {
        if (!isDragging) return;
        isDragging = false;
        reviewsViewport.classList.remove('is-dragging');
        if (reviewsViewport.hasPointerCapture(event.pointerId)) {
          reviewsViewport.releasePointerCapture(event.pointerId);
        }
        pauseAuto(1800);
      };
      reviewsViewport.addEventListener('pointerup', stopDrag);
      reviewsViewport.addEventListener('pointercancel', stopDrag);

      // Prev / Next slide buttons
      document.querySelectorAll('[data-reviews-dir]').forEach(btn => {
        btn.addEventListener('click', () => {
          const dir = btn.getAttribute('data-reviews-dir') === 'prev' ? -1 : 1;
          const cardWidth = firstOriginal ? firstOriginal.getBoundingClientRect().width + 22 : 340;
          pauseAuto(3200);

          if (dir < 0 && reviewsViewport.scrollLeft < cardWidth && loopWidth > 0) {
            setScrollImmediate(reviewsViewport.scrollLeft + loopWidth);
          } else if (dir > 0 && loopWidth > 0 && reviewsViewport.scrollLeft >= loopWidth) {
            setScrollImmediate(reviewsViewport.scrollLeft - loopWidth);
          }

          reviewsViewport.scrollBy({ left: dir * cardWidth, behavior: 'smooth' });
        });
      });

      // Smooth rAF auto-slide (pauses off-screen, on hover/drag, and for reduced motion)
      if (!prefersReducedMotion) {
        const speedPxPerSec = 32;
        const step = ts => {
          if (!lastTs) lastTs = ts;
          const dt = Math.min((ts - lastTs) / 1000, 0.08);
          lastTs = ts;

          if (inView && !document.hidden && !isHovered && !isTouching && !isDragging && Date.now() >= pauseUntil && loopWidth > 0) {
            virtualScroll += speedPxPerSec * dt;
            if (virtualScroll >= loopWidth) {
              virtualScroll -= loopWidth;
            }
            lastAppliedScroll = virtualScroll;
            reviewsViewport.scrollLeft = virtualScroll;
          } else if (Date.now() < pauseUntil || isTouching || isDragging) {
            virtualScroll = reviewsViewport.scrollLeft;
            lastAppliedScroll = virtualScroll;
          }

          rafId = requestAnimationFrame(step);
        };

        if ('IntersectionObserver' in window && reviewsSection) {
          const reviewsObserver = new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting;
            if (inView && !rafId) {
              lastTs = 0;
              rafId = requestAnimationFrame(step);
            } else if (!inView && rafId) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
          }, { threshold: 0.05 });
          reviewsObserver.observe(reviewsSection);
        } else {
          inView = true;
          rafId = requestAnimationFrame(step);
        }
      }
    }
  }
});
