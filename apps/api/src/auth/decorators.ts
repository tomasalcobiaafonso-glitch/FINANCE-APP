import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import type { AuthedRequest } from "./auth.types";

export const IS_PUBLIC = "isPublic";
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Rotas de configuração: só Web (categorias, KPIs, layouts, automações, orçamentos). */
export const WEB_ONLY = "webOnly";
export const WebOnly = () => SetMetadata(WEB_ONLY, true);

export const CurrentActor = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().actor);

/** true se o access token foi emitido após segundo fator. */
export const SessionMfa = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().mfa);
