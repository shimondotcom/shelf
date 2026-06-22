import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, Trash2, Save, ArrowLeft, User } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/AuthContext";

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.full_name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [username, setUsername] = useState(user?.username || "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Generate username from name if not set
  const generateUsername = () => {
    if (!name) return "";
    const base = name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
    const random = Math.random().toString(36).substring(2, 5);
    return base + random;
  };

  const handleGenerateUsername = () => {
    const generated = generateUsername();
    if (generated) setUsername(generated);
  };

  if (!user) {
    base44.auth.redirectToLogin(window.location.href);
    return null;
  }

  const handleSave = async () => {
    setSaving(true);
    await base44.auth.updateMe({ full_name: name, bio, username });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleDelete = async () => {
    await base44.auth.deleteMe?.();
    logout(true);
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground"
            onClick={() => base44.auth.logout(window.location.origin)}
          >
            <LogOut className="w-4 h-4" /> Sign out
          </Button>
        </div>
      </nav>

      <div className="max-w-lg mx-auto px-4 py-12">
        <Link to="/my-library" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="w-4 h-4" /> Back to My Library
        </Link>

        <div className="flex items-center gap-4 mb-8">
          <div className="w-14 h-14 rounded-full bg-accent flex items-center justify-center">
            {user.avatar_url
              ? <img src={user.avatar_url} alt="avatar" className="w-14 h-14 rounded-full object-cover" />
              : <User className="w-6 h-6 text-primary" />
            }
          </div>
          <div>
            <h1 className="font-fraunces text-2xl font-medium">{user.full_name || "Your Profile"}</h1>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Display Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Username</Label>
            <div className="flex gap-2">
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""))}
                placeholder="your-username"
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleGenerateUsername}
                disabled={!name || !!username}
                className="shrink-0"
              >
                Generate
              </Button>
            </div>
            {username && (
              <p className="text-xs text-muted-foreground mt-1">
                Your shelf URL: <a href={`/shelf/${username}`} className="text-primary hover:underline">shelf.app/u/{username}</a>
              </p>
            )}
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Email</Label>
            <Input value={user.email} disabled className="opacity-60" />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Bio</Label>
            <Input value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A short bio (optional)" />
          </div>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving…" : saved ? "Saved!" : "Save Changes"}
          </Button>
        </div>

        {/* Danger zone */}
        <div className="mt-8 bg-card border border-destructive/30 rounded-2xl p-6">
          <h2 className="font-fraunces text-lg font-medium text-destructive mb-2">Danger Zone</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Permanently delete your account. This cannot be undone.
          </p>
          {!confirmDelete ? (
            <Button
              variant="outline"
              className="border-destructive/50 text-destructive hover:bg-destructive/10 gap-2"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="w-4 h-4" /> Delete Account
            </Button>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-destructive">Are you sure? This will remove your account and library.</p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setConfirmDelete(false)} className="flex-1">Cancel</Button>
                <Button
                  onClick={handleDelete}
                  className="flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Yes, delete
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}