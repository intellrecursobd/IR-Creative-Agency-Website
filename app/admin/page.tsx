import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AdminEditor from "../components/AdminEditor";
import { verifyAdminRequest } from "../lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const cookieJar = await cookies();
  const token = cookieJar.get("irc_admin")?.value;
  if (!token) redirect("/admin/login");

  const request = new Request("https://intellrecursocreative.com/admin", {
    headers: { cookie: `irc_admin=${token}` },
  });
  if (!(await verifyAdminRequest(request))) redirect("/admin/login");

  return <AdminEditor />;
}
