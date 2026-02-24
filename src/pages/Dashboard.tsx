import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen, BarChart3, Settings, Plus,
  Users, CheckCircle2, Menu, Trash2, X,
  AlertTriangle, Hand, LibraryBig, Zap,
} from "lucide-react";
import { type Course } from "@/types";
import { getCourses, deleteCourse } from "@/services/courseService";
import { getCurrentUser } from "@/services/authService";
import { getTokenUsage } from "@/services/tokenService";
import type { TokenUsage } from "@/services/tokenService";
import { toast } from "@/hooks/use-toast";

const navItems = [
  { icon: BookOpen, label: "My Courses", path: "/dashboard", active: true },
  { icon: BarChart3, label: "Analytics", path: "/analytics", locked: false }, // ✅ UNLOCKED
  { icon: Settings, label: "Settings", path: "/settings" },
];

// ─── Delete Confirmation Modal ────────────────────────────────
const DeleteModal = ({
  course,
  onConfirm,
  onClose,
}: {
  course: Course;
  onConfirm: () => void;
  onClose: () => void;
}) => {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    await onConfirm();
    setDeleting(false);
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.92 }}
        className="glass-card p-6 w-full max-w-md"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-heading font-bold text-xl">Delete Course?</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Are you sure you want to delete{" "}
          <span className="text-foreground font-medium">"{course.title}"</span>?
          This action cannot be undone.
        </p>
        <div className="glass-card p-3 mb-6 border border-destructive/20">
          <div className="flex items-center gap-2 text-xs text-destructive">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>All cards and learner progress will be permanently deleted</span>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            onClick={onClose}
            disabled={deleting}
            className="flex-1 py-2.5 rounded-xl border border-white/[0.08] text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="flex-1 py-2.5 rounded-xl bg-destructive text-white text-sm font-heading font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            {deleting ? "Deleting..." : "Delete Course"}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const Dashboard = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [userName, setUserName] = useState("Creator");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [deletingCourse, setDeletingCourse] = useState<Course | null>(null);
  const [tokenUsage, setTokenUsage] = useState<TokenUsage | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const load = async () => {
      const user = await getCurrentUser();
      if (!user) { navigate("/auth"); return; }
      setUserName(user.name?.split(" ")[0] || "Creator");
      const [userCourses, usage] = await Promise.all([
        getCourses(user.$id),
        getTokenUsage(user.$id),
      ]);
      setCourses(userCourses);
      setTokenUsage(usage);
    };
    load();
  }, [navigate]);

  const handleDeleteCourse = async () => {
    if (!deletingCourse) return;
    try {
      await deleteCourse(deletingCourse.id);
      setCourses((prev) => prev.filter((c) => c.id !== deletingCourse.id));
      toast({ title: "Course deleted ✅" });
      setDeletingCourse(null);
    } catch {
      toast({ title: "Delete failed", description: "Please try again" });
    }
  };

  const stats = [
    { label: "Courses Created", value: courses.length, icon: BookOpen },
    { label: "Total Learners", value: courses.reduce((s, c) => s + c.learnerCount, 0), icon: Users },
    {
      label: "Completion Rate",
      value: courses.length
        ? `${Math.round(courses.reduce((s, c) => s + c.completionRate, 0) / courses.length)}%`
        : "0%",
      icon: CheckCircle2,
    },
  ];

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  };

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-white/[0.06] bg-card/40 transition-all ${sidebarOpen ? "w-60" : "w-16"
          }`}
      >
        <div className="flex items-center gap-2 px-4 py-5">
          {sidebarOpen && <span className="font-heading font-bold text-lg">tapsy</span>}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="ml-auto text-muted-foreground hover:text-foreground"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
        <nav className="flex-1 px-2 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.label}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${item.active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-white/[0.04]"
                }`}
            >
              <item.icon className="w-5 h-5 shrink-0" />
              {sidebarOpen && <span>{item.label}</span>}
            </Link>
          ))}
        </nav>
      </aside>

      {/* Main */}
      <main className="flex-1 p-6 md:p-8 overflow-auto">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="font-heading text-2xl md:text-3xl font-bold flex items-center gap-3">
            {greeting()}, {userName}
            <Hand className="w-7 h-7 text-primary" />
          </h1>

          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8">
            {stats.map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className="glass-card p-5 card-hover-glow"
              >
                <div className="flex items-center gap-3 mb-2">
                  <s.icon className="w-5 h-5 text-primary" />
                  <span className="text-sm text-muted-foreground">{s.label}</span>
                </div>
                <p className="font-heading text-5xl">{s.value}</p>
              </motion.div>
            ))}
          </div>

          <div className="grid grid-cols-5 gap-4">
            {/* Token usage widget */}
            {tokenUsage && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="col-span-4 mt-4 glass-card p-5"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Zap className="w-4 h-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium">AI Token Usage</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-bold uppercase tracking-wider">
                      {tokenUsage.tier}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    Resets {new Date(tokenUsage.resetAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                </div>

                {tokenUsage.tokensLimit === -1 ? (
                  <p className="text-sm text-muted-foreground">Unlimited tokens — no cap on usage</p>
                ) : (
                  <>
                    <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: "var(--muted)" }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min((tokenUsage.tokensUsed / tokenUsage.tokensLimit) * 100, 100)}%` }}
                        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                        className={`h-full rounded-full ${tokenUsage.tokensUsed / tokenUsage.tokensLimit > 0.85
                          ? "bg-destructive"
                          : "bg-primary"
                          }`}
                      />
                    </div>
                    <div className="flex justify-between mt-1.5">
                      <span className="text-xs text-muted-foreground">
                        {tokenUsage.tokensUsed.toLocaleString()} used
                      </span>
                      <span className={`text-xs font-medium ${tokenUsage.tokensUsed / tokenUsage.tokensLimit > 0.85
                        ? "text-destructive"
                        : "text-primary"
                        }`}>
                        {(tokenUsage.tokensLimit - tokenUsage.tokensUsed).toLocaleString()} left
                      </span>
                      <span className="text-xs text-muted-foreground">
                        of {tokenUsage.tokensLimit.toLocaleString()}
                      </span>
                    </div>
                  </>
                )}
              </motion.div>
            )}

            {/* Analytics quick link */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              onClick={() => navigate("/analytics")}
              className="col-span-1 mt-4 glass-card p-4 flex items-center gap-3 cursor-pointer hover:bg-white/[0.03] transition-colors group"
            >
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <BarChart3 className="w-4.5 h-4.5 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium group-hover:text-primary transition-colors">
                  View Analytics
                </p>
                <p className="text-xs text-muted-foreground">Learners, completion rates & more</p>
              </div>
              <span className="ml-auto text-muted-foreground group-hover:text-primary transition-colors text-lg">→</span>
            </motion.div></div>

          {/* Courses */}
          <h2 className="font-heading text-xl font-bold mt-10 mb-4">Your Courses</h2>

          {courses.length === 0 ? (
            <div className="glass-card p-10 text-center text-muted-foreground">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <LibraryBig className="w-7 h-7 text-primary" />
              </div>
              <p className="font-heading font-bold text-lg mb-2">No courses yet</p>
              <p className="text-sm mb-6">Create your first microlearning course!</p>
              <button
                onClick={() => navigate("/create")}
                className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-heading font-bold text-sm hover:scale-105 transition-transform"
              >
                + Create Course
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {courses.map((course, i) => (
                <motion.div
                  key={course.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + i * 0.08 }}
                  className="glass-card p-5 cursor-pointer card-hover-glow group relative"
                >
                  {/* Delete button */}
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeletingCourse(course); }}
                    className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg bg-white/[0.08] hover:bg-destructive/20 hover:text-destructive z-10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <div onClick={() => navigate(`/course/${course.id}/edit`)}>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs px-2 py-1 rounded-lg bg-white/[0.06] text-muted-foreground">
                        {course.topic}
                      </span>
                      <span
                        className={`text-xs px-2 py-1 rounded-lg font-medium ${course.status === "published"
                          ? "bg-primary/15 text-primary"
                          : "bg-secondary/15 text-secondary"
                          }`}
                      >
                        {course.status}
                      </span>
                    </div>
                    <h3 className="font-heading font-bold text-lg group-hover:text-primary transition-colors">
                      {course.title}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                      {course.description}
                    </p>
                    <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
                      <span>{course.cardCount} cards</span>
                      <span>{course.learnerCount} learners</span>
                      <span>{course.completionRate}%</span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>

        {/* FAB */}
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.6, type: "spring", stiffness: 260, damping: 20 }}
          onClick={() => navigate("/create")}
          className="fixed bottom-6 right-6 md:bottom-8 md:right-8 w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg lime-glow hover:scale-110 active:scale-95 transition-transform z-50"
        >
          <Plus className="w-6 h-6" />
        </motion.button>
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-card/80 backdrop-blur-xl border-t border-white/[0.06] flex justify-around py-2 z-40">
        {navItems.map((item) => (
          <Link
            key={item.label}
            to={item.path}
            className={`flex flex-col items-center gap-1 px-3 py-1 text-[10px] ${item.active ? "text-primary" : "text-muted-foreground"
              }`}
          >
            <item.icon className="w-5 h-5" />
            {item.label}
          </Link>
        ))}
      </nav>

      {/* Delete Modal */}
      <AnimatePresence>
        {deletingCourse && (
          <DeleteModal
            course={deletingCourse}
            onConfirm={handleDeleteCourse}
            onClose={() => setDeletingCourse(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Dashboard;