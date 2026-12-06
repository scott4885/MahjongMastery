# Mahjong Mastery product audit

Audit date: 2026-12-05. Scope: the five source guides in `content/`, the ten PDFs and four HTML files that were in `courses/dl/`, and the five HTML files that were in `courses/`.

## Read this first

1. **Every paid product teaches rules that are wrong under National Mah Jongg League (NMJL) play.** I found 69 numbered factual errors across seven of the texts, plus repeats of the same errors in the other three (list in section 2). The worst ones would have a beginner play an illegal game or pay the wrong amount: a wall of the wrong length, a second Charleston passed in the wrong direction, jokers used in "runs", a payment table where only the discarder pays, and joker exchange described as a Dallas house rule when it is a standard rule in every NMJL game.
2. **There are two different books for every product, not one book in two formats.** The `content/*.md` sources produce the HTML pages and the `*_guide.pdf` files. The hyphenated PDFs (`mahjong-101.pdf` and so on) are a separate rewrite with different text, and they have no source file in `content/`. The two editions share about 1% of their wording and contradict each other on the rules.
3. **The sales page makes claims the repo cannot support:** "500+ players", "32% average win-rate lift", three named testimonials attached to stock and AI-generated photos, "this week only" urgency on a digital download, and a "win your next 3 games or money back" guarantee.
4. **No PDF contains a single image.** All ten PDFs have zero embedded images. Tiles appear only as tiny Unicode glyphs. For a beginner product about physical tiles and a printed card, this is the largest quality gap.

### Method and limits

- Page counts, sizes, word counts and first-page text were extracted with PyMuPDF (`fitz`), which was installed. `pypdf`, `PyPDF2` and `pdfinfo` were not.
- Rules were checked against the NMJL online store, the Sloperama American mah-jongg FAQ (Tom Sloper, the standard secondary reference), Yellow Mountain Imports' rules page, Wikipedia, and Oh My Mahjong's page on blanks. Links are at the end. The NMJL's own FAQ page returned only an "under construction" note, so no rule here is quoted from NMJL text directly.
- I do not have a 2026 NMJL card. I could not compare the sample hands in the guides against the real card line by line. See section 3.
- **The folder layout changed while this audit was running.** Another session moved `courses/dl/*` to `site/_protected/`, moved `index.html` to `site/index.html`, staged the deletion of `courses/*.html`, and added `src/catalog.js`. File hashes are unchanged by the move. Paths below use the new location, with the old one noted where it matters. I modified nothing.

---

## 1. Inventory

### 1a. Products

| Product | Price | Best current deliverable | Pages | Words in that PDF | Source `.md` words | Other files for the same product |
|---|---|---|---|---|---|---|
| Free Tile Guide | Free | `tile-buying-guide.pdf` | 28 | about 4,960 | 2,119 (`free_tile_guide.md`, which is the older edition, not the source of this PDF) | `free_tile_guide.pdf` (older edition, 30 pp), `courses/free-tile-guide.html` (older edition) |
| Mahjong 101 | $37 | `mahjong-101.pdf` | 47 | about 10,040 | 3,965 (`mahjong_101_guide.md`, older edition) | `mahjong_101_guide.pdf` (older, 49 pp), `mahjong-101.html` (older) |
| Winning Quick | $27 | `winning_quick_guide.pdf` plus `winning-cheat-sheet.pdf` (two different documents) | 39 and 27 | about 2,550 and 2,610 | 2,805 (`winning_quick_guide.md`, source of the 39-page file) | `winning-quick.html` |
| Mahjong 201 | $67 | `mahjong-201.pdf` for prose; only the older edition has the promised scenarios | 41 | about 8,600 | 3,695 (`mahjong_201_guide.md`, older edition) | `mahjong_201_guide.pdf` (older, 41 pp), `mahjong-201.html` (older) |
| Mahjong 301 | $97 | `mahjong-301.pdf` for prose; only the older edition has the promised drills | 41 | about 6,800 | 5,910 (`mahjong_301_guide (1).md`, older edition) | `mahjong_301_guide.pdf` (older, 67 pp), `mahjong-301.html` (older) |
| All Courses Bundle | $159 | No file. Buyers get the four products above. | n/a | n/a | n/a | `src/emails.js` names `mahjong-bundle-149.pdf` and `mahjong-bundle-159.pdf`, which do not exist |

Bundle arithmetic checks out: $37 + $27 + $67 + $97 = $228, so $159 is a $69 (30%) saving as the page states.

"Best" here means the more complete and better designed file. None of them is fit to sell until the errors in section 2 are fixed.

### 1b. Every PDF (all US Letter, all printed from headless Chrome 145)

| File (in `site/_protected/`, was `courses/dl/`) | Pages | Size | Words | Created (UTC) | Near-empty pages | Edition | What it is |
|---|---|---|---|---|---|---|---|
| `free_tile_guide.pdf` | 30 | 316,226 B | about 1,840 | 2026-03-06 02:30 | 4 | A (plain) | Print of `courses/free-tile-guide.html`. Cover reads "BUYING YOUR FIRST MAHJONG TILE SET ... FREE". |
| `tile-buying-guide.pdf` | 28 | 534,638 B | about 4,960 | 2026-03-07 18:50 | 3 | B (designed) | Rewrite. "The Tile Buying Guide: Find Your Perfect Set". Adds a gift guide and red-flags chapter. |
| `mahjong_101_guide.pdf` | 49 | 440,551 B | about 3,480 | 2026-03-06 02:30 | 9 | A | Print of `mahjong-101.html`. Cover prints the price "$37". |
| `mahjong-101.pdf` | 47 | 1,168,918 B | about 10,040 | 2026-03-06 02:49 | 6 | B | Rewrite. "From First Tile to First Win". 22 chapters, walkthrough, quick reference, tracker. |
| `mahjong_201_guide.pdf` | 41 | 400,492 B | about 3,280 | 2026-03-06 02:30 | 4 | A | Print of `mahjong-201.html`. Has 30 rules of thumb and 10 scenarios. Cover prints "$67". |
| `mahjong-201.pdf` | 41 | 594,107 B | about 8,600 | 2026-03-07 18:50 | 6 | B | Rewrite as 18 essay chapters. No rules list, no scenarios. PDF title is "about:blank". |
| `mahjong_301_guide.pdf` | 67 | 602,157 B | about 5,190 | 2026-03-06 02:30 | 7 | A | Print of `mahjong-301.html`. Has 50 rules and 20 drills. Cover prints "$97". |
| `mahjong-301.pdf` | 41 | 575,130 B | about 6,800 | 2026-03-07 18:50 | 9 | B | Rewrite as 18 essay chapters. No rules list, no drills. PDF title is "about:blank". |
| `winning_quick_guide.pdf` | 39 | 360,590 B | about 2,550 | 2026-03-06 02:30 | 6 | A | Print of `winning-quick.html`. The actual "Winning Quick" guide. Cover prints "$27". |
| `winning-cheat-sheet.pdf` | 27 | 543,571 B | about 2,610 | 2026-03-07 18:50 | 9 | B | A different document: a series-wide reference (Charleston, exposure test, pivot, joker rules, tile counts). No 7-day plan. |

Word counts for the PDFs exclude footers and the letter-spaced decorative headings. "Near-empty" means fewer than 45 words on the page.

### 1c. Which files are duplicates or older versions

- **Edition A (older, plain):** `content/*.md` is converted by `generate_courses.js` into `courses/*.html`. The four files in `courses/dl/*.html` were byte-identical to their `courses/*.html` twins (same MD5). The underscore PDFs (`*_guide.pdf`, `free_tile_guide.pdf`) are Chrome prints of those HTML pages (86% to 92% of 5-word phrases match). All were made 2026-03-06 02:30.
- **Edition B (newer, designed):** the hyphenated PDFs, made between 2026-03-06 02:49 and 2026-03-07 18:50. They are rewrites with new prose (about 1% phrase overlap with edition A). **No source file for edition B exists in `content/`.** They cannot be regenerated or corrected from the repo as it stands.
- `mahjong-101.pdf` versus `mahjong_101_guide.pdf`: different books. The first is the newer one.
- `tile-buying-guide.pdf` versus `free_tile_guide.pdf`: different books. The first is the newer one.
- `winning-cheat-sheet.pdf` versus `winning_quick_guide.pdf`: **not versions of each other.** One is the Winning Quick guide, the other is a reference booklet. The old `src/emails.js` emailed the cheat sheet to people who bought "Winning Quick".
- At audit start the repo root also held `mahjong_101_guide.pdf` at 1,168,918 bytes. It was byte-identical to `courses/dl/mahjong-101.pdf` despite the underscore name. It is no longer in the working tree.
- `content/` also holds two copies of an unrelated OpenClaw install guide plus its PDF, and a `deployment_guide.md`. They are not products.

### 1d. The HTML files

| File | Words | What it is |
|---|---|---|
| `courses/free-tile-guide.html` | 2,013 | Edition A tile guide. Linked from the welcome email. Staged for deletion by the other session. |
| `mahjong-101.html` | 3,836 | Edition A, plus one inserted "practice scenario" box. |
| `winning-quick.html` | 2,922 | Edition A, plus one practice box. |
| `mahjong-201.html` | 3,543 | Edition A, no additions. |
| `mahjong-301.html` | 5,608 | Edition A, no additions. |

Each page has three inline SVG decorations, no images, no scripts, and one table (tile guide only).

### 1e. What a buyer receives

- **Before the move:** the success page linked the edition A HTML. The purchase email linked the edition B PDF. A buyer got two different books under one title without being told.
- **In the new `src/catalog.js`:** each product lists "Download the PDF" (edition B) and "Read online" (edition A HTML). Same problem. For Mahjong 101 the PDF says 152 tiles and the HTML says 166. The PDF reverses the second Charleston correctly and the HTML does not.
- The free guide email links `tile-buying-guide.pdf` (edition B). The welcome email and webhook link `courses/free-tile-guide.html` (edition A), which is staged for deletion.

---

## 2. Accuracy

**69 numbered errors: 35 high, 25 medium, 9 low.** Section 2h lists about 14 more instances in three further PDFs that repeat the same error types. High means a reader would play illegally or pay wrongly. Medium means wrong or misleading but less damaging. Low means a slip.

The correct rules these are measured against:

- 152 tiles in play: 108 suit tiles, 16 winds, 12 dragons, 8 flowers, 8 jokers. A 166-tile box holds 14 spares.
- Each wall is 19 stacks of 2 (38 tiles). All 152 tiles are in the walls.
- East rolls the dice and breaks East's own wall, counting from the right end. Players take 4 tiles at a time for three rounds, then East takes 2 more (first and third top tiles) and the others take 1 each.
- First Charleston: right, across, left. Second Charleston: left, across, right. Any one player may stop the second Charleston. Blind passing is allowed on the first left and the last right. Then an optional courtesy pass of 0 to 3 tiles across. **Jokers may not be passed at any point.**
- Jokers may stand in for any tile in a pung, kong, quint or sextet, including flowers. Never in a single or a pair.
- Joker exchange is a standard NMJL rule: on your turn, after picking or calling, you may swap the real tile for a joker in any exposure, including your own, as many times as you can.
- A joker may be discarded. A discarded joker is dead and cannot be claimed.
- A discard may be called only to complete an exposed pung, kong, quint or sextet, or for Mah Jongg. There is no "run" meld. A Mah Jongg call beats an exposure call; otherwise the player next in turn has priority. A concealed hand may take its final tile from a discard.
- Payment: on a discard win the discarder pays double and the other two pay single. On a self-picked win all three pay double. A jokerless hand doubles again, except Singles and Pairs.
- East passes to the right after every game, whoever wins.
- Blanks are not part of NMJL rules. House rules vary. The common ones are swapping a blank for a tile in the discards, or treating a blank as a stronger joker.
- The 2026 card costs $14 (standard) or $15 (large print) from the NMJL. The NMJL does not sell a digital card.

### 2a. `content/mahjong_101_guide.md` (also `mahjong-101.html`, `mahjong_101_guide.pdf`): 15 errors

| # | Sev | Quote | Correction |
|---|---|---|---|
| 1 | High | "The Tiles (166 Total)" and "BONUS TILES (30 total)" | 152 tiles. The parts the guide itself lists add up to 152 to 154, not 166. |
| 2 | Med | "Jokers (8-10 tiles)" | 8 jokers. |
| 3 | High | "Takes 34-36 tiles ... Wall is 17 tiles long × 2 tiles high" | 19 stacks of 2, which is 38 tiles each. Seventeen stacks is the wall for a 136-tile Chinese set. |
| 4 | Med | "Count counter-clockwise from East ... The player indicated rolls again" | East rolls once and breaks East's own wall. The quoted method is a Chinese-style procedure. |
| 5 | Low | "East, South, West, North (clockwise)" | The order runs counterclockwise. Play passes to the right. |
| 6 | High | "second Charleston (same pattern: Right, Across, Left)" | Left, across, right. |
| 7 | Med | "the group can vote to do a second Charleston" | No vote. It proceeds unless any one player stops it. |
| 8 | High | "Jokers (ALWAYS keep jokers)" given as passing strategy | Passing a joker is illegal. The guide never says so. Blind passing is also missing. |
| 9 | High | "Replace any tile in a Run" and "3-4-Joker-6-7 (Run with joker as 5)" | Jokers work only in groups of three or more identical tiles. A lone 5 in a sequence is a single. |
| 10 | Med | "Joker for Flower tile (NO)" | A joker can stand in for a flower in a pung or kong of flowers. Not for a single F or an FF pair. |
| 11 | High | "Dallas Mahjong is a popular variation where jokers can be swapped out" and "'Blanks' usually refers to the jokers" | Joker exchange is standard NMJL play. Blanks are separate blank tiles under house rules. |
| 12 | Med | "Take only one joker per turn (most tables)" | Any number of exchanges in one turn, from any exposure including your own. |
| 13 | High | "What You Can Call For: ... Runs" | Only pung, kong, quint, sextet, or Mah Jongg. |
| 14 | High | "Winner becomes East for next game" | East passes to the right every game. |
| 15 | Med | "If incorrect ... You pay a penalty to all players" | Not an NMJL rule. The hand is dead, play goes on, and the dead player still pays the winner. |

Also in this file, counted under 2e: the card-reading section ("Parentheses () = Optional", "Same line = Same suit") and the sample hand "DDDD 111 222 333". The guide has no chapter on payment at all.

### 2b. `content/winning_quick_guide.md` (also `winning-quick.html`, `winning_quick_guide.pdf`): 7 errors

| # | Sev | Quote | Correction |
|---|---|---|---|
| 16 | High | "NEVER pass jokers. EVER." given as a tip | It is a rule, not a tip. |
| 17 | High | "Jokers work in pungs, kongs, and runs" | Not runs. |
| 18 | High | "Blanks (jokers) can be swapped in Dallas Mahjong" | Blanks are not jokers. Joker exchange is standard. |
| 19 | Med | "They exposed Bam runs? Don't throw Bams." | A run cannot be exposed. |
| 20 | Med | "Hand A: 111 222 333 ... Hand B: 1111 2222" | 9 and 8 tiles. Every hand is 14 tiles. |
| 21 | Med | "Second place is better than feeding a win." | There is no second place. One player wins and three pay. The real point is that the discarder pays double. |
| 22 | Med | "20-25% is beginner average; 30%+ is strong" | Invented benchmark. Four players plus wall games put the table average below 25%. |

### 2c. `content/mahjong_201_guide.md` (also `mahjong-201.html`, `mahjong_201_guide.pdf`): 9 errors

| # | Sev | Quote | Correction |
|---|---|---|---|
| 23 | High | "Hand B: 2345 6789 (Bam runs)", "5-6-Joker-8 Craks (concealed run)" | No such hand shape, and a joker cannot be a single. The word "run" appears 18 times in this file as if it were a meld. |
| 24 | Med | "Exposed: 2-4-6-8 Craks" | Four different singles cannot be exposed. |
| 25 | High | "In Dallas Mahjong (blanks), you can swap jokers from exposed melds" | Standard rule. |
| 26 | Med | "FFFF 1111 9999 DDDD", "111 222 333 DDD", "222 333 444 DDDD" shown as "Card hands available" | 16, 12 and 13 tiles. Invented and invalid. |
| 27 | High | "2-2-2-2 (Kongs of 2s, any suits)" | A kong is four identical tiles. Mixed suits is not a kong. |
| 28 | High | "Expose the real-tile pungs first ... Only expose the joker meld when you're 1 tile from Mahjong" | You cannot choose to expose a concealed set. An exposure happens only when you call a discard. |
| 29 | Low | "7-7-7 Dots (concealed) ... call and expose the pung of 7 Dots?" | With three in hand, calling the fourth makes a kong. |
| 30 | Med | "Finish second instead of donating a win" | No second place. |
| 31 | Med | "winning 30-40% of your games (well above the 25% average)" | Invented benchmark. |

### 2d. `content/mahjong_301_guide (1).md` (also `mahjong-301.html`, `mahjong_301_guide.pdf`): 12 errors

| # | Sev | Quote | Correction |
|---|---|---|---|
| 32 | High | "Consecutive runs (e.g., 2-3-4, 5-6-7)" and "3-4-5 Bams (run)" as exposures | Cannot be exposed. |
| 33 | High | "Discard 4 Bam or 6 Bam ... If they call it: They're on Bam runs" | Chinese chow logic. Nobody can call a tile for a sequence. |
| 34 | High | "Only 4 flowers exist (no substitutes)" | 8 flowers, and jokers substitute in flower pungs and kongs. The same file later says "only 8 exist". |
| 35 | High | "Key tiles to block: 2 Crak, 6 Crak ... If you hold these, they CAN'T win" | False. Three more copies of each exist, plus 8 jokers. |
| 36 | High | "Coordinate with competent partners in team play" | There are no partners. Coordinating is collusion. |
| 37 | High | "Joker Swap Traps (Dallas Mahjong)", "(if Dallas rules)" throughout | Joker exchange is standard. |
| 38 | High | "You're 1 tile from Mahjong. Which meld do you expose first?" | Not a choice the rules allow. See #28. |
| 39 | High | "Break the pung. Discard one 6 Crak" when the opponent "likely needs: 6 Crak" | The answer throws the exact tile it says to withhold. Drill 10 repeats this with 9 Bam. |
| 40 | Low | "Opponent ... announced 'one tile away'" | No such announcement exists in American play. |
| 41 | Low | "Turn 22 (last 4 tiles in wall)" and "turn 18-20 (roughly 8 tiles left)" | 99 tiles remain after the deal, about 25 draws each. At turn 22 roughly a dozen are left. |
| 42 | Med | "win rate (should be 35-45%+)" | Invented benchmark. |
| 43 | Med | "Finishing second is better than donating a win" | No second place. |

### 2e. `content/free_tile_guide.md` and the 101 card-reading section: 8 errors

| # | Sev | File | Quote | Correction |
|---|---|---|---|---|
| 44 | High | tile guide | "What you need: 166 tiles total", "Verify 166 tiles" | You need 152. Extras are spares. The guide's own breakdown does not reach 166. |
| 45 | Med | tile guide | "Jokers (8-10 tiles, usually blank/marked 'JOKER')" | 8 jokers. They are not blank. |
| 46 | Low | tile guide | "Flowers (8 tiles, usually numbered 1-8)" | Usually two groups numbered 1 to 4. Numbering has no effect in NMJL play. |
| 47 | Med | tile guide | "Mose Cafee & Company" | The brand is Mose Cafolo. |
| 48 | Low | tile guide | "Where the Wind Blows" | Where the Winds Blow. |
| 49 | Low | tile guide | "NMJL card (updated annually, ~$12)" | $14 standard, $15 large print. |
| 50 | High | 101 | "Parentheses () = Optional/can be different suits ... Same line = Same suit" | Colour shows how many suits a hand needs. The parenthetical note states the conditions. |
| 51 | Med | 101 | "DDDD 111 222 333" explained as the worked example | 13 tiles. Not a valid hand. |

Not counted, but unverified: "Mahjong Time" as a luxury set brand, the "Yellow Mountain Imports ... around $110-$120" price, and the melamine, acrylic and resin price bands. Check each against a live listing before publishing.

### 2f. `mahjong-101.pdf` (edition B): 14 errors

| # | Sev | Quote | Correction |
|---|---|---|---|
| 52 | High | "18 tiles wide and 2 tiles high ... 144 tiles in the wall, with 8 remaining aside for flowers/special use" | 19 stacks. All 152 tiles are in the wall. Nothing is set aside. |
| 53 | High | "deal tiles in the pattern 3-3-3-3-2" | Four at a time for three rounds, then East takes 2 and the others 1. The quoted pattern gives everyone 14. |
| 54 | High | "C Crack ... B Bam ... D Dot ... J Joker" and "FF 111 222 333 B means ... any Bam tile" | The card shows suits by colour. D means Dragon. C means Concealed. No hand ends in a lone letter B. Mistake 6 in the same file repeats it. |
| 55 | Med | "$14 (or $9 for the digital version)" | No digital card is sold. $14 standard, $15 large print. |
| 56 | Med | "the player to the right of East may choose to initiate a Second Charleston" | Nobody initiates it. Any player may stop it. |
| 57 | High | "Discard win: Only the player who discarded the winning tile pays ... The other two players owe nothing." | Discarder pays double, the other two pay single. |
| 58 | High | "Self-draw win: All three opponents pay the winner the full point value" and "pay Ann 40 points each ... 120" | All three pay double: 80 each, 240 total. |
| 59 | High | "bonus for each joker in their winning hand ... +1 point per joker" | Backwards. The bonus is for a hand with no jokers. |
| 60 | Med | "you pay each of the other three players the highest hand value on the card" | Not an NMJL rule. |
| 61 | High | "every tile in that hand must be drawn ... You cannot claim any discards" | A concealed hand may call its last tile for Mah Jongg. |
| 62 | High | "Jokers are never discardable" | They can be discarded, and a discarded joker is the safest tile in the game. |
| 63 | Med | "the most common version treats them exactly like jokers" (blanks) | Unsupported. Blank rules vary by table. |
| 64 | Med | "Now Ann has five 5-Bams", then she draws one more, then calls another | Only four 5 Bams exist. The walkthrough uses seven. |
| 65 | Low | "Partner's exposures", "turns go right, not left as in some Chinese variants", "Red (Chun), Green (Hatsu), White (Haku)" | No partners. Chinese play also runs counterclockwise. Those dragon names are Japanese and are not used at American tables. |

Also unverified in this file: "The NMJL website also has a club directory".

### 2g. `mahjong-201.pdf` (edition B): 4 errors

| # | Sev | Quote | Correction |
|---|---|---|---|
| 66 | High | "If you received a joker back unexpectedly, the table is joker-rich" | Jokers cannot be passed, so this cannot happen. |
| 67 | High | "In Dallas Mahjong — where blank tiles can be used to swap jokers from exposed melds" | Joker exchange is standard and uses the real tile, not a blank. |
| 68 | Med | "a four-five-six-seven run", "exposed two-four-six-eight sequence", "pungs or runs you've completed" | No run melds. |
| 69 | Low | Contents page lists chapter 18 on page 51 | The file has 41 pages. Every page number in the contents is wrong. |

### 2h. `mahjong-301.pdf`, `winning-cheat-sheet.pdf`, `tile-buying-guide.pdf` (edition B): further instances

These repeat error types already counted above, so they are listed without new numbers. Each still needs its own fix.

- `mahjong-301.pdf`: "exposes a consecutive run — say, six-seven-eight of Craks". "Vary your Charleston passing direction" (the direction is fixed by rule). "Hands that require the four flowers ... can't be completed with substitutes" and "can't finish if you're sitting on two of the eight flowers" (jokers substitute). Joker swaps framed as Dallas only. "thirty turns ago" (a game lasts about 25 draws each). Contents page numbers wrong.
- `winning-cheat-sheet.pdf`: "Substitute for any tile in a run (consecutive numbers)". "Three passes: Right, Across, Left" with no second Charleston. The courtesy pass described as an "'optional' pass (usually across)" used to "test an opponent's reaction by offering a specific tile" (it is always across and tiles are not shown). "Blank tiles: Function as additional jokers / wilds". "Substitute for a joker that's required for a special hand" (no hand requires a joker). The sheet correctly lists "Be passed in the Charleston" under what a joker cannot do, then on the same spread calls passing a joker a strategic mistake.
- `tile-buying-guide.pdf`: "144 tiles — fourteen fewer than the American standard" (152 minus 144 is 8). "166 preferred" (152 is the full game). "flowers are numbered one through eight as required for NMJL play" (no such requirement). "Mose Cafee & Company" again.

### 2i. What the texts get right

Edition B of 101 has the tile count, the Charleston order, the courtesy pass, the no-jokers-in-pairs rule, multiple swaps per turn, and naming discards correct. The strategy advice common to both editions (choose the hand your tiles support, keep two hands alive early, commit around the middle of the wall, stop feeding an exposed player late) is sound and consistent with mainstream teaching.

---

## 3. Legal and claims risk

Not legal advice. These are the items a lawyer or a payment processor would ask about.

### 3a. Fabricated statistics (sales page, `site/index.html`)

- "Join 500+ players winning more games", "500+ Active players winning more"
- "32% Average win-rate lift"
- "Trusted by home leagues and weekly Mahjong circles"

Nothing in the repo supports any of these: no customer list, no survey, no data file. If they cannot be substantiated they are deceptive advertising claims.

### 3b. Testimonials that appear to be invented

- "Susan L., Dallas", "Marina H., Phoenix", "Denise R., Atlanta", under the heading "Real women. Real win streaks."
- `images/CREDITS.md` records the three portrait files as "testimonials/woman-1.jpg — Unsplash". They are stock photos.
- `images/generated/testimonials/prompts.json` holds the prompt "Candid selfie-style photo of a happy woman in her 50s holding up a Mahjong tile rack ... amateur photo feel" for three AI images.

The FTC rule on fake reviews and testimonials (16 CFR Part 465, in force since October 2024) allows civil penalties per violation. This is the highest-risk item in the project. The other session has staged the deletion of the portrait files, but the names, quotes and heading were still in `site/index.html` when I checked.

### 3c. Outcome guarantee and false urgency

- "Win your next 3 games or money back. No questions asked." A result nobody can promise in a game with a large luck element, and the terms are undefined.
- "Limited bonus spots this week" and "Offer available this week only." A PDF has no limited spots, and the page carries no date logic.

### 3d. Win-rate promises inside the products

- "Goal: 25-30% win rate by end of Week 4" (Winning Quick)
- "Track your win rate (should be 35-45%+)" (301)
- "your win rate jumps immediately" (201), "your win rate will increase immediately" (201 PDF)
- "These strategies work. They're proven." (Winning Quick)

### 3e. Invented credentials and services

No author is named anywhere. Sign-offs read "Mahjong Mastery" or "The Mahjong Mastery Team". The texts still claim experience:

- "These guides represent years of accumulated wisdom, countless games, and hard-won lessons." (301)
- "After years of watching new players struggle ... we developed the FAST framework" (101 PDF)
- "Here's what I've discovered after watching hundreds of games" and "After studying dozens of intermediate players" (201 PDF)
- "It's the set I'd hand to a friend who asked me what to buy." (tile guide PDF)

301 also advertises things that do not exist: "Community: Visit our website for forums and discussion", "Live coaching sessions", "Custom strategy consultations", "Advanced workshops (coming soon)".

The scale of the rule errors in section 2 makes the experience claims hard to defend if a buyer challenges them.

### 3f. NMJL copyright and trademark

- **No real card hands found.** The sample hands ("DDDD 111 222 333", "FFFF 1111 9999 DDDD", "2345 6789", "FF 111 222 333 B") are mostly not even 14 tiles, so they are not copied from a card. I could not check against the 2026 card itself. Before each release, have someone with the current card confirm that no line in the guides matches a real hand.
- The guides label invented hands "Card hands available". That is a truthfulness problem even if it is not a copyright one.
- Section names such as 2468, 13579, Consecutive Run and Winds-Dragons are used descriptively. Low risk.
- **No non-affiliation notice exists anywhere.** The site says the guides are "built specifically around the National Mah Jongg League card". Add a line stating that Mahjong Mastery is not affiliated with or endorsed by the National Mah Jongg League, and that readers need their own current card.

### 3g. Other

- The 101 PDF quick reference is headed "MAHJONG MASTERY · MAHJONGMASTERY.COM". The business domain is winningatmahjong.shop. Confirm who owns that domain. Printing it may send buyers to someone else's site.
- The tile guide recommends named brands with prices. If affiliate links are ever added, a disclosure is required.
- The sales page promises contents the delivered PDF lacks (section 4a). Delivering less than advertised is a refund and chargeback exposure.

---

## 4. Quality gaps against the price

### 4a. The product does not match its own sales page

| Sales page promise | Edition B PDF (the download) | Edition A (the "read online" page) |
|---|---|---|
| 201: "30+ rules of thumb, table-reading drills, 10 guided scenarios" | None of them | Rules and scenarios present. No drills. |
| 301: "50+ advanced rules, 20 drill scenarios, endgame warfare playbook" | None of them | Rules and drills present |
| Winning Quick: "FAST decision framework, 7-day practice plan, printable cheat sheets" | The cheat sheet PDF has no 7-day plan | Present in the 39-page guide |
| 101: "22 chapters, quick reference sheets, beginner mistakes checklist, first-game tracker" | Present | Present |
| Free guide: "printable quick reference" | A checklist page, not designed for printing | A checklist |

### 4b. No pictures

Every PDF has zero embedded images. A beginner cannot learn to tell a 1 Bam from a flower, see what a wall looks like, or see how a card line is laid out from these files. The 101 quick-reference page shows the tiles as small font glyphs that are hard to tell apart. The repo already holds `site/images/tile-diagram.svg` and `site/images/tiles-new/winning-hand-layout.svg`. Neither is used in any product.

### 4c. Edition A is an outline, not a book

- Between 67% and 86% of non-blank lines in each source file are list items or bold labels.
- Mahjong 101 has 22 "chapters" in 3,965 words. That is 180 words per chapter.
- The same topics are covered twice inside 101: the Charleston in chapters 6 and 15, jokers in 8 and 16, exposures in 9 and 10, pivoting in 14 and 18.
- Winning Quick ($27) restates 101 chapters 13 to 20 with the same FAST framework, a near-identical list of eight mistakes and the same tracker. A 101 buyer gains almost nothing from it.
- The "trackers" are one blank template followed by "(Repeat for Games 3, 4, 5)". The "printable FAST card" is an ASCII box.
- The plain PDFs print the price on the cover ("$37"), show two footers per page ("Page 0" and "Page 5 of 49"), and use the browser's default serif font.

### 4d. Edition B reads better but is padded and has layout defects

- Near-empty pages: 6 of 47 in 101, 6 of 41 in 201, 9 of 41 in 301, 9 of 27 in the cheat sheet. One third of the cheat sheet is blank.
- The contents pages in 201 and 301 list page numbers up to 51 in 41-page files.
- Four of the files carry the PDF title "about:blank": `mahjong-201.pdf`, `mahjong-301.pdf`, `winning-cheat-sheet.pdf` and `tile-buying-guide.pdf`.
- The "cheat sheet" is 27 pages. No one-page sheet exists that a player could put beside her rack.
- 201 and 301 are essays with no worked hands. In 15,400 words there is not one complete example of 13 tiles, a decision and an outcome.
- FAST means two different things. In the 101 PDF it is Fit, Accessibility, Safety, Timing. Everywhere else it is Find the easiest hand, Avoid dead tiles, Stay flexible, Take progress. The cheat sheet uses the second and refers readers back to the first.

### 4e. Filler

- Invented epigraphs open every 101 chapter: "Every expert was once a beginner who refused to give up", "A well-built wall is the foundation of a fair game."
- Sign-offs: "With deep respect for the seriousness of your game", "May your tiles be favourable and your jokers plentiful" (British spelling in an American product).
- Slogans in place of content: "Ego hurts, but bankroll thanks you", "Master the psychology, and you master the game", "Dead is dead", "Now it's your turn to dominate."
- 301 is poker vocabulary (range, bait, tilt, tempo, tells) laid over mahjong with nothing specific to the card. Advice like "Discard confidently" and "Don't hesitate (signals weakness)" fills space.
- The 101 walkthrough, the one place a full hand is played out, is physically impossible (error #64).

### 4f. Value by product

- **Free guide:** adequate for a lead magnet once the tile count and brand names are fixed. The edition B version is the stronger of the two.
- **101 at $37:** the edition B text is the best writing in the set and the only product close to worth its price. It still teaches wrong payment, wrong dealing and wrong card notation.
- **Winning Quick at $27:** thin, and it duplicates 101.
- **201 at $67:** the edition A scenarios are the most useful material, but a third of their answers rest on rules that do not exist (runs, choosing what to expose).
- **301 at $97:** the weakest value. The most expensive product has the least mahjong in it.

---

## 5. Recommendations

### 5a. Top 10 improvements, ranked by sales impact

1. **Fix the rules and have a qualified NMJL player or teacher sign off.** Nothing else matters until this is done. A buyer who takes 101 to a real table will be corrected within the first game, and that is where refunds, chargebacks and bad word of mouth come from. Start with the high-severity items: wall and deal, second Charleston, jokers in runs, the payment table, joker exchange as a standard rule, the Dallas and blanks chapters, and the card-notation table.
2. **Take the fabricated proof off the sales page and replace it with real proof.** Remove "500+", "32%", the three testimonials and "this week only". Replace the three-wins guarantee with a plain refund window. Then collect real reader quotes with permission. This removes the largest legal exposure and makes the page credible to the audience, who play in tight social groups and talk to each other.
3. **Ship one edition of each product and make it match the sales page.** Pick edition B as the base, merge in the rules lists, scenarios and drills from edition A, and retire the other files. Recreate a source file for each so the product can be corrected and regenerated. Stop delivering two contradictory books.
4. **Add real visuals.** A tile identification chart, a wall and deal diagram, a Charleston pass diagram, pictures of legal and illegal exposures, and an annotated mock card line built from an invented hand. This is the single biggest lift in perceived value for a beginner product, and screenshots of it are what sell the guide on the page.
5. **Make true one-page printables.** One page each: Charleston order, joker rules, what you can call, the payment table, turn order. Add a full game tracker with every game laid out. Offer a black-and-white print file. The sales page already promises these.
6. **Rebuild 301 around worked hands or reprice it.** Twenty complete hand reviews with a rack, the discards, the exposures and the reasoning would justify a premium. As written it does not justify $97, and the 201 to 301 upsell will draw refunds.
7. **Fix the ladder.** Winning Quick duplicates 101. Either fold it into 101 and sell the cheat-sheet pack as a low-priced add-on, or rewrite it as something a 101 buyer does not already have.
8. **Put a real name and real experience on the product, add the NMJL non-affiliation line, and state which card year the guide was checked against.** "Checked against the 2026 card" is a strong selling point, but only when it is true, and it creates a reason to buy again each spring.
9. **Clean up production.** Remove blank pages, fix the contents page numbers, remove the price and double footer from covers, correct the domain on the quick reference, set proper PDF titles, and fix the bundle file names in the email code.
10. **Upgrade the free guide into a credible lead magnet.** Correct the tile count, verify every brand name and price against a live listing, add photos of rack and tile types, and add a short "what to buy first" summary on page one. It is the first thing a prospect reads and it currently opens with the 166-tile error.

### 5b. Honest descriptions, usable as sales copy

These describe the files as they exist today. Do not publish them until the rule errors in section 2 are fixed. An accurate description of a guide that teaches wrong rules is still a bad sale.

**Free Tile Guide.** A 28-page PDF on choosing a set for American Mahjong. It explains the difference between American, Chinese and combined sets, compares melamine, acrylic and resin tiles, covers tile size, racks, pushers and cases, and gives three budget tiers with brand suggestions. It includes a section on buying used, a list of warning signs, a short gift guide and a one-page buyer's checklist. It is text only, with no photographs of sets.

**Mahjong 101 ($37).** A 47-page PDF for people who have never played American Mahjong. Twenty-two short chapters cover the tiles, the idea of the NMJL card, setting up, the Charleston, drawing and discarding, jokers, exposures, basic defense, calling Mah Jongg, payment, concealed hands and joker exchange, followed by a narrated sample game, table etiquette, a one-page quick reference and a five-game tracker. It runs to about 10,000 words and is written as plain prose, not rules shorthand. It has no tile photographs or diagrams, and you need your own current NMJL card to play. An online edition with a shorter outline version of the same topics is included.

**Winning Quick ($27).** Two short PDFs for players who know the rules and are not finishing hands. The 39-page guide teaches one four-step habit for choosing and sticking with a hand (Find the easiest hand, Avoid dead tiles, Stay flexible, Take progress), with short chapters on passing, when to expose, when to change hands and basic defense, a seven-day practice plan, checklists and a ten-game tracker. The 27-page companion collects the decision checklists from the whole series: passing, a five-point hand check, a three-question exposure test, change-or-commit triggers, joker rules and tile counts. Both are brief, about 2,500 words each, and the first covers much of the same ground as the strategy chapters of Mahjong 101.

**Mahjong 201 ($67).** A 41-page PDF of about 8,600 words for players who can finish a hand and want to win more often. It is organised around a four-stage way of thinking through a game: read your tiles and the table, keep two hands open, commit at the right moment, and switch to defense when someone else is close. Chapters cover hand selection, when to expose, joker use, passing with intent, reading discards, spotting a player who is close, and when to change hands. It is written as essays. The online edition adds thirty rules of thumb and ten question-and-answer scenarios with a scoring guide. There are no tile diagrams.

**Mahjong 301 ($97).** A 41-page PDF of about 6,800 words on the table-reading side of the game: working out which section of the card each opponent is playing, judging which discards are dangerous, holding tiles an opponent needs, controlling how much your own discards and exposures reveal, and staying composed late in a game. It describes five common player types and how to play against each. It is conceptual, not a hand-by-hand workbook, and it assumes you already play regularly. The online edition adds fifty short rules and twenty question-and-answer drills. There are no tile diagrams.

**All Courses Bundle ($159).** Mahjong 101, Winning Quick, Mahjong 201 and Mahjong 301 together, as separate downloads. Bought one at a time they cost $228. There is no extra bundle-only material.

---

## Sources for the rules check

- [NMJL online store](https://www.nationalmahjonggleague.org/store.aspx): 2026 card at $14 standard and $15 large print, no digital card, sets sold.
- [Sloperama American Mah-Jongg FAQ 19](https://sloperama.com/mjfaq/mjfaq19.html): jokers may not be passed, blind pass, stopping the Charleston, joker redemption, dead jokers, calling and priority, claim window, payment, East moves right, blanks beyond the official rules.
- [Yellow Mountain Imports, How to Play American Mahjong](https://www.ymimports.com/pages/how-to-play-american-mahjong): 152 tiles in play out of 166, 19-stack walls, dealing, Charleston, payouts, card colours.
- [Wikipedia, American mahjong](https://en.wikipedia.org/wiki/American_mahjong): tile count, wall, Charleston order, payment.
- [Oh My Mahjong, Blanks in American Mahjong](https://ohmymahjong.com/blogs/the-game-of-mahjong/blanks-in-american-mahjong): blanks are house rules only.
- [Sloperama 2025 card FAQ](https://www.sloperama.com/mjfaq/2025.html): jokers in any pung, kong, quint or sextet, including flowers.
