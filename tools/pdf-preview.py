"""Render PDF pages to PNG for a visual check.  python tools/pdf-preview.py <pdf> <outdir> [pages e.g. 1,3,5]"""
import sys, os, fitz
pdf, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
doc = fitz.open(pdf)
pages = [int(p) for p in sys.argv[3].split(",")] if len(sys.argv) > 3 else range(1, len(doc) + 1)
name = os.path.splitext(os.path.basename(pdf))[0]
for p in pages:
    if 1 <= p <= len(doc):
        doc[p - 1].get_pixmap(dpi=70).save(os.path.join(out, f"{name}-p{p}.png"))
print(f"{name}: {len(doc)} pages")
