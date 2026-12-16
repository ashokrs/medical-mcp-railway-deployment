/**
 * Vercel entry point. Vercel looks for src/server.ts and runs the default export as a function;
 * the app itself lives in web/server.ts (which only listens when it is not on Vercel).
 */
import app from "./web/server.js";

export default app;
