import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { AlarmClock, ArrowDownLeft, ArrowUpRight, CheckCircle, Check, Inbox, MapPin, ShieldCheck, XCircle, Star, UserPlus, Users } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import RateBorrowerModal from "@/components/RateBorrowerModal";
import { locale, t, tServer } from "@/i18n";
import { overdueText, useNavBadges } from "@/lib/navBadges";
import { besidesOpen, isUnread } from "@/lib/openRequests";
import { personName } from "@/lib/personName";

const typeConfig = {
  book_borrowed: { icon: ArrowDownLeft, bg: "bg-blue-100", color: "text-blue-600" },
  book_lent: { icon: ArrowUpRight, bg: "bg-amber-100", color: "text-amber-600" },
  book_returned_borrower: { icon: CheckCircle, bg: "bg-green-100", color: "text-green-600" },
  book_returned_lender: { icon: CheckCircle, bg: "bg-green-100", color: "text-green-600" },
  borrow_requested: { icon: Inbox, bg: "bg-purple-100", color: "text-purple-600" },
  handover: { icon: MapPin, bg: "bg-green-100", color: "text-green-600" },
  borrow_rejected: { icon: XCircle, bg: "bg-red-100", color: "text-red-600" },
  friend_request: { icon: UserPlus, bg: "bg-purple-100", color: "text-purple-600" },
  friend_too_far: { icon: UserPlus, bg: "bg-muted", color: "text-muted-foreground" },
  friend_joined: { icon: UserPlus, bg: "bg-green-100", color: "text-green-600" },
  shelf_invite: { icon: Users, bg: "bg-purple-100", color: "text-purple-600" },
  shelf_joined: { icon: Users, bg: "bg-green-100", color: "text-green-600" },
  shelf_ended: { icon: Users, bg: "bg-muted", color: "text-muted-foreground" },
  group_admin: { icon: ShieldCheck, bg: "bg-green-100", color: "text-green-600" },
  group_invite: { icon: UserPlus, bg: "bg-purple-100", color: "text-purple-600" },
  group_added: { icon: UserPlus, bg: "bg-green-100", color: "text-green-600" },
  group_joined: { icon: UserPlus, bg: "bg-green-100", color: "text-green-600" },
};
const depositConfig = { icon: ShieldCheck, bg: "bg-purple-100", color: "text-purple-600" };

// What still needs them in Lending. It stays until it's dealt with, whatever they've read.
function OpenItem({ icon: Icon, title, children, to, action }) {
  return (
    <div className="flex items-start gap-3 p-3 border rounded-xl bg-accent/40 border-clay/40">
      <div className="w-8 h-8 rounded-full bg-clay/15 flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4 text-clay" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium"><bdi>{title}</bdi></p>
        {children && <p className="text-sm text-muted-foreground">{children}</p>}
      </div>
      <Button asChild variant="ghost" size="sm"><Link to={to}>{action}</Link></Button>
    </div>
  );
}

export default function NotificationFeed({ userEmail, onUnreadChange }) {
  const [all, setNotifications] = useState([]);
  const badges = useNavBadges();
  const open = badges.requests || [];
  const overdue = overdueText(badges);
  const notifications = besidesOpen(all, open);
  const [loading, setLoading] = useState(true);
  const [ratingNotification, setRatingNotification] = useState(null);

  useEffect(() => {
    if (!userEmail) return;
    load();
  }, [userEmail]);

  const handleRated = async (notification) => {
    setNotifications((prev) => prev.map((n) => (n.id === notification.id ? { ...n, rated: true } : n)));
    setRatingNotification(null);
    await api.entities.Notification.update(notification.id, { rated: true }).catch(() => {});
  };

  const load = async () => {
    setLoading(true);
    try {
      const items = await api.entities.Notification.filter({ recipient_email: userEmail }, "-created_date", 50);
      setNotifications(items);
      onUnreadChange?.(items.filter(isUnread).length);
    } catch (e) {
      console.error("Failed to load notifications", e);
    } finally {
      setLoading(false);
    }
  };

  const markAllRead = async () => {
    const unread = all.filter((n) => !n.read);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    onUnreadChange?.(0);
    await Promise.all(unread.map((n) => api.entities.Notification.update(n.id, { read: true }))).catch(() => {});
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (notifications.length === 0 && !open.length && !overdue) {
    return (
      <div className="text-center px-4 py-10 border border-dashed border-border rounded-2xl">
        <div className="text-4xl mb-3">🔔</div>
        <h3 className="font-fraunces text-lg mb-1">{t("No notifications yet")}</h3>
        <p className="text-muted-foreground text-sm max-w-sm mx-auto">
          {t("You'll be notified here when you borrow, lend, or return books.")}
        </p>
      </div>
    );
  }

  const hasUnread = notifications.some(isUnread);

  return (
    <div className="space-y-3">
      {open.map((r) => (
        <OpenItem key={r.id} icon={Inbox} title={r.book_title} to={`/dashboard?tab=lending&request=${r.id}`} action={r.status === "pending" ? t("Review") : t("View")}>
          <bdi>{personName(r.requester_name, r.requester_email)}</bdi> · {r.status === "pending" ? t("Waiting for your answer") : t("Approved, not lent yet")}
        </OpenItem>
      ))}
      {overdue && <OpenItem icon={AlarmClock} title={overdue} to="/dashboard?tab=lending" action={t("View")} />}
      {hasUnread && (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={markAllRead} className="gap-1.5 text-muted-foreground">
            <Check className="w-3.5 h-3.5" /> {t("Mark all as read")}
          </Button>
        </div>
      )}
      {notifications.map((item) => {
        const config = typeConfig[item.type] || (item.deposit_id && depositConfig) || typeConfig.book_borrowed;
        const Icon = config.icon;
        return (
          <div
            key={item.id}
            className={`flex items-start gap-3 p-3 border rounded-xl ${
              isUnread(item) ? "bg-accent/40 border-primary/20" : "bg-card border-border"
            }`}
          >
            <div className={`w-8 h-8 rounded-full ${config.bg} flex items-center justify-center shrink-0`}>
              <Icon className={`w-4 h-4 ${config.color}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{tServer(item.title)}</p>
              <p className="text-sm text-muted-foreground">{tServer(item.message)}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {new Date(item.created_date).toLocaleDateString(locale)}
              </p>
            </div>
            {item.deposit_id ? (
              <Link to={`/deposit/${item.deposit_id}`}>
                <Button variant="ghost" size="sm">{t("View")}</Button>
              </Link>
            ) : item.type === "friend_request" ? (
              <Link to="/friends">
                <Button variant="ghost" size="sm">{t("Review")}</Button>
              </Link>
            ) : item.type === "shelf_invite" || item.type === "shelf_joined" ? (
              <Link to="/dashboard">
                <Button variant="ghost" size="sm">{item.type === "shelf_invite" ? t("Review") : t("View")}</Button>
              </Link>
            ) : item.type === "group_added" && item.group_id ? (
              <Link to={`/groups/${item.group_id}`}>
                <Button variant="ghost" size="sm">{t("View")}</Button>
              </Link>
            ) : item.type === "group_invite" ? (
              <Link to="/groups">
                <Button variant="ghost" size="sm">{t("Review")}</Button>
              </Link>
            ) : item.type === "handover" ? (
              <Link to="/dashboard?tab=lending">
                <Button variant="ghost" size="sm">{t("View")}</Button>
              </Link>
            ) : item.type === "borrow_requested" ? (
              <Link to="/dashboard?tab=requests">
                <Button variant="ghost" size="sm">{t("Review")}</Button>
              </Link>
            ) : item.type === "book_returned_lender" && item.borrower_email && !item.rated ? (
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setRatingNotification(item)}>
                <Star className="w-3.5 h-3.5" /> {t("Rate")}
              </Button>
            ) : item.book_id ? (
              <Link to={`/book/${item.book_id}`}>
                <Button variant="ghost" size="sm">{t("View")}</Button>
              </Link>
            ) : null}
          </div>
        );
      })}

      {ratingNotification && (
        <RateBorrowerModal
          borrowerEmail={ratingNotification.borrower_email}
          borrowerName={ratingNotification.borrower_name}
          bookId={ratingNotification.book_id}
          bookTitle={ratingNotification.book_title}
          notificationId={ratingNotification.id}
          onSaved={() => handleRated(ratingNotification)}
          onClose={() => setRatingNotification(null)}
        />
      )}
    </div>
  );
}