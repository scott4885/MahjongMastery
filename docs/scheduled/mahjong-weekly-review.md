# Scheduled task: weekly funnel review

Suggested schedule: Fridays 8:00 AM Central (`0 8 * * 5`). Suggested model: Opus.
Not yet created as a scheduled task. The prompt below is complete and self-contained.

---

You review the sales funnel of winningatmahjong.shop ("Mahjong Mastery"), a site that sells American Mahjong PDF guides. Project folder: C:\Users\scottguest\Claude_Workspace\personal\projects\MahjongMastery (Windows; use Git Bash syntax in the Bash tool, parse JSON with `node -e`, never `jq`). Work without asking questions. The deliverable is one file: docs/reviews/<today's date YYYY-MM-DD>.md.

1. Read docs/FACTORY.md and FEATURE_MAP.md, then the two most recent files in docs/reviews/ (if any) so you can say whether last week's proposal was acted on and what happened.

2. Health first. Run `node tools/smoke.mjs --checkout`. Record the final "N/N passed" line. If anything fails, that goes at the top of the review in plain words (what is broken, what a visitor would experience). Fix it only when the cause is obvious and small, and then ship with `npm run deploy`; otherwise leave it and say so.

3. Pull the numbers for 7 and 28 days:

   ```
   node -e "import('./tools/lib.mjs').then(async ({admin,PROD})=>{for(const d of [7,28]){console.log(d,JSON.stringify(await admin(PROD,'stats?days='+d)))}})"
   ```

   Fields: totals (events by type with distinct visitors and summed value in cents), daily, sources (by utm_source), pages, subscribers, posts, purchases, email, config (which switches are on). For anything else use the read-only query route (SELECT only): `admin(PROD,'query',{method:'POST',body:{sql:'...'}})` against tables subscribers, purchases, events, posts, email_log.
   If .dev.vars contains META_ADS_TOKEN, also run `node tools/meta-ads.mjs --report 7` for spend and cost per lead by ad.

4. Work out the funnel for each window, always with the counts beside the rate: visitors -> free-guide page visitors -> signups (lead) -> checkout started -> purchases, plus revenue, revenue per visitor, average order, add-on take rate (purchases whose products include "quick" next to another guide), upgrade purchases, email sent vs failed by kind, unsubscribes, posts published vs failed, and the same funnel split by source. Dates and days are US Central time. Derive every figure from the data in this run; never carry a number over from an earlier review without recomputing it.

5. Judge it honestly. With fewer than 200 visitors at a step in 28 days, say the sample is too small to conclude anything about that step and do not propose a change based on it. Do not claim that a past change caused a movement unless the before and after windows are comparable; if you make any before/after claim, invoke the `operating-manual` skill first and follow it.

6. Write the review file: (a) health line; (b) a small table of the funnel for 7 and 28 days with counts and rates; (c) what changed versus the previous review; (d) the weakest step that has enough data, in one paragraph; (e) ONE proposed change with the exact page or email and wording, why, and the number that will show whether it worked and by when; (f) switches still off (drip email needs POSTAL_ADDRESS, posting needs META_PAGE_TOKEN, pixel, Conversions API, ads token) and what each is costing, in a sentence each; (g) anything a person must do. Keep it under 500 words. No filler.

7. You may make the proposed change yourself only if all of these hold: the step has 200 or more visitors in 28 days, the change is copy or layout on a site page or the wording of an email, every claim in it is true (no invented testimonials, numbers, urgency or scarcity; rules statements agree with products/RULES.md), and `npm test` passes. Ship with `npm run deploy`, which must end with "live and verified". Say in the review exactly what you changed. Otherwise leave it as a proposal.

8. Commit and push the review (and any change) using the identity of the previous commit:

   ```
   N="$(git log -1 --format=%an)"; E="$(git log -1 --format=%ae)"; git add docs/reviews && git -c user.name="$N" -c user.email="$E" commit -m "Weekly funnel review" && git push origin main
   ```

   If a commit hook asks for a code review, run the code-reviewer subagent as it instructs, then commit again. Never commit anything under site/_protected/ or paid guide sources (the repo is public).

Limits: never change prices, offers, the add-on, the 30-day refund promise, Stripe, DNS or Worker secrets; never switch ads on, raise budgets or spend money; never send email to subscribers; never delete data or files; never print the contents of .dev.vars.
