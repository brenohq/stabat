#!/usr/bin/env python3
"""Publica arranjos do MuseScore no site stabat.

Para cada arranjo listado em tools/arranjos.json:
  1. exporta a grade em MusicXML e as posições dos compassos (.mpos, já com ritornelos);
  2. gera uma partitura por parte (--score-parts), copia para ela a configuração de som
     (Muse Sounds) do original e exporta o áudio em WAV, mas **só das partes que mudaram**:
     cada parte tem uma impressão digital (o .mscx dela + o som dela) e o áudio sem perdas
     (FLAC) fica guardado em tools/.cache/<id>/partes/;
  3. mistura no Python, com todas as partes (as novas e as guardadas): um MP3 mono por parte
     (com o mesmo ganho para todos, para manter o equilíbrio original) e um MP3 "banda sem a
     parte" para a página de estudo;
  4. separa as partes do MusicXML e grava arranjos/<id>/meta.json e arranjos/index.json;
  5. exporta o PDF de cada parte (o mesmo de "Exportar → Partes" do MuseScore) em
     arranjos/<id>/pdf/<parte>.pdf, para o botão "Imprimir partes".

O quarteto (página escondida stabat.com.br/quarteto) é uma coleção à parte: configuração em
tools/quarteto.json, partituras em Scores/quarteto/, dados em arranjos/quarteto/<id>/ e
áudio guardado em tools/.cache/quarteto/<id>/.

Uso:
  python3 tools/publicar.py            # todos (pula o áudio se o .mscz não mudou)
  python3 tools/publicar.py --quarteto noite-feliz  # um arranjo do quarteto
  python3 tools/publicar.py apt chuva  # só alguns
  python3 tools/publicar.py --forcar   # renderiza o áudio de todas as partes de novo
                                       # (ex.: depois de atualizar o MuseScore ou o Muse Sounds)
"""
import argparse, base64, copy, hashlib, io, json, os, re, shutil, subprocess, sys, zipfile
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from fractions import Fraction
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "arranjos"
CACHE = ROOT / "tools" / ".cache"
SCORES = Path.home() / "Documents" / "MuseScore4" / "Scores"
# coleções: configuração, pasta das partituras, pasta publicada e cache de áudio
COLLECTIONS = {
    "banda": {"conf": ROOT / "tools" / "arranjos.json", "scores": SCORES / "banda", "out": OUT, "cache": CACHE},
    "quarteto": {"conf": ROOT / "tools" / "quarteto.json", "scores": SCORES / "quarteto", "out": OUT / "quarteto", "cache": CACHE / "quarteto"},
}
MSCORE_CANDIDATES = [Path.home() / ".local/opt/musescore/MuseScore-Studio.AppImage", Path("/usr/bin/mscore4portable"), Path("/usr/bin/mscore")]
SR = 44100
MP3_PARTE = "80k"
MP3_BANDA = "96k"
# arranjos longos podem pedir "taxa" (Hz) menor no arranjos.json: o site decodifica as 18 partes nessa
# taxa (menos memória no celular) e os MP3 saem nela (MPEG-2: 22050 Hz aceita até 160k)
MP3_LEVE = {"parte": "64k", "banda": "80k"}
# mude quando o jeito de renderizar mudar: invalida o áudio guardado de todas as partes
RENDER_VERSION = 1


def log(*a):
    print(*a, flush=True)


def mscore():
    for c in MSCORE_CANDIDATES:
        if c.exists():
            return str(c)
    sys.exit("MuseScore não encontrado")


def run_mscore(args, cwd, capture=False):
    env = dict(os.environ, QT_QPA_PLATFORM="offscreen")
    r = subprocess.run([mscore(), *args], cwd=cwd, env=env, stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=3600)
    return r.stdout if capture else None


def slug(s):
    s = s.lower()
    for a, b in [("á", "a"), ("à", "a"), ("â", "a"), ("ã", "a"), ("é", "e"), ("ê", "e"), ("í", "i"), ("ó", "o"), ("ô", "o"), ("õ", "o"), ("ú", "u"), ("ç", "c")]:
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


# ---------------------------------------------------------------- áudio

def read_wav_mono(path):
    """Decodifica qualquer WAV (o MuseScore grava float 32) para mono float32 a 44,1 kHz."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                       stdout=subprocess.PIPE, check=True)
    return np.frombuffer(r.stdout, dtype="<f4").copy()


def encode_mp3(signal, path, bitrate, rate=None):
    """MP3 mono; com rate, reamostra a saída para essa taxa."""
    pcm = (np.clip(signal, -1, 1) * 32767).astype("<i2").tobytes()
    out_rate = ["-ar", str(rate)] if rate else []
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    *out_rate, "-codec:a", "libmp3lame", "-b:a", bitrate, str(path)], input=pcm, check=True)


def part_hash(mscx: bytes, tracks) -> str:
    """Impressão digital do áudio de uma parte: as notas (o .mscx da parte, que já traz andamentos
    e ritornelos) e a configuração de som (Muse Sounds) dela."""
    h = hashlib.sha256()
    h.update(f"v{RENDER_VERSION}/{SR}\n".encode())
    h.update(mscx)
    h.update(json.dumps(tracks, sort_keys=True).encode())
    return h.hexdigest()


def changed_parts(hashes, cached, have):
    """Partes a renderizar: as novas, as que mudaram e as sem áudio guardado.
    hashes/cached: {slug: hash} (atual / da última renderização); have: slugs com FLAC."""
    return [sl for sl, h in hashes.items() if cached.get(sl) != h or sl not in have]


def prepare_parts(mscz, work):
    """Uma partitura por parte (com o som só daquela parte). Devolve, na ordem da grade,
    [{"name", "mscz", "hash"}]."""
    raw = run_mscore(["--score-parts", str(mscz)], cwd=work, capture=True)
    data = json.loads(raw[raw.index(b"{"):])
    with zipfile.ZipFile(mscz) as z:
        audio = json.loads(z.read("audiosettings.json"))
    out = []
    for i, (name, b64) in enumerate(zip(data["parts"], data["partsBin"])):
        src = zipfile.ZipFile(io.BytesIO(base64.b64decode(b64)))
        mscx_name = next(n for n in src.namelist() if n.endswith(".mscx") and "/" not in n)
        mscx = src.read(mscx_name)
        part_id = re.search(r'<Part id="(\d+)"', mscx.decode()).group(1)
        a = copy.deepcopy(audio)
        a["tracks"] = [t for t in audio["tracks"] if t.get("partId") == part_id]
        if not a["tracks"]:
            log(f"   ! sem configuração de som para {name} (partId {part_id})")
        pm = work / f"parte{i:02d}.mscz"
        with zipfile.ZipFile(pm, "w", zipfile.ZIP_DEFLATED) as dst:
            for n in src.namelist():
                if n != "audiosettings.json":
                    dst.writestr(n, src.read(n))
            dst.writestr("audiosettings.json", json.dumps(a, indent=4))
        out.append({"name": name, "mscz": pm, "hash": part_hash(mscx, a["tracks"])})
    return out


def render_parts(parts, work, store):
    """Renderiza com Muse Sounds só as partes pedidas ([(slug, mscz)]) e guarda cada uma em
    store/<slug>.flac (sem perdas, mono, 24 bits)."""
    job = [{"in": pm.name, "out": f"{sl}.wav"} for sl, pm in parts]
    (work / "job.json").write_text(json.dumps(job, indent=1))
    run_mscore(["-j", "job.json"], cwd=work)
    missing = [j["out"] for j in job if not (work / j["out"]).exists()]
    if missing:
        sys.exit(f"MuseScore não gerou: {missing}")
    store.mkdir(parents=True, exist_ok=True)
    for sl, _ in parts:
        wav = work / f"{sl}.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ac", "1", "-ar", str(SR),
                        "-sample_fmt", "s32", "-bits_per_raw_sample", "24", str(store / f"{sl}.flac")], check=True)
        wav.unlink()


def build_audio(sources, dest, slugs, rate=None):
    sigs = [read_wav_mono(w) for w in sources]
    n = max(len(s) for s in sigs)
    sigs = [np.pad(s, (0, n - len(s))) for s in sigs]
    total = np.sum(sigs, axis=0)
    peak = float(np.max(np.abs(total))) or 1.0
    gain = 0.89 / peak  # ~ -1 dBFS no tutti; mesmo ganho em todos os arquivos
    log(f"   pico do tutti {20*np.log10(peak):+.1f} dB → ganho {20*np.log10(gain):+.1f} dB")
    dest.mkdir(parents=True, exist_ok=True)
    for f in dest.glob("*.mp3"):
        f.unlink()
    banda = MP3_LEVE["banda"] if rate else MP3_BANDA
    for s, sl in zip(sigs, slugs):
        encode_mp3(s * gain, dest / f"{sl}.mp3", MP3_LEVE["parte"] if rate else MP3_PARTE, rate)
        encode_mp3((total - s) * gain, dest / f"sem-{sl}.mp3", banda, rate)
    # a banda toda num arquivo só: o site começa por ele e só baixa as partes se o músico mexer no mixer
    encode_mp3(total * gain, dest / "tutti.mp3", banda, rate)
    return n / SR


def audio_sizes(audio_dir):
    """Tamanho (bytes) de cada MP3 publicado, para o site dizer quanto vai baixar."""
    return {f.name: f.stat().st_size for f in sorted(Path(audio_dir).glob("*.mp3"))}


# ---------------------------------------------------------------- partitura

def measure_lengths(part):
    """Duração real de cada compasso em semínimas (considera anacruse)."""
    out, div = [], 1
    for m in part.findall("measure"):
        d = m.find("attributes/divisions")
        if d is not None:
            div = int(d.text)
        pos = mx = 0
        for el in m:
            if el.tag == "note":
                if el.find("chord") is None:
                    dur = el.find("duration")
                    pos += int(dur.text) if dur is not None else 0
            elif el.tag == "backup":
                pos -= int(el.find("duration").text)
            elif el.tag == "forward":
                pos += int(el.find("duration").text)
            mx = max(mx, pos)
        out.append(mx / div)
    return out


# ordem dos filhos de <barline> no MusicXML
BARLINE_ORDER = ["bar-style", "footnote", "level", "wavy-line", "segno", "coda", "fermata", "ending", "repeat"]


def copy_endings(m0, m2):
    """Chaves de volta (1ª/2ª) só vêm na 1ª pauta: copia para o compasso m2 de outra parte."""
    for b0 in m0.findall("barline"):
        endings = b0.findall("ending")
        if not endings:
            continue
        loc = b0.get("location", "right")
        b2 = next((b for b in m2.findall("barline") if b.get("location", "right") == loc), None)
        if b2 is None:
            b2 = ET.Element("barline", {"location": loc})
            if loc == "left":  # depois de <print>/<attributes>, antes das notas
                idx = next((k for k, el in enumerate(m2) if el.tag not in ("print", "attributes")), len(m2))
                m2.insert(idx, b2)
            else:
                m2.append(b2)
        if b2.find("ending") is not None:
            continue
        for e in endings:
            e2 = copy.deepcopy(e)
            pos = BARLINE_ORDER.index("ending")
            idx = next((k for k, el in enumerate(b2) if el.tag in BARLINE_ORDER[pos + 1 :]), len(b2))
            b2.insert(idx, e2)


# saltos e marcas que valem para a banda toda (o MuseScore só exporta na 1ª pauta)
JUMP_SOUNDS = {"segno", "coda", "tocoda", "dalsegno", "dacapo", "fine"}
REHEARSAL_LABEL = re.compile(r"\S{1,3}")  # "A", "B2", "12": letra de ensaio de verdade


def is_system_direction(dr):
    """Indicação da partitura inteira: ensaio, andamento, texto de sistema, segno/coda e saltos."""
    snd = dr.find("sound")
    return (
        dr.get("system") == "only-top"
        or dr.find("direction-type/rehearsal") is not None
        or (snd is not None and ("tempo" in snd.attrib or JUMP_SOUNDS & set(snd.attrib)))
    )


def clean_words(root):
    """O MuseScore às vezes exporta a formatação como texto ("<b>Fine</b>"): vira negrito de verdade."""
    for w in root.iter("words"):
        t = w.text or ""
        if "<" not in t:
            continue
        if re.search(r"<b>", t):
            w.set("font-weight", "bold")
        w.text = re.sub(r"<[^>]+>", "", t)


SMUFL_SIGNS = {"\ue047": "segno", "\ue048": "coda"}
# notas de metrônomo do SMuFL (o MuseScore exporta "Moderato (♩ = 108)" como três textos)
SMUFL_NOTES = {"\ueca2": "whole", "\ueca3": "half", "\ueca5": "quarter", "\ueca7": "eighth", "\ueca9": "16th"}
SMUFL_DOT = "\uecb7"
UNICODE_NOTES = {"half": "\U0001D15E", "quarter": "\u2669", "eighth": "\u266A"}


def metronome_words(dt):
    """Texto com nota de metrônomo seguido de "= 108" vira <metronome>, que o Verovio desenha com a
    nota de verdade; sem o "=" depois, a nota vira o símbolo Unicode."""
    for w in list(dt):
        t = (w.text or "").strip() if w.tag == "words" else ""
        unit = SMUFL_NOTES.get(t.rstrip(SMUFL_DOT)) if t else None
        if not unit:
            continue
        kids = list(dt)
        nxt = kids[kids.index(w) + 1] if kids.index(w) + 1 < len(kids) else None
        m = re.match(r"\s*=\s*(.+)", nxt.text or "") if nxt is not None and nxt.tag == "words" else None
        if not m:
            w.text = UNICODE_NOTES.get(unit, "") + ("." if t.endswith(SMUFL_DOT) else "")
            continue
        met = ET.Element("metronome", {"parentheses": "no"})
        ET.SubElement(met, "beat-unit").text = unit
        if t.endswith(SMUFL_DOT):
            ET.SubElement(met, "beat-unit-dot")
        ET.SubElement(met, "per-minute").text = m.group(1).strip()
        idx = kids.index(w)
        dt.remove(w)
        dt.remove(nxt)
        dt.insert(idx, met)


def symbol_words(root):
    """Texto de pauta que é só o símbolo do segno/coda (glifo SMuFL, que o Verovio não desenha num
    texto) vira o símbolo de verdade. Sem <sound>: é aviso da pauta, não salto."""
    for dt in root.iter("direction-type"):
        metronome_words(dt)
        for idx, w in enumerate(list(dt)):
            sign = SMUFL_SIGNS.get((w.text or "").strip()) if w.tag == "words" else None
            if sign:
                attrs = {k: v for k, v in w.attrib.items() if k.startswith(("default-", "relative-"))}
                dt.remove(w)
                dt.insert(idx, ET.Element(sign, attrs))


def text_rehearsals(root):
    """Marca de ensaio com frase ("Todos cantam sem tocar") vira texto em negrito: não é seção
    (sem botão nem caixa) e o Verovio só desenharia a 1ª linha dentro de uma caixa."""
    for dt in root.iter("direction-type"):
        rs = dt.findall("rehearsal")
        if not rs:
            continue
        lines = [ln.strip() for r in rs for ln in (r.text or "").splitlines()]
        lines = [ln for ln in lines if ln]
        if len(lines) == 1 and REHEARSAL_LABEL.fullmatch(lines[0]):
            continue
        attrs = {k: v for k, v in rs[0].attrib.items() if k in ("default-x", "default-y", "relative-x", "relative-y", "font-size")}
        w = ET.Element("words", attrs | {"font-weight": "bold", "font-style": "normal"})
        w.text = "\n".join(lines)
        idx = list(dt).index(rs[0])
        for r in rs:
            dt.remove(r)
        dt.insert(idx, w)


def normalize_score(root):
    clean_words(root)
    symbol_words(root)
    text_rehearsals(root)


def _step(pos, el):
    """Avança a posição (em divisões) depois do elemento el de um compasso."""
    if el.tag == "note" and el.find("chord") is None and el.find("grace") is None:
        return pos + int(el.findtext("duration") or 0)
    if el.tag == "backup":
        return pos - int(el.findtext("duration"))
    if el.tag == "forward":
        return pos + int(el.findtext("duration"))
    return pos


def directions_with_pos(measure, div):
    """[(direction, posição em semínimas)] de um compasso."""
    out, pos = [], 0
    for el in measure:
        if el.tag == "direction":
            out.append((el, Fraction(pos, div)))
        pos = _step(pos, el)
    return out


def insert_at(measure, el, q, div):
    """Põe el no compasso na posição q (semínimas), antes da nota que começa ali (ou no fim)."""
    target, pos = q * div, 0
    for idx, c in enumerate(list(measure)):
        starts = (c.tag == "note" and c.find("chord") is None) or c.tag in ("backup", "forward") \
            or (c.tag == "barline" and c.get("location", "right") == "right")
        if starts and pos >= target:
            measure.insert(idx, el)
            return
        pos = _step(pos, c)
    measure.append(el)


def part_divisions(part):
    """Divisões vigentes em cada compasso da parte."""
    out, div = [], 1
    for m in part.findall("measure"):
        d = m.find("attributes/divisions")
        if d is not None:
            div = int(d.text)
        out.append(div)
    return out


def split_parts(score_xml, dest):
    """Uma MusicXML por parte. Devolve a partitura já arrumada (normalize_score) para a grade."""
    tree = ET.parse(score_xml)
    root = tree.getroot()
    normalize_score(root)
    sparts = root.find("part-list").findall("score-part")
    parts = root.findall("part")
    first = parts[0]
    first_divs = part_divisions(first)
    dest.mkdir(parents=True, exist_ok=True)
    for f in dest.glob("*.musicxml"):
        f.unlink()
    out = []
    for i, (sp, p) in enumerate(zip(sparts, parts)):
        r2 = copy.deepcopy(root)
        pl2 = r2.find("part-list")
        for x in list(pl2):
            pl2.remove(x)
        pl2.append(copy.deepcopy(sp))
        for x in r2.findall("part"):
            r2.remove(x)
        p2 = copy.deepcopy(p)
        r2.append(p2)
        if i > 0:  # ensaio, andamento, textos de sistema e saltos só existem na 1ª pauta
            divs = part_divisions(p2)
            for m0, m2, d0, d2 in zip(first.findall("measure"), p2.findall("measure"), first_divs, divs):
                for dr, q in directions_with_pos(m0, d0):
                    if is_system_direction(dr):
                        insert_at(m2, copy.deepcopy(dr), q, d2)
                copy_endings(m0, m2)
        name = sp.findtext("part-name")
        sl = slug(name)
        ET.ElementTree(r2).write(dest / f"{sl}.musicxml", encoding="UTF-8", xml_declaration=True)
        out.append({"id": sl, "name": name, "index": i})
    return root, first, out


def parse_mpos(path, nmeasures, measure_q, sigs, duration):
    ev = [(int(e.get("elid")), int(e.get("position"))) for e in ET.parse(path).getroot().iter("event")]
    ev.sort(key=lambda x: x[1])
    timeline = []
    for k, (m, t) in enumerate(ev):
        if k + 1 < len(ev):
            end = ev[k + 1][1]
        else:  # último compasso: estima pela duração em semínimas e o andamento do anterior
            if k > 0:
                pm, pt = ev[k - 1]
                qms = (t - pt) / max(measure_q[pm], 0.25)
            else:
                qms = 500
            end = min(int(duration * 1000), int(t + qms * measure_q[m]))
        num, den = sigs[m]
        beats = max(1, round(measure_q[m] / (4 / den)))
        if den == 8 and num % 3 == 0 and num > 3:  # 6/8, 9/8, 12/8: pulso na semínima pontuada
            beats = max(1, round(measure_q[m] / 1.5))
        timeline.append({"m": m, "t": t, "end": end, "beats": beats})
    assert max(x["m"] for x in timeline) < nmeasures
    return timeline


def initial_tempo(part, default=120.0):
    """Andamento inicial: no 1º compasso com andamento, vale a última marca (como no MuseScore, em que
    "Andante" e "♩ = 90" no mesmo ponto tocam a 90)."""
    for m in part.findall("measure"):
        tempos = [float(s.get("tempo")) for s in m.iter("sound") if s.get("tempo")]
        if tempos:
            return tempos[-1]
    return default


def time_signatures(part):
    sigs, cur = [], (4, 4)
    for m in part.findall("measure"):
        t = m.find("attributes/time")
        if t is not None:
            cur = (int(t.findtext("beats")), int(t.findtext("beat-type")))
        sigs.append(cur)
    return sigs


# ---------------------------------------------------------------- PDF

def pdf_targets(files, slugs):
    """Arquivos que o MuseScore gerou ("Trompete Sib 1.pdf") → {slug: arquivo}, na ordem da grade.
    Falha se faltar ou sobrar parte."""
    by_slug = {slug(Path(f).stem): f for f in files}
    if sorted(by_slug) != sorted(slugs):
        sys.exit(f"PDFs das partes não batem com a grade: {sorted(by_slug)} ≠ {sorted(slugs)}")
    return {sl: by_slug[sl] for sl in slugs}


def export_pdfs(digest, work, dest, slugs, force):
    """PDF de cada parte, com o layout das partes do MuseScore. Só refaz se o .mscz mudou
    (o PDF leva a data de criação: refazer sempre mudaria os arquivos a cada publicação)."""
    stamp = work / "pdf.sha"
    out = dest / "pdf"
    have = {f.stem for f in out.glob("*.pdf")}
    if not force and stamp.exists() and stamp.read_text() == digest and have == set(slugs):
        log("   PDFs em dia")
        return
    tmp = work / "pdf"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir()
    (work / "pdf-job.json").write_text(json.dumps([{"in": "fonte.mscz", "out": [["pdf/", ".pdf"]]}]))
    run_mscore(["-j", "pdf-job.json"], cwd=work)
    targets = pdf_targets([f.name for f in tmp.glob("*.pdf")], slugs)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    for sl, f in targets.items():
        shutil.move(tmp / f, out / f"{sl}.pdf")
    tmp.rmdir()
    stamp.write_text(digest)
    log(f"   PDFs: {len(targets)} partes")


# ---------------------------------------------------------------- principal

def audio_stamp(digest, rate):
    """O que o áudio publicado reflete: a partitura e, se houver, a taxa pedida."""
    return f"{digest}@{rate}" if rate else digest


def first_published(old_meta, cfg, today=None):
    """Dia (Brasília, "AAAA-MM-DD") da primeira publicação: o selo "novo" da home conta a partir dele.
    Republicar mantém a data do meta.json anterior; "publicado" no arranjos.json corrige à mão."""
    if cfg.get("publicado"):
        return cfg["publicado"]
    if old_meta.get("published"):
        return old_meta["published"]
    today = today or datetime.now(timezone(timedelta(hours=-3))).date()
    return today.isoformat()


def version(digest, rate):
    """Muda quando a partitura ou a taxa mudam (o site usa para invalidar o cache dos MP3)."""
    return digest[:10] if not rate else hashlib.sha256(audio_stamp(digest, rate).encode()).hexdigest()[:10]


def update_audio(mscz, digest, work, dest, slugs, force, rate=None):
    """Renderiza só as partes que mudaram e refaz a mistura com todas. Devolve a duração (s)."""
    stamp = work / "audio.sha"
    meta_old = json.loads((dest / "meta.json").read_text()) if (dest / "meta.json").exists() else {}
    audio_ok = (dest / "audio" / "tutti.mp3").exists() and meta_old.get("duration")
    rate_ok = meta_old.get("sampleRate") == rate
    if not force and audio_ok and rate_ok and stamp.exists() and stamp.read_text() == audio_stamp(digest, rate):
        log("   áudio em dia (partitura não mudou)")
        return meta_old["duration"]

    parts = prepare_parts(mscz, work)
    names = [p["name"] for p in parts]
    if [slug(n) for n in names] != slugs:
        sys.exit(f"ordem das partes difere entre MusicXML e MuseScore: {names}")
    store = work / "partes"
    index_path = store / "partes.json"
    cached = {} if force or not index_path.exists() else json.loads(index_path.read_text())
    hashes = {sl: p["hash"] for sl, p in zip(slugs, parts)}
    have = {f.stem for f in store.glob("*.flac")}
    todo = changed_parts(hashes, cached, have)

    if todo:
        nomes = ", ".join(n for sl, n in zip(slugs, names) if sl in todo)
        log(f"   renderizando {len(todo)} de {len(slugs)} partes com Muse Sounds: {nomes}")
        render_parts([(sl, p["mscz"]) for sl, p in zip(slugs, parts) if sl in todo], work, store)
    else:
        log("   nenhuma parte mudou de som (só layout/texto)")
    for p in parts:
        p["mscz"].unlink()
    for f in store.glob("*.flac"):  # partes que saíram do arranjo
        if f.stem not in hashes:
            f.unlink()
    index_path.write_text(json.dumps(hashes, indent=1))

    if todo or not audio_ok or not rate_ok:
        taxa = f" a {rate} Hz" if rate else ""
        log(f"   mixando a banda inteira{taxa} (MP3 de cada parte e \"sem a parte\")")
        duration = build_audio([store / f"{sl}.flac" for sl in slugs], dest / "audio", slugs, rate)
    else:
        duration = meta_old["duration"]
    stamp.write_text(audio_stamp(digest, rate))
    return duration


def publish(cfg, force, col=COLLECTIONS["banda"]):
    aid = cfg["id"]
    src = col["scores"] / cfg["arquivo"]
    log(f"== {aid}: {src.name}")
    work = col["cache"] / aid
    work.mkdir(parents=True, exist_ok=True)
    mscz = work / "fonte.mscz"
    shutil.copyfile(src, mscz)
    digest = sha(mscz)
    dest = col["out"] / aid
    dest.mkdir(parents=True, exist_ok=True)

    run_mscore(["-o", "score.musicxml", "fonte.mscz"], cwd=work)
    run_mscore(["-o", "score.mpos", "fonte.mscz"], cwd=work)
    root, first, parts = split_parts(work / "score.musicxml", dest / "parts")
    ET.ElementTree(root).write(dest / "score.musicxml", encoding="UTF-8", xml_declaration=True)
    slugs = [p["id"] for p in parts]

    rate = cfg.get("taxa")
    duration = update_audio(mscz, digest, work, dest, slugs, force, rate)
    export_pdfs(digest, work, dest, slugs, force)
    sigs = time_signatures(first)
    mq = measure_lengths(first)
    timeline = parse_mpos(work / "score.mpos", len(mq), mq, sigs, duration)
    tempo = initial_tempo(first)
    marks = [{"m": i, "label": r.text} for i, m in enumerate(first.findall("measure")) for r in m.iter("rehearsal")]
    grid = [[1 if any(n.find("rest") is None for n in m.findall("note")) else 0 for m in p.findall("measure")] for p in root.findall("part")]
    num, den = sigs[0]
    meta_path = dest / "meta.json"
    old = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    meta = {
        "id": aid, "title": cfg["titulo"], "subtitle": cfg.get("subtitulo", ""), "hue": cfg.get("cor"),
        "tempo": round(tempo), "time": f"{num}/{den}", "measures": len(mq), "duration": round(duration, 3),
        "marks": marks, "parts": parts, "timeline": timeline, "grid": grid, "version": version(digest, rate),
        "published": first_published(old, cfg),
    }
    if rate:
        meta["sampleRate"] = rate
    meta["audio"] = audio_sizes(dest / "audio")
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")))
    log(f"   ok: {len(parts)} partes, {len(mq)} compassos, {len(timeline)} compassos tocados, {duration:.1f}s")
    return meta


def check_ids(conf, col):
    """Um arranjo da banda não pode se chamar como a pasta de outra coleção (arranjos/quarteto/)."""
    if col["out"] != OUT:
        return
    reserved = {c["out"].name for c in COLLECTIONS.values() if c["out"].parent == OUT}
    bad = [c["id"] for c in conf if c["id"] in reserved]
    if bad:
        sys.exit(f"id reservado para outra coleção: {', '.join(bad)}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--forcar", action="store_true")
    ap.add_argument("--quarteto", action="store_true", help="publica arranjos do quarteto (tools/quarteto.json)")
    a = ap.parse_args()
    col = COLLECTIONS["quarteto" if a.quarteto else "banda"]
    conf = json.loads(col["conf"].read_text())
    check_ids(conf, col)
    for c in conf:
        if not a.ids or c["id"] in a.ids:
            publish(c, a.forcar, col)
    # índice com todos os arranjos já publicados, na ordem do arquivo de configuração
    index = []
    for c in conf:
        mp = col["out"] / c["id"] / "meta.json"
        if mp.exists():
            m = json.loads(mp.read_text())
            index.append({k: m[k] for k in ("id", "title", "subtitle", "hue", "tempo", "time", "measures", "duration", "version")} | {"published": m.get("published"), "nparts": len(m["parts"])})
    col["out"].mkdir(parents=True, exist_ok=True)
    (col["out"] / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1))
    log(f"índice: {len(index)} arranjos")


if __name__ == "__main__":
    main()
