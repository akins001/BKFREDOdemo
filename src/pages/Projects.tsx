import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ExternalLink, X, ChevronLeft, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import galleryDoor from "@/assets/gallery-door1.jpg";
import galleryFloor from "@/assets/gallery-floor1.jpg";
import galleryWall from "@/assets/gallery-wall1.jpg";
import galleryNonslip from "@/assets/gallery-nonslip1.jpg";
import doorsImg from "@/assets/doors-collection.jpg";
import tilesImg from "@/assets/tiles-collection.jpg";
import bathroomImg from "@/assets/project-bathroom.jpg";
import kitchenImg from "@/assets/project-kitchen.jpg";
import officeImg from "@/assets/project-office.jpg";
import heroImg from "@/assets/hero-showroom.jpg";
import ScrollReveal from "@/components/ScrollReveal";

type Category = "All" | "Turkish Doors" | "Floor Tiles" | "Wall Tiles" | "Non-Slip Tiles";

const categories: Category[] = ["All", "Turkish Doors", "Floor Tiles", "Wall Tiles", "Non-Slip Tiles"];

type GalleryItem = { img: string; title: string; category: Category; desc?: string };

const baseGalleryItems: GalleryItem[] = [
  { img: galleryDoor, title: "Cast Door", category: "Turkish Doors" },
  { img: galleryFloor, title: "Floor Tile", category: "Floor Tiles", desc: "60x60" },
  { img: galleryWall, title: "Wall Tile", category: "Wall Tiles", desc: "30x60 Wall tiles" },
  { img: galleryNonslip, title: "Non-Slip Tile", category: "Non-Slip Tiles" },
  { img: doorsImg, title: "Turkish Luxury Door", category: "Turkish Doors" },
  { img: tilesImg, title: "Floor Tile", category: "Floor Tiles", desc: "40x40" },
  { img: bathroomImg, title: "Wall Tile", category: "Wall Tiles", desc: "Outdoor wall tiles" },
  { img: kitchenImg, title: "Non-Slip Tile", category: "Non-Slip Tiles", desc: "Spanish wooden tiles" },
  { img: officeImg, title: "Marble Glass Door", category: "Turkish Doors" },
  { img: heroImg, title: "Floor Tile", category: "Floor Tiles", desc: "Vitrified 40x40" },
  { img: galleryDoor, title: "Pivot Door with Smart Lock", category: "Turkish Doors" },
  { img: galleryFloor, title: "Floor Tile", category: "Floor Tiles", desc: "60x120" },
];

/* ------------------------------------------------------------------ */
/* Lightbox: full-screen viewer with zoom, pan, swipe and keyboard.    */
/* No extra libraries. Gesture updates write straight to the element's */
/* transform (no React re-render per frame), so it stays fast.         */
/* ------------------------------------------------------------------ */

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

type LightboxProps = {
  items: GalleryItem[];
  index: number;
  onClose: () => void;
  onChange: (i: number) => void;
};

const Lightbox = ({ items, index, onClose, onChange }: LightboxProps) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const t = useRef({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({
    startDist: 0,
    startScale: 1,
    downX: 0,
    downY: 0,
    downTime: 0,
    panStartX: 0,
    panStartY: 0,
    moved: false,
  });
  const lastTap = useRef({ time: 0, x: 0, y: 0 });
  const busy = useRef(false); // true while the slide-out animation runs
  const slideDir = useRef(0); // 1 = next, -1 = previous (drives slide-in)
  const timer = useRef<number | undefined>(undefined);
  const [zoomed, setZoomed] = useState(false);

  const item = items[index];
  const total = items.length;

  /* Write the current zoom/pan to the element. ms = 0 means "follow instantly". */
  const apply = (ms: number, opacity = 1) => {
    const el = zoomRef.current;
    if (!el) return;
    const { scale, x, y } = t.current;
    el.style.transition = ms ? `transform ${ms}ms ${EASE}, opacity ${ms}ms ${EASE}` : "none";
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    el.style.opacity = String(opacity);
    setZoomed(scale > 1.01);
  };

  /* Slide the current image out, then switch to the next/previous one. */
  const navigate = (dir: 1 | -1) => {
    if (busy.current || total < 2) return;
    busy.current = true;
    slideDir.current = dir;
    const el = zoomRef.current;
    if (el) {
      const { scale, y } = t.current;
      el.style.transition = `transform 0.22s ${EASE}, opacity 0.22s ease-out`;
      el.style.transform = `translate3d(${-dir * 90}px, ${y}px, 0) scale(${scale})`;
      el.style.opacity = "0";
    }
    timer.current = window.setTimeout(() => {
      onChange((index + dir + total) % total);
    }, 200);
  };

  const goNext = () => navigate(1);
  const goPrev = () => navigate(-1);

  /* Keep the image from being dragged off-screen. */
  const clamp = () => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) return;
    const s = t.current.scale;
    if (s <= 1) {
      t.current.x = 0;
      t.current.y = 0;
      return;
    }
    const maxX = Math.max(0, (img.offsetWidth * s - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * s - stage.clientHeight) / 2);
    t.current.x = Math.min(maxX, Math.max(-maxX, t.current.x));
    t.current.y = Math.min(maxY, Math.max(-maxY, t.current.y));
  };

  /* Zoom while keeping the point under the finger/cursor fixed. */
  const zoomAt = (next: number, clientX: number, clientY: number, ms: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const px = clientX - (rect.left + rect.width / 2);
    const py = clientY - (rect.top + rect.height / 2);
    const prev = t.current.scale;
    const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
    const ratio = s / prev;
    t.current.x = px - (px - t.current.x) * ratio;
    t.current.y = py - (py - t.current.y) * ratio;
    t.current.scale = s;
    clamp();
    apply(ms);
  };

  const zoomBy = (factor: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    zoomAt(t.current.scale * factor, r.left + r.width / 2, r.top + r.height / 2, 380);
  };

  const resetZoom = (ms: number) => {
    t.current = { scale: 1, x: 0, y: 0 };
    apply(ms);
  };

  const pointOnImage = (x: number, y: number) => {
    const img = imgRef.current;
    if (!img) return false;
    const r = img.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  /* ---------------- pointer gestures (touch + mouse) ---------------- */

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (busy.current) return;
    stageRef.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;

    if (pointers.current.size === 1) {
      g.downX = e.clientX;
      g.downY = e.clientY;
      g.downTime = Date.now();
      g.panStartX = t.current.x;
      g.panStartY = t.current.y;
      g.moved = false;
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.startDist = Math.hypot(a.x - b.x, a.y - b.y);
      g.startScale = t.current.scale;
      g.moved = true;
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;

    // Pinch (a tiny 60ms ease smooths out finger jitter)
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (g.startDist > 0) {
        zoomAt((g.startScale * dist) / g.startDist, (a.x + b.x) / 2, (a.y + b.y) / 2, 60);
      }
      return;
    }

    const dx = e.clientX - g.downX;
    const dy = e.clientY - g.downY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) g.moved = true;
    if (!g.moved) return;

    if (t.current.scale > 1) {
      // Pan around the zoomed image
      t.current.x = g.panStartX + dx;
      t.current.y = g.panStartY + dy;
      clamp();
      apply(0);
    } else {
      // Not zoomed: image follows the finger and fades slightly as it leaves
      t.current.x = dx * 0.9;
      t.current.y = 0;
      apply(0, 1 - Math.min(Math.abs(dx) / 500, 0.35));
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;

    // One finger of a pinch lifted: carry on as a pan with the other
    if (pointers.current.size === 1) {
      const [p] = [...pointers.current.values()];
      g.downX = p.x;
      g.downY = p.y;
      g.downTime = Date.now();
      g.panStartX = t.current.x;
      g.panStartY = t.current.y;
      g.moved = true;
      if (t.current.scale < 1.05) resetZoom(300);
      return;
    }
    if (pointers.current.size > 0) return;

    if (e.type === "pointercancel") {
      if (t.current.scale <= 1) resetZoom(300);
      return;
    }

    const dx = e.clientX - g.downX;
    const dy = e.clientY - g.downY;

    // Tap / click
    if (!g.moved) {
      const now = Date.now();
      const lt = lastTap.current;
      const isDouble = now - lt.time < 300 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30;

      if (isDouble) {
        lastTap.current.time = 0;
        if (t.current.scale > 1.05) resetZoom(380);
        else zoomAt(2.5, e.clientX, e.clientY, 380);
      } else {
        lastTap.current = { time: now, x: e.clientX, y: e.clientY };
        if (!pointOnImage(e.clientX, e.clientY)) onClose();
      }
      return;
    }

    // Swipe to change image (only when not zoomed). A quick flick also counts.
    if (t.current.scale <= 1) {
      const elapsed = Math.max(1, Date.now() - g.downTime);
      const velocity = Math.abs(dx) / elapsed; // px per ms
      const horizontal = Math.abs(dx) > Math.abs(dy);
      const commit = horizontal && (Math.abs(dx) > 70 || (Math.abs(dx) > 35 && velocity > 0.5));

      if (commit) {
        if (dx < 0) goNext();
        else goPrev();
      } else {
        resetZoom(300);
      }
    }
  };

  /* ---------------- effects ---------------- */

  // New image shown: reset zoom state
  useEffect(() => {
    t.current = { scale: 1, x: 0, y: 0 };
    pointers.current.clear();
    busy.current = false;
    setZoomed(false);
  }, [index]);

  // Clear any pending timer on close
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Mouse wheel / trackpad pinch zoom (needs a non-passive listener)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const speed = e.ctrlKey ? 0.01 : 0.0015;
      // short ease on every wheel tick makes zooming glide instead of step
      zoomAt(t.current.scale * Math.exp(-e.deltaY * speed), e.clientX, e.clientY, 140);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "+" || e.key === "=") zoomBy(1.5);
      else if (e.key === "-") zoomBy(1 / 1.5);
      else if (e.key === "0") resetZoom(300);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, total]);

  // Lock page scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Preload the neighbouring images so next/prev feels instant
  useEffect(() => {
    if (total < 2) return;
    [1, -1].forEach((d) => {
      const n = items[(index + d + total) % total];
      if (n) {
        const im = new Image();
        im.src = n.img;
      }
    });
  }, [index, total, items]);

  if (!item) return null;

  const btn = "p-2.5 rounded-full bg-white/10 text-white hover:bg-white/25 active:scale-95 transition";

  return (
    <motion.div
      className="fixed inset-0 z-[100] bg-black/90 select-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      {/* Gesture area */}
      <div
        ref={stageRef}
        className="absolute inset-0 flex items-center justify-center overflow-hidden"
        style={{ touchAction: "none", cursor: zoomed ? "grab" : "zoom-in" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {/* Slides in from the swipe direction when the image changes */}
        <motion.div
          key={index}
          initial={{ opacity: 0, x: slideDir.current * 50, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <div ref={zoomRef} className="will-change-transform">
            <img
              ref={imgRef}
              src={item.img}
              alt={item.title}
              draggable={false}
              decoding="async"
              className="max-h-[70vh] max-w-[94vw] object-contain rounded"
            />
          </div>
        </motion.div>
      </div>

      {/* Close */}
      <button aria-label="Close" onClick={onClose} className={`absolute top-4 right-4 z-10 ${btn}`}>
        <X className="w-6 h-6" />
      </button>

      {/* Prev / Next */}
      {total > 1 && (
        <>
          <button aria-label="Previous image" onClick={goPrev} className={`absolute left-2 md:left-6 top-1/2 -translate-y-1/2 z-10 ${btn}`}>
            <ChevronLeft className="w-7 h-7" />
          </button>
          <button aria-label="Next image" onClick={goNext} className={`absolute right-2 md:right-6 top-1/2 -translate-y-1/2 z-10 ${btn}`}>
            <ChevronRight className="w-7 h-7" />
          </button>
        </>
      )}

      {/* Caption + counter */}
      <div className="absolute bottom-0 inset-x-0 z-10 flex flex-col items-center gap-1 px-4 pb-5 pt-10 pointer-events-none bg-gradient-to-t from-black/60 to-transparent">
        <p className="text-white font-semibold text-center">{item.title}</p>
        {item.desc && <p className="text-white/70 text-sm text-center">{item.desc}</p>}
        <span className="text-white/60 text-xs tabular-nums mt-1">
          {index + 1} / {total}
        </span>
      </div>
    </motion.div>
  );
};

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const Projects = () => {
  const [active, setActive] = useState<Category>("All");
  const [uploaded, setUploaded] = useState<GalleryItem[]>([]);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    supabase
      .from("gallery_images")
      .select("title, category, description, image_url")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (data) {
          setUploaded(
            data.map((d) => ({
              img: d.image_url,
              title: d.title,
              category: d.category as Category,
              desc: d.description ?? undefined,
            })),
          );
        }
      });
  }, []);

  const galleryItems = [...uploaded, ...baseGalleryItems];

  const filtered = active === "All" ? galleryItems : galleryItems.filter((item) => item.category === active);

  return (
    <div>
      <section className="bg-section-dark section-padding text-center">
        <div className="container-custom">
          <ScrollReveal>
            <p className="text-primary font-semibold tracking-widest uppercase text-sm mb-2">Our Gallery</p>
            <h1 className="text-4xl md:text-5xl font-heading font-extrabold text-section-dark-foreground">Our Gallery</h1>
            <p className="text-section-dark-foreground/70 mt-4 max-w-2xl mx-auto">
              Unlock inspiration with our diverse collection of doors, accessories, and tiles. Elevate your spaces with timeless elegance and versatile designs.
            </p>
          </ScrollReveal>
        </div>
      </section>

      <section className="section-padding bg-background">
        <div className="container-custom">
          {/* Filter Tabs */}
          <ScrollReveal>
            <div className="flex flex-wrap justify-center gap-3 mb-12">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActive(cat)}
                  className={`px-5 py-2.5 rounded text-sm font-semibold transition-all ${
                    active === cat
                      ? "gradient-primary text-primary-foreground"
                      : "bg-card border border-border text-foreground hover:border-primary hover:text-primary"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </ScrollReveal>

          {/* Gallery Grid */}
          <motion.div layout className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            <AnimatePresence mode="popLayout">
              {filtered.map((item, i) => (
                <motion.div
                  key={`${item.title}-${i}`}
                  layout
                  initial={{ opacity: 0, y: 30, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.4, delay: (i % 8) * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  className="group rounded-lg overflow-hidden bg-card border border-border card-hover"
                >
                  <div
                    className="relative overflow-hidden cursor-pointer"
                    onClick={() => setSelected(i)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && setSelected(i)}
                  >
                    <img src={item.img} alt={item.title} className="w-full h-56 object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" width={800} height={800} />
                    <div className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/30 transition-colors flex items-center justify-center">
                      <ExternalLink className="w-8 h-8 text-section-dark-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </div>
                  <div className="p-4">
                    <span className="text-primary text-xs font-semibold tracking-widest uppercase">{item.category}</span>
                    <h3 className="text-sm font-heading font-bold text-foreground mt-1">{item.title}</h3>
                    {item.desc && <p className="text-muted-foreground text-xs mt-1">{item.desc}</p>}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>

          {/* Pinterest Link */}
          <ScrollReveal>
            <div className="text-center mt-12">
              <a
                href="https://www.pinterest.com/bbuildingconstructioncompanylt/"
                target="_blank"
                rel="noopener noreferrer"
                className="gradient-primary text-primary-foreground px-8 py-3.5 rounded font-semibold text-sm hover:opacity-90 transition-opacity inline-flex items-center gap-2"
              >
                See More on Pinterest <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Full-screen image viewer */}
      <AnimatePresence>
        {selected !== null && filtered[selected] && (
          <Lightbox key="lightbox" items={filtered} index={selected} onClose={() => setSelected(null)} onChange={setSelected} />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Projects;