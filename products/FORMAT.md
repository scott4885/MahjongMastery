# Product source format

Every guide is one Markdown file in `products/src/`. `tools/build-products.mjs` turns each
file into a PDF and an HTML reading page. Write only what this format supports.

## Front matter (required, at the very top)

```
---
title: Mahjong 101
subtitle: American Mahjong Made Simple
kind: guide            # guide | worksheet
---
```

`kind: worksheet` is for one-to-four page printables: no cover page, no contents page.

## Structure

- `# ` is not used in the body. The title comes from the front matter.
- `## ` starts a chapter. Guides: number them, `## Chapter 1: The Tiles`. Each chapter starts on a new page.
- `### ` is a section inside a chapter. Do not go deeper than `###`.
- Normal Markdown: paragraphs, **bold**, *italic*, bullet lists, numbered lists, GFM tables.
- `<!-- pagebreak -->` on its own line forces a new page (worksheets).
- `<!-- snug -->` on its own line tightens the spacing of the chapter it sits in. Use it only when a chapter's last page holds just a few stray lines.

## Tiles

Write tiles as shortcodes. The build draws each one as a tile.

| Shortcode | Tile |
|---|---|
| `[[1B]]` to `[[9B]]` | Bams (bamboo) |
| `[[1C]]` to `[[9C]]` | Craks (characters) |
| `[[1D]]` to `[[9D]]` | Dots |
| `[[N]]` `[[E]]` `[[W]]` `[[S]]` | Winds |
| `[[RD]]` `[[GD]]` `[[SOAP]]` | Red dragon, Green dragon, White dragon (soap) |
| `[[F]]` | Flower |
| `[[J]]` | Joker |
| `[[?]]` | Unknown / face-down tile |

Put a row of tiles on its own line to show a hand or a rack:

```
[[2B]] [[2B]] [[2B]] [[4C]] [[4C]] [[4C]] [[J]] [[6D]] [[6D]] [[6D]] [[6D]] [[8B]] [[8B]] [[F]]
```

Leave a wider gap between groups with a `|`: `[[2B]] [[2B]] [[2B]] | [[4C]] [[4C]] [[4C]]`.
A full American Mahjong hand is exactly 14 tiles. Count every example.

## Callouts

A blockquote whose first words are one of these bold labels becomes a colored box:

```
> **Rule:** Jokers may never be passed during the Charleston.
> **Tip:** ...
> **Common mistake:** ...
> **Try it:** ...
> **House rules vary:** ...
```

## Worksheet lines

- `____` (four or more underscores) becomes a blank line to write on.
- `[ ]` at the start of a list item becomes a tick box.

## Do not

- Do not use images, raw HTML (other than the pagebreak and snug comments), footnotes or links to other files.
- Do not reproduce, paraphrase or closely imitate any hand from any year's National Mah Jongg League card.
  Example hands must be invented for teaching and must be labelled as examples that are not on the card.
- Do not state statistics, win rates, testimonials, credentials or guarantees.
- Do not use em dashes.
