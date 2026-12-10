import { ArgumentsHost, Catch, ExceptionFilter } from "@nestjs/common";
import { ZodError } from "zod";

@Catch(ZodError)
export class ZodExceptionFilter implements ExceptionFilter {
  catch(err: ZodError, host: ArgumentsHost) {
    host.switchToHttp().getResponse().status(422).json({
      statusCode: 422,
      error: "Dados inválidos",
      issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
}
