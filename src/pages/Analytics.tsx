import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  BookOpen, BarChart3, Settings, Menu, TrendingUp,
  Users, CheckCircle2, Eye, Clock, ArrowUpRight,
  ArrowDownRight, Award, Target, Activity, RefreshCw,
} from "lucide-react";
import { getCourses, updateCourseAnalytics } from "@/services/courseService";
import { getCurrentUser } from "@/services/authService";
import { Client, Databases, Query } from "appwrite";
import type { Course } from "@/types";

// ─── Appwrite client ──────────────────────────────────────────
const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);
const db    = new Databases(client);
const DB_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;

const navItems = [
  { icon: BookOpen, label: "My Courses",  path: "/dashboard", active: false },
  { icon: BarChart3, label: "Analytics",  path: "/analytics",  active: true  },
  { icon: Settings,  label: "Settings",   path: "/settings"                  },
];

// ─── Sparkline ────────────────────────────────────────────────
const Sparkline = ({ values, color = "#C6FF00" }: { values: number[]; color?: string }) => {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  const range = max - min || 1;
  const w = 80, h = 32;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / range) * h}`).join(" ");
  return (
    <svg width={w} height={h} className="overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={(values.length - 1) / (values.length - 1) * w} cy={h - ((values[values.length - 1] - min) / range) * h} r="3" fill={color} />
    </svg>
  );
};

// ─── Stat card ────────────────────────────────────────────────
const StatCard = ({ icon: Icon, label, value, trend, trendLabel, sparkData, color, delay }: {
  icon: React.ElementType; label: string; value: string | number;
  trend?: number; trendLabel?: string; sparkData?: number[]; color: string; delay: number;
}) => (
  <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    className="glass-card p-5 relative overflow-hidden group">
    <div className="absolute -top-6 -right-6 w-24 h-24 rounded-full blur-2xl opacity-0 group-hover:opacity-20 transition-opacity" style={{ background: color }} />
    <div className="flex items-start justify-between mb-3">
      <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${color}20` }}>
        <Icon className="w-4 h-4" style={{ color }} />
      </div>
      {sparkData && <Sparkline values={sparkData} color={color} />}
    </div>
    <p className="text-xs text-muted-foreground mb-1">{label}</p>
    <p className="font-heading text-2xl font-bold">{value}</p>
    {trend !== undefined && (
      <div className="flex items-center gap-1 mt-2">
        {trend >= 0 ? <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" /> : <ArrowDownRight className="w-3.5 h-3.5 text-red-400" />}
        <span className={`text-xs font-medium ${trend >= 0 ? "text-emerald-400" : "text-red-400"}`}>{trend >= 0 ? "+" : ""}{trend}%</span>
        {trendLabel && <span className="text-xs text-muted-foreground">{trendLabel}</span>}
      </div>
    )}
  </motion.div>
);

// ─── HBar ─────────────────────────────────────────────────────
const HBar = ({ label, value, max, color, delay }: { label: string; value: number; max: number; color: string; delay: number }) => (
  <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay, duration: 0.4 }} className="flex items-center gap-3">
    <p className="text-xs text-muted-foreground w-28 shrink-0 truncate">{label}</p>
    <div className="flex-1 h-2 bg-white/[0.05] rounded-full overflow-hidden">
      <motion.div initial={{ width: 0 }} animate={{ width: `${(value / max) * 100}%` }} transition={{ delay: delay + 0.2, duration: 0.6, ease: "easeOut" }}
        className="h-full rounded-full" style={{ background: color }} />
    </div>
    <span className="text-xs font-medium w-10 text-right shrink-0">{value}</span>
  </motion.div>
);

// ─── Donut ────────────────────────────────────────────────────
const Donut = ({ data }: { data: { label: string; value: number; color: string }[] }) => {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = 44, circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex items-center gap-6">
      <svg width="110" height="110" viewBox="0 0 110 110">
        <circle cx="55" cy="55" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="12" />
        {data.map((d, i) => {
          const dashLen = (d.value / total) * circ;
          const curr = offset; offset += dashLen;
          return (
            <motion.circle key={i} cx="55" cy="55" r={r} fill="none" stroke={d.color} strokeWidth="12"
              strokeDasharray={`${dashLen} ${circ - dashLen}`} strokeDashoffset={circ * 0.25 - curr} strokeLinecap="round"
              initial={{ strokeDasharray: `0 ${circ}` }} animate={{ strokeDasharray: `${dashLen} ${circ - dashLen}` }}
              transition={{ delay: 0.4 + i * 0.15, duration: 0.7, ease: "easeOut" }} />
          );
        })}
        <text x="55" y="59" textAnchor="middle" fontSize="14" fontWeight="700" fill="white">{total}</text>
      </svg>
      <div className="space-y-2">
        {data.map((d, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full shrink-0" style={{ background: d.color }} />
            <span className="text-xs text-muted-foreground">{d.label}</span>
            <span className="text-xs font-medium ml-auto pl-4">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

// ═════════════════════════════════════════════════════════════
const Analytics = () => {
  const [courses, setCourses]         = useState<Course[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  // ── NEW: unique learners count ────────────────────────────
  const [uniqueLearners, setUniqueLearners] = useState(0);
  const navigate = useNavigate();

  // ── Fetch unique emails across ALL courses ────────────────
  const fetchUniqueLearners = async () => {
    try {
      // Get all sessions (up to 5000)
      const res = await db.listDocuments(DB_ID, "learner_sessions", [
        Query.limit(5000),
      ]);
      // Count unique emails
      const uniqueEmails = new Set(
        res.documents
          .map((d: any) => d.learnerEmail)
          .filter(Boolean)
      );
      setUniqueLearners(uniqueEmails.size);
    } catch (e) {
      console.warn("Could not fetch unique learners:", e);
    }
  };

  const loadData = async () => {
    const user = await getCurrentUser();
    if (!user) { navigate("/auth"); return; }
    const userCourses = await getCourses(user.$id);
    setCourses(userCourses);
    await fetchUniqueLearners();
  };

  useEffect(() => { loadData(); }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all(courses.map((c) => updateCourseAnalytics(c.id)));
      await loadData();
    } finally {
      setRefreshing(false);
    }
  };

  // ── Stats ─────────────────────────────────────────────────
  // Per-course learners (sum) — for bar chart
  const totalPerCourseLearners = courses.reduce((s, c) => s + c.learnerCount, 0);
  const totalCards    = courses.reduce((s, c) => s + c.cardCount, 0);
  const avgCompletion = courses.length
    ? Math.round(courses.reduce((s, c) => s + c.completionRate, 0) / courses.length)
    : 0;
  const publishedCount = courses.filter((c) => c.status === "published").length;

  const genSpark = (base: number) =>
    Array.from({ length: 8 }, (_, i) => Math.max(0, base + Math.sin(i * 1.3) * base * 0.4));

  const topCourses  = [...courses].sort((a, b) => b.learnerCount - a.learnerCount).slice(0, 5);
  const maxLearners = topCourses[0]?.learnerCount || 1;

  const cardTypeDist = [
    { label: "Info",        value: Math.round(totalCards * 0.45), color: "#C6FF00" },
    { label: "Quiz",        value: Math.round(totalCards * 0.25), color: "#A78BFA" },
    { label: "Podcast",     value: Math.round(totalCards * 0.15), color: "#FB923C" },
    { label: "Poll / Video",value: Math.round(totalCards * 0.15), color: "#34D399" },
  ];

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className={`hidden md:flex flex-col border-r border-white/[0.06] bg-card/40 transition-all ${sidebarOpen ? "w-60" : "w-16"}`}>
        <div className="flex items-center gap-2 px-4 py-5">
          {sidebarOpen && <span className="font-heading font-bold text-lg">tapsy</span>}
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="ml-auto text-muted-foreground hover:text-foreground">
            <Menu className="w-5 h-5" />
          </button>
        </div>
        <nav className="flex-1 px-2 space-y-1">
          {navItems.map((item) => (
            <Link key={item.label} to={item.path}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${item.active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/[0.04]"}`}>
              <item.icon className="w-5 h-5 shrink-0" />
              {sidebarOpen && <span>{item.label}</span>}
            </Link>
          ))}
        </nav>
      </aside>

      {/* Main */}
      <main className="flex-1 p-6 md:p-8 overflow-auto">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>

          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="font-heading text-2xl md:text-3xl font-bold">Analytics</h1>
              <p className="text-sm text-muted-foreground mt-1">Real-time stats across {courses.length} courses</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-xl bg-primary/10 text-primary border border-primary/20">
                <Activity className="w-3.5 h-3.5" /> Live data
              </div>
              <button onClick={handleRefresh} disabled={refreshing}
                className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-xl bg-white/[0.04] text-muted-foreground hover:text-foreground hover:bg-white/[0.08] transition-colors disabled:opacity-50">
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Updating..." : "Refresh"}
              </button>
            </div>
          </div>

          {/* KPI row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">

            {/* ★ UNIQUE learners (top card) */}
            <StatCard
              icon={Users}
              label="Unique Learners"
              value={uniqueLearners}
              trend={12}
              trendLabel="vs last week"
              sparkData={genSpark(uniqueLearners)}
              color="#C6FF00"
              delay={0}
            />

            <StatCard icon={BookOpen} label="Courses Published" value={publishedCount}
              sparkData={genSpark(publishedCount)} color="#A78BFA" delay={0.08} />

            <StatCard icon={CheckCircle2} label="Avg Completion" value={`${avgCompletion}%`}
              trend={avgCompletion > 50 ? 5 : -3} trendLabel="vs avg"
              sparkData={genSpark(avgCompletion)} color="#34D399" delay={0.16} />

            <StatCard icon={Target} label="Cards Created" value={totalCards}
              sparkData={genSpark(totalCards)} color="#FB923C" delay={0.24} />
          </div>

          {/* Bar + Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="glass-card p-6">
              <div className="flex items-center gap-2 mb-5">
                <TrendingUp className="w-4 h-4 text-primary" />
                <h2 className="font-heading font-bold text-sm">Top Courses by Learners</h2>
              </div>
              {topCourses.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">No courses yet.</p>
              ) : (
                <div className="space-y-4">
                  {topCourses.map((c, i) => (
                    <HBar key={c.id} label={c.title} value={c.learnerCount} max={maxLearners}
                      color={["#C6FF00", "#A78BFA", "#34D399", "#FB923C", "#60A5FA"][i]} delay={0.35 + i * 0.06} />
                  ))}
                </div>
              )}
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.38 }} className="glass-card p-6">
              <div className="flex items-center gap-2 mb-5">
                <Award className="w-4 h-4 text-secondary" />
                <h2 className="font-heading font-bold text-sm">Card Type Distribution</h2>
              </div>
              {totalCards === 0 ? <p className="text-xs text-muted-foreground text-center py-8">No cards yet.</p> : <Donut data={cardTypeDist} />}
            </motion.div>
          </div>

          {/* Course table — per course learners */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="glass-card p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-primary" />
                <h2 className="font-heading font-bold text-sm">Course Breakdown</h2>
              </div>
              {/* Legend */}
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <div className="w-2 h-2 rounded-full bg-primary" />
                  Per-course count
                </span>
                <span className="flex items-center gap-1">
                  <div className="w-2 h-2 rounded-full bg-[#C6FF00]" />
                  Unique total: {uniqueLearners}
                </span>
              </div>
            </div>
            {courses.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">No courses yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground border-b border-white/[0.06]">
                      <th className="text-left pb-3 font-medium">Course</th>
                      <th className="text-right pb-3 font-medium">Cards</th>
                      <th className="text-right pb-3 font-medium">Learners</th>
                      <th className="text-right pb-3 font-medium">Completion</th>
                      <th className="text-right pb-3 font-medium">Status</th>
                      <th className="text-right pb-3 font-medium">Est. Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courses.map((c, i) => (
                      <motion.tr key={c.id}
                        initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.05 }}
                        onClick={() => navigate(`/course/${c.id}/edit`)}
                        className="border-b border-white/[0.04] hover:bg-white/[0.02] cursor-pointer group">
                        <td className="py-3 pr-4 max-w-[200px]">
                          <p className="font-medium truncate group-hover:text-primary transition-colors">{c.title}</p>
                          <p className="text-xs text-muted-foreground">{c.topic}</p>
                        </td>
                        <td className="py-3 text-right text-muted-foreground">{c.cardCount}</td>
                        <td className="py-3 text-right">
                          <span className="font-medium text-primary">{c.learnerCount}</span>
                        </td>
                        <td className="py-3 text-right">
                          <span className={`font-medium ${c.completionRate >= 70 ? "text-emerald-400" : c.completionRate >= 40 ? "text-yellow-400" : "text-red-400"}`}>
                            {c.completionRate}%
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <span className={`text-xs px-2 py-0.5 rounded-lg font-medium ${c.status === "published" ? "bg-primary/15 text-primary" : "bg-secondary/15 text-secondary"}`}>
                            {c.status}
                          </span>
                        </td>
                        <td className="py-3 text-right text-muted-foreground text-xs">
                          <span className="flex items-center justify-end gap-1">
                            <Clock className="w-3 h-3" />~{c.cardCount * 2}m
                          </span>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>

          {courses.length === 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="text-center mt-10">
              <p className="text-muted-foreground text-sm mb-4">Create a course to start seeing analytics 📊</p>
              <button onClick={() => navigate("/create")}
                className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-heading font-bold text-sm hover:scale-105 transition-transform">
                + Create First Course
              </button>
            </motion.div>
          )}

        </motion.div>
      </main>

      {/* Mobile nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-card/80 backdrop-blur-xl border-t border-white/[0.06] flex justify-around py-2 z-40">
        {navItems.map((item) => (
          <Link key={item.label} to={item.path}
            className={`flex flex-col items-center gap-1 px-3 py-1 text-[10px] ${item.active ? "text-primary" : "text-muted-foreground"}`}>
            <item.icon className="w-5 h-5" />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
};

export default Analytics;