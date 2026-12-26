import { z } from 'zod';
import type { ToolSpec } from '@sudobility/mcp_service';
import { INGREDIENT_SUBCATEGORIES } from '@sudobility/mixr_types';

/** Routes in `src/routes/ingredients.ts`, mounted at `/api/ingredients`. */
export const ingredientTools: ToolSpec[] = [
  {
    name: 'list_ingredients',
    description:
      'List the ingredient catalog (spirits, wines, other alcohol, fruit, spices, mixers), optionally only one subcategory. Returns an array of { id, subcategory, name, icon, createdAt }. The ids are what generate_recipe and update_preferences take as ingredient_ids. Public reference data.',
    route: 'GET /api/ingredients',
    input: {
      subcategory: z
        .enum(INGREDIENT_SUBCATEGORIES as [string, ...string[]])
        .optional()
        .describe(
          'Only return ingredients in this subcategory (see list_ingredient_subcategories). Omit for all.'
        ),
    },
  },
  {
    name: 'list_ingredient_subcategories',
    description:
      'List the valid ingredient subcategory values (spirit, wine, other_alcohol, fruit, spice, other). Returns an array of strings. Public reference data.',
    route: 'GET /api/ingredients/subcategories',
  },
  {
    name: 'get_ingredient',
    description:
      'Get one ingredient by id. Returns { id, subcategory, name, icon, createdAt }, or a 404 error if there is none. Public reference data.',
    route: 'GET /api/ingredients/:id',
    input: {
      id: z
        .number()
        .int()
        .positive()
        .describe('Ingredient id (from list_ingredients)'),
    },
  },
];
