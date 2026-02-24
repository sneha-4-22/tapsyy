import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { User, Moon, Sun, Bell, Trash2, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { signOut, getCurrentUser } from "@/services/authService";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter,
} from "@/components/ui/dialog";

const SettingsPage = () => {
  const [darkMode, setDarkMode] = useState(true);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [notifications, setNotifications] = useState({ email: true, push: false, weekly: true });
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    getCurrentUser().then((user) => {
      if (!user) { navigate("/auth"); return; }
      setUserName(user.name || "");
      setUserEmail(user.email || "");
    });
  }, [navigate]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try { await signOut(); navigate("/auth"); }
    finally { setLoggingOut(false); }
  };

  const Toggle = ({ checked, onChange }: { checked: boolean; onChange: () => void }) => (
    <button onClick={onChange} className={`w-11 h-6 rounded-full transition-colors relative ${checked ? "bg-primary" : "bg-muted"}`}>
      <div className={`w-5 h-5 rounded-full bg-foreground absolute top-0.5 transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
    </button>
  );

  return (
    <div className="min-h-screen p-6 md:p-8 max-w-2xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="font-heading text-2xl md:text-3xl font-bold mb-8">Settings</h1>

        {/* Profile */}
        <section className="glass-card p-6 mb-6">
          <h2 className="font-heading font-bold text-lg mb-4">Profile</h2>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
              {userName
                ? <span className="font-heading font-bold text-2xl text-primary">{userName.charAt(0).toUpperCase()}</span>
                : <User className="w-8 h-8 text-muted-foreground" />
              }
            </div>
            <div>
              <p className="font-heading font-bold">{userName || "Loading..."}</p>
              <p className="text-sm text-muted-foreground">{userEmail}</p>
            </div>
          </div>
        </section>

        {/* Theme */}
        <section className="glass-card p-6 mb-6">
          <h2 className="font-heading font-bold text-lg mb-4">Theme</h2>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {darkMode ? <Moon className="w-5 h-5 text-secondary" /> : <Sun className="w-5 h-5 text-primary" />}
              <span className="text-sm">{darkMode ? "Dark mode" : "Light mode"}</span>
            </div>
            <Toggle checked={darkMode} onChange={() => setDarkMode(!darkMode)} />
          </div>
        </section>

        {/* Notifications */}
        <section className="glass-card p-6 mb-6">
          <h2 className="font-heading font-bold text-lg mb-4 flex items-center gap-2">
            <Bell className="w-5 h-5" /> Notifications
          </h2>
          <div className="space-y-4">
            {[
              { key: "email" as const, label: "Email notifications" },
              { key: "push" as const, label: "Push notifications" },
              { key: "weekly" as const, label: "Weekly digest" },
            ].map((item) => (
              <div key={item.key} className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{item.label}</span>
                <Toggle checked={notifications[item.key]} onChange={() => setNotifications((n) => ({ ...n, [item.key]: !n[item.key] }))} />
              </div>
            ))}
          </div>
        </section>

        {/* Account */}
        <section className="glass-card p-6 mb-6">
          <h2 className="font-heading font-bold text-lg mb-4">Account</h2>
          <button onClick={() => setShowLogoutModal(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.05] text-foreground text-sm hover:bg-white/[0.1] transition-colors w-full">
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </section>

        {/* Danger Zone */}
        <section className="glass-card p-6 border-destructive/20">
          <h2 className="font-heading font-bold text-lg mb-2 text-destructive">Danger Zone</h2>
          <p className="text-sm text-muted-foreground mb-4">Once you delete your account, there is no going back.</p>
          <button onClick={() => setShowDeleteModal(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-destructive/10 text-destructive text-sm hover:bg-destructive/20 transition-colors">
            <Trash2 className="w-4 h-4" /> Delete Account
          </button>
        </section>

        {/* Logout Modal */}
        <Dialog open={showLogoutModal} onOpenChange={setShowLogoutModal}>
          <DialogContent className="glass-card">
            <DialogHeader>
              <DialogTitle className="font-heading">Sign Out</DialogTitle>
              <DialogDescription>Are you sure you want to sign out of Tapsy?</DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <button onClick={() => setShowLogoutModal(false)} className="px-4 py-2 rounded-xl text-sm text-muted-foreground hover:text-foreground">Cancel</button>
              <button onClick={handleLogout} disabled={loggingOut} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold disabled:opacity-50">
                {loggingOut ? "Signing out..." : "Sign Out"}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Modal */}
        <Dialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
          <DialogContent className="glass-card border-destructive/20">
            <DialogHeader>
              <DialogTitle className="font-heading">Delete Account</DialogTitle>
              <DialogDescription>This action cannot be undone.</DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <button onClick={() => setShowDeleteModal(false)} className="px-4 py-2 rounded-xl text-sm text-muted-foreground hover:text-foreground">Cancel</button>
              <button onClick={() => setShowDeleteModal(false)} className="px-4 py-2 rounded-xl bg-destructive text-destructive-foreground text-sm font-bold">Delete</button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </motion.div>
    </div>
  );
};

export default SettingsPage;