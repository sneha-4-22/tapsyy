// components/EditCardModal.tsx
import { useState, useRef } from "react";
import { motion } from "framer-motion";
import { Save, X, ImagePlus, Loader2, Trash2, Link, ExternalLink } from "lucide-react";
import { detectPlatform } from "@/components/PodcastCard";
import { Client, Storage, ID } from "appwrite";
import { toast } from "@/hooks/use-toast";
import type { CourseCard } from "@/types";

// ─── Appwrite Storage ─────────────────────────────────────────
const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);

const storage = new Storage(client);
const BUCKET_ID = import.meta.env.VITE_APPWRITE_AUDIO_BUCKET_ID;

// ─── Upload image to Appwrite Storage ────────────────────────
const uploadImage = async (file: File): Promise<{ fileId: string; url: string } | null> => {
  try {
    const result = await storage.createFile(BUCKET_ID, ID.unique(), file);
    const url = storage.getFileView(BUCKET_ID, result.$id).toString();
    return { fileId: result.$id, url };
  } catch (e) {
    console.error("Image upload failed:", e);
    return null;
  }
};

// ─── Delete image from Storage ────────────────────────────────
const deleteImage = async (fileId: string): Promise<void> => {
  try {
    await storage.deleteFile(BUCKET_ID, fileId);
  } catch (e) {
    console.warn("Image delete failed:", e);
  }
};

// ─── ImageUploader sub-component ─────────────────────────────
const ImageUploader = ({
  currentImageUrl,
  currentImageFileId,
  onUpload,
  onRemove,
}: {
  currentImageUrl?: string;
  currentImageFileId?: string;
  onUpload: (fileId: string, url: string) => void;
  onRemove: () => void;
}) => {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({ title: "Please select an image file", variant: "destructive" });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: "Image must be under 5MB", variant: "destructive" });
      return;
    }

    setUploading(true);

    // Delete old image first if exists
    if (currentImageFileId) {
      await deleteImage(currentImageFileId);
    }

    const result = await uploadImage(file);
    setUploading(false);

    if (result) {
      onUpload(result.fileId, result.url);
      toast({ title: "Image uploaded! 🖼️" });
    } else {
      toast({ title: "Upload failed", description: "Please try again", variant: "destructive" });
    }

    // Reset input so same file can be re-selected
    e.target.value = "";
  };

  return (
    <div>
      <label className="text-xs text-muted-foreground mb-1 block">
        Card Image <span className="text-muted-foreground/50">(optional)</span>
      </label>

      {currentImageUrl ? (
        <div className="relative group rounded-xl overflow-hidden">
          <img
            src={currentImageUrl}
            alt="Card image"
            className="w-full h-36 object-cover"
          />
          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white flex items-center gap-1.5"
            >
              <ImagePlus className="w-3.5 h-3.5" /> Change
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="px-3 py-1.5 rounded-lg bg-destructive/20 hover:bg-destructive/40 text-xs text-destructive flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full h-28 rounded-xl border border-dashed border-white/[0.12] flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5 transition-all disabled:opacity-50"
        >
          {uploading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-xs">Uploading...</span>
            </>
          ) : (
            <>
              <ImagePlus className="w-5 h-5" />
              <span className="text-xs">Click to add image</span>
              <span className="text-[10px] text-muted-foreground/50">PNG, JPG, WebP · max 5MB</span>
            </>
          )}
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
};

// ─── EditCardModal ────────────────────────────────────────────
export const EditCardModal = ({
  card,
  onSave,
  onClose,
}: {
  card: CourseCard;
  onSave: (updated: Partial<CourseCard>, cardId: string) => Promise<void>;
  onClose: () => void;
}) => {
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState(
    "title" in card ? (card as { title: string }).title : ""
  );
  const [body, setBody] = useState(
    "body" in card ? (card as { body: string }).body : ""
  );
  const [emoji, setEmoji] = useState(
    "emoji" in card ? ((card as { emoji?: string }).emoji ?? "") : ""
  );
  const [question, setQuestion] = useState(
    "question" in card ? (card as { question: string }).question : ""
  );
  const [videoUrl, setVideoUrl] = useState(
    "videoUrl" in card ? ((card as { videoUrl?: string }).videoUrl ?? "") : ""
  );
  const [options, setOptions] = useState(
    "options" in card
      ? (card as { options: object[] }).options.map((o) => ({ ...o }))
      : []
  );

  // ── Image state — seeded from existing card data ────────────
  const [imageUrl, setImageUrl] = useState<string | undefined>(
    (card as unknown as { imageUrl?: string }).imageUrl
  );
  const [imageFileId, setImageFileId] = useState<string | undefined>(
    (card as unknown as { imageFileId?: string }).imageFileId
  );
  const [linkUrl, setLinkUrl] = useState(
    card.type === "podcast" ? ((card as any).linkUrl ?? (card as any).videoUrl ?? "") : ""
  );

  // ── Save handler ────────────────────────────────────────────
  const handleSave = async () => {
    setSaving(true);
    try {
      const update: Record<string, unknown> = {};

      if (card.type === "info") {
        update.title = title;
        update.body = body;
        update.emoji = emoji;
        // Always write image fields — null clears them in DB
        update.imageUrl = imageUrl ?? null;
        update.imageFileId = imageFileId ?? null;
      }

      if (card.type === "video") {
        update.title = title;
        update.videoUrl = videoUrl;
        update.body = body;
        // Always write image fields — null clears them in DB
        update.imageUrl = imageUrl ?? null;
        update.imageFileId = imageFileId ?? null;
      }

      if (card.type === "podcast") {
        update.title = title;
        update.videoUrl = linkUrl.trim() || null;
      }

      if (card.type === "quiz" || card.type === "poll") {
        update.question = question;
        update.options = options;
      }

      await onSave(update as Partial<CourseCard>, card.id);
      toast({ title: "Card saved! ✅" });
      onClose();
    } catch {
      toast({ title: "Save failed", description: "Please try again", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  // ── Remove image — deletes from Storage + clears state ──────
  const handleImageRemove = async () => {
    if (imageFileId) await deleteImage(imageFileId);
    setImageUrl(undefined);
    setImageFileId(undefined);
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: 20 }}
        className="glass-card p-6 w-full max-w-lg max-h-[88vh] overflow-y-auto relative"
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2 mb-5">
          <span className="text-[10px] uppercase tracking-wider bg-white/[0.06] px-2 py-1 rounded-md text-muted-foreground">
            {card.type}
          </span>
          <h2 className="font-heading font-bold text-lg">Edit Card</h2>
        </div>

        {/* ── INFO ──────────────────────────────────────────── */}
        {card.type === "info" && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Emoji</label>
              <input
                className="glass-input w-24 text-2xl text-center"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                placeholder="🎯"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Title</label>
              <input
                className="glass-input w-full"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Card title..."
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Body</label>
              <textarea
                className="glass-input w-full min-h-[120px] resize-none"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Card content..."
              />
            </div>
            <ImageUploader
              currentImageUrl={imageUrl}
              currentImageFileId={imageFileId}
              onUpload={(fid, url) => {
                setImageFileId(fid);
                setImageUrl(url);
              }}
              onRemove={handleImageRemove}
            />
          </div>
        )}

        {/* ── VIDEO ─────────────────────────────────────────── */}
        {card.type === "video" && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Video Title</label>
              <input
                className="glass-input w-full"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Introduction to the Topic"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">YouTube URL</label>
              <input
                className="glass-input w-full"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
              />
              <p className="text-xs text-muted-foreground mt-1">
                💡 Paste full YouTube URL — will auto-play on preview
              </p>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Description <span className="text-muted-foreground/50">(optional)</span>
              </label>
              <textarea
                className="glass-input w-full min-h-[80px] resize-none"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Brief description of the video..."
              />
            </div>
            <ImageUploader
              currentImageUrl={imageUrl}
              currentImageFileId={imageFileId}
              onUpload={(fid, url) => {
                setImageFileId(fid);
                setImageUrl(url);
              }}
              onRemove={handleImageRemove}
            />
          </div>
        )}

        {/* ── PODCAST ───────────────────────────────────────── */}
        {card.type === "podcast" && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Title</label>
              <input
                className="glass-input w-full"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Deep Dive: Real-world Applications"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                Link <span className="text-muted-foreground/50">(optional)</span>
              </label>
              <div className="relative">
                <Link className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                <input
                  className="glass-input w-full pl-9 pr-32"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  type="url"
                />
                {linkUrl.trim() && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20 pointer-events-none">
                    <ExternalLink className="w-2.5 h-2.5" />
                    {detectPlatform(linkUrl)}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground/60 mt-1">
                Shown as a button below the player — useful for show notes, sources, or a related article.
              </p>
            </div>
          </div>
        )}

        {/* ── QUIZ ──────────────────────────────────────────── */}
        {card.type === "quiz" && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Question</label>
              <textarea
                className="glass-input w-full min-h-[80px] resize-none"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">
                Options (click ✓ to mark correct)
              </label>
              <div className="space-y-2">
                {(options as { text: string; isCorrect: boolean }[]).map((opt, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <button
                      type="button"
                      onClick={() =>
                        setOptions((opts) =>
                          (opts as { text: string; isCorrect: boolean }[]).map((o, j) => ({
                            ...o,
                            isCorrect: j === i,
                          }))
                        )
                      }
                      className={`w-6 h-6 rounded-full border shrink-0 text-xs flex items-center justify-center transition-all ${
                        opt.isCorrect
                          ? "bg-primary border-primary text-black"
                          : "border-white/20 text-muted-foreground"
                      }`}
                    >
                      ✓
                    </button>
                    <input
                      className="glass-input flex-1 text-sm"
                      value={opt.text}
                      onChange={(e) =>
                        setOptions((opts) =>
                          (opts as { text: string; isCorrect: boolean }[]).map((o, j) =>
                            j === i ? { ...o, text: e.target.value } : o
                          )
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── POLL ──────────────────────────────────────────── */}
        {card.type === "poll" && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Question</label>
              <textarea
                className="glass-input w-full min-h-[80px] resize-none"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">Options</label>
              <div className="space-y-2">
                {(options as { text: string; votes: number }[]).map((opt, i) => (
                  <input
                    key={i}
                    className="glass-input w-full text-sm"
                    value={opt.text}
                    onChange={(e) =>
                      setOptions((opts) =>
                        (opts as { text: string; votes: number }[]).map((o, j) =>
                          j === i ? { ...o, text: e.target.value } : o
                        )
                      )
                    }
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── Footer buttons ─────────────────────────────────── */}
        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-white/[0.08] text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-heading font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Card"}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default EditCardModal;