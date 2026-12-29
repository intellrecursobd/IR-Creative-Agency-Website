import { expiredAdminCookie, sameOrigin } from "../../../lib/admin-auth";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: "Sign out from this website." }, { status: 403 });
  }
  const secure = new URL(request.url).protocol === "https:";
  return Response.json(
    { success: true },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": expiredAdminCookie(secure),
      },
    },
  );
}
