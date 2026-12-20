"""Excel（images/gallery-data.xlsx.xlsx）から、3ページの商品一覧を作る。

使い方：python tools/build_gallery.py
  1. Excelに貼った写真を取り出し、images/gallery/ にWebPで保存する
     （名前は 投稿日-カテゴリ.webp。投稿日は投稿URLから計算する）
  2. chiffon.html・decoration.html・sweets.html の
     「gallery:start」〜「gallery:end」の間だけを書き換える

必要なもの：Python 3 と Pillow（写真の変換用。サイトの表示には使わない）
"""
import io
import posixpath
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from html import escape
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
EXCEL = ROOT / 'images' / 'gallery-data.xlsx.xlsx'
IMAGE_DIR = ROOT / 'images' / 'gallery'

# Excelのカテゴリ（省略形） → 書き込むページ
PAGES = {'chi': 'chiffon.html', 'd': 'decoration.html', 'e': 'sweets.html'}

# Excelの打ち間違いの訂正（Excel側を直したら消してよい）
CORRECTIONS = {'合わたシフォン': '合わせたシフォン'}

# 狭い画面で折り返すときは、この言葉の前で改行する（言葉の途中で切らない）
BREAK_BEFORE = ['シフォン', 'デコレーション', 'ケーキ', 'スノーボール', 'ショコラ', '（']

# 説明文の改行をつなげた場所の目印（幅のない空白）。HTMLでは<wbr>になる
JOINED = '\u200b'

# シフォンケーキで「季節など」が空欄のときに出すタグ
DEFAULT_TAG = '日替'

MAX_SIZE = 1000  # 写真の長辺の上限（px）
QUALITY = 82

MAIN = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
DRAW = '{http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing}'
ART = '{http://schemas.openxmlformats.org/drawingml/2006/main}'

SHORTCODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
INSTAGRAM_EPOCH_MS = 1314220021721
JST = timezone(timedelta(hours=9))


def cell_text(node):
    """セルの文字を取り出す。ふりがな（rPh）は含めない"""
    parts = node.findall(f'{MAIN}t') + node.findall(f'{MAIN}r/{MAIN}t')
    return ''.join(t.text or '' for t in parts)


def read_rows(book):
    """{行番号: {列: 文字}} を返す"""
    strings = [cell_text(si) for si in ET.fromstring(book.read('xl/sharedStrings.xml'))]
    rows = {}
    for cell in ET.fromstring(book.read('xl/worksheets/sheet1.xml')).iter(f'{MAIN}c'):
        column, row = re.match(r'([A-Z]+)(\d+)', cell.get('r')).groups()
        value = cell.find(f'{MAIN}v')
        if cell.get('t') == 'inlineStr':
            text = cell_text(cell.find(f'{MAIN}is'))
        elif value is None:
            continue
        else:
            text = strings[int(value.text)] if cell.get('t') == 's' else value.text
        rows.setdefault(int(row), {})[column] = text.strip()
    return rows


def read_images(book):
    """{行番号: 写真のデータ} を返す。写真の左上がある行に対応させる"""
    path = 'xl/drawings/drawing1.xml'
    rels = ET.fromstring(book.read('xl/drawings/_rels/drawing1.xml.rels'))
    targets = {r.get('Id'): r.get('Target') for r in rels}
    images = {}
    for anchor in ET.fromstring(book.read(path)):
        start, blip = anchor.find(f'{DRAW}from'), anchor.find(f'.//{ART}blip')
        if start is None or blip is None:
            continue
        row = int(start.find(f'{DRAW}row').text) + 1
        target = posixpath.normpath(posixpath.join('xl/drawings', targets[blip.get(f'{REL}embed')]))
        images.setdefault(row, book.read(target))
    return images


def parse_post(url):
    """投稿URLから、余計な部分を除いたURLと投稿日を求める"""
    match = re.search(r'instagram\.com/(?:[\w.]+/)?(p|reel)/([\w-]+)', url)
    if not match:
        return None
    kind, code = match.groups()
    number = 0
    for char in code[:11]:
        number = number * 64 + SHORTCODE_CHARS.index(char)
    posted = datetime.fromtimestamp(((number >> 23) + INSTAGRAM_EPOCH_MS) / 1000, JST)
    return f'https://www.instagram.com/{kind}/{code}/', posted


def guess_category(name):
    """カテゴリが空欄のときの仮の分類"""
    return 'd' if 'デコレーション' in name else 'chi'


def clean_name(name, category):
    """シフォンケーキのページでは、名前の最後の「シフォン」を省く（ページの見出しで分かるため）"""
    return (name.removesuffix('シフォン') or name) if category == 'chi' else name


def line_html(line):
    """◉で始まる行は、◉を外して箇条書きの見た目にする（点はCSSで付ける）"""
    text = line.lstrip('◉').strip()
    style = 'item-line item-line--dot' if line.startswith('◉') else 'item-line'
    # 「生地に|甘酸っぱい」のように、助詞などの後ろも改行してよい場所にする
    html = re.sub(r'(?<=[にとをがはでものなた])(?=[一-龥ァ-ヴ])', '<wbr>', to_html(text))
    html = html.replace(JOINED, '<wbr>').replace('<wbr><wbr>', '<wbr>')
    return f'<span class="{style}">{html}</span>'


def clean_description(text):
    for wrong, right in CORRECTIONS.items():
        text = text.replace(wrong, right)
    lines = []
    for line in (line.strip() for line in text.split('\n')):
        # 前の行が「〜に」「〜を」などで終わる（文の途中の改行）なら、つなげて1つの文にする
        if lines and line and not line.startswith('◉') and re.search('[にとをがはでもの]$', lines[-1]):
            lines[-1] += JOINED + line
        elif line:
            lines.append(line)
    return lines


def to_html(text):
    """HTML用に変換し、改行してよい場所に<wbr>を入れる"""
    return re.sub(f'(?<=.)(?={"|".join(BREAK_BEFORE)})', '<wbr>', escape(text))


def card_html(item):
    tag = f'\n                <span class="item-tag">{escape(item["tag"])}</span>' if item['tag'] else ''
    lines = ''.join(line_html(line) for line in item['description'])
    description = f'\n              <span class="item-description" hidden>{lines}</span>' if lines else ''
    return f'''          <li class="reveal">
            <a class="item-card" href="{escape(item['url'])}" target="_blank" rel="noopener noreferrer">
              <img class="item-image" src="images/gallery/{item['file']}" alt="" width="{item['width']}" height="{item['height']}" loading="lazy">
              <span class="item-caption">
                <span class="item-name">{to_html(item['name'])}</span>{tag}
              </span>{description}
            </a>
          </li>'''


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else EXCEL
    try:
        book = zipfile.ZipFile(source)
    except PermissionError:
        sys.exit('Excelのファイルを読めません。Excelを閉じてから、もう一度実行してください。')

    rows, images = read_rows(book), read_images(book)
    items = {code: [] for code in PAGES}
    warnings, used = [], set()
    IMAGE_DIR.mkdir(exist_ok=True)

    for number in sorted(rows):
        row = rows[number]
        name, url = row.get('D', ''), row.get('F', '')
        if number == 1 or not (name or url):
            continue
        post = parse_post(url)
        if not name or not post or number not in images:
            warnings.append(f'{number}行目：商品名・投稿URL（/p/の形）・写真のどれかが足りないため、載せていません')
            continue

        category = row.get('C', '').lower()
        if category not in PAGES:
            category = guess_category(name)
            warnings.append(f'{number}行目「{name}」：カテゴリが空欄か不明なため {category} にしました')

        description = clean_description(row.get('E', ''))
        if len(''.join(description)) == 1:
            warnings.append(f'{number}行目「{name}」：説明が1文字だけのため、説明なしにしました')
            description = []

        link, posted = post
        base = f'{posted:%y}-{posted.month}-{posted.day}-{category}'
        file, count = f'{base}.webp', 2
        while file in used:  # 同じ日・同じカテゴリの投稿が複数あるとき
            file, count = f'{base}-{count}.webp', count + 1
        used.add(file)

        picture = Image.open(io.BytesIO(images[number])).convert('RGB')
        picture.thumbnail((MAX_SIZE, MAX_SIZE))
        picture.save(IMAGE_DIR / file, 'WEBP', quality=QUALITY)
        items[category].append({
            'name': clean_name(name, category),
            # タグ（定番・春など）はシフォンケーキのページだけに出す
            'tag': (row.get('G') or DEFAULT_TAG) if category == 'chi' else '',
            'description': description, 'url': link,
            'file': file, 'width': picture.width, 'height': picture.height,
        })

    for category, page in PAGES.items():
        path = ROOT / page
        cards = '\n'.join(card_html(item) for item in items[category])
        html, replaced = re.subn(
            r'(<!-- gallery:start[^>]*-->\n).*?([ ]*<!-- gallery:end -->)',
            lambda m: f'{m[1]}{cards}\n{m[2]}', path.read_text(encoding='utf-8'), flags=re.S)
        if replaced != 1:
            sys.exit(f'{page} に gallery:start / gallery:end の目印が見つかりません')
        path.write_text(html, encoding='utf-8', newline='\n')
        print(f'{page}：{len(items[category])}件')

    for unused in sorted(p.name for p in IMAGE_DIR.glob('*.webp') if p.name not in used):
        warnings.append(f'images/gallery/{unused}：今のExcelでは使っていない写真です')
    print('\n'.join(warnings))


if __name__ == '__main__':
    main()
