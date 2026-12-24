import { useState, useEffect } from "react";
import { Users, Mail, X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { useToast } from "@/components/ui/use-toast";
import { locale, t } from "@/i18n";
import { personName } from "@/lib/personName";

export default function WaitlistList({ bookId, bookTitle, libraryId, onNotify }) {
  const confirm = useConfirm();
  const { toast } = useToast();
  const [waitlist, setWaitlist] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadWaitlist();
  }, [bookId]);

  const loadWaitlist = async () => {
    const records = await api.entities.Waitlist.filter({ book_id: bookId });
    // Sort by created_date (first to join = first in line)
    const sorted = records.sort((a, b) => new Date(a.created_date) - new Date(b.created_date));
    setWaitlist(sorted);
    setLoading(false);
  };

  const handleNotify = async (person) => {
    try {
      const res = await api.functions.invoke("notifyWaitlistPerson", { waitlist_id: person.id });
      if (res?.data?.error) throw new Error(res.data.error);
      setWaitlist(prev => prev.map(w => w.id === person.id ? { ...w, notified: true } : w));
      onNotify?.(person);
      toast({ title: t("Email sent"), description: t("{name} knows \"{bookTitle}\" is available.", { name: personName(person.name, person.email), bookTitle }) });
    } catch (error) {
      console.error("Failed to send notification:", error);
      toast({ title: t("Couldn't send the email"), description: error?.response?.data?.error || error.message, variant: "destructive" });
    }
  };

  const handleRemove = async (id) => {
    const ok = await confirm({
      title: t("Remove from waitlist?"),
      description: t("This person will be removed from the waitlist for this book."),
      confirmText: t("Remove"),
    });
    if (!ok) return;
    await api.entities.Waitlist.delete(id);
    setWaitlist(prev => prev.filter(w => w.id !== id));
  };

  if (loading) {
    return <div className="text-center py-4 text-sm text-muted-foreground">{t("Loading waitlist...")}</div>;
  }

  if (waitlist.length === 0) {
    return null;
  }

  return (
    <div className="mt-6 border-t border-border pt-6">
      <div className="flex items-center gap-2 mb-4">
        <Users className="w-5 h-5 text-primary" />
        <h3 className="font-fraunces text-lg font-medium">{t("Waitlist ({count})", { count: waitlist.length })}</h3>
      </div>
      <div className="space-y-3">
        {waitlist.map((person, index) => (
          <div
            key={person.id}
            className="flex items-center justify-between p-3 bg-accent/50 border border-border rounded-lg"
          >
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-medium flex items-center justify-center">
                {index + 1}
              </div>
              <div>
                <p className="text-sm font-medium">{personName(person.name, person.email)}</p>
                <p className="text-xs text-muted-foreground">
                  {t("Joined {createdDate}", { createdDate: new Date(person.created_date).toLocaleDateString(locale) })}
                  {person.notified && <> • {t("Notified")}</>}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleNotify(person)}
                disabled={person.notified}
                className="text-muted-foreground hover:text-primary"
              >
                <Mail className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleRemove(person.id)}
                className="text-muted-foreground hover:text-red-500"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}