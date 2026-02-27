import { useRef } from "react";
import { motion } from "framer-motion";
import { Share2, ArrowRight, Award, Download } from "lucide-react";

interface CertificateViewProps {
  learnerEmail: string;
  learnerName: string;
  courseTitle: string;
  simulationScore: number;
  postScore: number;
  onContinue: () => void;
  onShare: () => void;
}

const CertificateView = ({
  learnerEmail,
  learnerName,
  courseTitle,
  postScore,
  onContinue,
  onShare,
}: CertificateViewProps) => {
  const certRef = useRef<HTMLDivElement>(null);

  const name = learnerName.trim() ||
  learnerEmail
    .split("@")[0]
    .replace(/[._-]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const date = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const handleDownloadPDF = async () => {
    if (!certRef.current) return;

    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
      import("html2canvas"),
      import("jspdf"),
    ]);

    const canvas = await html2canvas(certRef.current, {
      scale: 3,
      useCORS: true,
      backgroundColor: "#120c04",
    });

    const imgData = canvas.toDataURL("image/png");
    const pad = 20;
    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "px",
      format: [canvas.width / 3 + pad * 2, canvas.height / 3 + pad * 2],
    });

    pdf.setFillColor(18, 12, 4);
    pdf.rect(0, 0, canvas.width / 3 + pad * 2, canvas.height / 3 + pad * 2, "F");
    pdf.addImage(imgData, "PNG", pad, pad, canvas.width / 3, canvas.height / 3);
    pdf.save(`${courseTitle.replace(/\s+/g, "_")}_Certificate.pdf`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      className="flex flex-col items-center px-6 py-8 max-w-sm mx-auto w-full text-center"
    >
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 300, delay: 0.1 }}
        className="w-20 h-20 rounded-3xl flex items-center justify-center text-4xl mb-5 shadow-xl"
        style={{ background: "rgba(212,168,67,0.08)", border: "1px solid rgba(212,168,67,0.2)" }}
      >
        🏆
      </motion.div>

      <h2 className="font-heading text-2xl font-bold mb-1">Congratulations!</h2>
      <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>
        You've earned a certificate of completion
      </p>

      {/* ── Certificate card — all inline colors for PDF ── */}
      <motion.div
        ref={certRef}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="w-full mb-6 rounded-2xl overflow-hidden"
        style={{
          background: "linear-gradient(135deg, #1e1508 0%, #150f05 100%)",
          border: "1px solid rgba(212,168,67,0.35)",
        }}
      >
        {/* Top gold line */}
        <div style={{ height: "3px", background: "linear-gradient(90deg, transparent, rgba(212,168,67,0.9), transparent)" }} />

        <div style={{ padding: "20px" }}>
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", marginBottom: "16px" }}>
            <Award style={{ width: "16px", height: "16px", color: "rgba(212,168,67,0.9)" }} />
            <span style={{ fontSize: "9px", fontWeight: "bold", letterSpacing: "3px", textTransform: "uppercase", color: "rgba(212,168,67,0.8)" }}>
              Certificate of Completion
            </span>
            <Award style={{ width: "16px", height: "16px", color: "rgba(212,168,67,0.9)" }} />
          </div>

          <p style={{ fontSize: "10px", color: "rgba(255,255,255,0.45)", textTransform: "uppercase", letterSpacing: "2px", marginBottom: "4px" }}>
            This certifies that
          </p>
          <h3 style={{ fontSize: "22px", fontWeight: "bold", color: "#ffffff", marginBottom: "12px", letterSpacing: "-0.02em" }}>
            {name}
          </h3>

          <p style={{ fontSize: "10px", color: "rgba(255,255,255,0.45)", textTransform: "uppercase", letterSpacing: "2px", marginBottom: "4px" }}>
            has successfully completed
          </p>
          <p style={{ fontSize: "15px", fontWeight: "bold", color: "#ffffff", marginBottom: "16px" }}>
            {courseTitle}
          </p>

          {/* Score box */}
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: "12px", borderRadius: "12px", marginBottom: "16px",
            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)"
          }}>
            <div style={{ textAlign: "center" }}>
              <p style={{ fontSize: "28px", fontWeight: "bold", color: "#d4a843", lineHeight: "1" }}>{postScore}%</p>
              <p style={{ fontSize: "9px", color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "2px", marginTop: "4px" }}>
                Final Score
              </p>
            </div>
          </div>

          {/* Footer */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <p style={{ fontSize: "9px", color: "rgba(255,255,255,0.3)" }}>{date}</p>
            <p style={{ fontSize: "9px", fontWeight: "bold", letterSpacing: "2px", textTransform: "uppercase", color: "rgba(212,168,67,0.5)" }}>
              tapsy
            </p>
          </div>
        </div>

        {/* Bottom gold line */}
        <div style={{ height: "3px", background: "linear-gradient(90deg, transparent, rgba(212,168,67,0.9), transparent)" }} />
      </motion.div>

      {/* Buttons */}
      <motion.button
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}
        whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.02 }}
        onClick={handleDownloadPDF}
        className="w-full py-3.5 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-2 mb-3"
        style={{ background: "rgba(212,168,67,0.15)", border: "1px solid rgba(212,168,67,0.3)", color: "rgba(212,168,67,0.95)" }}
      >
        <Download className="w-4 h-4" /> Download Certificate (PDF)
      </motion.button>

      <motion.button
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}
        whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.02 }}
        onClick={onShare}
        className="w-full py-3.5 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-2 mb-3"
        style={{ background: "rgba(212,168,67,0.06)", border: "1px solid rgba(212,168,67,0.2)", color: "rgba(212,168,67,0.8)" }}
      >
        <Share2 className="w-4 h-4" /> Share Certificate
      </motion.button>

      <motion.button
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}
        whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.02 }}
        onClick={onContinue}
        className="w-full py-3.5 rounded-2xl bg-primary text-black font-heading font-bold text-sm flex items-center justify-center gap-2"
      >
        See Full Report <ArrowRight className="w-4 h-4" />
      </motion.button>
    </motion.div>
  );
};

export default CertificateView;