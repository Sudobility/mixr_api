import { z } from 'zod';
import type { ToolSpec } from '@sudobility/mcp_service';

const USER_SHAPE = '{ id, email, display_name, created_at, updated_at }';
const PREFERENCES_SHAPE = '{ equipment_ids, ingredient_ids, updated_at }';
const RECIPE_SHAPE =
  '{ id, name, description, moodId, createdAt, mood, ingredients: [{ id, name, icon, amount }], steps: [string], equipment: [{ id, name, icon }] }';

/**
 * Routes in `src/routes/users.ts`, mounted at `/api/users`. Every one acts on
 * the signed-in user ("me"); there is no way to address another user.
 */
export const userTools: ToolSpec[] = [
  {
    name: 'get_current_user',
    description: `Get the signed-in user's MIXR profile. Returns ${USER_SHAPE}; id is the user id that get_subscription takes. Requires sign-in. The profile is created on first use from the account's email.`,
    route: 'GET /api/users/me',
  },
  {
    name: 'update_current_user',
    description: `Change the signed-in user's display name (shown next to their ratings). Returns the updated profile: ${USER_SHAPE}. Requires sign-in.`,
    route: 'PUT /api/users/me',
    input: {
      display_name: z
        .string()
        .min(1)
        .max(255)
        .describe('New display name, 1-255 characters'),
    },
  },
  {
    name: 'get_preferences',
    description: `Get the signed-in user's saved bar: the equipment and ingredient ids they have on hand, which generate_recipe falls back to. Returns ${PREFERENCES_SHAPE} (empty arrays if never saved). Requires sign-in.`,
    route: 'GET /api/users/me/preferences',
  },
  {
    name: 'update_preferences',
    description: `Save the signed-in user's bar. Returns the saved ${PREFERENCES_SHAPE}. Requires sign-in. Both lists are REPLACED in full, not merged: to add or remove one item, read get_preferences first and send the complete new lists.`,
    route: 'PUT /api/users/me/preferences',
    input: {
      equipment_ids: z
        .array(z.number().int().positive())
        .describe(
          'The complete list of equipment ids the user has (from list_equipment). Replaces the saved list; [] clears it.'
        ),
      ingredient_ids: z
        .array(z.number().int().positive())
        .describe(
          'The complete list of ingredient ids the user has (from list_ingredients). Replaces the saved list; [] clears it.'
        ),
    },
  },
  {
    name: 'list_my_recipes',
    description: `List the recipes the signed-in user generated, newest first, with pagination. Returns an array of ${RECIPE_SHAPE}. Requires sign-in.`,
    route: 'GET /api/users/me/recipes',
    input: {
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe('Page size, 1-100. Default 20.'),
      offset: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Number of recipes to skip. Default 0.'),
    },
  },
  {
    name: 'list_favorites',
    description: `List the signed-in user's favorite recipes, with pagination. Returns an array of ${RECIPE_SHAPE}. Requires sign-in. Pages are taken most-recently-favorited first, but the order of recipes within a page is not guaranteed.`,
    route: 'GET /api/users/me/favorites',
    input: {
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe('Page size, 1-100. Default 20.'),
      offset: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Number of favorites to skip. Default 0.'),
    },
  },
  {
    name: 'add_favorite',
    description:
      "Add a recipe to the signed-in user's favorites. Returns { message }. Requires sign-in. Any recipe can be favorited, not only the user's own; adding one that is already a favorite succeeds and changes nothing. 404 error if the recipe does not exist.",
    route: 'POST /api/users/me/favorites',
    input: {
      recipe_id: z
        .number()
        .int()
        .positive()
        .describe('Id of the recipe to favorite'),
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'remove_favorite',
    description:
      "Remove a recipe from the signed-in user's favorites. Returns { message }. Requires sign-in. The recipe itself is not deleted and can be favorited again; removing one that is not a favorite also succeeds.",
    route: 'DELETE /api/users/me/favorites/:recipeId',
    input: {
      recipeId: z
        .number()
        .int()
        .positive()
        .describe('Id of the recipe to remove from favorites'),
    },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
];
