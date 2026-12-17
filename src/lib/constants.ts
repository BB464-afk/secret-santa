export const APP_NAME = "The HB Secret Santa 2026";
export const APP_TAGLINE = "A little mystery. A little magic. A lot of joy.";
export const COMPANY_NAME = "Hidden Brains";

export const DEFAULT_EVENT_ID =
  process.env.DEFAULT_EVENT_ID || "hb-secret-santa-2026";
export const DEFAULT_EVENT_DATE = "2026-12-25";
export const DEFAULT_EVENT_TIMEZONE = "Asia/Kolkata";

export const ALLOWED_EMAIL_DOMAIN = (
  process.env.ALLOWED_EMAIL_DOMAIN || "hiddenbrains.in"
).toLowerCase();

export const SUPER_ADMIN_EMAIL = "bhoomi.barot@hiddenbrains.in";

export const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME || "hb_secret_santa_session";

export interface DefaultCategorySeed {
  id: string;
  name: string;
  description: string;
  iconKey: string;
  sortOrder: number;
}

export const DEFAULT_GIFT_CATEGORIES: DefaultCategorySeed[] = [
  {
    id: "superhero-pop-culture",
    name: "Superhero, anime and pop culture merchandise",
    description: "Marvel, DC, anime, movies, graphic tees & fandom gear",
    iconKey: "sparkles",
    sortOrder: 1,
  },
  {
    id: "kpop-kdrama",
    name: "K-pop and K-drama merchandise",
    description: "Albums, photocards, lightsticks, posters & K-drama merch",
    iconKey: "music",
    sortOrder: 2,
  },
  {
    id: "electronics-gadgets",
    name: "Electronics and gadgets",
    description: "Smart accessories, cables, lamps, tech organizers",
    iconKey: "cpu",
    sortOrder: 3,
  },
  {
    id: "desk-decor-office",
    name: "Desk decor and office accessories",
    description: "Desk mats, organizers, planters, ergonomic add-ons",
    iconKey: "lamp-desk",
    sortOrder: 4,
  },
  {
    id: "coffee-tea-mugs",
    name: "Coffee, tea and mugs",
    description: "Artisanal brews, insulated tumblers, ceramic mugs",
    iconKey: "coffee",
    sortOrder: 5,
  },
  {
    id: "books-stationery",
    name: "Books and stationery",
    description: "Fiction, tech reads, journals, pens, planners",
    iconKey: "book-open",
    sortOrder: 6,
  },
  {
    id: "chocolates-gourmet",
    name: "Chocolates and gourmet snacks",
    description: "Artisan chocolates, dry fruits, cookies, festive treats",
    iconKey: "cookie",
    sortOrder: 7,
  },
  {
    id: "gaming-accessories",
    name: "Gaming accessories",
    description: "Mousepads, controller stands, keycaps, gaming merch",
    iconKey: "gamepad-2",
    sortOrder: 8,
  },
  {
    id: "board-games-puzzles",
    name: "Board games and puzzles",
    description: "Card games, tabletop classics, brain teasers, Rubik's",
    iconKey: "puzzle",
    sortOrder: 9,
  },
  {
    id: "art-creative-supplies",
    name: "Art and creative supplies",
    description: "Sketchbooks, markers, paints, DIY craft kits",
    iconKey: "palette",
    sortOrder: 10,
  },
  {
    id: "personal-care-grooming",
    name: "Personal care and grooming",
    description: "Skincare, fragrances, grooming kits, bath essentials",
    iconKey: "heart",
    sortOrder: 11,
  },
  {
    id: "fashion-lifestyle",
    name: "Fashion and lifestyle accessories",
    description: "Wallets, scarves, caps, tote bags, watches",
    iconKey: "watch",
    sortOrder: 12,
  },
  {
    id: "fitness-wellness",
    name: "Fitness and wellness",
    description: "Sippers, resistance bands, yoga mats, aromatherapy",
    iconKey: "dumbbell",
    sortOrder: 13,
  },
  {
    id: "collectibles-figurines",
    name: "Collectibles and figurines",
    description: "Bobbleheads, Funko pops, miniature models",
    iconKey: "trophy",
    sortOrder: 14,
  },
  {
    id: "plants-gardening",
    name: "Plants and gardening",
    description: "Succulents, indoor pots, seed kits, terrariums",
    iconKey: "sprout",
    sortOrder: 15,
  },
  {
    id: "home-decor",
    name: "Home decor",
    description: "Scented candles, fairy lights, frames, cozy accents",
    iconKey: "home",
    sortOrder: 16,
  },
  {
    id: "travel-accessories",
    name: "Travel accessories",
    description: "Packing cubes, neck pillows, luggage tags, pouches",
    iconKey: "luggage",
    sortOrder: 17,
  },
  {
    id: "sustainable-handmade",
    name: "Sustainable and handmade gifts",
    description: "Eco-friendly goods, bamboo items, handcrafted pieces",
    iconKey: "leaf",
    sortOrder: 18,
  },
  {
    id: "surprise-me",
    name: "Surprise me",
    description: "Happy to be delighted with anything thoughtful!",
    iconKey: "gift",
    sortOrder: 19,
  },
  {
    id: "other",
    name: "Other",
    description: "Something specific — I'll mention it in my note!",
    iconKey: "star",
    sortOrder: 20,
  },
];

export const DEFAULT_MESSAGE_TEMPLATE = `Ho Ho Ho, [Secret Santa Name]! 🎅✨

The Christmas magic has officially begun! You have been chosen as the Secret Santa for [Recipient Name]. 🎁

Here are a few things on their Christmas wishlist:
[Gift Preferences Section]
[Additional Notes Section]
[Wishlist Links Section]
🎄 Gift exchange: [Event Date]
[Gift Budget Section]

Remember, it's a SECRET! 🤫
Happy gifting and Merry Christmas! 🌟❄️
— Team Secret Santa`;
