// src/components/CertificateView.tsx
// Shown after simulation score >= 70%

import { motion } from "framer-motion";
import { Share2, ArrowRight, Award } from "lucide-react";

interface CertificateViewProps {
  learnerEmail: string;
  courseTitle: string;
  simulationScore: number;
  postScore: number;
  onContinue: () => void;
  onShare: () => void;
}

const CertificateView = ({
  learnerEmail,
  courseTitle,
  simulationScore,
  postScore,
  onContinue,
  onShare,
}: CertificateViewProps) => {
  // Extract name from email (rahul@gmail.com → Rahul)
  const name = learnerEmail
    .split("@")[0]
    .replace(/[._-]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const date = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      className="flex flex-col items-center px-6 py-8 max-w-sm mx-auto w-full text-center"
    >
      {/* Trophy */}
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 300, delay: 0.1 }}
        className="w-20 h-20 rounded-3xl flex items-center justify-center text-4xl mb-5 shadow-xl border border-amber-500/20"
        style={{ background: "rgba(212,168,67,0.08)" }}
      >
        🏆
      </motion.div>

      <h2 className="font-heading text-2xl font-bold mb-1">
        Congratulations!
      </h2>
      <p className="text-sm text-muted-foreground mb-6">
        You've earned a certificate of completion
      </p>

      {/* Certificate card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="w-full mb-6 rounded-2xl overflow-hidden border"
        style={{
          background: "linear-gradient(135deg, rgba(212,168,67,0.06) 0%, rgba(212,168,67,0.02) 100%)",
          borderColor: "rgba(212,168,67,0.25)",
        }}
      >
        {/* Gold top bar */}
        <div
          className="h-1 w-full"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(212,168,67,0.8), transparent)",
          }}
        />

        <div className="p-5">
          {/* Badge */}
          <div className="flex items-center justify-center gap-2 mb-4">
            <Award className="w-4 h-4" style={{ color: "rgba(212,168,67,0.9)" }} />
            <span
              className="text-[9px] font-bold uppercase tracking-[3px]"
              style={{ color: "rgba(212,168,67,0.7)" }}
            >
              Certificate of Completion
            </span>
            <Award className="w-4 h-4" style={{ color: "rgba(212,168,67,0.9)" }} />
          </div>

          {/* This certifies */}
          <p className="text-[10px] text-muted-foreground/60 mb-1 uppercase tracking-wider">
            This certifies that
          </p>
          <h3 className="font-heading text-xl font-bold mb-3 tracking-tight">
            {name}
          </h3>

          <p className="text-[10px] text-muted-foreground/60 mb-1 uppercase tracking-wider">
            has successfully completed
          </p>
          <p className="text-sm font-bold text-foreground mb-4 leading-snug">
            {courseTitle}
          </p>

          {/* Scores row */}
          <div
            className="flex items-center justify-around py-3 rounded-xl mb-4"
            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
          >
            <div className="text-center">
              <p className="text-lg font-heading font-bold text-amber-400">{postScore}%</p>
              <p className="text-[9px] text-muted-foreground uppercase tracking-wider mt-0.5">Knowledge</p>
            </div>
            <div className="w-px h-8 bg-white/10" />
            <div className="text-center">
              <p className="text-lg font-heading font-bold text-emerald-400">{simulationScore}%</p>
              <p className="text-[9px] text-muted-foreground uppercase tracking-wider mt-0.5">Simulation</p>
            </div>
            <div className="w-px h-8 bg-white/10" />
            <div className="text-center">
              <p className="text-lg font-heading font-bold" style={{ color: "rgba(212,168,67,0.9)" }}>
                {Math.round((postScore + simulationScore) / 2)}%
              </p>
              <p className="text-[9px] text-muted-foreground uppercase tracking-wider mt-0.5">Overall</p>
            </div>
          </div>

          {/* Date + platform */}
          <div className="flex items-center justify-between">
            <p className="text-[9px] text-muted-foreground/40">{date}</p>
            <p
              className="text-[9px] font-bold uppercase tracking-[2px]"
              style={{ color: "rgba(212,168,67,0.5)" }}
            >
              tapsy
            </p>
          </div>
        </div>

        {/* Gold bottom bar */}
        <div
          className="h-1 w-full"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(212,168,67,0.8), transparent)",
          }}
        />
      </motion.div>

      {/* Buttons */}
      <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        whileTap={{ scale: 0.97 }}
        whileHover={{ scale: 1.02 }}
        onClick={onShare}
        className="w-full py-3.5 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-2 mb-3"
        style={{
          background: "rgba(212,168,67,0.12)",
          border: "1px solid rgba(212,168,67,0.25)",
          color: "rgba(212,168,67,0.9)",
        }}
      >
        <Share2 className="w-4 h-4" /> Share Certificate
      </motion.button>

      <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        whileTap={{ scale: 0.97 }}
        whileHover={{ scale: 1.02 }}
        onClick={onContinue}
        className="w-full py-3.5 rounded-2xl bg-primary text-black font-heading font-bold text-sm flex items-center justify-center gap-2"
      >
        See Full Report <ArrowRight className="w-4 h-4" />
      </motion.button>
    </motion.div>
  );
};

export default CertificateView;