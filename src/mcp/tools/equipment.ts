import { z } from 'zod';
import type { ToolSpec } from '@sudobility/mcp_service';
import { EQUIPMENT_SUBCATEGORIES } from '@sudobility/mixr_types';

/** Routes in `src/routes/equipment.ts`, mounted at `/api/equipment`. */
export const equipmentTools: ToolSpec[] = [
  {
    name: 'list_equipment',
    description:
      'List the bar equipment catalog (shakers, strainers, glassware, garnish tools, ...), optionally only one subcategory. Returns an array of { id, subcategory, name, icon, createdAt }. The ids are what generate_recipe and update_preferences take as equipment_ids. Public reference data.',
    route: 'GET /api/equipment',
    input: {
      subcategory: z
        .enum(EQUIPMENT_SUBCATEGORIES as [string, ...string[]])
        .optional()
        .describe(
          'Only return equipment in this subcategory (see list_equipment_subcategories). Omit for all.'
        ),
    },
  },
  {
    name: 'list_equipment_subcategories',
    description:
      'List the valid equipment subcategory values (essential, glassware, garnish, advanced). Returns an array of strings. Public reference data.',
    route: 'GET /api/equipment/subcategories',
  },
  {
    name: 'get_equipment',
    description:
      'Get one equipment item by id. Returns { id, subcategory, name, icon, createdAt }, or a 404 error if there is none. Public reference data.',
    route: 'GET /api/equipment/:id',
    input: {
      id: z
        .number()
        .int()
        .positive()
        .describe('Equipment id (from list_equipment)'),
    },
  },
];
