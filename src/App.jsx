import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import Navbar from "./components/Navbar";
import PublicAiAssistantLauncher from "./components/PublicAssistantLauncher";
import PublicConversionBar from "./components/PublicConversionBar";
import HomePage from "./page/HomePage";
import { i18n } from "./data/i18n";
import { getRouteLandingPage } from "./data/routeLandingPages";
import { trackAcquisitionPageView } from "./lib/acquisitionAttribution";

const CustomerAccount = lazy(() => import("./page/CustomerAccount"));
const AboutPage = lazy(() => import("./page/AboutPage"));
const PublicQuoteFlow = lazy(() => import("./components/PublicQuoteFlow"));
const RouteIndexPage = lazy(() => import("./page/RouteIndexPage"));
const RouteLandingPage = lazy(() => import("./page/RouteLandingPage"));
const SelfServiceOrderPage = lazy(() => import("./page/SelfServiceOrderPage"));

const pagePaths = {
  home: "/",
  about: "/about",
  quote: "/quote",
};

const siteUrl = "https://www.eurasiago.com";

const seoProfiles = {
  home: {
    title: "中欧班列货代_国际铁路运输_中欧铁路拼箱整箱报价 | EurasiaGo",
    description:
      "EurasiaGo 提供中欧班列货代、国际铁路运输、铁路拼箱 LCL、整柜 FCL 及中国至德国、波兰、俄罗斯、中亚铁路物流服务。查询线路与运价，获取人工确认报价。",
    path: "/",
  },
  quote: {
    title: "中欧班列运价查询_铁路拼箱整柜询价 | EurasiaGo",
    description:
      "查询中欧班列铁路拼箱、整柜运价。选择国内起运地与境外目的站，按箱型、货量获取参考报价，缺失费用由人工确认。",
    path: "/quote",
  },
  order: {
    title: "Self-Service China-Europe Logistics Order Draft | EurasiaGo",
    description:
      "Create a self-service China-Europe logistics order draft with pickup, customs, cargo, delivery and contact details for sales and operations follow-up.",
    path: "/order",
  },
  route: {
    title: "中欧班列线路_德国波兰俄罗斯中亚铁路运输 | EurasiaGo",
    description:
      "了解中国至德国、波兰、俄罗斯、中亚的铁路运输线路、口岸、拼箱整柜服务与操作要求，按目的地快速询价。",
    path: "/routes",
  },
  account: { title: "Eurasiago Customer Account", description: "Secure customer login, inquiries and orders.", path: "/account", robots: "noindex, nofollow" },
  about: {
    title: "关于 EurasiaGo_中欧班列与国际铁路物流服务",
    description:
      "EurasiaGo connects China and Europe with rail freight, LCL consolidation, customs coordination and final-mile delivery services.",
    path: "/about",
  },
};

function currentPageFromPath(pathname) {
  if (pathname.startsWith("/account") || pathname.startsWith("/login")) return "account";
  if (pathname.startsWith("/routes")) return "route";
  if (pathname.startsWith("/order")) return "order";
  if (pathname.startsWith("/quote")) return "quote";
  if (pathname.startsWith("/about")) return "about";
  return "home";
}

function seoProfileForLocation(currentPage, pathname) {
  if (currentPage === "route") {
    const slug = pathname.split("/").filter(Boolean)[1];
    const routePage = getRouteLandingPage(slug);
    if (routePage) {
      return {
        title: routePage.seoTitle,
        description: routePage.description,
        path: `/routes/${routePage.slug}`,
      };
    }
  }

  return seoProfiles[currentPage] || seoProfiles.home;
}

function upsertMeta(selector, attributes) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement("meta");
    document.head.appendChild(element);
  }

  Object.entries(attributes).forEach(([key, value]) => {
    element.setAttribute(key, value);
  });
}

function upsertCanonical(href) {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

export default function App() {
  const [locale, setLocale] = useState(() => localStorage.getItem("txmh_locale") || "en");
  const [staticBackground, setStaticBackground] = useState(() => {
    try { return localStorage.getItem("eurasiago:static-background") === "1"; }
    catch { return false; }
  });
  const navigate = useNavigate();
  const location = useLocation();
  const currentPage = currentPageFromPath(location.pathname);

  useEffect(() => {
    localStorage.setItem("txmh_locale", locale);
  }, [locale]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    void trackAcquisitionPageView({
      defaultSourceType: currentPage === "quote" ? "website_form" : currentPage === "route" ? "google_seo" : "website",
      touchpoint: `${currentPage}_page_view`,
    });
  }, [location.pathname, location.search, currentPage]);

  useEffect(() => {
    const profile = seoProfileForLocation(currentPage, location.pathname);
    const canonicalUrl = `${siteUrl}${profile.path}`;
    document.title = profile.title;
    upsertMeta('meta[name="description"]', { name: "description", content: profile.description });
    upsertMeta('meta[name="robots"]', { name: "robots", content: profile.robots || "index, follow, max-image-preview:large" });
    upsertMeta('meta[property="og:title"]', { property: "og:title", content: profile.title });
    upsertMeta('meta[property="og:description"]', { property: "og:description", content: profile.description });
    upsertMeta('meta[property="og:url"]', { property: "og:url", content: canonicalUrl });
    upsertMeta('meta[name="twitter:title"]', { name: "twitter:title", content: profile.title });
    upsertMeta('meta[name="twitter:description"]', { name: "twitter:description", content: profile.description });
    upsertCanonical(canonicalUrl);
  }, [currentPage, location.pathname]);

  const text = i18n[locale];

  const toggleLocale = () => {
    setLocale((prev) => (prev === "zh" ? "en" : "zh"));
  };

  const toggleBackgroundPreference = () => {
    const next = !staticBackground;
    setStaticBackground(next);
    try { localStorage.setItem("eurasiago:static-background", next ? "1" : "0"); }
    catch { /* Storage is optional. */ }
  };

  const changePage = (page, options = {}) => {
    const pathname = options.path || pagePaths[page] || pagePaths.home;
    navigate(`${pathname}${options.search || ""}`);
  };

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <Navbar
        locale={locale}
        text={text}
        currentPage={currentPage}
        toggleLocale={toggleLocale}
      />

      <Suspense
        fallback={
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-12 text-sm text-gray-500" role="status">
            Loading...
          </div>
        }
      >
        <Routes>
          <Route
            path="/"
            element={<HomePage locale={locale} text={text} changePage={changePage} staticBackground={staticBackground} />}
          />
          <Route path="/about" element={<AboutPage locale={locale} text={text} />} />
          <Route path="/routes" element={<RouteIndexPage locale={locale} changePage={changePage} />} />
          <Route path="/routes/:slug" element={<RouteLandingPage changePage={changePage} />} />
          <Route
            path="/quote"
            element={
              <div className="max-w-7xl mx-auto px-4 md:px-6 py-12">
                <PublicQuoteFlow locale={locale} />
              </div>
            }
          />
          <Route path="/order" element={<SelfServiceOrderPage />} />
          <Route path="/login" element={<CustomerAccount locale={locale} />} />
          <Route path="/account" element={<CustomerAccount locale={locale} />} />
          <Route path="/account/inquiries" element={<CustomerAccount locale={locale} />} />
          <Route path="/account/orders" element={<CustomerAccount locale={locale} />} />
          <Route path="/system/*" element={<Navigate to="/quote" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>

      <PublicAiAssistantLauncher locale={locale} />
      <PublicConversionBar locale={locale} />

      <footer className="mb-32 mt-10 border-t border-gray-200 bg-white md:mb-28">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 text-sm text-gray-500 flex flex-col sm:flex-row gap-3 sm:justify-between sm:items-center">
          <div>
            <img src="/assets/eurasiago-02a-2-logo.svg" alt="" width="480" height="135" loading="lazy" className="mb-1 block h-auto w-28" />
            <span>© 2026 EurasiaGo · Rail LCL · Europe Delivery</span>
          </div>
          {currentPage === "home" && <button type="button" onClick={toggleBackgroundPreference} aria-pressed={staticBackground} className="self-start text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-blue-700">
            {locale === "zh" ? "减少背景动态效果" : "Reduce background motion"}
          </button>}
          <div>
            <span>Contact: </span>
            <a href="mailto:Benjamin@eurasiago.com" className="hover:text-blue-600">
              Benjamin@eurasiago.com
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
