// test deploy
import { BrowserRouter as Router, Navigate, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import Gateway from "./pages/gateway";
import Notes from "./pages/notes";
import About from "./pages/about";
import History from "./pages/history";
import Works from "./pages/works";
import IntroAnimation from "./components/intro";
import { installRoutePrefetch } from "./routePrefetch";
import { jumpTo, setSmoothScroll } from "./smoothScroll";
import SiteFrame, { isInner } from "./components/SiteFrame";
import SiteTerminal from "./components/SiteTerminal";
import ComingSoon from "./pages/comingSoon";
import { isComingSoon, lockedSection } from "./data/comingSoon.mjs";

const Main = lazy(() => import("./pages/main"));
const Light = lazy(() => import("./pages/light"));
const TRLPage = lazy(() => import("./pages/trl"));
const SoftwarePage = lazy(() => import("./pages/software"));
const StatsPage = lazy(() => import("./pages/stats"));

// From one page to the next. Between two pages under the same clouds only the text fades out and in;
// from and to the main page all of it does.
function SitePageTransition() {
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  const [active, setActive] = useState(false);
  const transitioning = useRef(false);
  const navigationTimer = useRef(null);
  const revealTimer = useRef(null);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    const handleInternalLink = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest?.("a[href]");
      if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;

      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      if (destination.pathname === "/old" || destination.pathname.startsWith("/old/")) return;
      if (destination.pathname === "/games" || destination.pathname.startsWith("/games/")) return;

      const current = new URL(window.location.href);
      const sameDocument = destination.pathname === current.pathname && destination.search === current.search;
      if (sameDocument) return;

      event.preventDefault();
      event.stopPropagation();
      if (transitioning.current) return;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        navigateRef.current(`${destination.pathname}${destination.search}${destination.hash}`, { state: { skipIntro: true } });
        return;
      }

      transitioning.current = true;
      const inner = isInner(current.pathname) && isInner(destination.pathname), root = document.documentElement;
      if (inner) root.dataset.leaving = ""; else setActive(true);
      navigationTimer.current = window.setTimeout(() => {
        if (inner && !destination.hash) jumpTo(0);
        navigateRef.current(`${destination.pathname}${destination.search}${destination.hash}`, { state: { skipIntro: true } });
        // The route-stage animation below carries the incoming fade + 8px rise.
        revealTimer.current = window.setTimeout(() => {
          delete root.dataset.leaving;
          setActive(false);
          transitioning.current = false;
        }, 40);
      }, inner ? 230 : 180);
    };

    document.addEventListener("click", handleInternalLink, true);
    return () => {
      document.removeEventListener("click", handleInternalLink, true);
      window.clearTimeout(navigationTimer.current);
      window.clearTimeout(revealTimer.current);
    };
  }, []);

  return <div className={`site-page-transition ${active ? "is-active" : ""}`} aria-hidden="true" />;
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    // From one reading of a text to another only the text changes, not the page around it.
    <div className="route-stage" key={location.pathname.replace(/^(\/light\/signs)\/.*/, "$1")}>
      <Routes location={location}>
        <Route path="/" element={<Gateway />} />
        <Route path="/main" element={isComingSoon("light") ? <ComingSoon title="Light" /> : <Suspense fallback={null}><Main /></Suspense>} />
        <Route path="/resume" element={<Navigate to="/" replace />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/light/*" element={isComingSoon("light") ? <ComingSoon title="Light" /> : <Suspense fallback={null}><Light /></Suspense>} />
        <Route path="/about" element={<About />} />
        <Route path="/history" element={<History />} />
        <Route path="/software" element={isComingSoon("software") ? <ComingSoon title="Software" /> : <Suspense fallback={null}><SoftwarePage /></Suspense>} />
        <Route path="/stats" element={<Suspense fallback={null}><StatsPage /></Suspense>} />
        <Route path="/works/*" element={<Works />} />
        <Route path="/d/*" element={<Navigate to="/works/" replace />} />
        <Route path="/trl" element={<Suspense fallback={null}><TRLPage /></Suspense>} />
        <Route path="*" element={<Gateway />} />
      </Routes>
    </div>
  );
}

function FirstVisitIntro() {
  const location = useLocation();
  const [playing, setPlaying] = useState(() => {
    if (["/", "/software", "/stats", "/about"].includes(location.pathname.replace(/\/+$/, '') || '/')) return false;
    if (lockedSection(location.pathname)) return false;
    if (location.pathname === "/old" || location.pathname.startsWith("/old/")) return false;
    if (window.sessionStorage.getItem("doaor-intro-seen") === "true") return false;
    window.sessionStorage.setItem("doaor-intro-seen", "true");
    return true;
  });

  const isRoot = location.pathname === "/";
  return playing ? <IntroAnimation force presentation={isRoot ? "root" : "doaor"} holdDuration={isRoot ? 4200 : 3500} letterStagger={isRoot ? 0.18 : 0.3} tagline={isRoot ? "return home, my friend." : ""} onFinish={() => setPlaying(false)} /> : null;
}

function App() {
  useEffect(() => installRoutePrefetch(), []);

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: "vertical",
      gestureOrientation: "vertical",
      smoothWheel: true,
      wheelMultiplier: 1,
      smoothTouch: false,
      touchMultiplier: 2,
      infinite: false,
      prevent: (node) => {
        if (document.body.classList.contains("trl-page-active")) return true;
        if (node.closest?.("[data-lenis-prevent]")) return true;
        // The main page index is its own scroll container; let it scroll
        // natively instead of Lenis swallowing the wheel and scrolling a
        // fixed page that cannot move.
        const index = node.closest?.(".mg-index");
        if (index && index.scrollHeight > index.clientHeight + 1) return true;
        return false;
      },
    });

    setSmoothScroll(lenis);
    let frameId;

    function raf(time) {
      lenis.raf(time);
      frameId = requestAnimationFrame(raf);
    }

    frameId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(frameId);
      setSmoothScroll(null);
      lenis.destroy();
    };
  }, []);

  return (
    <Router>
      <SiteFrame />
      <SitePageTransition />
      <FirstVisitIntro />
      <AnimatedRoutes />
      <SiteTerminal />
    </Router>
  );
}

export default App;
