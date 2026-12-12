// GET /api/ai -> AI status for the app (never 401).
// POST /api/ai { op, ... } -> consent, coach, review, parse, report. Everything is a POST with a JSON
// body, so message text never appears in URLs or logs. Standard CSRF (X-FP: 1, JSON, Origin).
// Shapes and rules: docs/PHASE3-SPEC.md sections 5 to 7. Logic: lib/server/ai/.
import { handleGet, handlePost } from '../lib/server/ai/index.js';
import { api } from '../lib/server/http.js';

export default api({
  GET: handleGet,
  POST: handlePost,
});
