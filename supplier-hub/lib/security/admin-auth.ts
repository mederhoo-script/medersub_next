import { timingSafeEqual } from "node:crypto";
export function isAuthorizedAdmin(request:Request):boolean { const expected=process.env.SUPPLIER_HUB_ADMIN_KEY; const supplied=request.headers.get("x-supplier-admin-key"); if(!expected||!supplied)return false; const a=Buffer.from(expected); const b=Buffer.from(supplied); return a.length===b.length&&timingSafeEqual(a,b); }
export function unauthorized(){return Response.json({error:"unauthorized"},{status:401,headers:{"Cache-Control":"no-store"}});}
