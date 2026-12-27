"""Draw Things(로컬 HTTP API)로 텍스처를 만들고, 타일링되게 다듬고, 검사한다.

  gen [이름...]   없는 것만(이름을 주면 그것만 다시) 생성
  post            원본(textures-src)에서 결과물만 다시 만든다
  check           생성 기록·재현성·이음매 검사
"""
import base64, hashlib, io, json, sys, time, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'textures-src', ROOT / 'public/textures'
LOG = SRC / 'provenance.json'
API = 'http://localhost:7860/sdapi/v1/txt2img'
SIZE, STEPS = 512, 10
SEAM_MAX = 1.0  # 이음매 변화량 / 내부 변화량의 99백분위

BASE = ('Seamless tileable texture filling the whole frame edge to edge, flat orthographic view, '
        'even diffuse light, no cast shadows, no perspective, no border, no text, '
        'warm stylized hand-painted 3D game texture, soft painterly detail. ')
CARD = ('Single game foliage sprite centered on a pure solid black background, evenly lit, no shadow, '
        'no text, warm stylized hand-painted look, crisp silhouette. ')

# mode: lattice=반복 격자를 찾아 자름, blend=가장자리를 겹쳐 섞음, card=검은 배경을 투명으로
T = {
    'brick': ('lattice', 'red clay brick wall of a Korean low-rise villa, running bond, thin light grey mortar, slight color variation between bricks'),
    'tile': ('lattice', 'exterior wall of small glossy off-white rectangular ceramic tiles in a straight grid, thin grey grout, slightly aged 1990s Korean commercial building'),
    'stucco': ('blend', 'ivory rough stucco exterior wall, fine sprayed grain, faint weathering'),
    'concrete': ('blend', 'smooth light grey cast concrete wall, faint stains and tiny pores'),
    'granite': ('blend', 'light grey polished granite stone surface, fine salt and pepper speckles'),
    'urethane': ('blend', 'green waterproof urethane painted rooftop floor, matte, faint roller marks and scuffs'),
    'giwa': ('lattice', 'Korean clay roof tiles seen straight from above, regular vertical columns of rounded convex tiles and concave channels, dark blue-grey'),
    'slate': ('lattice', 'corrugated painted metal roofing sheet seen straight on, regular vertical ridges, faded light grey paint, a little rust'),
    'asphalt': ('blend', 'worn dark grey asphalt road surface, fine aggregate'),
    'paver': ('lattice', 'sidewalk of small rectangular interlocking concrete paving blocks, muted brick red and warm grey, regular grid, viewed straight from above'),
    'cement': ('blend', 'old light cement alley pavement viewed from above, hairline cracks, subtle patches'),
    'grass': ('blend', 'short lush green lawn viewed straight from above, soft small blades, gentle variation'),
    'sand': ('blend', 'fine pale golden beach sand viewed straight from above, tiny ripples and a few specks'),
    'rock': ('blend', 'warm grey-beige coastal rock surface, soft layered cracks'),
    'dirt': ('blend', 'packed light brown dirt path viewed straight from above, tiny pebbles'),
    'wood': ('lattice', 'weathered brown wooden planks laid side by side horizontally, straight thin gaps, visible grain'),
    'block': ('lattice', 'grey cement cinder block wall, large blocks in running bond, rough surface'),
    'stonewall': ('blend', 'dry stone wall of rounded grey and brown field stones tightly packed'),
    'bark': ('blend', 'brown tree bark with vertical ridges'),
    'leaf': ('card', 'a dense round cluster of many small fresh green broad leaves'),
    'needle': ('card', 'a dense round tuft of long thin dark green pine needles radiating outward'),
    'blossom': ('card', 'a dense round cluster of many pale pink cherry blossoms'),
}


def prompt(k): return (CARD if T[k][0] == 'card' else BASE) + T[k][1]
def seed(k): return int(hashlib.sha256(k.encode()).hexdigest()[:6], 16)
def sha(b): return hashlib.sha256(b).hexdigest()
def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)


def period(a, axis):
    """축 방향 반복이 가장 잘 맞는 길이(전체의 55~96%)를 찾는다."""
    n = a.shape[axis]
    m = np.moveaxis(a, axis, 0)
    best = min(range(int(n * .55), int(n * .96)), key=lambda s: np.abs(m[s:s + n // 25] - m[:n // 25]).mean())
    return best


def wrap(a, axis, band):
    """끝의 band만큼을 시작 부분과 섞어 이어 붙인다."""
    m = np.moveaxis(a, axis, 0)
    n = m.shape[0] - band
    out = m[:n].copy()
    w = np.linspace(0, 1, band, dtype=np.float32)
    w = (w * w * (3 - 2 * w)).reshape(-1, *[1] * (m.ndim - 1))
    out[:band] = m[n:] * (1 - w) + m[:band] * w
    return np.moveaxis(out, 0, axis)


def level(a):
    """큰 얼룩을 눌러 반복이 덜 보이게 한다."""
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    low = np.asarray(im.resize((4, 4), Image.BOX).resize(im.size, Image.BICUBIC)).astype(np.float32)
    return a - (low - a.mean((0, 1))) * .75


def process(k, raw):
    a, mode = load(io.BytesIO(raw)), T[k][0]
    if mode == 'card':
        v = a.max(2)
        v = v * (150 / max(150 if np.percentile(v, 90) > 150 else np.percentile(v, 90), 1))  # 어두운 잎도 같은 기준으로
        al = ((v - 26) / 46).clip(0, 1)
        rgb = a / np.maximum(al, .35)[..., None]
        fill = (a * al[..., None]).sum((0, 1)) / al.sum()
        rgb = rgb * al[..., None] + fill * (1 - al[..., None])
        im = Image.fromarray(np.dstack([rgb, al * 255]).clip(0, 255).astype(np.uint8), 'RGBA').resize((256, 256), Image.LANCZOS)
    else:
        a = level(a)
        for ax in (0, 1):
            if mode == 'lattice':
                p = period(a, ax)
                band = min(14, a.shape[ax] - p)
                a = wrap(np.take(a, range(p + band), ax), ax, band)
            else:
                a = wrap(a, ax, 110)
        # 이어지는 쪽 픽셀을 둘러 붙이고 크기를 바꿔야 가장자리가 어긋나지 않는다
        (h, w), m = a.shape[:2], 16
        im = Image.fromarray(np.pad(a, ((m, m), (m, m), (0, 0)), 'wrap').clip(0, 255).astype(np.uint8))
        im = im.resize((SIZE, SIZE), Image.LANCZOS, box=(m, m, m + w, m + h))
    b = io.BytesIO()
    im.save(b, 'PNG', optimize=False)
    return b.getvalue()


def seam(p):
    a = load(p)
    r = 0
    for ax in (0, 1):
        m = np.moveaxis(a, ax, 0)
        inner = np.abs(np.diff(m, axis=0)).mean((1, 2))
        r = max(r, np.abs(m[-1] - m[0]).mean() / np.percentile(inner, 99))
    return float(r)


def gen(names):
    SRC.mkdir(exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    log = json.loads(LOG.read_text()) if LOG.exists() else {}
    for k in names or [k for k in T if k not in log or not (SRC / f'{k}.png').exists()]:
        t = time.time()
        body = {'prompt': prompt(k), 'width': SIZE, 'height': SIZE, 'seed': seed(k), 'steps': STEPS}
        q = urllib.request.Request(API, json.dumps(body).encode(), {'Content-Type': 'application/json'})
        d = json.load(urllib.request.urlopen(q, timeout=300))
        raw = base64.b64decode(d['images'][0].split(',')[-1])
        opt = json.load(urllib.request.urlopen('http://localhost:7860/sdapi/v1/options', timeout=30))
        (SRC / f'{k}.png').write_bytes(raw)
        png = process(k, raw)
        (OUT / f'{k}.png').write_bytes(png)
        log[k] = {**body, 'model': opt['model'], 'generator': 'Draw Things', 'raw_sha256': sha(raw), 'sha256': sha(png)}
        LOG.write_text(json.dumps(log, indent=1, ensure_ascii=False))
        print(k, f'{time.time() - t:.0f}s', flush=True)


def post():
    log = json.loads(LOG.read_text())
    for k in log:
        png = process(k, (SRC / f'{k}.png').read_bytes())
        (OUT / f'{k}.png').write_bytes(png)
        log[k]['sha256'] = sha(png)
    LOG.write_text(json.dumps(log, indent=1, ensure_ascii=False))


def check():
    log, bad = json.loads(LOG.read_text()), []
    files = {p.stem for p in OUT.glob('*')}
    if files != set(T): bad.append(f'목록 불일치: {files ^ set(T)}')
    for k in T:
        if k not in log: bad.append(f'{k}: 생성 기록 없음'); continue
        e, raw, out = log[k], (SRC / f'{k}.png').read_bytes(), (OUT / f'{k}.png').read_bytes()
        if e['prompt'] != prompt(k) or e['seed'] != seed(k): bad.append(f'{k}: 프롬프트·시드가 기록과 다름')
        if sha(raw) != e['raw_sha256'] or sha(out) != e['sha256']: bad.append(f'{k}: sha256 불일치')
        if process(k, raw) != out: bad.append(f'{k}: 원본에서 재현되지 않음')
        if T[k][0] == 'card':
            al = np.asarray(Image.open(OUT / f'{k}.png'))[..., 3] / 255
            if not .15 < al.mean() < .9: bad.append(f'{k}: 불투명 비율 {al.mean():.2f}')
        else:
            s = seam(OUT / f'{k}.png')
            print(f'{k:10} seam {s:.2f}')
            if s > SEAM_MAX: bad.append(f'{k}: 이음매 {s:.2f} > {SEAM_MAX}')
    print('\n'.join(bad) or f'텍스처 {len(T)}종 통과')
    sys.exit(bool(bad))


{'gen': lambda: gen(sys.argv[2:]), 'post': post, 'check': check}[sys.argv[1]]()
