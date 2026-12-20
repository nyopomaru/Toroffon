'use strict';

/* ==========================================================================
   Instagram投稿の表示

   構成
   1. fetchInstagramPosts() … 投稿データを取得する（現在は仮データを返す）
   2. renderInstagramPosts() … データをHTMLテンプレートに流し込んで表示する

   API連携時は 1 の中身だけを差し替える。
   データの項目名は Instagram Graph API（/media のレスポンス）に合わせてある。
   ※ アクセストークンは秘密情報のため、ブラウザ側のコードに書かない。
     サーバー側（またはビルド時）にAPIを呼び出し、結果だけをJSONで受け取る構成にする。
   ========================================================================== */
(() => {
  // 取得・表示する件数（PCは3件。SPで2件にする処理はCSSで行う）
  const POST_COUNT = 3;

  // 投稿からこの日数以内なら「NEW」を付ける
  const NEW_DAYS = 3;

  const DAY_MS = 24 * 60 * 60 * 1000;

  // 仮データ用：今日から指定した日数だけ前の日時（API連携後に削除する）
  const daysAgo = (days) => new Date(Date.now() - days * DAY_MS).toISOString();

  // 仮データ（API連携後に削除する）
  const DUMMY_POSTS = [
    {
      id: 'dummy-1',
      media_type: 'IMAGE',
      media_url: 'images/Instagram.webp',
      permalink: '#',
      timestamp: daysAgo(1),
      caption: '営業日のお知らせ',
    },
    {
      id: 'dummy-2',
      media_type: 'IMAGE',
      media_url: 'images/Instagram-02.webp',
      permalink: '#',
      timestamp: daysAgo(6),
      caption: 'フルーツで飾ったデコレーションケーキ',
    },
    {
      id: 'dummy-3',
      media_type: 'IMAGE',
      media_url: 'images/Instagram-03.webp',
      permalink: '#',
      timestamp: daysAgo(9),
      caption: 'チョコレートのデコレーションケーキ',
    },
  ];

  /**
   * 投稿データを取得する
   * API連携時の例：
   *   const res = await fetch('/api/instagram'); // サーバー側でGraph APIを呼ぶ
   *   const json = await res.json();
   *   return json.data;
   */
  const fetchInstagramPosts = async () => DUMMY_POSTS;

  // Graph APIの「+0000」形式はSafariで読めないことがあるため「+00:00」に直す
  const toDate = (timestamp) => new Date(timestamp.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));

  const isNew = (date) => Date.now() - date.getTime() < NEW_DAYS * DAY_MS;

  // 日本時間で YYYY.MM.DD と YYYY-MM-DD（time要素のdatetime用）を作る
  const formatDate = (date) => {
    const parts = new Intl.DateTimeFormat('ja-JP', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const get = (type) => parts.find((part) => part.type === type).value;
    const [y, m, d] = [get('year'), get('month'), get('day')];
    return { label: `${y}.${m}.${d}`, datetime: `${y}-${m}-${d}` };
  };

  // 画像の代替テキスト：キャプションの1行目（長い場合は短くする）
  const toAltText = (caption) => {
    const firstLine = (caption ?? '').split('\n')[0].trim();
    if (!firstLine) return 'Instagramの投稿';
    return firstLine.length > 40 ? `${firstLine.slice(0, 40)}…` : firstLine;
  };

  const renderInstagramPosts = (list, template, posts) => {
    const fragment = document.createDocumentFragment();

    posts.slice(0, POST_COUNT).forEach((post) => {
      const item = template.content.cloneNode(true);
      const link = item.querySelector('.instagram-link');
      const image = item.querySelector('.instagram-image');
      const time = item.querySelector('.instagram-date');
      const postedAt = toDate(post.timestamp);
      const date = formatDate(postedAt);

      link.href = post.permalink;
      // 動画の場合はサムネイル画像を使う
      image.src = post.media_type === 'VIDEO' ? post.thumbnail_url : post.media_url;
      image.alt = toAltText(post.caption);
      time.dateTime = date.datetime;
      time.textContent = date.label;
      item.querySelector('.instagram-new').hidden = !isNew(postedAt);

      fragment.append(item);
    });

    list.replaceChildren(fragment);
  };

  const init = async () => {
    const list = document.querySelector('[data-instagram-list]');
    const template = document.getElementById('instagram-post-template');
    if (!list || !template) return;

    try {
      const posts = await fetchInstagramPosts();
      renderInstagramPosts(list, template, posts);
    } catch (error) {
      // 取得に失敗しても、ページの他の部分には影響させない
      console.error('Instagramの投稿を取得できませんでした', error);
    }
  };

  init();
})();
