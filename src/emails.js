// emails.js — Mahjong Mastery transactional email templates

const BRAND_COLOR = '#1B4332';
const ACCENT = '#2d6a4f';
const BASE_URL = 'https://winningatmahjong.shop';

const BASE_STYLE = `
  <style>
    body { margin: 0; padding: 0; background: #f5f5f0; font-family: Georgia, 'Times New Roman', serif; }
    .wrapper { max-width: 600px; margin: 40px auto; background: white; border-radius: 4px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.08); }
    .header { background: ${BRAND_COLOR}; padding: 32px 40px; text-align: center; }
    .header-brand { color: rgba(255,255,255,0.7); font-size: 10px; letter-spacing: 5px; text-transform: uppercase; margin-bottom: 8px; }
    .header-title { color: white; font-size: 22px; font-weight: normal; margin: 0; }
    .header-deco { color: rgba(255,255,255,0.5); font-size: 18px; letter-spacing: 8px; margin-top: 12px; }
    .body { padding: 40px; }
    .greeting { font-size: 18px; color: #1a1a1a; margin-bottom: 20px; }
    .prose { font-size: 14.5px; line-height: 1.8; color: #333; margin-bottom: 20px; }
    .cta-wrap { text-align: center; margin: 36px 0; }
    .cta-btn { display: inline-block; background: ${BRAND_COLOR}; color: white !important; text-decoration: none; padding: 16px 40px; border-radius: 3px; font-size: 15px; font-family: Georgia, serif; letter-spacing: 0.5px; }
    .divider { border: none; border-top: 1px solid #e8f5e9; margin: 32px 0; }
    .secondary-links { text-align: center; }
    .secondary-links a { color: ${ACCENT}; text-decoration: none; font-size: 13px; margin: 0 10px; }
    .footer { background: #f9f9f7; padding: 24px 40px; text-align: center; border-top: 1px solid #eee; }
    .footer p { font-size: 11.5px; color: #999; margin: 4px 0; font-family: Georgia, serif; }
    .tile-deco { font-size: 20px; letter-spacing: 4px; }
  </style>
`;

// Map Stripe product IDs to guide info
const PRODUCT_MAP = {
  'prod_Twa7hvfYGK8gNm': {
    name: 'Mahjong 101',
    subtitle: 'American Mahjong Made Simple',
    filename: 'mahjong-101.pdf',
    tagline: 'Your journey from beginner to confident player starts now.',
  },
  'prod_Twa7moJpeuUtlw': {
    name: 'Mahjong 201',
    subtitle: 'The Consistency Playbook',
    filename: 'mahjong-201.pdf',
    tagline: 'The frameworks that separate casual players from consistent winners.',
  },
  'prod_Twa798vVZmH8XD': {
    name: 'Mahjong 301',
    subtitle: 'Advanced Strategy',
    filename: 'mahjong-301.pdf',
    tagline: 'The second layer of the game — reads, pressure, and psychological play.',
  },
  'prod_Twa71gIuzw0rtK': {
    name: 'The Winning Cheat Sheet',
    subtitle: 'Your Table-Side Companion',
    filename: 'winning-cheat-sheet.pdf',
    tagline: 'Every framework you need, right when you need it.',
  },
  'prod_TrJCoMCjuLl0ou': {
    name: 'Mahjong Mastery Bundle',
    subtitle: 'The Complete Collection',
    filename: 'mahjong-bundle-149.pdf',
    tagline: 'Everything you need to go from complete beginner to advanced player.',
  },
  'prod_U5z2oYVy88i7Li': {
    name: 'Mahjong Mastery — All Courses Bundle',
    subtitle: 'The Complete Collection',
    filename: 'mahjong-bundle-159.pdf',
    tagline: 'Every guide, every strategy, every edge — the complete Mahjong Mastery library.',
  },
};

function purchaseEmail(productId, customerEmail) {
  const product = PRODUCT_MAP[productId] || {
    name: 'Your Mahjong Guide',
    subtitle: '',
    filename: '',
    tagline: 'Thank you for your purchase.',
  };
  const downloadUrl = product.filename
    ? `${BASE_URL}/courses/dl/${product.filename}`
    : BASE_URL;

  return {
    from: 'Mahjong Mastery <hello@winningatmahjong.shop>',
    to: customerEmail,
    subject: `Your guide is ready — ${product.name} \uD83C\uDC04`,
    html: `<!DOCTYPE html><html><head><meta charset="utf-8">${BASE_STYLE}</head><body>
      <div class="wrapper">
        <div class="header">
          <div class="header-brand">— M A H J O N G &nbsp; M A S T E R Y —</div>
          <div class="header-title">${product.name}</div>
          <div style="color:rgba(255,255,255,0.8);font-size:13px;font-style:italic;margin-top:6px;">${product.subtitle}</div>
          <div class="header-deco">&#x1F007; &#x1F019; &#x1F000; &#x1F001; &#x1F003;</div>
        </div>
        <div class="body">
          <div class="greeting">Your guide is ready.</div>
          <p class="prose">${product.tagline}</p>
          <p class="prose">Click the button below to download your copy. It's a PDF — save it somewhere handy, print it if you like, and keep it at the table.</p>
          <div class="cta-wrap">
            <a href="${downloadUrl}" class="cta-btn">&#x2B07; Download ${product.name}</a>
          </div>
          <hr class="divider">
          <p class="prose" style="font-size:13px;color:#666;">If you have any questions or need anything at all, just reply to this email. We're here.</p>
          <p class="prose" style="font-size:13px;color:#666;font-style:italic;">May your tiles be favourable and your jokers plentiful.</p>
          <p class="prose" style="font-size:13px;color:${BRAND_COLOR};">— The Mahjong Mastery Team &#x1F338;</p>
        </div>
        <div class="footer">
          <div class="tile-deco">&#x1F338; &#x2767; &#x1F338;</div>
          <p>You received this because you purchased from <strong>winningatmahjong.shop</strong></p>
          <p>Questions? Reply to this email — we read every one.</p>
        </div>
      </div>
    </body></html>`,
  };
}

function freeGuideEmail(customerEmail) {
  const downloadUrl = `${BASE_URL}/courses/dl/tile-buying-guide.pdf`;
  return {
    from: 'Mahjong Mastery <hello@winningatmahjong.shop>',
    to: customerEmail,
    subject: `Your free tile guide is here \uD83C\uDC04`,
    html: `<!DOCTYPE html><html><head><meta charset="utf-8">${BASE_STYLE}</head><body>
      <div class="wrapper">
        <div class="header">
          <div class="header-brand">— M A H J O N G &nbsp; M A S T E R Y —</div>
          <div class="header-title">The Tile Buying Guide</div>
          <div style="color:rgba(255,255,255,0.8);font-size:13px;font-style:italic;margin-top:6px;">Find Your Perfect Set</div>
          <div class="header-deco">&#x1F007; &#x1F019; &#x1F000; &#x1F001; &#x1F003;</div>
        </div>
        <div class="body">
          <div class="greeting">Welcome to Mahjong Mastery.</div>
          <p class="prose">Your free Tile Buying Guide is ready. Whether you're choosing your first set or upgrading to something better, this guide walks you through everything — materials, budget tiers, accessories, red flags, and honest recommendations at every price point.</p>
          <div class="cta-wrap">
            <a href="${downloadUrl}" class="cta-btn">&#x2B07; Download Your Free Guide</a>
          </div>
          <hr class="divider">
          <p class="prose" style="font-size:13px;color:#666;">When you're ready to go deeper, our full course series — Mahjong 101, 201, and 301 — is waiting for you at <a href="${BASE_URL}" style="color:${BRAND_COLOR};">winningatmahjong.shop</a>.</p>
          <p class="prose" style="font-size:13px;color:#666;font-style:italic;">May your tiles be favourable.</p>
          <p class="prose" style="font-size:13px;color:${BRAND_COLOR};">— The Mahjong Mastery Team &#x1F338;</p>
        </div>
        <div class="footer">
          <div class="tile-deco">&#x1F338; &#x2767; &#x1F338;</div>
          <p>You signed up at <strong>winningatmahjong.shop</strong></p>
          <p>Questions? Reply to this email.</p>
        </div>
      </div>
    </body></html>`,
  };
}

export { purchaseEmail, freeGuideEmail, PRODUCT_MAP };
