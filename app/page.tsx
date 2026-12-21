import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { Life } from "@/components/life/life";
async function Home() {
  const { claims } = await requireUser();
  return <Life user={claims.sub} />;
}
export default function Page() {
  return (
    <Suspense fallback={<p>Opening Life OS…</p>}>
      <Home />
    </Suspense>
  );
}
