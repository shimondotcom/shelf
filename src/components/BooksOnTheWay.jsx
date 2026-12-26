import { useEffect } from "react";
import { api } from "@/api/client";
import HandoverPlan from "@/components/HandoverPlan";
import { rich } from "@/i18n";
import { personName } from "@/lib/personName";
import { useRemembered } from "@/lib/remembered";
import { useOnReturn } from "@/hooks/useOnReturn";

// An old yes that led nowhere isn't worth showing.
const RECENT = 60 * 24 * 60 * 60 * 1000;

// Books someone said yes to that they don't have yet: where to pick each one up, or when to
// meet. Shows nothing when there are none.
export default function BooksOnTheWay({ email, onPickedUp }) {
  const [requests, setRequests] = useRemembered("books-on-the-way", []);

  const load = async () => {
    try {
      const rows = await api.entities.LendingRequest.filter({ requester_email: email, status: "approved" }, "-created_date", 50);
      setRequests(rows.filter((r) => r.handover || Date.now() - new Date(r.updated_date).getTime() < RECENT));
    } catch (e) {
      console.error("Failed to load books on the way", e);
    }
  };
  useEffect(() => { if (email) load(); }, [email]);
  useOnReturn(load);

  if (!requests.length) return null;
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {requests.map((r) => {
        const name = personName(r.owner_name, r.owner_email);
        return (
          <div key={r.id} className="p-4 border border-border rounded-xl bg-card">
            <p className="text-sm text-muted-foreground">
              {rich("<0>{title}</0> from {name}", { title: r.book_title, name }, [<span className="font-medium text-foreground" />])}
            </p>
            <HandoverPlan
              request={r}
              role="borrower"
              name={name}
              onChange={(handover) => setRequests((all) => all.map((x) => (x.id === r.id ? { ...x, handover } : x)))}
              onPickedUp={() => { setRequests((all) => all.filter((x) => x.id !== r.id)); onPickedUp?.(); }}
            />
          </div>
        );
      })}
    </div>
  );
}
