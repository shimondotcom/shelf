import { useState, useEffect } from "react";
import { Loader2, Save, Eye, EyeOff, ChevronDown, ChevronUp, Mail, Play } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import {
  renderEmail, paragraph, subheading, list, bookCard, sectionTitle, signoff,
} from "../../../functions/shared/emailLayout.ts";
import { rich, t } from "@/i18n";

// Default template bodies use the same shared layout as every backend email
// (functions/shared/emailLayout.ts), so a saved default matches the rest of the
// email program. {{placeholders}} are filled in at send time.
const WELCOME_HTML = renderEmail({
  appUrl: "{{app_url}}",
  preheader: "Your private library is live. Here's how to get started.",
  eyebrow: "Welcome",
  heading: "Welcome to Shelf",
  bodyHtml:
    paragraph("Hi {{user_name}},") +
    paragraph("Your private library is live. Shelf is the easiest way to share books with friends: no strangers, no confusion, just books you love in the hands of people you trust.") +
    subheading("Here's how to get started") +
    list([
      "<strong>Add your books.</strong> Scan an ISBN or enter a title. We pull the cover and details automatically.",
      "<strong>Invite your friends.</strong> Send an invite by email. Your shelf is private: only connected friends can browse it.",
      "<strong>Lend &amp; borrow.</strong> Friends can request a book. Approve it with one tap and track when it's due back.",
    ], true),
  cta: { label: "Go to my shelf", url: "{{app_url}}" },
  footerNote: "You're receiving this because you signed up for Shelf.",
});

const FRIEND_INVITE_HTML = renderEmail({
  appUrl: "{{app_url}}",
  preheader: "{{sender_name}} invited you to connect on Shelf, a private app for lending books to friends.",
  eyebrow: "You're invited",
  headingHtml: "{{sender_name}} wants to share books with you",
  bodyHtml:
    paragraph("Hi there,") +
    paragraph("<strong>{{sender_name}}</strong> has invited you to connect on <strong>Shelf</strong>, a private app for lending books to friends.") +
    "{{book_list}}" +
    paragraph("Shelf is private and built for real friendships. Your reading list stays between you and the people you choose to connect with.", { muted: true }),
  cta: { label: "View {{sender_name}}'s shelf", url: "{{app_url}}" },
  afterCtaHtml: paragraph("You'll sign in or create an account to browse and borrow.", { muted: true, small: true, margin: "12px 0 0" }),
});

const LOAN_CONFIRMATION_HTML = renderEmail({
  appUrl: "{{app_url}}",
  preheader: "You borrowed \"{{book_title}}\" from {{lender_name}}. Due back {{due_date}}.",
  eyebrow: "Loan confirmed",
  heading: "Enjoy the read!",
  bodyHtml:
    paragraph("Hi {{borrower_name}},") +
    paragraph("You've successfully borrowed this book from <strong>{{lender_name}}</strong>.") +
    bookCard({ title: "{{book_title}}", metaHtml: ["Return by <strong>{{due_date}}</strong>"] }) +
    paragraph("If you need more time, reach out to {{lender_name}} to arrange an extension. We'll send you a reminder a few days before it's due.", { muted: true }),
  cta: { label: "View on Shelf", url: "{{app_url}}" },
});

const OVERDUE_HTML = renderEmail({
  appUrl: "{{app_url}}",
  preheader: "\"{{book_title}}\" is due back on {{due_date}}.",
  eyebrow: "Return reminder",
  heading: "A friendly nudge",
  bodyHtml:
    paragraph("Hi {{borrower_name}},") +
    paragraph("Just a friendly nudge: this book, borrowed from <strong>{{lender_name}}</strong>, is due back soon.") +
    bookCard({ title: "{{book_title}}", metaHtml: ["Due back <strong>{{due_date}}</strong>"] }) +
    paragraph("If you've already returned it, no worries: your lender will mark it returned on Shelf. If you need more time, drop them a note!", { muted: true }),
  cta: { label: "View on Shelf", url: "{{app_url}}" },
});

const WEEKLY_UPDATE_HTML = renderEmail({
  appUrl: "{{app_url}}",
  preheader: "New books and newly available ones from your friends this week.",
  eyebrow: "Weekly update",
  heading: "Your week on Shelf",
  bodyHtml:
    paragraph("Hi {{recipient_name}},") +
    paragraph("Here's what's new across your friends' shelves this week.", { margin: "0" }) +
    sectionTitle("New on the shelf") +
    "{{new_books_section}}" +
    sectionTitle("Back & available") +
    "{{available_again_section}}",
  cta: { label: "Browse your friends' books", url: "{{app_url}}/dashboard?tab=browse" },
  footerNote: "You're receiving this because you have friends on Shelf. Sent every Monday.",
});

// Used by sendFriendsReminder (via sendTemplatedEmail) about a week after sign-up.
const FRIENDS_ONBOARDING_HTML = renderEmail({
  appUrl: "{{app_url}}",
  preheader: "Shelf comes to life when a few friends are connected. Adding one takes a moment.",
  eyebrow: "Better with friends",
  heading: "Shelf is better with friends",
  bodyHtml:
    paragraph("Hi {{recipient_name}},") +
    paragraph("We've noticed you've been exploring your Shelf library, but it looks like you haven't connected with many friends yet.") +
    paragraph("Shelf really comes to life when you can browse, borrow, and lend books within your own circle. Having just a few friends connected makes it much easier to find your next great read or share your own collection."),
  cta: { label: "Add your friends", url: "{{app_url}}/friends" },
  afterCtaHtml:
    paragraph("The quickest way is WhatsApp: get your invite message on the Friends page and send it to 3 friends who love books. They tap the link and press send, and you're connected.", { margin: "16px 0 0" }) +
    signoff("Happy reading,"),
  footerNote: "You're receiving this because you recently joined Shelf.",
});

const DEFAULT_TEMPLATES = [
  {
    key: "welcome",
    name: t("Welcome Email"),
    description: t("Sent when a new user joins Shelf for the first time."),
    variables: ["{{user_name}}", "{{app_url}}"],
    subject: "Welcome to Shelf \uD83D\uDCDA — your private library is ready",
    html_body: WELCOME_HTML,
  },
  {
    key: "friend_invite",
    name: t("Friend Invitation"),
    description: t("Sent when a user invites a friend to connect and share their library."),
    variables: ["{{sender_name}}", "{{book_list}}", "{{app_url}}"],
    subject: "{{sender_name}} is sharing their library with you on Shelf \uD83D\uDCDA",
    html_body: FRIEND_INVITE_HTML,
  },
  {
    key: "loan_confirmation",
    name: t("Loan Confirmation"),
    description: t("Sent to both borrower and lender when a book is checked out."),
    variables: ["{{borrower_name}}", "{{lender_name}}", "{{book_title}}", "{{due_date}}", "{{app_url}}"],
    subject: "You've borrowed a book \uD83D\uDCDA",
    html_body: LOAN_CONFIRMATION_HTML,
  },
  {
    key: "overdue_reminder",
    name: t("Overdue / Return Reminder"),
    description: t("Sent to borrower and lender when a book is approaching or past due date."),
    variables: ["{{borrower_name}}", "{{lender_name}}", "{{book_title}}", "{{due_date}}", "{{app_url}}"],
    subject: "Reminder: your borrowed book is due back soon",
    html_body: OVERDUE_HTML,
  },
  {
    key: "weekly_community_update",
    name: t("Weekly Community Update"),
    description: t("Sent every Monday to all users with connected friends — shows new books added and books back on the shelf."),
    variables: ["{{recipient_name}}", "{{new_books_section}}", "{{available_again_section}}", "{{app_url}}"],
    subject: "📚 Your weekly shelf update from friends",
    html_body: WEEKLY_UPDATE_HTML,
    _isAutomated: true,
  },
  {
    key: "friends_onboarding_reminder",
    name: t("Friends Onboarding Reminder"),
    description: t("Sent about a week after sign-up to users with fewer than 3 friends (sendFriendsReminder)."),
    variables: ["{{recipient_name}}", "{{app_url}}"],
    subject: "Shelf is better with friends! 📚",
    html_body: FRIENDS_ONBOARDING_HTML,
  },
];

export default function EmailTemplateEditor() {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(null);
  const [previewKey, setPreviewKey] = useState(null);
  const [expandedKey, setExpandedKey] = useState(null);
  const [sendingNow, setSendingNow] = useState(false);
  const [sendResult, setSendResult] = useState(null);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    const existing = await api.entities.EmailTemplate.list();
    const merged = DEFAULT_TEMPLATES.map(def => {
      const saved = existing.find(e => e.key === def.key);
      return saved ? { ...def, ...saved, _unsaved: false } : { ...def, _unsaved: true };
    });
    setTemplates(merged);
    setLoading(false);
  };

  const save = async (tpl) => {
    setSaving(tpl.key);
    const { _unsaved, ...payload } = tpl;
    if (tpl.id) {
      await api.entities.EmailTemplate.update(tpl.id, payload);
    } else {
      await api.entities.EmailTemplate.create(payload);
    }
    setSaving(null);
    load();
  };

  const sendNow = async () => {
    setSendingNow(true);
    setSendResult(null);
    try {
      const res = await api.functions.invoke('sendWeeklyCommunityUpdate', {});
      setSendResult({ success: true, message: t("Sent to {emailsSent} users.", { emailsSent: res.data?.emailsSent ?? 0 }) });
    } catch (e) {
      setSendResult({ success: false, message: e.message });
    }
    setSendingNow(false);
  };

  const update = (key, field, value) => {
    setTemplates(prev => prev.map(t => t.key === key ? { ...t, [field]: value, _unsaved: true } : t));
  };

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 mb-4">
        <Mail className="w-5 h-5 text-primary mt-0.5" />
        <div>
          <h2 className="font-fraunces text-lg font-medium">{t("Email Templates")}</h2>
          <p className="text-sm text-muted-foreground">
            {rich("Edit subject lines and HTML bodies. Use <0>{{variable}}</0> placeholders — they're replaced at send time. Click \"Show Preview\" to see a live render.", {}, [<code className="bg-muted px-1 rounded text-xs font-mono" />])}
          </p>
        </div>
      </div>

      {templates.map((tpl) => (
        <div key={tpl.key} className="bg-card border border-border rounded-xl overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/30 transition-colors text-start"
            onClick={() => setExpandedKey(expandedKey === tpl.key ? null : tpl.key)}
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-primary shrink-0" />
              <div>
                <p className="font-medium text-sm">{tpl.name}</p>
                <p className="text-xs text-muted-foreground">{tpl.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 ms-4">
              {tpl._unsaved && <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">{t("unsaved")}</span>}
              {expandedKey === tpl.key
                ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </div>
          </button>

          {expandedKey === tpl.key && (
            <div className="border-t border-border p-5 space-y-4">
              {/* Variable chips */}
              <div className="flex flex-wrap gap-1.5">
                {tpl.variables?.map(v => (
                  <span key={v} className="text-xs bg-muted text-muted-foreground font-mono px-2 py-0.5 rounded border border-border">{v}</span>
                ))}
              </div>

              {/* Subject */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block font-medium">{t("Subject Line")}</label>
                <input
                  value={tpl.subject}
                  onChange={e => update(tpl.key, "subject", e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              {/* HTML Body */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-muted-foreground font-medium">{t("HTML Body")}</label>
                  <button
                    onClick={() => setPreviewKey(previewKey === tpl.key ? null : tpl.key)}
                    className="flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    {previewKey === tpl.key
                      ? <><EyeOff className="w-3 h-3" /> {t("Hide Preview")}</>
                      : <><Eye className="w-3 h-3" /> {t("Show Preview")}</>}
                  </button>
                </div>

                {previewKey === tpl.key ? (
                  <div className="border border-border rounded-lg overflow-hidden bg-white" style={{ height: 500 }}>
                    <iframe
                      srcDoc={tpl.html_body}
                      title={tpl.name}
                      className="w-full h-full"
                      sandbox="allow-same-origin"
                    />
                  </div>
                ) : (
                  <textarea
                    value={tpl.html_body}
                    onChange={e => update(tpl.key, "html_body", e.target.value)}
                    rows={14}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono resize-y focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                )}
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                {tpl._isAutomated && (
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={sendNow}
                      disabled={sendingNow}
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-primary border-primary/30 hover:bg-primary/5"
                    >
                      {sendingNow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      {t("Send Now")}
                    </Button>
                    {sendResult && (
                      <span className={`text-xs px-2 py-0.5 rounded-full ${sendResult.success ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                        {sendResult.message}
                      </span>
                    )}
                  </div>
                )}
                <Button
                  onClick={() => save(tpl)}
                  disabled={saving === tpl.key}
                  className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 ms-auto"
                  size="sm"
                >
                  {saving === tpl.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {t("Save Template")}
                </Button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}