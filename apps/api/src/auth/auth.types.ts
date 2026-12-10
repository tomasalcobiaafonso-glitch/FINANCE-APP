import type { Actor } from "@fc/domain";
import type { Request } from "express";

export type AuthedRequest = Request & { actor: Actor; mfa: boolean };
