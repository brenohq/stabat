/** a legenda grande durante a sequência ("Contem…", "Ouçam", "Vez de vocês!"), flutuando embaixo da tela */
export function Caption({ text }: { text: string | null }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-8 z-20 flex justify-center"
      aria-live="assertive"
      data-testid="ear-caption"
    >
      {text && (
        <span className="animate-[pop-in_.25s_ease-out] rounded-full bg-navy px-8 py-3 font-display text-[clamp(28px,3.4vw,44px)] text-[#f3eee4] shadow-card">
          {text}
        </span>
      )}
    </div>
  );
}
