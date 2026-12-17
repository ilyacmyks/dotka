import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { AxeRigState } from "./axeRig";
import HeroStage3D from "./HeroStage3D";
import Icon from "./Icons";
import {
  drawUniqueRun,
  promptSeconds,
  questions,
  resolveAnswer,
  runSize,
  tierForMeters,
} from "./quiz";
import type { AnswerEntry, Question } from "./quiz";
import { playBlockHit, playCue, setMasterVolume } from "./sound";
import { createDotaWorld, layerNameAt } from "./world";

const media = import.meta.env.BASE_URL;

const clips = [
  { slug: "axe_culling_blade", hero: "Axe", name: "Culling Blade" },
  { slug: "pudge_meat_hook", hero: "Pudge", name: "Meat Hook" },
  { slug: "invoker_sun_strike", hero: "Invoker", name: "Sun Strike" },
];

const axeAbilities = [
  { icon: "icons/abilities/axe_berserkers_call.webp", name: "Berserker's Call" },
  { icon: "icons/abilities/axe_counter_helix.webp", name: "Counter Helix" },
  { icon: "icons/abilities/axe_culling_blade.webp", name: "Culling Blade" },
];

type Phase = "title" | "play" | "digging" | "reveal" | "summary";
type ModalPanel = "menu" | "rules" | "clips" | null;

type SlotLog = {
  prompt: string;
  entry: AnswerEntry | null;
  raw: string;
  meters: number;
  round: number;
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<ReturnType<typeof createDotaWorld> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const soundRef = useRef(false);

  const rigStateRef = useRef<AxeRigState>({
    mode: "idle",
    digProgress: 0,
    digIntensity: 0,
    chopPulse: 0,
    chipPulse: 0,
    missPulse: 0,
  });

  const [phase, setPhase] = useState<Phase>("title");
  const [roundNum, setRoundNum] = useState(1);
  const [run, setRun] = useState<Question[]>(() => questions.slice(0, runSize));
  const [step, setStep] = useState(0);
  const [slots, setSlots] = useState<(SlotLog | null)[]>(() => Array(runSize).fill(null));
  const [allHistory, setAllHistory] = useState<SlotLog[]>([]);
  const [bestDepth, setBestDepth] = useState<number>(() => {
    try {
      return Number(localStorage.getItem("dota2_abyss_best_m")) || 0;
    } catch {
      return 0;
    }
  });
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = localStorage.getItem("dota2_abyss_volume");
      return saved !== null ? Math.max(0, Math.min(1, Number(saved))) : 0.65;
    } catch {
      return 0.65;
    }
  });
  const lastNonZeroVolRef = useRef(volume > 0 ? volume : 0.65);
  const [sound, setSound] = useState(false);

  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastReveal, setLastReveal] = useState<SlotLog | null>(null);
  const [hudDepth, setHudDepth] = useState(0);
  const [heroFootRatio, setHeroFootRatio] = useState(0.635);
  const [timeLeft, setTimeLeft] = useState(promptSeconds);
  const [panel, setPanel] = useState<ModalPanel>(null);
  const [clip, setClip] = useState<number | null>(null);
  const [kbdOpen, setKbdOpen] = useState(false);
  const appShellRef = useRef<HTMLDivElement>(null);

  const effectiveSound = sound && volume > 0;
  soundRef.current = effectiveSound;

  // Track mobile virtual keyboard via visualViewport so input & Axe stay cleanly visible on phones!
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const syncViewport = () => {
      const el = appShellRef.current;
      if (!el) return;
      el.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
      el.style.setProperty("--vv-top", `${Math.round(vv.offsetTop)}px`);
      const isTouch = matchMedia("(pointer: coarse)").matches;
      setKbdOpen(isTouch && vv.height < window.innerHeight * 0.78);
    };
    syncViewport();
    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);
    return () => {
      vv.removeEventListener("resize", syncViewport);
      vv.removeEventListener("scroll", syncViewport);
    };
  }, []);

  useEffect(() => {
    setMasterVolume(effectiveSound ? volume : 0);
    if (musicRef.current) {
      musicRef.current.volume = 0.45 * volume;
      if (!effectiveSound && !musicRef.current.paused) {
        musicRef.current.pause();
      }
    }
    try {
      localStorage.setItem("dota2_abyss_volume", String(volume));
    } catch {
      // Ignore storage errors
    }
  }, [volume, effectiveSound]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const world = createDotaWorld(canvas, {
      mediaBase: media,
      onStepMeter: (_d, idx, prog) => {
        rigStateRef.current.chopPulse = 1;
        rigStateRef.current.digProgress = prog;
        if (soundRef.current) playBlockHit(idx);
      },
      onTierPass: (level) => {
        if (soundRef.current) playCue("tier", level);
      },
      onFrame: (d, footRatio) => {
        setHudDepth((prev) => (prev === d ? prev : d));
        setHeroFootRatio((prev) => (Math.abs(prev - footRatio) < 0.0012 ? prev : footRatio));
      },
    });
    worldRef.current = world;
    world.setView("intro");
    world.setLabels(false);
    return () => {
      world.destroy();
      worldRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (hudDepth > bestDepth) {
      setBestDepth(hudDepth);
      try {
        localStorage.setItem("dota2_abyss_best_m", String(hudDepth));
      } catch {
        // Ignore storage errors
      }
    }
  }, [hudDepth, bestDepth]);

  useEffect(() => {
    const modal = dialogRef.current;
    if (panel && modal && !modal.open) modal.showModal();
    if (!panel && modal?.open) modal.close();
  }, [panel]);

  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    if (phase !== "play" || !answer.trim()) {
      world.setCrack(null);
      return;
    }
    const stage = Math.min(5, Math.floor((answer.trim().length - 1) / 2));
    world.setCrack(stage);
    rigStateRef.current.chipPulse = 0.72;
  }, [answer, phase]);

  const submitTimeoutRef = useRef<() => void>(() => {});
  const keyboardActionRef = useRef<(e: KeyboardEvent) => void>(() => {});

  useEffect(() => {
    if (phase !== "play" || panel !== null) return;
    let lastWhole = Math.ceil(timeLeft);
    const tick = setInterval(() => {
      setTimeLeft((prev) => {
        const next = Math.max(0, prev - 0.1);
        const whole = Math.ceil(next);
        if (whole !== lastWhole && whole <= 5 && whole > 0 && soundRef.current) {
          playCue("tick");
        }
        lastWhole = whole;
        if (next <= 0) {
          clearInterval(tick);
          queueMicrotask(() => submitTimeoutRef.current());
        }
        return next;
      });
    }, 100);
    return () => clearInterval(tick);
  }, [phase, step, roundNum, panel]);

  // Auto-focus input whenever entering "play" phase and modal is closed
  useEffect(() => {
    if (phase === "play" && panel === null) {
      const raf = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(raf);
    }
  }, [phase, step, roundNum, panel]);

  // Seamless mouse-free Enter flow across Title -> Play (or empty Enter to skip) -> Reveal -> Summary
  keyboardActionRef.current = (e: KeyboardEvent) => {
    if (panel !== null || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;

    if (e.key === "Enter") {
      if (e.repeat) return;
      if (phase === "title") {
        e.preventDefault();
        beginFreshGame();
        return;
      }
      if (phase === "reveal") {
        e.preventDefault();
        advanceAfterReveal();
        return;
      }
      if (phase === "summary") {
        e.preventDefault();
        beginFreshGame();
        return;
      }
      if (phase === "play" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        if (!answer.trim()) {
          handleSkip();
        } else {
          const resolved = resolveAnswer(answer.trim(), run[step]);
          if (!resolved) {
            setFeedback(
              "Скеля не піддалася — введи іншу назву або натисни Backspace + Enter для пропуску",
            );
            rigStateRef.current.missPulse = 1;
            worldRef.current?.shakeMiss();
            if (soundRef.current) playCue("wrong");
            inputRef.current?.focus();
            inputRef.current?.select();
          } else {
            void commitTurn(resolved, answer.trim());
          }
        }
      }
      return;
    }

    if (phase === "play" && document.activeElement !== inputRef.current && e.key.length === 1) {
      inputRef.current?.focus();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyboardActionRef.current(e);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function toggleSound() {
    if (effectiveSound) {
      musicRef.current?.pause();
      setSound(false);
    } else {
      const restored = volume > 0.02 ? volume : lastNonZeroVolRef.current || 0.65;
      setVolume(restored);
      setMasterVolume(restored);
      setSound(true);
      if (musicRef.current) {
        musicRef.current.volume = 0.45 * restored;
        void musicRef.current.play().catch(() => {});
      }
      playCue("reset");
    }
  }

  function handleVolumeSlider(nextVol: number) {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    if (clamped > 0.02) {
      lastNonZeroVolRef.current = clamped;
      if (!sound) setSound(true);
      setMasterVolume(clamped);
      if (musicRef.current) {
        musicRef.current.volume = 0.45 * clamped;
        if (musicRef.current.paused) {
          void musicRef.current.play().catch(() => {});
        }
      }
    } else {
      setMasterVolume(0);
      musicRef.current?.pause();
    }
  }

  function returnToDashboard() {
    const world = worldRef.current;
    world?.setDepth(0);
    world?.setCrack(null);
    world?.setTierLines(null);
    world?.setView("intro");
    world?.setLabels(false);
    rigStateRef.current.mode = "idle";
    setPanel(null);
    setPhase("title");
  }

  function beginFreshGame() {
    const fresh = drawUniqueRun(run.map((q) => q.id));
    const world = worldRef.current;
    world?.setDepth(0);
    world?.setCrack(null);
    world?.setTierLines(null);
    world?.setView("play");
    world?.setLabels(true);
    rigStateRef.current.mode = "idle";
    setRoundNum(1);
    setRun(fresh);
    setStep(0);
    setSlots(Array(runSize).fill(null));
    setAllHistory([]);
    setAnswer("");
    setFeedback(null);
    setLastReveal(null);
    setTimeLeft(promptSeconds);
    setPanel(null);
    setPhase("play");
    if (soundRef.current) playCue("reset");
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function commitTurn(entry: AnswerEntry | null, rawInput: string) {
    const world = worldRef.current;
    const currentQuestion = run[step];
    const meters = entry ? entry.meters : 0;
    const tier = tierForMeters(meters);
    const record: SlotLog = {
      prompt: currentQuestion.prompt,
      entry,
      raw: rawInput.trim(),
      meters,
      round: roundNum,
    };

    setFeedback(null);
    world?.setCrack(null);

    // Only animate downward digging & move the camera if meters > 0!
    // On skip / timeout (+0m), the screen stays completely still and Axe stays centered!
    if (meters > 0) {
      setPhase("digging");
      const startDepth = Math.round(world?.depth ?? hudDepth);
      world?.setTierLines(startDepth);
      rigStateRef.current.mode = "dig";
      rigStateRef.current.digProgress = 0;
      rigStateRef.current.digIntensity = Math.min(1, Math.max(0, (meters - 6) / 20));
      rigStateRef.current.chopPulse = 1;

      await world?.digTo(startDepth + meters, {
        level: tier.level,
        color: tier.color,
        onProgress: (p) => {
          rigStateRef.current.digProgress = p;
        },
      });

      rigStateRef.current.mode = "idle";
      world?.setTierLines(null);
    } else {
      rigStateRef.current.missPulse = 1;
      world?.shakeMiss();
    }

    if (soundRef.current) {
      playCue(meters > 0 ? "correct" : "wrong", Math.max(0, tier.level));
    }

    setSlots((prev) => {
      const copy = [...prev];
      copy[step] = record;
      return copy;
    });
    setAllHistory((prev) => [...prev, record]);
    setLastReveal(record);
    world?.setView("reveal");
    world?.setLabels(true);
    setPhase("reveal");
    requestAnimationFrame(() => nextBtnRef.current?.focus());
  }

  submitTimeoutRef.current = () => {
    if (phase !== "play") return;
    const resolved = resolveAnswer(answer, run[step]);
    void commitTurn(resolved, answer);
  };

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (phase !== "play") return;
    const trimmed = answer.trim();
    // Empty input + Enter immediately skips the turn!
    if (!trimmed) {
      handleSkip();
      return;
    }
    const resolved = resolveAnswer(trimmed, run[step]);
    if (!resolved) {
      setFeedback(
        "Скеля не піддалася — введи іншу назву або натисни Backspace + Enter для пропуску",
      );
      rigStateRef.current.missPulse = 1;
      worldRef.current?.shakeMiss();
      if (soundRef.current) playCue("wrong");
      inputRef.current?.select();
      return;
    }
    void commitTurn(resolved, trimmed);
  }

  function handleSkip() {
    if (phase !== "play") return;
    void commitTurn(null, "");
  }

  function advanceAfterReveal() {
    if (step + 1 >= run.length) {
      worldRef.current?.setView("final");
      worldRef.current?.setLabels(true);
      setPhase("summary");
      return;
    }
    worldRef.current?.setView("play");
    worldRef.current?.setLabels(true);
    setStep((s) => s + 1);
    setAnswer("");
    setFeedback(null);
    setLastReveal(null);
    setTimeLeft(promptSeconds);
    setPhase("play");
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  const roundMeters = slots.reduce((sum, item) => sum + (item?.meters ?? 0), 0);
  const revealTier = lastReveal ? tierForMeters(lastReveal.meters) : null;
  const xpRatio = phase === "play" ? Math.max(0, Math.min(1, timeLeft / promptSeconds)) : 0;
  const urgentTimer = phase === "play" && timeLeft <= 5;
  const volumePercent = effectiveSound ? Math.round(volume * 100) : 0;

  return (
    <div ref={appShellRef} className={`dota-mine-app ${kbdOpen ? "is-kbd-open" : ""}`}>
      <canvas ref={canvasRef} className="world-canvas" aria-hidden="true" />

      {/* Fullscreen transparent 3D Axe — always fully visible dead-center at 50% X, 50% Y */}
      <HeroStage3D rigStateRef={rigStateRef} screenYRatio={heroFootRatio} />

      {/* AUTHENTIC DOTA 2 PANORAMA CLIENT TOP BAR */}
      <header className="dota-topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="dota-crest-btn"
            onClick={returnToDashboard}
            title="На головну (Dashboard)"
            aria-label="Головне меню Dota 2"
          >
            <span className="dota-crest-icon" />
          </button>

          <nav className="dota-nav-tabs" aria-label="Навігація клієнта Dota 2">
            <button
              type="button"
              className={`dota-tab ${panel === null && phase === "title" ? "is-active" : ""}`}
              onClick={phase === "title" ? () => setPanel(null) : () => setPanel("menu")}
            >
              ГЕРОЇ
            </button>
            <button
              type="button"
              className={`dota-tab ${panel === "clips" ? "is-active" : ""}`}
              onClick={() => {
                setClip(null);
                setPanel("clips");
              }}
            >
              ПРОСМОТР
            </button>
            <button
              type="button"
              className={`dota-tab ${panel === "rules" ? "is-active" : ""}`}
              onClick={() => setPanel("rules")}
            >
              <span className="tab-full">БАЗА ЗНАНЬ</span>
              <span className="tab-short">ПРАВИЛА</span>
            </button>
          </nav>
        </div>

        <div className="topbar-right">
          <div className="dota-shard-counter" title="Рекорд глибини Безодні">
            <Icon name="shard" />
            <span>{Math.max(bestDepth, hudDepth)} м</span>
          </div>

          {/* Dota 2 Volume Control with Mute Toggle & Smooth Slider */}
          <div className="volume-control" title={`Гучність: ${volumePercent}%`}>
            <button
              type="button"
              className={`dota-sys-btn vol-toggle ${effectiveSound ? "is-on" : ""}`}
              onClick={toggleSound}
              aria-pressed={effectiveSound}
              aria-label={effectiveSound ? "Вимкнути звук" : "Увімкнути звук"}
            >
              <Icon name={effectiveSound ? "sound" : "muted"} />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePercent}
              onChange={(e) => handleVolumeSlider(Number(e.target.value) / 100)}
              className="dota-volume-slider"
              style={{ "--vol-pct": `${volumePercent}%` } as React.CSSProperties}
              aria-label="Повзунок гучності"
            />
            <span className="vol-pct-label">{volumePercent}%</span>
          </div>

          <button
            type="button"
            className="dota-sys-btn"
            onClick={() => setPanel("menu")}
            aria-label="Налаштування та меню"
            title="Меню гри"
          >
            <Icon name="cog" />
          </button>
        </div>
      </header>

      {/* DOTA 2 MAIN MENU DASHBOARD — Axe fully visible in center */}
      {phase === "title" && (
        <section className="dota-dashboard" aria-labelledby="hero-showcase-title">
          <div className="hero-spotlight">
            <div className="hero-attr-line">
              <img src={`${media}icons/hero_strength.png`} alt="Сила" className="attr-icon" />
              <span>СИЛА · ІНІЦІАТОР · БЛИЖНІЙ БІЙ</span>
            </div>
            <h1 id="hero-showcase-title">БЕЗОДНЯ ДРЕВНІХ</h1>
            <p className="hero-subtitle">МОҐУЛ ХАН · ВІКТОРИНА DOTA 2</p>
            <p className="hero-lore">
              7 унікальних питань у кожному заході та нескінченна глибина. Що рідкіснішу правильну
              відповідь називаєш — то глибше сокира Axe розколює печатки Світла й Пітьми.
            </p>

            <div className="hero-abilities-row" aria-label="Здібності Axe">
              {axeAbilities.map((ab) => (
                <div className="ability-tile" key={ab.name} title={ab.name}>
                  <img src={`${media}${ab.icon}`} alt={ab.name} />
                </div>
              ))}
            </div>
          </div>

          <div className="play-dock-wrap">
            <div className="play-dock-frame">
              <div className="play-dock-meta">
                <span className="mode-kicker">РЕЖИМ ГРИ · CRILLION</span>
                <strong>7 ПИТАНЬ · НЕСКІНЧЕННИЙ СПУСК</strong>
              </div>
              <button type="button" className="play-dota-btn" onClick={beginFreshGame}>
                <Icon name="swords" />
                <span>ГРАТИ В DOTA</span>
                <kbd className="key-hint">Enter</kbd>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* IN-GAME DOTA 2 HUD — Top prompt above Axe's head, Bottom dock below Axe's boots, Center 100% clear! */}
      {phase !== "title" && (
        <div className="hud-layer">
          {phase !== "summary" && (
            <div className="hud-depth-plaque" aria-live="off">
              <img src={`${media}icons/heroes/axe.png`} alt="" className="plaque-avatar" />
              <div>
                <div className="plaque-main">
                  <span>ГЛИБИНА:</span> <strong>{hudDepth === 0 ? "0 м" : `-${hudDepth} м`}</strong>
                </div>
                <div className="plaque-sub">{layerNameAt(hudDepth)}</div>
              </div>
            </div>
          )}

          {phase === "play" && run[step] && (
            <div className="dota-panel prompt-card" key={`${roundNum}-${step}`}>
              <div className="prompt-header">
                <div className="prompt-step-group">
                  <span className="step-pill">
                    ПИТАННЯ {step + 1} / {run.length}
                  </span>
                  <span className="variants-count">
                    {run[step].entries.length} варіантів у пулі
                  </span>
                </div>
              </div>
              <h2>{run[step].prompt}</h2>
              <p className="prompt-hint">
                UA / EN / RU · часті відповіді <strong>+6 м</strong>, рідкісні — до{" "}
                <strong>+30 м</strong>
              </p>
            </div>
          )}

          {phase === "digging" && (
            <div className="digging-pill" role="status">
              <span className="pulse-dot" />
              <span>AXE ПРОРУБУЄ ПЕЧАТКУ ДРЕВНІХ…</span>
            </div>
          )}

          {/* Summary Card docked cleanly on the left so Axe remains open in the center! */}
          {phase === "summary" && (
            <div className="dota-panel summary-card" role="region" aria-label="Підсумок заходу">
              <div className="summary-top">
                <span className="step-pill">ЗАХІД #{roundNum} ЗАВЕРШЕНО</span>
                <h2>ГЛИБИНА: -{hudDepth} М</h2>
                <p>
                  За цей захід пройдено <strong>+{roundMeters} м</strong> · {layerNameAt(hudDepth)}
                </p>
              </div>

              <ol className="summary-list">
                {slots.map((item, idx) => (
                  <li key={idx}>
                    <span className="sum-idx">{idx + 1}</span>
                    {item?.entry ? (
                      <img src={`${media}${item.entry.icon}`} alt="" className="sum-icon" />
                    ) : (
                      <span className="sum-icon empty">—</span>
                    )}
                    <div className="sum-copy">
                      <small>{item?.prompt}</small>
                      <strong>
                        {item?.entry
                          ? `${item.entry.name} (~${item.entry.share})`
                          : "Пропущено (відповіді приховано)"}
                      </strong>
                    </div>
                    <span
                      className="sum-meters"
                      style={{ color: tierForMeters(item?.meters ?? 0).color }}
                    >
                      +{item?.meters ?? 0} м
                    </span>
                  </li>
                ))}
              </ol>

              <div className="summary-actions">
                <button type="button" className="play-dota-btn wide-btn" onClick={beginFreshGame}>
                  <Icon name="reset" />
                  <span>СПОЧАТКУ</span>
                  <kbd className="key-hint">Enter</kbd>
                </button>
                <button type="button" className="dota-sec-btn" onClick={returnToDashboard}>
                  <span>В МЕНЮ</span>
                </button>
              </div>
            </div>
          )}

          {/* Bottom Dock below Axe's boots (63.5% Y) — holds Input OR compact Reveal strip + HP Timer + 7 Slots */}
          <div className="bottom-dock">
            {feedback && phase === "play" && (
              <div className="feedback-banner" role="alert">
                {feedback}
              </div>
            )}

            {phase === "play" && (
              <form
                className={`dota-input-bar ${feedback ? "has-error" : ""}`}
                onSubmit={handleSubmit}
                autoComplete="off"
              >
                <label htmlFor="mine-input" className="sr-only">
                  Твоя відповідь
                </label>
                <input
                  ref={inputRef}
                  id="mine-input"
                  className="dota-input"
                  type="text"
                  value={answer}
                  onChange={(e) => {
                    setAnswer(e.target.value);
                    if (feedback) setFeedback(null);
                  }}
                  placeholder="Введи героя, здібність або предмет…"
                  maxLength={90}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  enterKeyHint="send"
                />
                <button
                  type="submit"
                  className={`play-dota-btn compact ${answer.trim() ? "" : "is-skip-mode"}`}
                >
                  <span>{answer.trim() ? "ДАЛІ" : "ПРОПУСК"}</span>
                  <Icon name="arrow" />
                </button>
              </form>
            )}

            {phase === "reveal" && lastReveal && revealTier && (
              <div
                className="dota-panel reveal-inline"
                role="status"
                style={{ "--tier-color": revealTier.color } as React.CSSProperties}
              >
                <div className="reveal-inline-body">
                  {lastReveal.entry && (
                    <div className="reveal-avatar">
                      <img src={`${media}${lastReveal.entry.icon}`} alt="" />
                    </div>
                  )}
                  <div className="reveal-copy">
                    <div className="reveal-top-row">
                      <span className="tier-chip" style={{ color: revealTier.color }}>
                        {revealTier.name}
                      </span>
                      <span className="meters-chip">+{lastReveal.meters} м</span>
                    </div>
                    <h3>
                      {lastReveal.entry
                        ? lastReveal.entry.name
                        : lastReveal.raw || "Питання пропущено"}
                    </h3>
                    <p>
                      {lastReveal.entry
                        ? `${revealTier.quip} Обирають ~${lastReveal.entry.share} гравців.`
                        : "Правильні відповіді приховано в тумані війни."}
                    </p>
                  </div>
                </div>
                <button
                  ref={nextBtnRef}
                  type="button"
                  className="play-dota-btn wide-btn compact"
                  onClick={advanceAfterReveal}
                >
                  <span>{step + 1 >= run.length ? "ПІДСУМОК ЗАХОДУ" : "НАСТУПНЕ ПИТАННЯ"}</span>
                  <kbd className="key-hint">Enter</kbd>
                  <Icon name="arrow" />
                </button>
              </div>
            )}

            <div className="dota-hp-bar" aria-hidden="true">
              <div
                className={`dota-hp-fill ${urgentTimer ? "is-urgent" : ""}`}
                style={{ width: `${xpRatio * 100}%` }}
              />
              {phase === "play" && <span className="dota-hp-num">{Math.ceil(timeLeft)} с</span>}
            </div>

            <div className="dota-inventory" aria-label="Інвентар відповідей Dota 2">
              {slots.map((slot, i) => {
                const active =
                  (phase === "play" || phase === "digging" || phase === "reveal") && i === step;
                return (
                  <div
                    key={i}
                    className={`dota-slot ${active ? "is-active" : ""} ${slot?.entry ? "is-filled" : slot ? "is-missed" : ""}`}
                    title={
                      slot?.entry
                        ? `${slot.entry.name} (+${slot.meters} м · ${slot.entry.share})`
                        : slot
                          ? "Не пробито (+0 м)"
                          : `Слот ${i + 1}`
                    }
                  >
                    {slot?.entry ? (
                      <>
                        <img src={`${media}${slot.entry.icon}`} alt={slot.entry.name} />
                        <span className="slot-tag">+{slot.meters}м</span>
                      </>
                    ) : slot ? (
                      <span className="slot-miss">0</span>
                    ) : (
                      <span className="slot-key">{i + 1}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <audio ref={musicRef} src={`${media}media/rift-ambience.mp3`} loop preload="none" />

      <dialog
        ref={dialogRef}
        className={`dota-dialog ${panel === "clips" ? "wide-dialog" : ""}`}
        aria-labelledby="dialog-title"
        onClose={() => {
          setPanel(null);
          setClip(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setPanel(null);
        }}
      >
        {panel && (
          <div className="dialog-body">
            <button
              type="button"
              className="dota-sys-btn dialog-close"
              onClick={() => setPanel(null)}
              aria-label="Закрити"
            >
              <Icon name="cross" />
            </button>

            {panel === "menu" && (
              <>
                <span className="step-pill">DOTA 2 · НАЛАШТУВАННЯ</span>
                <h2 id="dialog-title">МЕНЮ БЕЗОДНІ</h2>
                <p className="dialog-lead">
                  Поточна глибина: <strong>{hudDepth === 0 ? "0 м" : `-${hudDepth} м`}</strong> ·
                  Рекорд: <strong>{Math.max(bestDepth, hudDepth)} м</strong> · Відповідей за сесію:{" "}
                  <strong>{allHistory.length}</strong>
                </p>

                <div className="dialog-vol-row">
                  <span>ГУЧНІСТЬ МУЗИКИ Й ЕФЕКТІВ</span>
                  <div className="dialog-vol-controls">
                    <button
                      type="button"
                      className={`dota-sys-btn ${effectiveSound ? "is-on" : ""}`}
                      onClick={toggleSound}
                      aria-label="Звук"
                    >
                      <Icon name={effectiveSound ? "sound" : "muted"} />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={volumePercent}
                      onChange={(e) => handleVolumeSlider(Number(e.target.value) / 100)}
                      className="dota-volume-slider wide"
                      style={{ "--vol-pct": `${volumePercent}%` } as React.CSSProperties}
                      aria-label="Гучність"
                    />
                    <strong>{volumePercent}%</strong>
                  </div>
                </div>

                <div className="menu-stack">
                  {phase === "title" ? (
                    <button
                      type="button"
                      className="play-dota-btn wide-btn"
                      onClick={beginFreshGame}
                    >
                      <Icon name="swords" />
                      <span>ГРАТИ В DOTA (7 ПИТАНЬ)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="play-dota-btn wide-btn"
                      onClick={() => setPanel(null)}
                    >
                      <span>ПОВЕРНУТИСЯ ДО БОЮ</span>
                    </button>
                  )}
                  {phase !== "title" && (
                    <button
                      type="button"
                      className="dota-sec-btn wide-btn"
                      onClick={beginFreshGame}
                    >
                      <Icon name="reset" />
                      <span>СПОЧАТКУ (НОВІ 7 ПИТАНЬ)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="dota-sec-btn wide-btn"
                    onClick={() => setPanel("rules")}
                  >
                    ПРАВИЛА ТА РІДКІСТЬ ВІДПОВІДЕЙ
                  </button>
                  <button
                    type="button"
                    className="dota-sec-btn wide-btn"
                    onClick={() => {
                      setClip(null);
                      setPanel("clips");
                    }}
                  >
                    ПРОСМОТР · КІНОТЕКА ЗДІБНОСТЕЙ
                  </button>
                  {phase !== "title" && (
                    <button
                      type="button"
                      className="dota-sec-btn wide-btn"
                      onClick={returnToDashboard}
                    >
                      <Icon name="reset" />
                      <span>ВИЙТИ В ГОЛОВНЕ МЕНЮ DOTA 2</span>
                    </button>
                  )}
                </div>
              </>
            )}

            {panel === "rules" && (
              <>
                <span className="step-pill">БАЗА ЗНАНЬ DOTA 2</span>
                <h2 id="dialog-title">ПРАВИЛА БЕЗОДНІ</h2>
                <ol className="rules-list">
                  <li>
                    <span>I</span>
                    <div>
                      <strong>Жодних повторів питань</strong>
                      <p>
                        У грі {questions.length} великих категорійних питань. Колода запам’ятовує
                        вже зіграні питання — кожен новий захід дає 7 свіжих питань без повторів!
                      </p>
                    </div>
                  </li>
                  <li>
                    <span>II</span>
                    <div>
                      <strong>Рідкість визначає глибину удару</strong>
                      <p>
                        Популярні відповіді дають <strong>+6..7 м</strong>, рідкісні —{" "}
                        <strong>+12..25 м</strong>, а найрідкісніша знахідка («Arcana · Один на
                        мільйон») пробиває одразу <strong>+30 м</strong> із вихором Counter Helix.
                        При помилці чи пропуску екран залишається на місці, а відповідь не
                        розкривається.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span>III</span>
                    <div>
                      <strong>Нескінченне підземелля Древніх</strong>
                      <p>
                        Після кожних 7 питань продовжуй спуск із тієї самої глибини крізь Лігво
                        Рошана, Лабіринт Аганіма та зали Світла й Пітьми.
                      </p>
                    </div>
                  </li>
                </ol>
                <button
                  type="button"
                  className="play-dota-btn wide-btn"
                  onClick={() => (phase === "title" ? beginFreshGame() : setPanel(null))}
                >
                  <span>ДО БОЮ</span>
                  <Icon name="arrow" />
                </button>
              </>
            )}

            {panel === "clips" && (
              <>
                <span className="step-pill">ПРОСМОТР</span>
                <h2 id="dialog-title">ДЕМОНСТРАЦІЇ ЗДІБНОСТЕЙ</h2>
                <p className="dialog-lead">Офіційні кліпи здібностей героїв Dota 2 від Valve.</p>
                {clip !== null && (
                  <video
                    className="clip-video"
                    key={clip}
                    controls
                    autoPlay
                    muted
                    playsInline
                    poster={`${media}media/${clips[clip].slug}.webp`}
                    src={`${media}media/${clips[clip].slug}.mp4`}
                    aria-label={clips[clip].name}
                  />
                )}
                <div className="clip-list">
                  {clips.map((item, i) => (
                    <button
                      type="button"
                      className={`clip-card ${i === clip ? "selected" : ""}`}
                      key={item.slug}
                      onClick={() => setClip(i)}
                      aria-pressed={i === clip}
                    >
                      <span className="clip-thumb">
                        <img src={`${media}media/${item.slug}.webp`} alt="" />
                        <Icon name="play" />
                      </span>
                      <small>{item.hero}</small>
                      <strong>{item.name}</strong>
                    </button>
                  ))}
                </div>
                <a
                  className="trailer-link"
                  href="https://www.youtube.com/watch?v=-cSFPIwMEq4"
                  target="_blank"
                  rel="noreferrer"
                >
                  Офіційний трейлер Dota 2 <Icon name="external" />
                </a>
              </>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
