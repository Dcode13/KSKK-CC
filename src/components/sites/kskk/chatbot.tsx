import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import { ArrowUpRight, BookOpen, MessageCircleMore, RotateCcw, SendHorizontal, SpellCheck, Target, X } from "lucide-react";
import { guidePath } from "@/lib/kskk/journey";
import { answer, planningGuide, planningKey, type HelpContext, type Reply } from "./chatbot-help";
import { menuGuide } from "./chatbot-pages";
import type { Page } from "./menu";
import styles from "./chatbot.module.css";

const avatar = "/sites/kskk/ikon-chatbot.svg";
// Beri waktu untuk membaca tahap pemahaman sebelum jawaban muncul.
const thinkingTime = 700;
type Turn = { id: number; question: string; reply: Reply; guide?: string };
const History = createContext<[Turn[], Dispatch<SetStateAction<Turn[]>>] | null>(null);

// Tetap tersedia saat membuka tautan panduan. Store mengganti kunci saat akun berganti.
export function ChatSession({ children }: { children: ReactNode }) {
  const history = useState<Turn[]>([]);
  return <History.Provider value={history}>{children}</History.Provider>;
}

function Resources({ links }: { links: Page[] }) {
  return links.map(({ href, label }) =>
    href === guidePath ? (
      <a key={href} href={href} target="_blank" rel="noopener noreferrer">
        <BookOpen size={15} aria-hidden="true" />{label}
      </a>
    ) : (
      <Link key={href} href={href} prefetch={false}
        onClick={(event) => event.currentTarget.closest("dialog")?.hidePopover()}>
        {label}<ArrowUpRight size={15} aria-hidden="true" />
      </Link>
    ),
  );
}

// Saat laci ponsel terbuka, area kerja beserta tombol chatbot bersifat inert.
export function MenuPrompt({ label, onAsk }: { label: string; onAsk: (question: string) => void }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <form ref={form} className={styles.menuPrompt} onSubmit={(event) => {
      event.preventDefault();
      onAsk(String(new FormData(event.currentTarget).get("question") ?? "").trim());
    }}>
      <button type="button" onClick={() => onAsk("")}>
        <Image src={avatar} width={26} height={26} alt="" unoptimized />
        Tanya Chatbot KSKK
      </button>
      <div>
        <input name="question" maxLength={500} autoComplete="off"
          placeholder="Tanya menu ini…" aria-label={"Tanya tentang " + label} />
        <button type="submit" aria-label="Kirim ke Chatbot KSKK">
          <SendHorizontal size={16} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}

type ChatbotProps = HelpContext & {
  request: { question: string } | null;
  onDismiss: () => void;
};

export function Chatbot({ request, onDismiss, ...account }: ChatbotProps) {
  const menu = menuGuide(account);
  const context: HelpContext = { ...account, menuKey: menu?.item.key, planning: menu?.item.key === planningKey };
  const [turns, setTurns] = useContext(History)!;
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<{ question: string; context: HelpContext; previous?: Reply["topic"]; guide?: string } | null>(null);
  const [fresh, setFresh] = useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const latest = useRef<HTMLDivElement>(null);
  const last = turns.at(-1);
  // Perencanaan dan Data punya prompt sendiri. Menu lain memakai rekomendasi dari isi halamannya.
  const guide = menu && { ...menu, ...(context.planning && (!menu.page || menu.page.href.startsWith("/monev/")) ? planningGuide(context) : undefined) };
  // Rekomendasi muncul lagi setiap kali pengguna berpindah menu atau halaman.
  const changed = fresh || last?.guide !== guide?.key;
  const prompt = !pending && changed && !guide?.home ? guide : undefined;
  const showingPrompt = !!prompt;
  const suggestions = (!changed && last?.reply.suggestions.length ? last.reply.suggestions : guide?.suggestions) ?? ["Menu apa saja?"];

  function showLatest() {
    if (log.current) log.current.scrollTop = latest.current?.offsetTop ?? 0;
  }
  useEffect(showLatest, [last, pending, showingPrompt]);
  useEffect(() => {
    if (request) panel.current?.showPopover();
  }, [request]);

  useEffect(() => {
    if (!pending) return;
    // Tampilkan pertanyaan lebih dulu. Batalkan pemeriksaan jika percakapan direset.
    const timer = setTimeout(() => {
      const reply = answer(pending.question, pending.context, pending.previous);
      const turn = { id: (last?.id ?? 0) + 1, question: pending.question, reply, guide: pending.guide };
      setTurns((history) => [...history.slice(-19), turn]);
      setPending(null);
    }, thinkingTime);
    return () => clearTimeout(timer);
  }, [pending, last, setTurns]);

  function ask(value: string, start = false) {
    const question = value.trim();
    if (!question || pending) return;
    const prior = start || changed ? undefined : last?.reply;
    setPending({
      question, guide: guide?.key, previous: prior?.topic,
      context: { ...context, previousGroup: prior?.planningGroup, previousStep: prior?.planningStep, previousMenu: prior?.menu, previousPage: prior?.page, previousCode: prior?.code },
    });
    setFresh(false);
    if (!start) setDraft("");
    input.current?.focus({ preventScroll: true });
  }

  return (
    <div className={styles.widget}>
      <button
        type="button"
        className={styles.launcher}
        popoverTarget="kskk-chatbot"
        aria-haspopup="dialog"
        aria-label="Chatbot KSKK"
        title="Chatbot KSKK"
      >
        <Image src={avatar} width={64} height={64} alt="" unoptimized />
        <MessageCircleMore size={26} aria-hidden="true" />
      </button>
      <dialog
        ref={panel}
        id="kskk-chatbot"
        popover="auto"
        className={styles.panel}
        aria-labelledby="kskk-chatbot-title"
        onToggle={(event) => {
          if (event.newState === "open") {
            setFresh(!!request);
            if (request?.question) ask(request.question, true);
            showLatest();
            if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
          } else {
            onDismiss();
          }
        }}
      >
        <div className={styles.header}>
          <Image src={avatar} width={44} height={44} alt="" unoptimized />
          <div>
            <h2 id="kskk-chatbot-title">Chatbot KSKK</h2>
            <span>{guide && !guide.home ? guide.title : "AI lokal · Panduan dan data"}</span>
          </div>
          {(last || pending) && (
            <button
              type="button"
              aria-label="Mulai percakapan baru"
              title="Mulai percakapan baru"
              onClick={() => {
                setPending(null);
                setTurns([]);
                setDraft("");
                input.current?.focus({ preventScroll: true });
              }}
            >
              <RotateCcw size={17} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            aria-label="Tutup Chatbot KSKK"
            popoverTarget="kskk-chatbot"
            popoverTargetAction="hide"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.conversation} ref={log} role="log" aria-label="Percakapan" aria-live="polite">
          {(!guide || guide.home) && <div className={styles.turn}>
            <div className={styles.message}>
              <strong>Halo! Saya asisten KSKK.</strong>
              <p>Tanyakan menu apa pun, cara mengisinya, atau isi datanya. Misalnya, “Apa bukti P2?” atau “Tugas saya hari ini apa?”</p>
              <Resources links={[{ href: guidePath, label: "Pedoman teknis (PDF)" }]} />
            </div>
          </div>}
          {turns.map(({ id, question, reply }) => (
            <div key={id} className={styles.turn} ref={!pending && !prompt && last?.id === id ? latest : null}>
              <p className={styles.question}>{question}</p>
              <div className={styles.message}>
                {(reply.correction || reply.purpose) && (
                  <div className={styles.analysis}>
                    {reply.correction && (
                      <p>
                        <SpellCheck size={17} aria-hidden="true" />
                        <span>Saya baca sebagai “{reply.correction}”</span>
                      </p>
                    )}
                    {reply.purpose && (
                      <p>
                        <Target size={17} aria-hidden="true" />
                        <span>Tujuan Anda: {reply.purpose}</span>
                      </p>
                    )}
                  </div>
                )}
                <p>{reply.text}</p>
                {!!reply.facts?.length && (
                  <dl className={styles.facts}>
                    {reply.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                  </dl>
                )}
                {!!reply.steps.length && (
                  <ol>{reply.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
                )}
                <Resources links={reply.links} />
              </div>
            </div>
          ))}
          {prompt && (
            <div className={styles.turn} ref={latest}>
              <div className={styles.message}>
                <strong>{prompt.heading}</strong>
                <p>{prompt.text}</p>
              </div>
            </div>
          )}
          {pending && (
            <div className={styles.turn} ref={latest}>
              <p className={styles.question}>{pending.question}</p>
              <p className={styles.message + " " + styles.thinking} role="status">Memeriksa ejaan dan memahami tujuan Anda…</p>
            </div>
          )}
          {!pending && !!suggestions.length && (
            <div className={styles.suggestions}>
              {suggestions.map((prompt) => (
                <button key={prompt} type="button" onClick={() => ask(prompt)}>{prompt}</button>
              ))}
            </div>
          )}
        </div>
        <form className={styles.composer} onSubmit={(event) => {
          event.preventDefault();
          ask(draft);
        }}>
          <input
            ref={input}
            aria-label="Pesan untuk Chatbot KSKK"
            placeholder={guide && !guide.home ? "Tanya tentang menu ini…" : "Tanyakan tentang KSKK…"}
            maxLength={500}
            autoComplete="off"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" disabled={!!pending || !draft.trim()} aria-label="Kirim pesan">
            <SendHorizontal size={18} aria-hidden="true" />
          </button>
        </form>
      </dialog>
    </div>
  );
}
