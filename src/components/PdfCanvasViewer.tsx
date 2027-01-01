import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
} from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { fetchPdfBytes } from "../lib/materials";
import { Button } from "./ui/button";

// Configure the local bundled PDF.js worker matching the installed pdfjs-dist version.
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

type PdfPageCanvasProps = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  baseWidth: number;
  zoom: number;
  defaultAspectRatio: number;
  onVisible?: (pageNumber: number) => void;
  scrollRoot: HTMLDivElement | null;
  registerRef: (pageNumber: number, el: HTMLDivElement | null) => void;
};

function PdfPageCanvas({
  pdf,
  pageNumber,
  baseWidth,
  zoom,
  defaultAspectRatio,
  onVisible,
  scrollRoot,
  registerRef,
}: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [inView, setInView] = useState(pageNumber <= 2);
  const [rendered, setRendered] = useState(false);
  const [pageError, setPageError] = useState("");
  const [aspectRatio, setAspectRatio] = useState(defaultAspectRatio);

  const displayWidth = Math.max(220, Math.round(baseWidth * zoom));
  const estimatedHeight = Math.round(displayWidth * aspectRatio);

  useEffect(() => {
    const el = wrapperRef.current;
    registerRef(pageNumber, el);
    return () => registerRef(pageNumber, null);
  }, [pageNumber, registerRef]);

  // Lazy-render pages near the viewport so scrolling stays smooth on desktop and mobile.
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || !scrollRoot) return;

    const renderObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
        }
      },
      { root: scrollRoot, rootMargin: "700px 0px" },
    );

    renderObserver.observe(el);
    return () => renderObserver.disconnect();
  }, [scrollRoot]);

  // Track which page is currently centered in the viewport.
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || !scrollRoot || !onVisible) return;

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          onVisible(pageNumber);
        }
      },
      { root: scrollRoot, rootMargin: "-40% 0px -55% 0px", threshold: 0 },
    );

    visibilityObserver.observe(el);
    return () => visibilityObserver.disconnect();
  }, [scrollRoot, pageNumber, onVisible]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    setPageError("");

    async function renderPage() {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        if (baseViewport.width > 0) {
          setAspectRatio(baseViewport.height / baseViewport.width);
        }

        const scale = displayWidth / baseViewport.width;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        // Cancel any previous render task on this canvas before starting a new one.
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // Ignore cancel errors from completed tasks.
          }
          renderTaskRef.current = null;
        }

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;
        const task = page.render({
          canvas,
          viewport,
          transform,
        });
        renderTaskRef.current = task;

        await task.promise;
        if (!cancelled) {
          setRendered(true);
          renderTaskRef.current = null;
        }
      } catch (err) {
        const name = (err as { name?: string })?.name || "";
        if (name === "RenderingCancelledException" || cancelled) return;
        setPageError("Failed to render this page.");
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // Ignore cancel errors.
        }
        renderTaskRef.current = null;
      }
    };
  }, [pdf, pageNumber, displayWidth, inView]);

  return (
    <div
      ref={wrapperRef}
      data-page-number={pageNumber}
      className="relative mx-auto flex flex-col items-center"
      style={{ width: `${displayWidth}px`, minHeight: `${estimatedHeight}px` }}
    >
      <div
        className="relative bg-white shadow-md rounded-sm overflow-hidden"
        style={{ width: `${displayWidth}px`, minHeight: `${estimatedHeight}px` }}
      >
        <canvas
          ref={canvasRef}
          className="block max-w-none"
          aria-label={`Page ${pageNumber}`}
        />
        {!rendered && !pageError && (
          <div
            role="status"
            className="absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-500 text-xs gap-2"
          >
            <Loader2 size={15} className="animate-spin" />
            Rendering page {pageNumber}…
          </div>
        )}
        {pageError && (
          <div
            role="alert"
            className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 text-red-700 text-xs p-4 text-center gap-2"
          >
            <AlertCircle size={18} />
            <span>{pageError}</span>
          </div>
        )}
      </div>
      <span className="mt-1.5 text-[11px] text-slate-400 select-none">
        Page {pageNumber}
      </span>
    </div>
  );
}

export type PdfCanvasViewerProps = {
  filePath?: string | null;
  signedUrl?: string | null;
  title?: string;
  heightClass?: string;
  fullscreenTargetId?: string;
  onUrlRefreshed?: (url: string) => void;
  onPageCount?: (count: number) => void;
  onError?: (message: string) => void;
};

export function PdfCanvasViewer({
  filePath,
  signedUrl,
  title = "PDF Document",
  heightClass = "h-[74vh]",
  fullscreenTargetId,
  onUrlRefreshed,
  onPageCount,
  onError,
}: PdfCanvasViewerProps) {
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(760);
  const [defaultAspectRatio, setDefaultAspectRatio] = useState(1.414); // A4 fallback
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const registerRef = useCallback((pageNumber: number, el: HTMLDivElement | null) => {
    if (el) pageRefs.current.set(pageNumber, el);
    else pageRefs.current.delete(pageNumber);
  }, []);

  // Observe viewer container width so Fit Width works seamlessly on desktop and mobile.
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const padded = el.clientWidth - (el.clientWidth < 520 ? 20 : 40);
      setContainerWidth(Math.max(240, Math.min(padded, 960)));
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Track fullscreen changes cleanly across browsers.
  useEffect(() => {
    const handleFsChange = () => {
      const target = fullscreenTargetId
        ? document.getElementById(fullscreenTargetId)
        : viewerRef.current;
      setIsFullscreen(Boolean(document.fullscreenElement && document.fullscreenElement === target));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, [fullscreenTargetId]);

  // Keep editable page input synced with active page.
  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Load PDF bytes securely from Supabase Storage and open via PDF.js.
  useEffect(() => {
    let active = true;
    const abortController = new AbortController();

    async function loadDocument() {
      setLoading(true);
      setError("");
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);
      setPageInput("1");

      if (loadingTaskRef.current) {
        await loadingTaskRef.current.destroy().catch(() => {});
        loadingTaskRef.current = null;
      }

      if (!filePath && !signedUrl) {
        setLoading(false);
        const msg = "No PDF file is available for this material.";
        setError(msg);
        onError?.(msg);
        return;
      }

      try {
        const { data } = await fetchPdfBytes({
          filePath,
          signedUrl,
          signal: abortController.signal,
          onUrlRefreshed,
        });
        if (!active) return;

        // Pass a fresh copy so PDF.js worker transfer never detaches a shared buffer.
        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(data.slice(0)),
        });
        loadingTaskRef.current = loadingTask;

        const doc = await loadingTask.promise;
        if (!active) {
          await loadingTask.destroy().catch(() => {});
          if (loadingTaskRef.current === loadingTask) {
            loadingTaskRef.current = null;
          }
          return;
        }

        setPdfDoc(doc);
        setNumPages(doc.numPages);
        onPageCount?.(doc.numPages);

        // Read page 1 dimensions for accurate placeholder aspect ratios.
        try {
          const firstPage = await doc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1 });
          if (active && vp.width > 0) {
            setDefaultAspectRatio(vp.height / vp.width);
          }
        } catch {
          // Keep A4 fallback ratio.
        }
      } catch (err) {
        if (!active || (err as DOMException)?.name === "AbortError") return;
        const rawMsg = (err as Error)?.message || "";
        const friendly =
          rawMsg.toLowerCase().includes("password")
            ? "This PDF is password-protected and cannot be previewed directly."
            : rawMsg.toLowerCase().includes("invalid pdf")
              ? "This PDF file appears corrupted or invalid."
              : rawMsg || "Unable to load this PDF document. Please retry.";
        setError(friendly);
        onError?.(friendly);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDocument();

    return () => {
      active = false;
      abortController.abort();
      if (loadingTaskRef.current) {
        void loadingTaskRef.current.destroy().catch(() => {});
        loadingTaskRef.current = null;
      }
    };
    // Intentionally depend on filePath/retryKey; initial signedUrl is tried first and auto-refreshed if expired.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filePath, retryKey]);

  const jumpToPage = useCallback(
    (target: number) => {
      if (!numPages) return;
      const clamped = Math.max(1, Math.min(numPages, Math.round(target)));
      setCurrentPage(clamped);
      const pageEl = pageRefs.current.get(clamped);
      if (pageEl && scrollContainerRef.current) {
        pageEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [numPages],
  );

  const handleVisible = useCallback((pageNumber: number) => {
    setCurrentPage(pageNumber);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      const target = fullscreenTargetId
        ? document.getElementById(fullscreenTargetId)
        : viewerRef.current;
      await target?.requestFullscreen?.();
    } catch {
      // Fullscreen may be disallowed in certain sandboxed iframes; fail silently.
    }
  }, [fullscreenTargetId]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key === "ArrowRight" || e.key === "PageDown") {
      e.preventDefault();
      jumpToPage(currentPage + 1);
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault();
      jumpToPage(currentPage - 1);
    }
  }

  return (
    <div
      ref={viewerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label={title}
      className="flex flex-col rounded-lg border border-slate-700 bg-slate-950 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-800/95 border-b border-slate-700 px-2.5 sm:px-3 py-2 text-xs text-slate-100">
        {/* Page navigation */}
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-100 hover:bg-slate-700 hover:text-white disabled:opacity-40"
            aria-label="Previous page"
            disabled={!pdfDoc || currentPage <= 1}
            onClick={() => jumpToPage(currentPage - 1)}
          >
            <ChevronLeft size={16} />
          </Button>
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number.parseInt(pageInput, 10);
              if (Number.isFinite(parsed)) jumpToPage(parsed);
              else setPageInput(String(currentPage));
            }}
          >
            <input
              type="text"
              inputMode="numeric"
              aria-label="Current page number"
              value={pageInput}
              disabled={!pdfDoc}
              onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ""))}
              onBlur={() => {
                const parsed = Number.parseInt(pageInput, 10);
                if (Number.isFinite(parsed)) jumpToPage(parsed);
                else setPageInput(String(currentPage));
              }}
              className="w-11 h-7 rounded bg-slate-900 border border-slate-600 text-center text-xs text-white focus:outline-none focus:border-blue-400"
            />
            <span className="text-slate-300 whitespace-nowrap">
              / {numPages || "—"}
            </span>
          </form>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-100 hover:bg-slate-700 hover:text-white disabled:opacity-40"
            aria-label="Next page"
            disabled={!pdfDoc || currentPage >= numPages}
            onClick={() => jumpToPage(currentPage + 1)}
          >
            <ChevronRight size={16} />
          </Button>
        </div>

        {/* Zoom + Fullscreen controls */}
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-100 hover:bg-slate-700 hover:text-white disabled:opacity-40"
            aria-label="Zoom out"
            disabled={!pdfDoc || zoom <= MIN_ZOOM}
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
          >
            <ZoomOut size={15} />
          </Button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Reset to fit width"
            disabled={!pdfDoc}
            className="min-w-[50px] h-7 px-1.5 rounded bg-slate-900 border border-slate-600 text-[11px] font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-40"
          >
            {Math.round(zoom * 100)}%
          </button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-100 hover:bg-slate-700 hover:text-white disabled:opacity-40"
            aria-label="Zoom in"
            disabled={!pdfDoc || zoom >= MAX_ZOOM}
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
          >
            <ZoomIn size={15} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-8 px-2 text-[11px] font-medium text-slate-200 hover:bg-slate-700 hover:text-white hidden sm:inline-flex"
            disabled={!pdfDoc}
            onClick={() => setZoom(1)}
          >
            Fit width
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-slate-100 hover:bg-slate-700 hover:text-white ml-0.5"
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </Button>
        </div>
      </div>

      {/* Scrollable Canvas Viewport */}
      <div
        ref={scrollContainerRef}
        className={`relative w-full overflow-auto bg-slate-900 px-2.5 sm:px-5 py-4 sm:py-5 ${
          isFullscreen ? "flex-1 h-[calc(100vh-140px)]" : heightClass
        }`}
      >
        {loading && (
          <div
            role="status"
            className="flex flex-col items-center justify-center h-full min-h-[260px] gap-3 text-slate-300 text-sm"
          >
            <Loader2 size={26} className="animate-spin text-blue-400" />
            <span>Loading PDF pages securely…</span>
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="flex flex-col items-center justify-center h-full min-h-[260px] gap-3 text-center px-4"
          >
            <div className="rounded-full bg-red-900/50 border border-red-500/40 p-3 text-red-200">
              <AlertCircle size={24} />
            </div>
            <p className="text-sm text-red-100 max-w-md">{error}</p>
            <Button
              type="button"
              variant="outline"
              className="h-9 px-3.5 text-xs bg-slate-800 border-slate-600 text-white hover:bg-slate-700"
              onClick={() => setRetryKey((k) => k + 1)}
            >
              <RefreshCw size={14} /> Retry loading PDF
            </Button>
          </div>
        )}

        {!loading && !error && pdfDoc && (
          <div className="flex flex-col gap-5 items-center min-w-fit mx-auto pb-4">
            {Array.from({ length: numPages }, (_, idx) => (
              <PdfPageCanvas
                key={`${retryKey}-${idx + 1}`}
                pdf={pdfDoc}
                pageNumber={idx + 1}
                baseWidth={containerWidth}
                zoom={zoom}
                defaultAspectRatio={defaultAspectRatio}
                scrollRoot={scrollContainerRef.current}
                registerRef={registerRef}
                onVisible={handleVisible}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
