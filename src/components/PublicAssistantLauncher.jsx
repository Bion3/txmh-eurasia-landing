import { useState } from "react";

export default function PublicAssistantLauncher({ locale }) {
  const [Assistant, setAssistant] = useState(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const zh = locale === "zh";
  async function openAssistant() {
    setPending(true);
    setFailed(false);
    try {
      const { default: Component } = await import("./PublicAiAssistant");
      setAssistant(() => Component);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  if (Assistant) return <Assistant locale={locale} initialOpen />;
  return (
    <div className="fixed bottom-5 right-4 z-50">
      <button
        type="button"
        onClick={openAssistant}
        disabled={pending}
        aria-busy={pending}
        aria-expanded={false}
        className="rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-lg"
      >
        {pending ? (zh ? "正在打开…" : "Opening…") : failed ? (zh ? "重试打开客服" : "Retry support") : (zh ? "报价 / 客服" : "Quote / Support")}
      </button>
    </div>
  );
}
