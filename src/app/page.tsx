import { redirect } from "next/navigation";

// Home = the coach monitor (the old league picker was removed).
export default function HomePage() {
  redirect("/monitor");
}
