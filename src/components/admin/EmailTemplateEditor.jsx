import { useState, useEffect } from "react";
import { Loader2, Save, Eye, EyeOff, ChevronDown, ChevronUp, Mail, Play } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

const WELCOME_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#faf8f5;font-family:Georgia,serif;">
  <div style="max-width:560px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.07);">
    <div style="background:#6b3a1f;padding:32px 40px;text-align:center;">
      <p style="margin:0;font-size:36px;">📚</p>
      <h1 style="margin:8px 0 0;color:#faf8f5;font-size:26px;font-weight:normal;letter-spacing:-0.5px;">Welcome to Shelf</h1>
    </div>
    <div style="padding:36px 40px;">
      <p style="font-size:17px;color:#2d1a0e;margin:0 0 16px;">Hi {{user_name}},</p>
      <p style="color:#555;line-height:1.7;margin:0 0 24px;">Your private library is live. Shelf is the easiest way to share books with friends — no strangers, no confusion, just books you love in the hands of people you trust.</p>
      <h2 style="color:#6b3a1f;font-size:16px;margin:0 0 12px;">Here's how to get started:</h2>
      <div style="background:#faf8f5;border-radius:10px;padding:14px 18px;margin:0 0 10px;">
        <span style="font-size:20px;">📖</span>
        <strong style="display:block;color:#2d1a0e;margin-top:4px;">1. Add your books</strong>
        <span style="color:#777;font-size:14px;line-height:1.5;">Scan an ISBN or enter a title. We pull the cover and details automatically.</span>
      </div>
      <div style="background:#faf8f5;border-radius:10px;padding:14px 18px;margin:0 0 10px;">
        <span style="font-size:20px;">👥</span>
        <strong style="display:block;color:#2d1a0e;margin-top:4px;">2. Invite your friends</strong>
        <span style="color:#777;font-size:14px;line-height:1.5;">Send an invite by email. Your shelf is private — only connected friends can browse it.</span>
      </div>
      <div style="background:#faf8f5;border-radius:10px;padding:14px 18px;margin:0 0 24px;">
        <span style="font-size:20px;">🔄</span>
        <strong style="display:block;color:#2d1a0e;margin-top:4px;">3. Lend &amp; borrow</strong>
        <span style="color:#777;font-size:14px;line-height:1.5;">Friends can request a book. Approve it with one tap and track when it's due back.</span>
      </div>
      <div style="text-align:center;margin:28px 0 8px;">
        <a href="{{app_url}}" style="background:#6b3a1f;color:#faf8f5;padding:14px 32px;border-radius:10px;text-decoration:none;font-size:16px;display:inline-block;">Go to my shelf →</a>
      </div>
    </div>
    <div style="padding:20px 40px;border-top:1px solid #f0ebe4;text-align:center;">
      <p style="color:#aaa;font-size:12px;margin:0;">You're receiving this because you signed up for Shelf.</p>
    </div>
  </div>
</body>
</html>`;

const FRIEND_INVITE_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#faf8f5;font-family:Georgia,serif;">
  <div style="max-width:560px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.07);">
    <div style="background:#6b3a1f;padding:32px 40px;text-align:center;">
      <p style="margin:0;font-size:36px;">📚</p>
      <h1 style="margin:8px 0 0;color:#faf8f5;font-size:22px;font-weight:normal;">{{sender_name}} wants to share books with you</h1>
    </div>
    <div style="padding:36px 40px;">
      <p style="font-size:17px;color:#2d1a0e;margin:0 0 16px;">Hi there,</p>
      <p style="color:#555;line-height:1.7;margin:0 0 20px;"><strong>{{sender_name}}</strong> has invited you to connect on <strong>Shelf</strong> — a private app for lending books to friends.</p>
      {{book_list}}
      <p style="color:#555;font-size:14px;line-height:1.6;margin:0 0 28px;">Shelf is free, private, and built for real friendships. Your reading list stays between you and the people you choose to connect with.</p>
      <div style="text-align:center;margin:28px 0 8px;">
        <a href="{{app_url}}" style="background:#6b3a1f;color:#faf8f5;padding:14px 32px;border-radius:10px;text-decoration:none;font-size:16px;display:inline-block;">View {{sender_name}}'s shelf →</a>
      </div>
      <p style="color:#aaa;font-size:12px;text-align:center;margin-top:12px;">You'll sign in or create a free account to browse and borrow.</p>
    </div>
    <div style="padding:20px 40px;border-top:1px solid #f0ebe4;text-align:center;">
      <p style="color:#aaa;font-size:12px;margin:0;">Shelf — books worth sharing.</p>
    </div>
  </div>
</body>
</html>`;

const LOAN_CONFIRMATION_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#faf8f5;font-family:Georgia,serif;">
  <div style="max-width:560px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.07);">
    <div style="background:#6b3a1f;padding:32px 40px;text-align:center;">
      <p style="margin:0;font-size:36px;">📖</p>
      <h1 style="margin:8px 0 0;color:#faf8f5;font-size:22px;font-weight:normal;">Enjoy the read!</h1>
    </div>
    <div style="padding:36px 40px;">
      <p style="font-size:17px;color:#2d1a0e;margin:0 0 16px;">Hi {{borrower_name}},</p>
      <p style="color:#555;line-height:1.7;margin:0 0 20px;">You've successfully borrowed <strong>"{{book_title}}"</strong> from <strong>{{lender_name}}</strong>.</p>
      <div style="background:#faf8f5;border-radius:10px;padding:16px 20px;margin:0 0 24px;">
        <p style="margin:0;color:#777;font-size:13px;text-transform:uppercase;letter-spacing:0.5px;">Return by</p>
        <p style="margin:6px 0 0;color:#6b3a1f;font-size:20px;font-weight:bold;">{{due_date}}</p>
      </div>
      <p style="color:#555;font-size:14px;line-height:1.6;margin:0 0 28px;">If you need more time, reach out to {{lender_name}} to arrange an extension. We'll send you a reminder a few days before it's due.</p>
      <div style="text-align:center;">
        <a href="{{app_url}}" style="background:#6b3a1f;color:#faf8f5;padding:12px 28px;border-radius:10px;text-decoration:none;font-size:15px;display:inline-block;">View on Shelf →</a>
      </div>
    </div>
    <div style="padding:20px 40px;border-top:1px solid #f0ebe4;text-align:center;">
      <p style="color:#aaa;font-size:12px;margin:0;">Shelf — books worth sharing.</p>
    </div>
  </div>
</body>
</html>`;

const OVERDUE_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#faf8f5;font-family:Georgia,serif;">
  <div style="max-width:560px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.07);">
    <div style="background:#b45309;padding:32px 40px;text-align:center;">
      <p style="margin:0;font-size:36px;">⏰</p>
      <h1 style="margin:8px 0 0;color:#fff;font-size:22px;font-weight:normal;">Return reminder</h1>
    </div>
    <div style="padding:36px 40px;">
      <p style="font-size:17px;color:#2d1a0e;margin:0 0 16px;">Hi {{borrower_name}},</p>
      <p style="color:#555;line-height:1.7;margin:0 0 20px;">Just a friendly nudge — <strong>"{{book_title}}"</strong> borrowed from <strong>{{lender_name}}</strong> is due back on <strong>{{due_date}}</strong>.</p>
      <p style="color:#555;font-size:14px;line-height:1.6;margin:0 0 28px;">If you've already returned it, no worries — your lender will mark it returned on Shelf. If you need more time, drop them a note!</p>
      <div style="text-align:center;">
        <a href="{{app_url}}" style="background:#6b3a1f;color:#faf8f5;padding:12px 28px;border-radius:10px;text-decoration:none;font-size:15px;display:inline-block;">View on Shelf →</a>
      </div>
    </div>
    <div style="padding:20px 40px;border-top:1px solid #f0ebe4;text-align:center;">
      <p style="color:#aaa;font-size:12px;margin:0;">Shelf — books worth sharing.</p>
    </div>
  </div>
</body>
</html>`;

const WEEKLY_UPDATE_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#faf8f5;font-family:Georgia,serif;">
  <div style="max-width:600px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:linear-gradient(135deg,#6b3a2a 0%,#8B4513 100%);padding:32px;text-align:center;">
      <p style="margin:0;font-size:36px;">📚</p>
      <h1 style="margin:8px 0 0;color:#fff;font-family:Georgia,serif;font-size:26px;font-weight:400;">Your Weekly Shelf Update</h1>
      <p style="margin:8px 0 0;color:rgba(255,255,255,0.75);font-size:14px;">What's happening in your reading community</p>
    </div>
    <div style="padding:28px 32px;">
      <p style="margin:0 0 4px;color:#4a3728;">Hi {{recipient_name}},</p>
      <p style="margin:0 0 20px;color:#666;font-size:14px;">Here's what's new across your friends' shelves this week.</p>
      <div style="margin:28px 0 10px;">
        <div style="font-size:13px;font-weight:700;color:#5a7a4a;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px;">✨ New on the shelf</div>
        <p style="color:#888;font-size:13px;">{{new_books_section}}</p>
      </div>
      <div style="margin:28px 0 10px;">
        <div style="font-size:13px;font-weight:700;color:#8B4513;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px;">🔓 Back &amp; available</div>
        <p style="color:#888;font-size:13px;">{{available_again_section}}</p>
      </div>
      <div style="text-align:center;margin:32px 0 8px;">
        <a href="{{app_url}}/dashboard" style="display:inline-block;background:#8B4513;color:#fff;text-decoration:none;padding:13px 32px;border-radius:8px;font-weight:600;font-size:15px;">Browse Your Friends' Books →</a>
      </div>
    </div>
    <div style="padding:20px 32px;border-top:1px solid #f0ebe4;text-align:center;background:#faf8f5;">
      <p style="margin:0;color:#aaa;font-size:11px;">You're receiving this because you have friends on Shelf. Sent every Monday.</p>
    </div>
  </div>
</body>
</html>`;

const DEFAULT_TEMPLATES = [
  {
    key: "welcome",
    name: "Welcome Email",
    description: "Sent when a new user joins Shelf for the first time.",
    variables: ["{{user_name}}", "{{app_url}}"],
    subject: "Welcome to Shelf \uD83D\uDCDA — your private library is ready",
    html_body: WELCOME_HTML,
  },
  {
    key: "friend_invite",
    name: "Friend Invitation",
    description: "Sent when a user invites a friend to connect and share their library.",
    variables: ["{{sender_name}}", "{{book_list}}", "{{app_url}}"],
    subject: "{{sender_name}} is sharing their library with you on Shelf \uD83D\uDCDA",
    html_body: FRIEND_INVITE_HTML,
  },
  {
    key: "loan_confirmation",
    name: "Loan Confirmation",
    description: "Sent to both borrower and lender when a book is checked out.",
    variables: ["{{borrower_name}}", "{{lender_name}}", "{{book_title}}", "{{due_date}}", "{{app_url}}"],
    subject: "You've borrowed a book \uD83D\uDCDA",
    html_body: LOAN_CONFIRMATION_HTML,
  },
  {
    key: "overdue_reminder",
    name: "Overdue / Return Reminder",
    description: "Sent to borrower and lender when a book is approaching or past due date.",
    variables: ["{{borrower_name}}", "{{lender_name}}", "{{book_title}}", "{{due_date}}", "{{app_url}}"],
    subject: "Reminder: your borrowed book is due back soon",
    html_body: OVERDUE_HTML,
  },
  {
    key: "weekly_community_update",
    name: "Weekly Community Update",
    description: "Sent every Monday to all users with connected friends — shows new books added and books back on the shelf.",
    variables: ["{{recipient_name}}", "{{new_books_section}}", "{{available_again_section}}", "{{app_url}}"],
    subject: "📚 Your weekly shelf update from friends",
    html_body: WEEKLY_UPDATE_HTML,
    _isAutomated: true,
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
    const existing = await base44.entities.EmailTemplate.list();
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
      await base44.entities.EmailTemplate.update(tpl.id, payload);
    } else {
      await base44.entities.EmailTemplate.create(payload);
    }
    setSaving(null);
    load();
  };

  const sendNow = async () => {
    setSendingNow(true);
    setSendResult(null);
    try {
      const res = await base44.functions.invoke('sendWeeklyCommunityUpdate', {});
      setSendResult({ success: true, message: `Sent to ${res.data?.emailsSent ?? 0} users.` });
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
          <h2 className="font-fraunces text-lg font-medium">Email Templates</h2>
          <p className="text-sm text-muted-foreground">
            Edit subject lines and HTML bodies. Use <code className="bg-muted px-1 rounded text-xs font-mono">{"{{variable}}"}</code> placeholders — they're replaced at send time. Click "Show Preview" to see a live render.
          </p>
        </div>
      </div>

      {templates.map((tpl) => (
        <div key={tpl.key} className="bg-card border border-border rounded-xl overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/30 transition-colors text-left"
            onClick={() => setExpandedKey(expandedKey === tpl.key ? null : tpl.key)}
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-primary shrink-0" />
              <div>
                <p className="font-medium text-sm">{tpl.name}</p>
                <p className="text-xs text-muted-foreground">{tpl.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-4">
              {tpl._unsaved && <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">unsaved</span>}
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
                <label className="text-xs text-muted-foreground mb-1 block font-medium">Subject Line</label>
                <input
                  value={tpl.subject}
                  onChange={e => update(tpl.key, "subject", e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              {/* HTML Body */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-muted-foreground font-medium">HTML Body</label>
                  <button
                    onClick={() => setPreviewKey(previewKey === tpl.key ? null : tpl.key)}
                    className="flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    {previewKey === tpl.key
                      ? <><EyeOff className="w-3 h-3" /> Hide Preview</>
                      : <><Eye className="w-3 h-3" /> Show Preview</>}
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
                      Send Now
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
                  className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 ml-auto"
                  size="sm"
                >
                  {saving === tpl.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Template
                </Button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}