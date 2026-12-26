---
name: mixr-bartender
description: Use when the user wants a cocktail made, suggested, or looked up with MIXR, or wants to manage their MIXR account. Trigger on /mixr-bartender, "make me a drink", "what cocktail can I make with what I have", "I have gin and limes, what can I mix", "generate a cocktail recipe", "something for a party / a cozy night", "set up my bar in MIXR", "update my ingredients", "show my MIXR recipes", "my favorite cocktails", "save this recipe to favorites", "rate this cocktail", "how is this recipe rated", or "what's my MIXR subscription".
---

# MIXR Bartender

MIXR generates cocktail recipes with AI. The user says what bar equipment and
ingredients they have and what mood they are in; MIXR writes a recipe that uses
them, saves it, and lets people rate and favorite it. This skill drives MIXR
through its MCP tools.

## MCP server used

The **{{SERVER_NAME}}** MCP server, hosted by the MIXR API itself at
`{{MCP_URL}}`. Nothing runs locally and there is nothing to configure. On first
use the client opens a browser page where the user signs in to their MIXR
account and approves the connection; after that the tools act as that user.

If the tools below are unavailable, the server is not connected. Ask the user
to enable the MIXR plugin, or to add `{{MCP_URL}}` as an HTTP MCP server in
their client, and stop. Never invent ids or recipes in place of tool results.

| Group | Tools | Sign-in |
|---|---|---|
| Catalogs | `list_equipment`, `list_equipment_subcategories`, `get_equipment`, `list_ingredients`, `list_ingredient_subcategories`, `get_ingredient`, `list_moods`, `get_mood` | no |
| Recipes | `generate_recipe` | yes |
| | `list_recipes`, `get_recipe` | no |
| Ratings | `rate_recipe`, `delete_recipe_rating` | yes |
| | `list_recipe_ratings`, `get_recipe_rating_summary` | no |
| Me | `get_current_user`, `update_current_user`, `get_preferences`, `update_preferences`, `list_my_recipes`, `list_favorites`, `add_favorite`, `remove_favorite`, `get_subscription` | yes |
| Service | `get_api_info`, `check_api_health` | no |

## Object model

- **Equipment** and **ingredients**: fixed catalogs. Each item has an integer
  `id`, a `name`, and a `subcategory` (equipment: essential, glassware,
  garnish, advanced; ingredients: spirit, wine, other_alcohol, fruit, spice,
  other). Users cannot add items.
- **Mood**: one of a fixed list (`id`, `emoji`, `name`, `description`,
  `exampleDrinks`). It steers the style of the generated drink.
- **Preferences**: the user's saved bar, two id lists (`equipment_ids`,
  `ingredient_ids`).
- **Recipe**: `id`, `name`, `description`, `mood`, `ingredients` (each with an
  `amount`), ordered `steps`, `equipment`. Created only by `generate_recipe`.
  Recipes are public: anyone can list and read them. They cannot be edited or
  deleted.
- **Rating**: 1-5 `stars` plus an optional `review` (500 characters). One per
  user per recipe. Ratings are public and show the author's display name and
  email.
- **Favorite**: a bookmark from the user to any recipe.

All ids are integers, except the user id (a string, from `get_current_user`).

## Workflows

### Make a drink

1. `list_moods`, and match the user's request to one mood. If nothing fits
   clearly, show the moods (emoji, name, description) and ask.
2. Decide the bar:
   - Returning user: `get_preferences`. If both lists are non-empty and the
     user did not name specific items, skip to step 3 and omit the id lists.
   - User named what they have ("gin, limes, a shaker"): `list_ingredients`
     and `list_equipment`, then match their words to catalog names. Tell the
     user about anything with no match instead of guessing a substitute.
3. `generate_recipe` with `mood_id`, plus `equipment_ids` and `ingredient_ids`
   when you have them. An omitted or empty list falls back to the saved
   preferences for that list.
4. Present the result: name, description, ingredients with amounts, numbered
   steps, equipment. Keep the recipe `id` for follow-ups.
5. Offer the natural next steps: `add_favorite`, `rate_recipe` after they have
   tried it, or saving the bar they just described with `update_preferences`.

Call `generate_recipe` once per request. Every call runs the LLM (it can take
a while), saves a new public recipe, and returns a different drink. To show a
recipe again use `get_recipe`. Generate again only when the user asks for
another one.

### Set up or change the saved bar

1. `get_preferences` for the current lists.
2. `list_equipment` and `list_ingredients` to map names to ids (filter with
   `subcategory` to keep the lists short).
3. `update_preferences` with the **complete** new `equipment_ids` and
   `ingredient_ids`. Both are required and both replace what was saved: to add
   one bottle, send the old list plus the new id. Sending `[]` clears a list.
4. Confirm by naming what is now saved.

### Look back

- "My recipes": `list_my_recipes` (newest first; `limit`, `offset`).
- "My favorites": `list_favorites`.
- "What are people making": `list_recipes`.
- One recipe in full: `get_recipe`.

### Rate and review

- `rate_recipe` with the recipe `id`, `stars`, and optionally `review`.
  Calling it again replaces the user's earlier rating of that recipe, and
  leaving out `review` clears the old review; when changing only the stars,
  pass the existing review text again.
- `get_recipe_rating_summary` for the average and the 1-5 distribution;
  `list_recipe_ratings` for individual reviews (`sort`: newest, oldest,
  highest, lowest).
- `delete_recipe_rating` removes the user's own rating for good. Confirm with
  the user first. It needs the rating `id` from `rate_recipe` or
  `list_recipe_ratings`.

### Account

- `get_current_user` returns the profile; `update_current_user` changes the
  display name shown on ratings.
- `get_subscription` takes `userId`, the `id` from `get_current_user`. It is
  read-only: subscriptions are bought and managed in the MIXR app.

## Gotchas

- `generate_recipe` fails with HTTP 400 when a list is empty and the user has
  no saved preferences for it, and when none of the given ids exist. Fix the
  input; do not retry unchanged.
- The recipe can list fewer ingredients than the model intended: only
  ingredients whose names match the ones sent are stored. Read the steps as
  well as the ingredient list.
- `update_preferences` is replace, not merge. Never send a partial list.
- Recipes are permanent and public. Do not put anything private in a request
  on the assumption it can be removed later, and do not generate recipes in
  bulk.
- `add_favorite` and `remove_favorite` succeed even when nothing changes
  (already a favorite, or not one).
- A tool error such as `MIXR API error (HTTP 401)` on a signed-in tool means
  the connection has expired or was revoked: ask the user to reconnect.
- MIXR recipes contain alcohol unless the chosen ingredients do not. If the
  user asks for a non-alcoholic drink, pick only non-alcoholic ingredient ids.
