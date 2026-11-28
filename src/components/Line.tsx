"use client";

import { useEffect, useState } from "react";
import { api, type PublicQuestion, type Spot } from "./api";
import { useReducedMotion } from "./motion";

type GameStart = { done: boolean; jumpsToday: number; answered: number[]; questions: PublicQuestion[] };
type AnswerResult = {
  correct: boolean;
  verdict: "right" | "close" | "wrong";
  answer: number;
  close: number;
  gained: number;
  position: number | null;
  ahead: number | null;
  total: number;
  status: "waiting" | "invited";
};
type Game =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "played" }
  | { phase: "on"; questions: PublicQuestion[]; index: number; jumps: number; choice: number | null; result: AnswerResult | null }
  | { phase: "done"; jumps: number };

export const srOnly = "absolute h-px w-px overflow-hidden [clip:rect(0_0_0_0)]";
export const fmt = (n: number) => n.toLocaleString("en-IN");

// Start the counter a little above the real position so it has somewhere to
// count down from, like the design.
const startFrom = (position: number | null) =>
  position ? position + Math.max(5, Math.round(position * 0.1)) : 0;

/**
 * The line, the jump badge and today's game, for one person still waiting.
 * Shared by "Check your spot" on the landing page and by the waiting step of
 * signup, so the game exists once and both places stay in step.
 *
 * Mount it with `key={spot.username}` — the counter seeds itself from the
 * position it is first handed, so a different person needs a fresh component
 * rather than an effect watching for the swap.
 */
export function LineStatus({ spot, onSpot }: { spot: Spot; onSpot: (s: Spot) => void }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(() => startFrom(spot.position));
  const [jump, setJump] = useState<{ n: number; key: number } | null>(null);
  const [game, setGame] = useState<Game>({ phase: "idle" });
  const [gameError, setGameError] = useState<string | null>(null);

  const target = spot.position ?? 0;
  const displayed = reduce ? target : shown;

  // Count down to the real position, like the design.
  useEffect(() => {
    if (reduce || !target || shown <= target) return;
    const id = setInterval(() => {
      setShown((s) => (s > target ? s - Math.max(1, Math.ceil((s - target) / 7)) : s));
    }, 60);
    return () => clearInterval(id);
  }, [reduce, target, shown]);

  // The "jumped" badge fades after a few seconds.
  useEffect(() => {
    if (!jump) return;
    const id = setTimeout(() => setJump(null), 2700);
    return () => clearTimeout(id);
  }, [jump]);

  const startGame = async () => {
    setGame({ phase: "loading" });
    setGameError(null);
    const res = await api<GameStart>(`/api/game?u=${encodeURIComponent(spot.username)}`);
    if (!res.ok) { setGame({ phase: "idle" }); setGameError(res.message); return; }
    if (res.data.done) { setGame({ phase: "played" }); return; }
    const left = res.data.questions.filter((q) => !res.data.answered.includes(q.id));
    setGame({ phase: "on", questions: left, index: res.data.answered.length, jumps: res.data.jumpsToday, choice: null, result: null });
  };

  const answer = async (choice: number) => {
    if (game.phase !== "on" || game.choice !== null) return;
    const q = game.questions[0];
    setGame({ ...game, choice });
    const res = await api<AnswerResult>("/api/game/answer", { username: spot.username, questionId: q.id, choice });
    if (!res.ok) { setGame({ ...game, choice: null }); setGameError(res.message); return; }
    setGame({ ...game, choice, result: res.data, jumps: game.jumps + res.data.gained });
    if (res.data.position) {
      onSpot({ ...spot, position: res.data.position, ahead: res.data.ahead, total: res.data.total, status: res.data.status });
    }
    // Only a real gain is worth celebrating; a wrong answer costs spots now.
    if (res.data.gained > 0) setJump({ n: res.data.gained, key: Date.now() });
  };

  const next = () => {
    if (game.phase !== "on") return;
    const rest = game.questions.slice(1);
    if (rest.length) setGame({ phase: "on", questions: rest, index: game.index + 1, jumps: game.jumps, choice: null, result: null });
    else setGame({ phase: "done", jumps: game.jumps });
  };

  const barPct = spot.position
    ? Math.max(4, Math.min(100, Math.round(100 * (1 - (displayed - 1) / Math.max(spot.total, displayed, 1)))))
    : 100;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="wrap-anywhere text-[13px] font-extrabold uppercase tracking-[0.06em] text-brown">@{spot.username} · your spot</span>
          <span className="font-display text-[64px] leading-[0.9] font-extrabold tracking-[-0.05em]" aria-live="polite">#{fmt(displayed)}</span>
        </div>
        {jump ? (
          <span key={jump.key} className="pop rounded-full bg-[#1F8A4C] px-3.5 py-2 text-[15px] font-extrabold text-white">▲ {jump.n} spots</span>
        ) : null}
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-[#EBDDC4]">
        <div className="h-full rounded-full bg-orange transition-[width] duration-300" style={{ width: `${barPct}%` }} />
      </div>
      {/* Deliberately not "N people ahead of you". The number is your arrival
          place offset by where the line starts, so it is genuinely yours, but
          it is not a count of people and saying so next to "real line" was the
          one claim on the site that wasn't true. This also sets the right
          expectation: the number not moving on its own is the design. */}
      <span className="text-[14px] text-brown">Your place in the line. Read the Room is the only thing that moves it.</span>

      {game.phase === "idle" || game.phase === "loading" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-night px-[18px] py-4 text-cream">
          <div className="flex flex-[1_1_220px] flex-col gap-1">
            <span className="font-display text-[22px] font-extrabold tracking-[-0.02em]">Want to jump the line?</span>
            <span className="text-[14px] text-muted">Play three rounds. Move up 5 spots for a right answer and 2 for a close one. A wrong answer moves you back 2. Jump up to 10 spots a day.</span>
          </div>
          <button type="button" onClick={startGame} disabled={game.phase === "loading"} className="cursor-pointer rounded-full border-0 bg-sun px-5 py-[13px] text-[15px] font-extrabold text-night disabled:opacity-70">
            {game.phase === "loading" ? "Loading..." : "Play"}
          </button>
        </div>
      ) : null}

      {game.phase === "on" ? <Round game={game} onAnswer={answer} onNext={next} /> : null}

      {game.phase === "done" ? (
        <div className="flex flex-col gap-1.5 rounded-[18px] bg-sun p-[18px]">
          <span className="font-display text-[26px] font-extrabold tracking-[-0.02em]">
            {game.jumps > 0 ? `You jumped ${game.jumps} spots. Nice read.` : "No jump today."}
          </span>
          <span className="text-[14px] text-[#3D2D0A]">
            {game.jumps > 0
              ? "You clearly get people. Oyesun will like you. New round unlocks tomorrow."
              : "Reading a room is harder than it looks. New round unlocks tomorrow."}
          </span>
        </div>
      ) : null}

      {game.phase === "played" ? (
        <div className="flex flex-col gap-1.5 rounded-[18px] bg-sun p-[18px]">
          <span className="font-display text-[26px] font-extrabold tracking-[-0.02em]">You played today.</span>
          <span className="text-[14px] text-[#3D2D0A]">New round unlocks tomorrow. Come back and jump again.</span>
        </div>
      ) : null}

      {gameError ? <p role="alert" className="text-[14px] font-semibold text-[#9A3A24]">{gameError}</p> : null}
    </>
  );
}

function Round({ game, onAnswer, onNext }: {
  game: Extract<Game, { phase: "on" }>;
  onAnswer: (choice: number) => void;
  onNext: () => void;
}) {
  const q = game.questions[0];
  const r = game.result;
  const answered = r !== null;
  const last = game.questions.length === 1;

  return (
    <div className="flex flex-col gap-3.5 rounded-[18px] bg-night p-[18px] text-cream">
      <div className="flex items-center justify-between gap-2.5">
        <span className="text-[13px] font-extrabold uppercase tracking-[0.06em] text-sun">Read the Room · Round {game.index + 1} of 3</span>
        <div className="flex gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-1.5 w-[22px] rounded-full" style={{ background: i < game.index || (i === game.index && answered) ? "#FFC94A" : "#3A2A1C" }} />
          ))}
        </div>
      </div>
      <span className="text-[14px] text-muted">Someone texts Oyesun. How are they feeling?</span>
      <span className="max-w-[92%] self-start rounded-[18px_18px_18px_6px] bg-cream px-4 py-3 text-[17px] leading-[1.4] font-semibold text-night">{q.msg}</span>
      <div className="flex flex-wrap gap-2">
        {q.opts.map((label, i) => {
          let style = { bg: "transparent", fg: "#FFF4E2", border: "#4A3A24" };
          if (answered && i === r.answer) style = { bg: "#1F8A4C", fg: "#FFFFFF", border: "#1F8A4C" };
          else if (answered && i === game.choice) style = { bg: "#3A2A1C", fg: "#C9B796", border: "#3A2A1C" };
          else if (!answered && i === game.choice) style = { bg: "transparent", fg: "#FFC94A", border: "#FFC94A" };
          return (
            <button
              key={label}
              type="button"
              onClick={() => onAnswer(i)}
              disabled={game.choice !== null}
              className="flex-[1_1_90px] cursor-pointer rounded-[14px] border-[1.5px] px-3 py-[13px] text-[15px] font-extrabold disabled:cursor-default"
              style={{ background: style.bg, color: style.fg, borderColor: style.border }}
            >
              {label}
            </button>
          );
        })}
      </div>
      {answered ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span
            className="text-[15px] font-bold"
            style={{ color: r.verdict === "right" ? "#7BE0A3" : r.verdict === "close" ? "#FFC94A" : "#FF8A3D" }}
          >
            {r.verdict === "right"
              ? `Spot on! +${r.gained} spots`
              : r.verdict === "close"
                ? `Close. They felt ${q.opts[r.answer].toLowerCase()}. +${r.gained}`
                : r.gained < 0
                  ? `Not quite. They felt ${q.opts[r.answer].toLowerCase()}. You moved back ${Math.abs(r.gained)} spots.`
                  : `Not quite. They felt ${q.opts[r.answer].toLowerCase()}.`}
          </span>
          <button type="button" onClick={onNext} className="cursor-pointer rounded-full border-0 bg-sun px-[18px] py-[11px] text-[14px] font-extrabold text-night">
            {last ? "See my spot" : "Next"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
