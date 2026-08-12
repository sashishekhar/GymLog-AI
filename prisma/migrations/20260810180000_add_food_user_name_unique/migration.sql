-- Deduplicate Food rows that differ only by name case for the same user.
--
-- Within each group of (userId, lower(name)) duplicates, exactly one row is
-- kept (the "survivor"): the one with the most non-zero macro columns,
-- tie-broken to the earliest created, then the smallest id — all fully
-- deterministic.
--
-- MealItem.foodId -> Food.id is onDelete: Restrict, so a duplicate food cannot
-- be deleted while MealItems still reference it. Repoint every such MealItem
-- to the survivor first, then delete the duplicates. MealItem has no unique
-- (mealId, foodId) constraint, so two items in one meal that referenced two
-- case-variant duplicates safely collapse onto the same survivor.

-- Step 1: repoint MealItems that reference a duplicate food to the survivor.
WITH ranked AS (
  SELECT
    id,
    "userId",
    lower("name") AS name_key,
    ROW_NUMBER() OVER (
      PARTITION BY "userId", lower("name")
      ORDER BY
        (("calories" <> 0)::int +
         ("proteinGrams" <> 0)::int +
         ("carbGrams" <> 0)::int +
         ("fatGrams" <> 0)::int) DESC,
        "createdAt" ASC,
        id ASC
    ) AS rn
  FROM "Food"
)
UPDATE "MealItem" mi
SET "foodId" = s.id
FROM ranked d
JOIN ranked s
  ON d."userId" IS NOT DISTINCT FROM s."userId"
 AND d.name_key = s.name_key
 AND s.rn = 1
WHERE mi."foodId" = d.id
  AND d.rn > 1;

-- Step 2: delete the (now unreferenced) duplicate foods.
WITH ranked AS (
  SELECT
    id,
    "userId",
    lower("name") AS name_key,
    ROW_NUMBER() OVER (
      PARTITION BY "userId", lower("name")
      ORDER BY
        (("calories" <> 0)::int +
         ("proteinGrams" <> 0)::int +
         ("carbGrams" <> 0)::int +
         ("fatGrams" <> 0)::int) DESC,
        "createdAt" ASC,
        id ASC
    ) AS rn
  FROM "Food"
)
DELETE FROM "Food" f
USING ranked r
WHERE f.id = r.id AND r.rn > 1;

-- Step 3: functional unique index — at most one Food row per (user, lowercased
-- name). The route's case-insensitive lookup (name: { equals, mode:
-- "insensitive" }) emits LOWER(name) = LOWER($1), so this index also serves
-- those lookups.
CREATE UNIQUE INDEX "Food_userId_lower_name_key" ON "Food"("userId", lower("name"));
