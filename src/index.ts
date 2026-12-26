import { app } from './app';
import { env } from './config/env';

// Start server
const port = parseInt(env.PORT);

console.log(`
╔════════════════════════════════════════╗
║                                        ║
║     🍸 MIXR API Server Starting 🍸     ║
║                                        ║
╚════════════════════════════════════════╝

Environment: ${env.NODE_ENV}
Port: ${port}
API: http://localhost:${port}
Health: http://localhost:${port}/health

Available endpoints:
  GET    /api/equipment
  GET    /api/equipment/:id
  GET    /api/equipment/subcategories

  GET    /api/ingredients
  GET    /api/ingredients/:id
  GET    /api/ingredients/subcategories

  GET    /api/moods
  GET    /api/moods/:id

  POST   /api/recipes/generate (🔐 auth required)
  GET    /api/recipes
  GET    /api/recipes/:id
  POST   /api/recipes/:id/ratings (🔐 auth required)
  GET    /api/recipes/:id/ratings
  GET    /api/recipes/:id/ratings/aggregate
  DELETE /api/recipes/:recipeId/ratings/:ratingId (🔐 auth required)

  GET    /api/users/me (🔐 auth required)
  PUT    /api/users/me (🔐 auth required)
  GET    /api/users/me/preferences (🔐 auth required)
  PUT    /api/users/me/preferences (🔐 auth required)
  GET    /api/users/me/recipes (🔐 auth required)
  GET    /api/users/me/favorites (🔐 auth required)
  POST   /api/users/me/favorites (🔐 auth required)
  DELETE /api/users/me/favorites/:recipeId (🔐 auth required)

  POST   /mcp               MCP server (OAuth sign-in; one tool per route above)
  GET    /mcp/info          MCP URL, plugin URL, skills
  GET    /mcp/plugin.zip    Claude plugin download

🔐 = Requires Firebase authentication token

Ready to mix some cocktails! 🎉
`);

export default {
  port,
  fetch: app.fetch,
};
