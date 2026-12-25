"use client";

import { useEffect, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";

interface ReadAloudButtonProps {
  text: string;
}

const SPEEDS = [1, 1.25, 1.5] as const;

export function ReadAloudButton({ text }: ReadAloudButtonProps) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [text]);

  if (!supported || !text.trim()) return null;

  const startSpeaking = (rate = SPEEDS[speedIdx]) => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = rate;
    utter.onend = () => {
      setSpeaking(false);
      setPaused(false);
    };
    utter.onerror = () => {
      setSpeaking(false);
      setPaused(false);
    };
    setSpeaking(true);
    setPaused(false);
    synth.speak(utter);
  };

  const handleTogglePlay = () => {
    const synth = window.speechSynthesis;
    if (!speaking) {
      startSpeaking();
      return;
    }
    if (paused) {
      synth.resume();
      setPaused(false);
    } else {
      synth.pause();
      setPaused(true);
    }
  };

  const handleStop = () => {
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (speaking) {
      startSpeaking(SPEEDS[nextIdx]);
    }
  };

  if (!speaking) {
    return (
      <button
        type="button"
        onClick={handleTogglePlay}
        className="inline-flex items-center gap-1 text-xs text-[var(--text-subtle)] transition hover:text-[var(--text)] cursor-pointer"
        title="Read summary aloud"
      >
        <Volume2 className="h-3.5 w-3.5" />
        <span>Listen</span>
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-2 text-xs text-[var(--text)]">
      <button
        type="button"
        onClick={handleTogglePlay}
        className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:opacity-80 cursor-pointer"
        aria-label={paused ? "Resume reading" : "Pause reading"}
      >
        {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
        <span>{paused ? "Resume" : "Pause"}</span>
      </button>
      <button
        type="button"
        onClick={handleCycleSpeed}
        className="tabular-nums text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        title="Playback speed"
      >
        {SPEEDS[speedIdx]}×
      </button>
      <button
        type="button"
        onClick={handleStop}
        className="text-[var(--text-subtle)] hover:text-[var(--danger)] cursor-pointer"
        aria-label="Stop reading"
        title="Stop"
      >
        <Square className="h-3 w-3" />
      </button>
    </span>
  );
}
