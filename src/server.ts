/**
 * Vercel entry point. Vercel looks for src/server.ts, checks that it imports express, and runs its
 * default export as a function. The app itself lives in web/server.ts (which only listens when it is
 * not on Vercel).
 */
import type { Express } from "express";
import "express";
import app from "./web/server.js";

const server: Express = app;
export default server;
