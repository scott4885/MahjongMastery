// emails.js: every email the business sends, as plain functions that return
// a Resend payload. Delivery emails (free guide, purchase) always send.
// DRIP emails are marketing: they carry the postal address and an unsubscribe
// link, and the Worker only sends them when POSTAL_ADDRESS is configured.

const BRAND = "#1B4332";
const FROM = "Mahjong Mastery <hello@winningatmahjong.shop>";
const REPLY_TO = "winningatmahjong@gmail.com";

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const button = (href, label) =>
  `<p style="text-align:center;margin:28px 0;"><a href="${href}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;padding:14px 32px;border-radius:4px;font-size:16px;">${esc(label)}</a></p>`;

const p = (html) => `<p style="font-size:16px;line-height:1.7;color:#333333;margin:0 0 18px;">${html}</p>`;
const h = (text) => `<h2 style="font-size:19px;color:${BRAND};margin:26px 0 10px;font-family:Georgia,serif;">${esc(text)}</h2>`;
const box = (html) =>
  `<div style="background:#f6f3ec;border-left:4px solid ${BRAND};padding:16px 20px;margin:20px 0;font-size:16px;line-height:1.7;color:#333333;">${html}</div>`;

function layout({ title, body, footer }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f0;font-family:Georgia,'Times New Roman',serif;">
<div style="max-width:600px;margin:24px auto;background:#ffffff;border-radius:4px;overflow:hidden;">
  <div style="background:${BRAND};padding:26px 32px;text-align:center;">
    <div style="color:#cfe3d6;font-size:11px;letter-spacing:4px;text-transform:uppercase;">Mahjong Mastery</div>
    <div style="color:#ffffff;font-size:22px;margin-top:8px;">${esc(title)}</div>
  </div>
  <div style="padding:32px;">${body}
    <p style="font-size:15px;color:${BRAND};margin:26px 0 0;">The Mahjong Mastery Team</p>
  </div>
  <div style="background:#f9f9f7;padding:20px 32px;text-align:center;border-top:1px solid #eeeeee;font-size:12px;line-height:1.6;color:#777777;">${footer}</div>
</div></body></html>`;
}

const deliveryFooter = (why) => `${why}<br>Questions? Just reply to this email.`;

function marketingFooter(ctx) {
  return `You are getting this because you asked for a free guide at winningatmahjong.shop.<br>
Mahjong Mastery, ${esc(ctx.postalAddress)}<br>
<a href="${ctx.unsubscribeUrl}" style="color:#777777;">Unsubscribe</a>`;
}

// ---------- Delivery emails ----------

export function freeGuideEmail(to, ctx) {
  return {
    from: FROM,
    reply_to: REPLY_TO,
    to,
    subject: `Your free guide: ${ctx.guide.name}`,
    html: layout({
      title: ctx.guide.name,
      body:
        p("Thanks for asking for the guide. Here it is.") +
        button(ctx.freeGuideUrl, "Download your free guide") +
        p(esc(ctx.guide.blurb)) +
        p(`When you want help with the game itself, the guides are at <a href="${ctx.siteUrl}/#guides" style="color:${BRAND};">winningatmahjong.shop</a>.`),
      footer: deliveryFooter("You asked for this guide at winningatmahjong.shop."),
    }),
  };
}

// items: [{ name, subtitle, links: [{ label, url }] }]
export function purchaseEmail(to, items, ctx) {
  const blocks = items
    .map(
      (it) =>
        `<div style="border:1px solid #e3e3dc;border-radius:4px;padding:18px 20px;margin:0 0 16px;">
          <div style="font-size:18px;color:${BRAND};">${esc(it.name)}</div>
          <div style="font-size:14px;color:#666666;font-style:italic;margin:2px 0 12px;">${esc(it.subtitle || "")}</div>
          ${it.links
            .map((l) => `<div style="margin:6px 0;"><a href="${l.url}" style="color:${BRAND};font-size:16px;">${esc(l.label)}</a></div>`)
            .join("")}
        </div>`
    )
    .join("");
  const one = items.length === 1;
  return {
    from: FROM,
    reply_to: REPLY_TO,
    to,
    subject: one ? `Your guide is ready: ${items[0].name}` : "Your guides are ready",
    html: layout({
      title: one ? items[0].name : "Your guides",
      body:
        p(`Thank you for your order. Your ${one ? "guide is" : "guides are"} below. Save the PDF somewhere handy, print it if you like, and keep it at the table.`) +
        blocks +
        p(`Lost this email later? Get fresh links any time at <a href="${ctx.siteUrl}/downloads" style="color:${BRAND};">winningatmahjong.shop/downloads</a>.`) +
        p("Not happy with it? Reply to this email within 30 days for a full refund."),
      footer: deliveryFooter("You received this because you bought from winningatmahjong.shop."),
    }),
  };
}

// ---------- Marketing drip ----------
// dayOffset is days after signup. Each build(ctx) returns { subject, title, body }.

export const DRIP = [
  {
    key: "charleston",
    dayOffset: 1,
    build: (ctx) => ({
      subject: "The Charleston, in plain English",
      title: "The Charleston, in plain English",
      body:
        p("The Charleston is the part of American Mahjong that makes new players nervous. It is just a tile swap before play starts, and it follows a fixed order.") +
        h("The order") +
        box(
          "<strong>First Charleston (always played):</strong> pass 3 tiles right, then 3 across, then 3 left.<br>" +
            "<strong>Second Charleston (played unless any one player stops it):</strong> pass 3 left, then 3 across, then 3 right.<br>" +
            "<strong>Courtesy pass (optional):</strong> you and the player across each say a number from 0 to 3, and you swap the lower number of tiles, face down."
        ) +
        h("Three things to remember") +
        p("<strong>1. Jokers are never passed.</strong> It is against the rules, and you would not want to anyway.") +
        p("<strong>2. Pass what does not fit, not what looks ugly.</strong> Before the first pass, look for the suit or number pattern you hold the most of. Pass away from it.") +
        p("<strong>3. Any one player can stop the second Charleston.</strong> If your hand already has a clear direction, you are allowed to say no.") +
        p("Mahjong 101 walks through the whole game this way, from setting up the wall to calling Mahjong, including a full chapter on the Charleston.") +
        button(`${ctx.siteUrl}/?utm_source=email&utm_campaign=drip1#mahjong-101`, "See what is in Mahjong 101"),
    }),
  },
  {
    key: "hand-selection",
    dayOffset: 3,
    build: (ctx) => ({
      subject: "How to pick a hand in 30 seconds",
      title: "How to pick a hand in 30 seconds",
      body:
        p("Most new players look at the card first and their tiles second. Flip that around.") +
        h("Three steps") +
        box(
          "<strong>1. Count your suits.</strong> Mostly one suit? Stay there. Spread across three? Decide which one to drop.<br>" +
            "<strong>2. Find your pairs and matching numbers.</strong> Pairs are the hardest thing to make later, because you cannot use a joker in a pair.<br>" +
            "<strong>3. Match the card to your tiles.</strong> Find the one or two hands on this year's card that already use the most of what you hold."
        ) +
        p("Then keep a backup hand that shares tiles with your first choice. Settle on one when a call fits only one of them, or when about half the wall is gone.") +
        p("Winning Quick turns this into a short routine you can run at the table, the FAST framework, plus a two-page cheat sheet to print.") +
        button(`${ctx.siteUrl}/?utm_source=email&utm_campaign=drip2#winning-quick`, "Look at Winning Quick"),
    }),
  },
  {
    key: "defense",
    dayOffset: 7,
    build: (ctx) => ({
      subject: "Stop handing other players the win",
      title: "Stop handing other players the win",
      body:
        p("Nobody likes discarding the tile that gives someone else Mahjong. You cannot prevent it every time, but a few habits cut it down a lot.") +
        h("Read the exposures") +
        p("When a player puts tiles on top of their rack, they are telling you about their hand. Two exposures in the same suit? Tiles in that suit are now risky to throw.") +
        h("Late in the game, throw what is already out") +
        p("A tile that has been discarded several times without being called is usually safe. A tile nobody has seen all game is not.") +
        h("Know when your hand is done") +
        p("If the wall is getting short and you still need four or five tiles, your job changes. Stop building and start discarding safely. A wall game costs you nothing.") +
        p("Mahjong 201 is the guide for this stage: reading the table, timing your exposures, and using jokers well.") +
        button(`${ctx.siteUrl}/?utm_source=email&utm_campaign=drip3#mahjong-201`, "See what is in Mahjong 201"),
    }),
  },
  {
    key: "path",
    dayOffset: 14,
    build: (ctx) => ({
      subject: "Which guide fits where you are",
      title: "Which guide fits where you are",
      body:
        p("A short map, so you only buy what will help you.") +
        box(
          "<strong>Never played, or still asking what to do next:</strong> Mahjong 101.<br>" +
            "<strong>Know the rules, want a simple routine for each hand:</strong> Winning Quick.<br>" +
            "<strong>Play every week and want to win more often:</strong> Mahjong 201.<br>" +
            "<strong>Comfortable and want the advanced material:</strong> Mahjong 301."
        ) +
        p("If you want all four, the bundle costs less than buying them one at a time.") +
        p("Every guide has a 30-day refund. If it does not help, reply to your receipt and you get your money back.") +
        button(`${ctx.siteUrl}/?utm_source=email&utm_campaign=drip4#guides`, "Compare the guides") +
        p("This is the last email in this series. Thanks for reading."),
    }),
  },
];

export function dripEmail(to, step, ctx) {
  const d = DRIP[step].build(ctx);
  return {
    from: FROM,
    reply_to: REPLY_TO,
    to,
    subject: d.subject,
    html: layout({ title: d.title, body: d.body, footer: marketingFooter(ctx) }),
    headers: {
      "List-Unsubscribe": `<${ctx.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
