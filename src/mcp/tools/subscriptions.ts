import { z } from 'zod';
import type { ToolSpec } from '@sudobility/mcp_service';

/** Routes in `src/routes/subscriptions.ts`, mounted at `/api/v1/users`. */
export const subscriptionTools: ToolSpec[] = [
  {
    name: 'get_subscription',
    description:
      "Get the signed-in user's subscription status. Returns { hasSubscription, entitlements, subscriptionStartedAt, platform }. Requires sign-in, and userId must be the signed-in user's own id (HTTP 403 otherwise). Read-only: subscriptions are bought and managed in the MIXR app, not here. Fails with HTTP 500 when the server has no subscription provider configured.",
    route: 'GET /api/v1/users/:userId/subscriptions',
    input: {
      userId: z
        .string()
        .min(1)
        .describe(
          "The signed-in user's own id: the id field from get_current_user"
        ),
      testMode: z
        .boolean()
        .optional()
        .describe(
          'true to read sandbox (test) purchases instead of production ones. Default false.'
        ),
    },
  },
];
