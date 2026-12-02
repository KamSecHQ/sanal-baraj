"""twin/config.py içindeki bütün varsayımları açıklamalarıyla data/varsayimlar.json dosyasına yazar.

3B dijital ikizin "Veri ve kaynaklar" penceresi bunu okur; böylece arayüzdeki varsayım listesi kodla hep aynıdır.
Kullanım: .venv/bin/python scripts/varsayimlar.py
"""
import ast
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = (ROOT / "twin" / "config.py").read_text(encoding="utf-8").splitlines()
tree = ast.parse("\n".join(src))
out, section = [], ""
for node in tree.body:
    if not isinstance(node, ast.Assign) or not isinstance(node.targets[0], ast.Name):
        continue
    name = node.targets[0].id
    if not name.isupper() or name.endswith("_DIR") or name == "ROOT":
        continue
    # bölüm başlığı ve üstteki yorum satırları
    i, notes = node.lineno - 2, []
    while i >= 0 and src[i].lstrip().startswith("#"):
        t = src[i].strip().lstrip("#").strip()
        if t.startswith("---"):
            section = section or t.strip("- ")
            break
        notes.insert(0, t)
        i -= 1
    for j in range(node.lineno - 2, -1, -1):
        if src[j].strip().startswith("# ---"):
            section = src[j].strip().lstrip("#").strip().strip("-").strip()
            break
    line = src[node.end_lineno - 1]
    inline = line.split("#", 1)[1].strip() if "#" in line and not line.strip().startswith("#") else ""
    try:
        val = ast.literal_eval(node.value)
    except Exception:
        val = ast.get_source_segment("\n".join(src), node.value)
    note = " ".join(notes + ([inline] if inline else []))
    out.append({"ad": name, "bolum": section, "deger": val, "aciklama": note,
                "tahmin": "tahmin" in note.lower()})
(ROOT / "data" / "varsayimlar.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
print(f"{len(out)} varsayım yazıldı; {sum(o['tahmin'] for o in out)} tanesi tahmin olarak işaretli")
