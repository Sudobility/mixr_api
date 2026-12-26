/**
 * Every MCP tool, one per API route, grouped by the route file it wraps.
 * KEEP IN SYNC WITH THE ROUTES: `tests/unit/mcp-coverage.test.ts` fails when a
 * route has no tool or a tool names a route that is gone.
 */
import type { ToolSpec } from '@sudobility/mcp_service';
import { systemTools } from './system';
import { equipmentTools } from './equipment';
import { ingredientTools } from './ingredients';
import { moodTools } from './moods';
import { recipeTools } from './recipes';
import { userTools } from './users';
import { subscriptionTools } from './subscriptions';

export const allTools: ToolSpec[] = [
  ...systemTools,
  ...equipmentTools,
  ...ingredientTools,
  ...moodTools,
  ...recipeTools,
  ...userTools,
  ...subscriptionTools,
];
