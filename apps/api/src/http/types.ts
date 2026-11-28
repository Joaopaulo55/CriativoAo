// Tipos HTTP independentes de framework: handlers e regras de segurança testam-se sem Express.
export interface UploadedFile { fieldName: string; filename: string; mimetype: string; buffer: Buffer }
export interface HttpRequest {
  method: string; path: string; query: Record<string, string>; headers: Record<string, string | undefined>;
  body: unknown; file?: UploadedFile; ip: string; requestId: string;
}
export interface HttpResponse { status: number; headers?: Record<string, string>; setCookies?: string[]; body?: unknown }
export interface Principal {
  userId: string; username: string; roles: readonly string[]; permissions: ReadonlySet<string>; sessionId: string; via: 'cookie' | 'bearer';
}
export interface RouteContext { principal: Principal | null; params: Record<string, string> }
export type AuthMode = 'public' | 'user' | 'optional';
export interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; path: string; auth: AuthMode; multipart?: boolean;
  handler: (req: HttpRequest, ctx: RouteContext) => Promise<HttpResponse>;
}
export const hasPermission = (p: Principal | null, perm: string): boolean => !!p && p.permissions.has(perm);
export const hasRole = (p: Principal | null, role: string): boolean => !!p && p.roles.includes(role);
