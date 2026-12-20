'use strict';

/* ==========================================================================
   SPメニューの開閉
   ========================================================================== */
(() => {
  const button = document.querySelector('.menu-button');
  const nav = document.getElementById(button?.getAttribute('aria-controls') ?? '');
  if (!button || !nav) return;

  // メニュー表示中に背面のコンテンツを操作・読み上げ対象から外す
  const backgroundElements = document.querySelectorAll('main, footer');

  const setOpen = (isOpen) => {
    button.setAttribute('aria-expanded', String(isOpen));
    button.setAttribute('aria-label', isOpen ? 'メニューを閉じる' : 'メニューを開く');
    nav.classList.toggle('is-open', isOpen);
    document.documentElement.classList.toggle('is-scroll-locked', isOpen);
    backgroundElements.forEach((el) => {
      el.inert = isOpen;
    });
  };

  const isOpen = () => button.getAttribute('aria-expanded') === 'true';

  button.addEventListener('click', () => {
    setOpen(!isOpen());
  });

  // ページ内リンクで移動したらメニューを閉じる
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a[href^="#"]')) {
      setOpen(false);
    }
  });

  // Escキーで閉じ、フォーカスをボタンに戻す
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      setOpen(false);
      button.focus();
    }
  });

  // 開いたままPC幅に広げたら閉じる（スクロール禁止・背面の操作無効が残らないように）
  // ブレークポイントの数値をJSに書かず、CSSでボタンが消えたかどうかで判定する
  window.addEventListener('resize', () => {
    if (isOpen() && getComputedStyle(button).display === 'none') {
      setOpen(false);
    }
  });
})();

/* ==========================================================================
   ヘッダーの背景切り替え
   スクロール量に合わせて、すりガラスを少しずつ濃くする
   ========================================================================== */
(() => {
  const header = document.querySelector('.header');
  if (!header) return;

  // この距離（px）をスクロールする間に、透明からすりガラスへ変化させる
  const distance = 180;
  let ticking = false;

  const update = () => {
    const progress = Math.min(window.scrollY / distance, 1);
    header.style.setProperty('--header-bg-progress', progress.toFixed(3));
    ticking = false;
  };

  // スクロールのたびに計算せず、画面の描画タイミングに合わせて1回だけ更新する
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  };

  update(); // 再読み込みでスクロール位置が復元された場合にも対応
  window.addEventListener('scroll', onScroll, { passive: true });
})();

/* ==========================================================================
   スクロールでふわっと表示
   画面内に入った要素に .is-visible を付ける。表示は一度きり。
   - .hero-photo … Heroの写真
   - .reveal / .reveal-group … 各セクションの見出し・文章・リスト、お菓子のページの写真
     （Instagramの投稿は後から生成されるため、リスト単位で監視する）
   ========================================================================== */
(() => {
  const heroPhotos = document.querySelectorAll('.hero-photo');
  const reveals = document.querySelectorAll('.reveal, .reveal-group');

  // 非対応ブラウザでは、隠したままにならないよう即座に表示する
  if (!('IntersectionObserver' in window)) {
    heroPhotos.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  // threshold：要素のどれだけが見えたら表示するか（0.2 = 2割）
  const showOnScroll = (targets, threshold) => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, {
      // 画面下端より少し内側に入ってから表示する
      rootMargin: '0px 0px -10% 0px',
      threshold,
    });

    targets.forEach((el) => observer.observe(el));
  };

  // .reveal は、このスクリプトが動いたときだけCSSで隠す
  document.documentElement.classList.add('is-reveal-ready');

  showOnScroll(heroPhotos, 0.2);
  showOnScroll(reveals, 0.1);
})();

/* ==========================================================================
   「Galleryへもどる」リンク
   トップページから来たときは、ブラウザの「戻る」と同じ動きで、見ていた位置へ戻す。
   それ以外（ほかのお菓子のページや検索から来たときなど）は、リンク先のGalleryへ移動する。
   ========================================================================== */
(() => {
  const link = document.querySelector('[data-back-link]');
  if (!link) return;

  const cameFromTop = () => {
    if (!document.referrer || window.history.length < 2) return false;
    const from = new URL(document.referrer);
    const top = new URL(link.href);
    // 「/」と「/index.html」は同じトップページとして扱う
    const toPath = (url) => url.pathname.replace(/index\.html$/, '');
    return from.origin === top.origin && toPath(from) === toPath(top);
  };

  link.addEventListener('click', (event) => {
    // Ctrlなどを押しながらのクリックは、通常のリンクとして扱う
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (!cameFromTop()) return;
    event.preventDefault();
    window.history.back();
  });
})();
