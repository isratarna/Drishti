// Words on buttons that send, call, buy, publish or delete.
const ENGLISH =
  /\b(send|call|dial|post|share|publish|reply|order|buy|checkout|check out|pay|payment|transfer|confirm|submit|delete|remove|unfriend|block|report|cancel order|log ?out|uninstall)\b/i;
const BANGLA =
  /পাঠা|সেন্ড|কল|পোস্ট|শেয়ার|শেয়ার|অর্ডার|কিনুন|কিনে|চেকআউট|পেমেন্ট|পরিশোধ|টাকা|নিশ্চিত|কনফার্ম|জমা|মুছ|ডিলিট|সরান|ব্লক|আনফ্রেন্ড|লগ ?আউট/;
const CHAT_APPS = /messenger|whatsapp|messages|telegram|imo|viber|signal|instagram/i;
const KNOWN_HOSTS = /(^|\.)(youtube\.com|google\.com|facebook\.com|messenger\.com|daraz\.com\.bd)$/i;

// shortcut: longer labels are list rows and posts whose text mentions these words; add ids per app if a real button is ever this long
const MAX_BUTTON_LABEL = 40;

export const isRiskyLabel = (label: string) =>
  label.length <= MAX_BUTTON_LABEL && (ENGLISH.test(label) || BANGLA.test(label));

/** In chat apps Enter may send the message. */
export const isRiskyEnter = (app: string) => CHAT_APPS.test(app);

/** A link can carry private text to a stranger's site, so unknown sites need a yes. */
export const isRiskyUrl = (url: string) => {
  const host = /^https:\/\/([^/?#\\]+)/i.exec(url)?.[1] ?? '';
  return !KNOWN_HOSTS.test(host);
};

const NO = /(^|\s)(না|নাহ|নো|থাক|বাদ|no|nope|don'?t|not|stop|cancel)(?=$|[\s,.।!])/i;
const YES = /(^|\s)(হ্যাঁ|হ্যা|হা|হাঁ|জি|জ্বি|জ্বী|জী|ইয়েস|ওকে|ঠিক আছে|করো|করুন|yes|yeah|yep|ok|okay|sure|do it)(?=$|[\s,.।!])/i;

/** Anything unclear counts as no. */
export const isYes = (answer: string) => !NO.test(answer) && YES.test(answer);
