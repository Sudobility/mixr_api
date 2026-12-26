import type { ToolSpec } from '@sudobility/mcp_service';

/** Routes defined directly on the root app (`src/app.ts`). */
export const systemTools: ToolSpec[] = [
  {
    name: 'get_api_info',
    description:
      'Get basic information about the MIXR API. Returns { name, version, status }. Public, no sign-in needed.',
    route: 'GET /',
  },
  {
    name: 'check_api_health',
    description:
      'Check that the MIXR API is up. Returns { status: "healthy", version }. Public, no sign-in needed. It does not test the database or the recipe-generating LLM.',
    route: 'GET /health',
  },
];
