import type { Knex } from "knex";
import { preconRepository } from "../panda-ai/pdf-takeoff/repository.ts";
import { preconService } from "../panda-ai/pdf-takeoff/service.ts";
import { plansRepository } from "../proposals/plans-repository.ts";
import { takeoffsRepository } from "./repository.ts";
import { takeoffsService } from "./service.ts";

// One wiring for every route that touches a take-off folder. Pass a
// transaction handle to make a multi-table change atomic.
export const composeTakeoffs = (db: Knex) =>
  takeoffsService({ repo: takeoffsRepository(db), plans: plansRepository(db), sessions: preconService(preconRepository(db)) });
