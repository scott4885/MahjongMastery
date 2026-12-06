"""Turn page 1 of a PDF into a PNG of a given pixel width.  python tools/pdf-to-png.py <pdf> <png> <width_px>"""
import sys
import pymupdf

pdf, png, width = sys.argv[1], sys.argv[2], int(sys.argv[3])
page = pymupdf.open(pdf)[0]
zoom = width / page.rect.width
page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False).save(png)
