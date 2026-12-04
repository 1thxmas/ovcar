import { SiteHeader } from "@/components/shell";
import { sl } from "@/messages/sl";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="top" className="tool wrap flex flex-col gap-4">
        <h1 className="t-h2">{sl.errors.notFound}</h1>
        <div><a className="btn btn--primary min-h-11" href="/">{sl.errors.home}</a></div>
      </main>
    </>
  );
}
