/**
 * Curated nutrition table — checked BEFORE the USDA API, because USDA covers
 * Indian staples (roti, dal, poha, paneer dishes …) poorly or not at all.
 *
 * Values are per 100 g of the food as eaten (cooked, unless the name says
 * otherwise), rounded typical values for home-style preparation, compiled
 * from USDA FoodData Central (generic foods) and published Indian food
 * composition references (regional dishes). Home cooking varies a lot —
 * treat these as sensible defaults, not lab measurements.
 *
 * REVIEW THIS TABLE. Changing a value later does not rewrite history: the
 * first time a food is used it is copied into a Food row (sourceKey
 * "curated:<key>") that is never edited, so past meals keep their numbers.
 * To correct a food, change its numbers AND bump its key (e.g. "roti-v2").
 *
 * - `serving`: the portion used when the user says "2 roti" or "a bowl of dal"
 *   without a weight, and the step for the ± chips.
 * - `includesFat`: the recipe already contains its cooking oil/ghee (curries,
 *   sabzi, fried snacks), so no hidden-oil check is added for it.
 * - `cooked`: the numbers are for the cooked food. A description that says
 *   "raw" / "uncooked" never matches it (raw chicken or rice weighs very
 *   differently); it needs a raw entry or falls through to USDA.
 * - `units`: grams per unit for this food, on top of what the serving label
 *   gives ("½ cup" of oats is 40 g, so a cup is 80 g). "1 cup peanuts" is
 *   146 g, not one handful.
 * - `volumeIsServing`: a powder logged by volume ("500 ml protein shake")
 *   means one serving of powder, not 500 g of it.
 */

export interface Per100g {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface CuratedFood {
  key: string;
  name: string;
  /** Lower-case names this food is matched by (the name is included automatically). */
  aliases: string[];
  per100g: Per100g;
  serving: { grams: number; label: string };
  includesFat?: boolean;
  /** Cooking fats — used for the hidden-oil item and to detect an explicit one. */
  isFat?: boolean;
  /** Numbers are for the cooked food; never matched by a "raw" description. */
  cooked?: boolean;
  /** Grams per unit ("cup", "tbsp", "piece") beyond the serving label's. */
  units?: Record<string, number>;
  /** A powder: a volume of it (ml, glass) is one serving, not grams. */
  volumeIsServing?: boolean;
}

type Flags = Pick<
  CuratedFood,
  "includesFat" | "isFat" | "cooked" | "units" | "volumeIsServing"
>;

const f = (
  key: string,
  name: string,
  aliases: string[],
  [calories, protein, carbs, fat]: [number, number, number, number],
  serving: [number, string],
  flags: Flags = {},
): CuratedFood => ({
  key,
  name,
  aliases,
  per100g: { calories, protein, carbs, fat },
  serving: { grams: serving[0], label: serving[1] },
  ...flags,
});

const TABLE: CuratedFood[] = [
  // ── Breads & grains ─────────────────────────────────────────────────────
  f(
    "roti",
    "Roti / chapati",
    ["roti", "chapati", "chapatti", "phulka", "fulka", "wheat roti"],
    [264, 9.6, 51, 3.7],
    [40, "1 roti"],
  ),
  f(
    "paratha",
    "Plain paratha",
    ["paratha", "plain paratha", "parantha"],
    [326, 7.4, 45, 13],
    [80, "1 paratha"],
    { includesFat: true },
  ),
  f(
    "aloo-paratha",
    "Aloo paratha",
    ["aloo paratha", "potato paratha"],
    [275, 6, 38, 11],
    [120, "1 paratha"],
    { includesFat: true },
  ),
  f(
    "naan",
    "Naan",
    ["naan", "plain naan"],
    [290, 9.6, 50, 5.7],
    [90, "1 naan"],
  ),
  f(
    "butter-naan",
    "Butter naan",
    ["butter naan"],
    [310, 8.5, 48, 9.5],
    [90, "1 naan"],
    { includesFat: true },
  ),
  f("puri", "Puri", ["puri", "poori"], [330, 6, 40, 16], [25, "1 puri"], {
    includesFat: true,
  }),
  f(
    "white-rice",
    "White rice (cooked)",
    [
      "rice",
      "white rice",
      "steamed rice",
      "basmati rice",
      "plain rice",
      "boiled rice",
      "chawal",
    ],
    [130, 2.7, 28.2, 0.3],
    [160, "1 cup"],
  ),
  f(
    "brown-rice",
    "Brown rice (cooked)",
    ["brown rice"],
    [123, 2.7, 25.6, 1],
    [160, "1 cup"],
  ),
  f(
    "white-rice-raw",
    "White rice (raw)",
    [
      "raw rice",
      "uncooked rice",
      "dry rice",
      "raw white rice",
      "raw basmati rice",
      "uncooked basmati rice",
    ],
    [360, 6.6, 79, 0.6],
    [185, "1 cup"],
  ),
  f(
    "brown-rice-raw",
    "Brown rice (raw)",
    ["raw brown rice", "uncooked brown rice"],
    [367, 7.5, 76, 2.7],
    [190, "1 cup"],
  ),
  f(
    "jeera-rice",
    "Jeera rice",
    ["jeera rice", "cumin rice"],
    [150, 2.8, 27, 3.2],
    [160, "1 cup"],
    { includesFat: true },
  ),
  f(
    "veg-pulao",
    "Veg pulao",
    ["pulao", "veg pulao", "vegetable pulao", "pulav"],
    [150, 3, 25, 4],
    [200, "1 plate"],
    { includesFat: true },
  ),
  f(
    "chicken-biryani",
    "Chicken biryani",
    ["biryani", "chicken biryani"],
    [180, 9, 22, 6],
    [300, "1 plate"],
    { includesFat: true },
  ),
  f(
    "veg-biryani",
    "Veg biryani",
    ["veg biryani", "vegetable biryani"],
    [160, 3.5, 25, 5],
    [300, "1 plate"],
    { includesFat: true },
  ),
  f(
    "khichdi",
    "Khichdi",
    ["khichdi", "khichri"],
    [120, 4.5, 18, 3.2],
    [250, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "poha",
    "Poha",
    ["poha", "kanda poha", "aloo poha"],
    [160, 3.2, 27, 4.5],
    [200, "1 plate"],
    { includesFat: true },
  ),
  f(
    "upma",
    "Upma",
    ["upma", "rava upma", "suji upma"],
    [150, 3.5, 22, 5.5],
    [200, "1 plate"],
    { includesFat: true },
  ),
  f("idli", "Idli", ["idli", "idly"], [146, 4.5, 30, 0.4], [40, "1 idli"]),
  f(
    "dosa",
    "Plain dosa",
    ["dosa", "plain dosa", "sada dosa"],
    [168, 3.9, 28, 4.5],
    [90, "1 dosa"],
    { includesFat: true },
  ),
  f(
    "masala-dosa",
    "Masala dosa",
    ["masala dosa"],
    [180, 3.8, 26, 7],
    [175, "1 dosa"],
    { includesFat: true },
  ),
  f(
    "oats-dry",
    "Oats (dry)",
    ["oats", "rolled oats", "oatmeal dry", "dry oats"],
    [389, 16.9, 66.3, 6.9],
    [40, "½ cup"],
  ),
  f(
    "oats-cooked",
    "Oats porridge (water)",
    ["oats porridge", "oat porridge", "porridge"],
    [71, 2.5, 12, 1.5],
    [250, "1 bowl"],
  ),
  f(
    "white-bread",
    "White bread",
    ["bread", "white bread"],
    [265, 9, 49, 3.2],
    [25, "1 slice"],
  ),
  f(
    "brown-bread",
    "Whole wheat bread",
    ["brown bread", "whole wheat bread", "wheat bread", "multigrain bread"],
    [247, 13, 41, 3.4],
    [28, "1 slice"],
  ),
  f(
    "pasta",
    "Pasta (cooked)",
    ["pasta", "spaghetti", "penne", "macaroni"],
    [158, 5.8, 31, 0.9],
    [140, "1 cup"],
  ),
  f(
    "quinoa",
    "Quinoa (cooked)",
    ["quinoa"],
    [120, 4.4, 21.3, 1.9],
    [185, "1 cup"],
  ),
  f(
    "instant-noodles",
    "Instant noodles (dry block)",
    ["maggi", "instant noodles", "noodles packet"],
    [440, 9, 62, 17],
    [70, "1 pack"],
    { includesFat: true },
  ),
  f(
    "potato",
    "Potato (boiled)",
    ["potato", "boiled potato", "aloo"],
    [87, 1.9, 20, 0.1],
    [150, "1 medium"],
  ),
  f(
    "sweet-potato",
    "Sweet potato (boiled)",
    ["sweet potato", "shakarkandi"],
    [76, 1.4, 17.7, 0.1],
    [150, "1 medium"],
  ),

  // ── Dals, legumes & curries ─────────────────────────────────────────────
  f(
    "dal",
    "Dal (cooked)",
    [
      "dal",
      "daal",
      "dhal",
      "toor dal",
      "arhar dal",
      "moong dal",
      "masoor dal",
      "dal tadka",
      "yellow dal",
      "dal fry",
    ],
    [116, 6.5, 15, 3.3],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "dal-makhani",
    "Dal makhani",
    ["dal makhani", "dal makhni"],
    [160, 6.5, 14, 8.5],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "rajma",
    "Rajma curry",
    ["rajma", "rajma curry", "rajma masala"],
    [140, 6.5, 18, 4.5],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "chole",
    "Chole / chana masala",
    ["chole", "chana masala", "chickpea curry", "chhole"],
    [160, 7, 20, 6],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "sambar",
    "Sambar",
    ["sambar", "sambhar"],
    [75, 3, 10, 2.5],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "lentils-boiled",
    "Lentils (boiled)",
    ["lentils", "boiled lentils"],
    [116, 9, 20.1, 0.4],
    [200, "1 cup"],
  ),
  f(
    "dal-raw",
    "Dal / lentils (raw)",
    [
      "raw dal",
      "uncooked dal",
      "dry dal",
      "raw toor dal",
      "raw moong dal",
      "raw masoor dal",
      "raw lentils",
      "uncooked lentils",
    ],
    [345, 23, 58, 1.5],
    [190, "1 cup"],
  ),
  f(
    "chickpeas-boiled",
    "Chickpeas (boiled)",
    ["chickpeas", "boiled chana", "kabuli chana", "chana"],
    [164, 8.9, 27.4, 2.6],
    [160, "1 cup"],
  ),
  f(
    "roasted-chana",
    "Roasted chana",
    [
      "roasted chana",
      "bhuna chana",
      "roasted chickpeas",
      "roasted gram",
      "roasted bengal gram",
    ],
    [369, 22.5, 58, 5.2],
    [30, "1 handful"],
  ),
  f(
    "kidney-beans",
    "Kidney beans (boiled)",
    ["kidney beans"],
    [127, 8.7, 22.8, 0.5],
    [170, "1 cup"],
  ),
  f(
    "moong-sprouts",
    "Moong sprouts",
    ["sprouts", "moong sprouts", "sprouted moong"],
    [30, 3, 5.9, 0.2],
    [100, "1 bowl"],
  ),
  f(
    "soya-chunks",
    "Soya chunks (dry)",
    ["soya chunks", "soya", "soy chunks", "nutrela"],
    [345, 52, 33, 0.5],
    [50, "1 serving"],
  ),
  f("tofu", "Tofu (firm)", ["tofu"], [144, 17.3, 2.8, 8.7], [100, "1 serving"]),

  // ── Paneer & dairy ──────────────────────────────────────────────────────
  f(
    "paneer",
    "Paneer",
    ["paneer"],
    [265, 18.3, 1.2, 20.8],
    [100, "1 serving"],
    // A cube in tikka or a curry.
    { units: { piece: 20, cube: 20 } },
  ),
  f(
    "cottage-cheese",
    "Cottage cheese (Western, tub)",
    [
      "western cottage cheese",
      "cottage cheese tub",
      "low fat cottage cheese",
      "lowfat cottage cheese",
    ],
    [98, 11.1, 3.4, 4.3],
    [113, "½ cup"],
  ),
  f(
    "palak-paneer",
    "Palak paneer",
    ["palak paneer", "saag paneer"],
    [140, 7, 6, 10],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "paneer-butter-masala",
    "Paneer butter masala",
    [
      "paneer butter masala",
      "paneer makhani",
      "shahi paneer",
      "kadai paneer",
      "paneer curry",
      "matar paneer",
    ],
    [200, 8, 8, 15],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "curd",
    "Curd / dahi",
    ["curd", "dahi", "yogurt", "yoghurt", "plain yogurt"],
    [61, 3.5, 4.7, 3.3],
    [200, "1 bowl"],
    { units: { cup: 245 } },
  ),
  f(
    "greek-yogurt",
    "Greek yogurt (non-fat)",
    ["greek yogurt", "greek yoghurt", "hung curd"],
    [59, 10.2, 3.6, 0.4],
    [170, "1 cup"],
  ),
  f(
    "milk",
    "Milk (whole)",
    ["milk", "whole milk"],
    [61, 3.2, 4.8, 3.3],
    [250, "1 glass"],
    { units: { cup: 245 } },
  ),
  f(
    "full-cream-milk",
    "Milk (full cream, 6% fat)",
    ["full cream milk", "full fat milk", "amul gold"],
    [87, 3.3, 4.8, 6],
    [250, "1 glass"],
    { units: { cup: 245 } },
  ),
  f(
    "toned-milk",
    "Milk (toned)",
    ["toned milk", "low fat milk"],
    [58, 3.1, 4.7, 3],
    [250, "1 glass"],
    { units: { cup: 245 } },
  ),
  f(
    "skim-milk",
    "Milk (skimmed)",
    ["skim milk", "skimmed milk", "double toned milk"],
    [34, 3.4, 5, 0.1],
    [250, "1 glass"],
    { units: { cup: 245 } },
  ),
  f(
    "buttermilk",
    "Buttermilk / chaas",
    ["buttermilk", "chaas", "chaach", "mattha"],
    [25, 1.2, 2, 1.2],
    [250, "1 glass"],
    { units: { cup: 245 } },
  ),
  f(
    "lassi",
    "Sweet lassi",
    ["lassi", "sweet lassi"],
    [90, 3, 14, 2.5],
    [250, "1 glass"],
    { units: { cup: 245 } },
  ),
  f(
    "cheese",
    "Cheese (cheddar)",
    ["cheese", "cheddar", "cheese slice"],
    [403, 25, 1.3, 33],
    [20, "1 slice"],
  ),
  f(
    "feta",
    "Feta cheese",
    ["feta", "feta cheese"],
    [264, 14.2, 4.1, 21.3],
    [30, "1 serving"],
  ),
  f(
    "whey",
    "Whey protein powder",
    ["whey", "whey protein", "protein powder", "protein scoop"],
    [400, 78, 8, 6],
    [30, "1 scoop"],
    { volumeIsServing: true },
  ),
  f(
    // Numbers are the powder's (water adds nothing); grams are powder grams,
    // so "500 ml protein shake" is one 30 g scoop, not 500 g of whey.
    "protein-shake",
    "Protein shake (whey + water)",
    ["protein shake", "whey shake", "protein drink"],
    [400, 78, 8, 6],
    [30, "1 scoop"],
    { volumeIsServing: true },
  ),

  // ── Eggs, meat & fish ───────────────────────────────────────────────────
  f(
    "egg",
    "Egg (whole, boiled)",
    ["egg", "eggs", "boiled egg", "whole egg", "anda"],
    [155, 12.6, 1.1, 10.6],
    [50, "1 egg"],
  ),
  f(
    "egg-white",
    "Egg white",
    ["egg white", "egg whites"],
    [52, 10.9, 0.7, 0.2],
    [33, "1 white"],
  ),
  f(
    "egg-fried",
    "Egg (fried)",
    ["fried egg", "egg fry", "sunny side up", "bullseye", "half fry"],
    [196, 13.6, 0.8, 14.8],
    [46, "1 egg"],
    { includesFat: true },
  ),
  f(
    "omelette",
    "Omelette",
    ["omelette", "omelet", "masala omelette"],
    [154, 10.6, 0.6, 11.7],
    [120, "2-egg omelette"],
    { includesFat: true },
  ),
  f(
    "chicken-breast",
    "Chicken breast (cooked, skinless)",
    [
      "chicken breast",
      "chicken",
      "grilled chicken",
      "boiled chicken",
      "chicken tikka",
    ],
    [165, 31, 0, 3.6],
    [150, "1 portion"],
  ),
  f(
    "chicken-thigh",
    "Chicken thigh (cooked)",
    ["chicken thigh", "chicken leg"],
    [209, 26, 0, 10.9],
    [150, "1 portion"],
  ),
  f(
    "chicken-breast-raw",
    "Chicken breast (raw, skinless)",
    [
      "raw chicken breast",
      "raw chicken",
      "uncooked chicken breast",
      "uncooked chicken",
    ],
    [120, 22.5, 0, 2.6],
    [150, "1 portion"],
  ),
  f(
    "chicken-thigh-raw",
    "Chicken thigh (raw, skinless)",
    ["raw chicken thigh", "raw chicken leg", "uncooked chicken thigh"],
    [121, 19.7, 0, 4.1],
    [150, "1 portion"],
  ),
  f(
    "chicken-curry",
    "Chicken curry",
    ["chicken curry", "chicken masala", "chicken gravy"],
    [150, 14, 4, 9],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "butter-chicken",
    "Butter chicken",
    ["butter chicken", "murgh makhani", "chicken makhani"],
    [190, 13, 6, 13],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "mutton-curry",
    "Mutton curry",
    ["mutton curry", "mutton", "goat curry", "lamb curry"],
    [200, 15, 3, 14],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "fish",
    "Fish (cooked, lean)",
    ["fish", "rohu", "grilled fish", "fish fillet", "basa", "tilapia"],
    [130, 22, 0, 4.5],
    [150, "1 fillet"],
  ),
  f(
    "fish-curry",
    "Fish curry",
    ["fish curry"],
    [130, 12, 4, 7.5],
    [200, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "salmon",
    "Salmon (cooked)",
    ["salmon"],
    [206, 22, 0, 12.4],
    [150, "1 fillet"],
  ),
  f(
    "tuna",
    "Tuna (canned in water)",
    ["tuna", "canned tuna"],
    [116, 25.5, 0, 0.8],
    [100, "1 can"],
  ),
  f(
    "prawns",
    "Prawns (cooked)",
    ["prawns", "shrimp", "prawn"],
    [99, 24, 0.2, 0.3],
    [100, "1 serving"],
  ),

  // ── Vegetables & sabzi ──────────────────────────────────────────────────
  f(
    "mixed-sabzi",
    "Mixed veg sabzi",
    ["sabzi", "sabji", "mixed veg", "mixed vegetables", "veg curry", "subzi"],
    [90, 2.5, 9, 5],
    [150, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "aloo-sabzi",
    "Aloo sabzi",
    ["aloo sabzi", "aloo sabji", "potato curry", "aloo curry", "jeera aloo"],
    [110, 2, 15, 5],
    [150, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "bhindi",
    "Bhindi sabzi",
    ["bhindi", "bhindi sabzi", "okra", "bhindi fry"],
    [95, 2, 8, 6],
    [150, "1 bowl"],
    { includesFat: true },
  ),
  f(
    "salad",
    "Green salad",
    ["salad", "green salad", "mixed greens", "lettuce"],
    [20, 1.5, 3.5, 0.2],
    [100, "1 bowl"],
  ),
  f(
    "cucumber",
    "Cucumber",
    ["cucumber", "kheera"],
    [15, 0.7, 3.6, 0.1],
    [100, "1 medium"],
  ),
  f(
    "tomato",
    "Tomato",
    ["tomato", "tomatoes"],
    [18, 0.9, 3.9, 0.2],
    [100, "1 medium"],
  ),
  f(
    "onion",
    "Onion",
    ["onion", "onions", "pyaz"],
    [40, 1.1, 9.3, 0.1],
    [100, "1 medium"],
  ),
  f(
    "spinach",
    "Spinach (cooked)",
    ["spinach", "palak"],
    [23, 3, 3.8, 0.3],
    [100, "1 cup"],
  ),
  f(
    "broccoli",
    "Broccoli (cooked)",
    ["broccoli"],
    [35, 2.4, 7.2, 0.4],
    [90, "1 cup"],
  ),

  // ── Fruit ───────────────────────────────────────────────────────────────
  f(
    "banana",
    "Banana",
    ["banana", "bananas", "kela"],
    [89, 1.1, 22.8, 0.3],
    [118, "1 medium"],
  ),
  f(
    "apple",
    "Apple",
    ["apple", "apples"],
    [52, 0.3, 13.8, 0.2],
    [180, "1 medium"],
  ),
  f("mango", "Mango", ["mango", "aam"], [60, 0.8, 15, 0.4], [165, "1 cup"]),
  f(
    "orange",
    "Orange",
    ["orange", "oranges"],
    [47, 0.9, 11.8, 0.1],
    [130, "1 medium"],
  ),
  f("papaya", "Papaya", ["papaya"], [43, 0.5, 10.8, 0.3], [150, "1 cup"]),
  f("grapes", "Grapes", ["grapes"], [69, 0.7, 18.1, 0.2], [150, "1 cup"]),
  f(
    "watermelon",
    "Watermelon",
    ["watermelon"],
    [30, 0.6, 7.6, 0.2],
    [150, "1 cup"],
  ),
  f("avocado", "Avocado", ["avocado"], [160, 2, 8.5, 14.7], [70, "½ avocado"]),
  f(
    "dates",
    "Dates",
    ["dates", "date", "khajur"],
    [282, 2.5, 75, 0.4],
    [10, "1 date"],
    { units: { cup: 147 } },
  ),

  // ── Nuts, snacks & sweets ───────────────────────────────────────────────
  f(
    "peanuts",
    "Peanuts",
    ["peanuts", "groundnuts", "moongphali"],
    [567, 25.8, 16.1, 49.2],
    [30, "1 handful"],
    { units: { cup: 146 } },
  ),
  f(
    "almonds",
    "Almonds",
    ["almonds", "badam"],
    [579, 21.2, 21.6, 49.9],
    [28, "1 handful"],
    { units: { cup: 143, piece: 1.2 } },
  ),
  f(
    "peanut-butter",
    "Peanut butter",
    ["peanut butter"],
    [588, 25, 20, 50],
    [16, "1 tbsp"],
  ),
  f(
    "namkeen",
    "Namkeen / bhujia",
    ["bhujia", "namkeen", "mixture", "aloo bhujia", "sev"],
    [540, 13, 40, 36],
    [30, "1 handful"],
    { includesFat: true },
  ),
  f("samosa", "Samosa", ["samosa"], [290, 4.5, 30, 17], [80, "1 samosa"], {
    includesFat: true,
  }),
  f(
    "biscuit",
    "Biscuits",
    ["biscuit", "biscuits", "cookies", "marie biscuit"],
    [450, 7, 70, 15],
    [15, "2 biscuits"],
    { includesFat: true },
  ),
  f(
    "dark-chocolate",
    "Dark chocolate",
    ["dark chocolate", "chocolate"],
    [546, 4.9, 61, 31],
    [20, "2 squares"],
  ),
  f(
    "protein-bar",
    "Protein bar",
    ["protein bar"],
    [380, 30, 40, 12],
    [60, "1 bar"],
  ),
  f("hummus", "Hummus", ["hummus"], [166, 7.9, 14.3, 9.6], [30, "2 tbsp"]),
  f(
    "pizza",
    "Pizza (cheese)",
    ["pizza", "cheese pizza", "margherita"],
    [266, 11, 33, 10],
    [107, "1 slice"],
    { includesFat: true },
  ),

  // ── Drinks ──────────────────────────────────────────────────────────────
  f(
    "chai",
    "Chai (milk & sugar)",
    ["chai", "tea", "masala chai", "milk tea"],
    [50, 1.5, 7, 1.7],
    [150, "1 cup"],
  ),
  f(
    "coffee-black",
    "Black coffee",
    ["black coffee", "americano", "espresso"],
    [2, 0.3, 0, 0],
    [240, "1 cup"],
  ),
  f(
    "coffee-milk",
    "Coffee with milk",
    ["coffee", "milk coffee", "latte", "cappuccino", "filter coffee"],
    [35, 1.8, 3.5, 1.6],
    [200, "1 cup"],
  ),
  f(
    "cola",
    "Cola",
    ["coke", "cola", "pepsi", "soft drink"],
    [42, 0, 10.6, 0],
    [330, "1 can"],
  ),
  f(
    "orange-juice",
    "Orange juice",
    ["orange juice", "juice"],
    [45, 0.7, 10.4, 0.2],
    [250, "1 glass"],
    { units: { cup: 248 } },
  ),

  // ── Fats, sugar & condiments ────────────────────────────────────────────
  f(
    "oil",
    "Cooking oil",
    [
      "oil",
      "cooking oil",
      "olive oil",
      "vegetable oil",
      "sunflower oil",
      "mustard oil",
      "refined oil",
    ],
    [884, 0, 0, 100],
    [14, "1 tbsp"],
    { isFat: true },
  ),
  f("ghee", "Ghee", ["ghee", "desi ghee"], [900, 0, 0, 100], [5, "1 tsp"], {
    isFat: true,
  }),
  f("butter", "Butter", ["butter"], [717, 0.9, 0.1, 81], [5, "1 tsp"], {
    isFat: true,
  }),
  f("sugar", "Sugar", ["sugar", "cheeni"], [387, 0, 100, 0], [4, "1 tsp"]),
  f("honey", "Honey", ["honey"], [304, 0.3, 82, 0], [21, "1 tbsp"]),
  f(
    "mayonnaise",
    "Mayonnaise",
    ["mayonnaise", "mayo"],
    [680, 1, 0.6, 75],
    [14, "1 tbsp"],
  ),
  f(
    "ketchup",
    "Ketchup",
    ["ketchup", "tomato sauce"],
    [101, 1, 27, 0.1],
    [17, "1 tbsp"],
  ),
  f(
    "hot-sauce",
    "Hot sauce",
    ["hot sauce", "chilli sauce", "sriracha"],
    [11, 0.5, 1.8, 0.4],
    [5, "1 tsp"],
  ),
  f(
    "chutney",
    "Green chutney",
    ["chutney", "green chutney", "mint chutney"],
    [40, 1.5, 6, 1.2],
    [15, "1 tbsp"],
  ),
];

/**
 * Foods whose numbers are for the cooked state. A description that says raw
 * or uncooked must not land on these: 100 g of raw rice is ~360 kcal, cooked
 * ~130; raw chicken breast 120 vs 165 with a third more protein.
 */
export const COOKED_KEYS = new Set([
  "white-rice",
  "brown-rice",
  "jeera-rice",
  "veg-pulao",
  "chicken-biryani",
  "veg-biryani",
  "khichdi",
  "poha",
  "upma",
  "oats-cooked",
  "pasta",
  "quinoa",
  "potato",
  "sweet-potato",
  "dal",
  "dal-makhani",
  "rajma",
  "chole",
  "sambar",
  "lentils-boiled",
  "chickpeas-boiled",
  "kidney-beans",
  "palak-paneer",
  "paneer-butter-masala",
  "omelette",
  "egg-fried",
  "chicken-breast",
  "chicken-thigh",
  "chicken-curry",
  "butter-chicken",
  "mutton-curry",
  "fish",
  "fish-curry",
  "salmon",
  "prawns",
  "mixed-sabzi",
  "aloo-sabzi",
  "bhindi",
  "spinach",
  "broccoli",
]);

export const CURATED_FOODS: CuratedFood[] = TABLE.map((food) =>
  COOKED_KEYS.has(food.key) ? { ...food, cooked: true } : food,
);

export const COOKING_OIL_KEY = "oil";

const byKey = new Map(CURATED_FOODS.map((food) => [food.key, food]));

export function curatedByKey(key: string): CuratedFood | undefined {
  return byKey.get(key);
}
