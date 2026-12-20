'use strict';

/* ==========================================================================
   お菓子の詳細モーダル（chiffon.html・decoration.html・sweets.html 共通）

   - カードはInstagramの投稿へのリンク。JSが動くときだけ、押すとモーダルを開く
     （JSが動かない環境では、そのまま投稿へ移動する）
   - 写真・名前・タグ・説明は、押したカードのHTMLから読み取る
   ========================================================================== */
(() => {
  const modal = document.querySelector('[data-item-modal]');
  const cards = [...document.querySelectorAll('[data-item-list] .item-card')];
  if (!modal || !cards.length || typeof modal.showModal !== 'function') return;

  const part = (name) => modal.querySelector(`[data-modal-${name}]`);
  const image = part('image');
  const tag = part('tag');
  const name = part('name');
  const description = part('description');
  const links = modal.querySelectorAll('[data-modal-link]');
  // タグのあるお菓子が1つもないページでは、タグの場所を取らない
  const anyTag = document.querySelector('[data-item-list] .item-tag')?.textContent;
  let current = 0;

  // 名前の文字の大きさは、このページで一番長い名前が1行に収まるようCSSで決める
  const nameLengths = cards.map((card) => card.querySelector('.item-name').textContent.length);
  modal.style.setProperty('--name-length', Math.max(...nameLengths));

  const setText = (card) => {
    const cardName = card.querySelector('.item-name');
    const cardTag = card.querySelector('.item-tag');
    const cardDescription = card.querySelector('.item-description');

    // <wbr>（改行の位置）も残すため、文字だけでなく中身ごと写す
    name.replaceChildren(...cardName.cloneNode(true).childNodes);
    // タグのないお菓子では、場所だけ残して見えなくする
    tag.textContent = cardTag?.textContent ?? anyTag ?? '';
    tag.hidden = !anyTag;
    tag.style.visibility = cardTag ? '' : 'hidden';
    description.replaceChildren(...(cardDescription?.cloneNode(true).childNodes ?? []));
  };

  const show = (index) => {
    // 最後の次は最初、最初の前は最後に戻る
    current = (index + cards.length) % cards.length;
    const card = cards[current];
    const cardImage = card.querySelector('.item-image');

    image.src = cardImage.src;
    setText(card);
    links.forEach((link) => {
      link.href = card.href;
    });
  };

  // お菓子を切り替えても名前・説明・ボタンの位置が動かないよう、
  // 名前と説明の場所を、このページで一番高いものに合わせて確保する
  const keepLayout = () => {
    [name, description].forEach((element) => {
      element.style.minHeight = '';
    });
    const heights = cards.map((card) => {
      setText(card);
      // offsetHeightは小数を丸めてしまうため、正確な高さを測る
      return [name, description].map((element) => element.getBoundingClientRect().height);
    });
    name.style.minHeight = `${Math.max(...heights.map(([height]) => height))}px`;
    description.style.minHeight = `${Math.max(...heights.map(([, height]) => height))}px`;
    setText(cards[current]);
  };

  cards.forEach((card, index) => {
    card.setAttribute('aria-haspopup', 'dialog');
    card.addEventListener('click', (event) => {
      // Ctrl・Shiftなどを押しながらのクリックは、通常のリンクとして扱う
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(index);
      modal.showModal();
      keepLayout();
      modal.scrollTop = 0;
      document.documentElement.classList.add('is-scroll-locked');
    });
  });

  part('close').addEventListener('click', () => modal.close());
  part('prev').addEventListener('click', () => show(current - 1));
  part('next').addEventListener('click', () => show(current + 1));

  // カードとボタン以外（黒い背景）を押したら閉じる
  modal.addEventListener('click', (event) => {
    if (!event.target.closest('.item-modal-card, button')) modal.close();
  });

  // Escキーはdialogの標準機能で閉じる。左右キーで前後に移動する
  modal.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });

  modal.addEventListener('close', () => {
    document.documentElement.classList.remove('is-scroll-locked');
  });

  window.addEventListener('resize', () => {
    if (modal.open) keepLayout();
  });
})();
