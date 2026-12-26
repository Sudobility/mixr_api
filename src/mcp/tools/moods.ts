import { z } from 'zod';
import type { ToolSpec } from '@sudobility/mcp_service';

/** Routes in `src/routes/moods.ts`, mounted at `/api/moods`. */
export const moodTools: ToolSpec[] = [
  {
    name: 'list_moods',
    description:
      'List the moods a recipe can be generated for. Returns an array of { id, emoji, name, description, exampleDrinks, imageName, createdAt }. The id is what generate_recipe takes as mood_id. Public reference data.',
    route: 'GET /api/moods',
  },
  {
    name: 'get_mood',
    description:
      'Get one mood by id. Returns { id, emoji, name, description, exampleDrinks, imageName, createdAt }, or a 404 error if there is none. Public reference data.',
    route: 'GET /api/moods/:id',
    input: {
      id: z.number().int().positive().describe('Mood id (from list_moods)'),
    },
  },
];
