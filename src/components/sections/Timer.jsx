import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import styled, { keyframes } from "styled-components";
import {
  PauseRounded,
  PlayArrowRounded,
  ReplayRounded,
} from "@mui/icons-material";
import { Section, PageTitle } from "./PageElements";

const FULL_DURATION_MS = 24 * 60 * 60 * 1000;
const DEFAULT_START_MS = new Date("2026-12-10T22:31:00+05:30").getTime();
const DEFAULT_END_MS = DEFAULT_START_MS + FULL_DURATION_MS;

const pad2 = (n) => String(n).padStart(2, "0");
const pad3 = (n) => String(n).padStart(3, "0");

function splitTime(ms) {
  const clamped = Math.max(0, Math.floor(ms));
  const hours = Math.floor(clamped / 3600000);
  const minutes = Math.floor((clamped % 3600000) / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const millis = clamped % 1000;
  return {
    hh: pad2(hours),
    mm: pad2(minutes),
    ss: pad2(seconds),
    mmm: pad3(millis),
  };
}

function getInitialTimerState() {
  const now = Date.now();
  if (now >= DEFAULT_START_MS && now < DEFAULT_END_MS) {
    return {
      remaining: DEFAULT_END_MS - now,
      running: true,
      scheduled: true,
    };
  }
  return {
    remaining: FULL_DURATION_MS,
    running: false,
    scheduled: now < DEFAULT_START_MS,
  };
}

const pulseGlow = keyframes`
  0%, 100% {
    opacity: 0.55;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.06);
  }
`;

const flameFlicker = keyframes`
  0%, 100% {
    transform: scaleY(1) scaleX(1);
    opacity: 0.92;
  }
  50% {
    transform: scaleY(1.24) scaleX(0.92);
    opacity: 1;
  }
`;

const starStreak = keyframes`
  0% {
    transform: translateY(-20vh);
    opacity: 0;
  }
  20% {
    opacity: 0.9;
  }
  100% {
    transform: translateY(110vh);
    opacity: 0;
  }
`;

const Stage = styled.div`
  position: relative;
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.border_color};
  border-radius: 12px;
  padding: clamp(24px, 4vw, 52px) clamp(16px, 3.5vw, 44px);
  background:
    radial-gradient(ellipse at 50% 0%, rgba(85, 217, 244, 0.12), transparent 56%),
    radial-gradient(ellipse at 85% 100%, rgba(23, 92, 230, 0.14), transparent 52%),
    ${({ theme }) => theme.card};
  box-shadow:
    0 24px 64px rgba(0, 0, 0, 0.28),
    inset 0 1px 0 rgba(85, 217, 244, 0.12);
`;

const StatusRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: clamp(22px, 3vw, 36px);
`;

const StatusPill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(85, 217, 244, 0.28);
  background: rgba(13, 23, 38, 0.85);
  color: ${({ theme }) => theme.accent};
  font-family: "IBM Plex Mono", monospace;
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
`;

const Dot = styled.span`
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: ${({ $active, $finished, theme }) =>
    $finished ? "#55d9f4" : $active ? "#55d9f4" : theme.text_secondary};
  box-shadow: ${({ $active, $finished }) =>
    $active || $finished ? "0 0 10px rgba(85, 217, 244, 0.9)" : "none"};
  animation: ${({ $active }) => ($active ? pulseGlow : "none")} 1.4s ease-in-out infinite;
`;

const ScheduleLabel = styled.span`
  color: ${({ theme }) => theme.text_secondary};
  font-family: "IBM Plex Mono", monospace;
  font-size: 12px;
  letter-spacing: 0.06em;
`;

const ClockGrid = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: clamp(6px, 1.4vw, 16px);
  margin-block: clamp(12px, 2vw, 24px);
`;

const UnitCard = styled.div`
  min-width: clamp(66px, 13vw, 148px);
  padding: clamp(12px, 2vw, 24px) clamp(10px, 1.8vw, 20px);
  border-radius: 10px;
  border: 1px solid
    ${({ $highlight }) =>
      $highlight ? "rgba(85, 217, 244, 0.42)" : "rgba(72, 179, 215, 0.2)"};
  background: linear-gradient(
    180deg,
    rgba(13, 23, 38, 0.92),
    rgba(7, 11, 19, 0.96)
  );
  box-shadow: ${({ $highlight }) =>
    $highlight
      ? "0 0 28px rgba(85, 217, 244, 0.14), inset 0 1px 0 rgba(85, 217, 244, 0.2)"
      : "0 14px 30px rgba(0, 0, 0, 0.22)"};
  text-align: center;
`;

const Digits = styled.div`
  font-family: "IBM Plex Mono", monospace;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  font-size: clamp(1.75rem, 4.8vw, 4.1rem);
  line-height: 1;
  letter-spacing: -0.03em;
  color: ${({ $accent, theme }) => ($accent ? theme.accent : theme.text_primary)};
  text-shadow: ${({ $accent }) =>
    $accent
      ? "0 0 24px rgba(85, 217, 244, 0.45)"
      : "0 0 22px rgba(23, 92, 230, 0.25)"};
`;

const UnitLabel = styled.div`
  margin-top: 8px;
  color: ${({ theme }) => theme.text_secondary};
  font-family: "IBM Plex Mono", monospace;
  font-size: clamp(9px, 1vw, 11px);
  letter-spacing: 0.14em;
  text-transform: uppercase;
`;

const Colon = styled.span`
  font-family: "IBM Plex Mono", monospace;
  font-weight: 600;
  font-size: clamp(1.5rem, 3.8vw, 3.2rem);
  color: ${({ theme }) => theme.accent};
  opacity: 0.72;
  padding-bottom: 18px;
  @media (max-width: 520px) {
    display: none;
  }
`;

const ProgressTrack = styled.div`
  width: 100%;
  height: 6px;
  margin-top: clamp(20px, 3vw, 34px);
  border-radius: 999px;
  background: rgba(72, 179, 215, 0.12);
  overflow: hidden;
  border: 1px solid rgba(72, 179, 215, 0.18);
`;

const ProgressFill = styled.div`
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #175ce6, #55d9f4);
  box-shadow: 0 0 16px rgba(85, 217, 244, 0.55);
  transition: width 0.08s linear;
`;

const Controls = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: clamp(22px, 3vw, 34px);
`;

const ControlButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 10px 22px;
  border-radius: 6px;
  border: 1px solid
    ${({ $primary, theme }) =>
      $primary ? theme.primary : "rgba(85, 217, 244, 0.3)"};
  background: ${({ $primary, theme }) =>
    $primary
      ? theme.primary
      : "linear-gradient(120deg, rgba(17, 47, 66, 0.55), rgba(11, 24, 44, 0.85))"};
  color: ${({ theme }) => theme.text_primary};
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    border-color 0.18s ease,
    background 0.18s ease,
    box-shadow 0.18s ease;
  &:hover {
    transform: translateY(-2px);
    border-color: ${({ theme }) => theme.accent};
    box-shadow: 0 10px 24px rgba(23, 92, 230, 0.24);
  }
  svg {
    font-size: 19px;
  }
`;

/* --- Rocket Finale Stage --- */

const FinaleOverlay = styled(motion.div)`
  position: relative;
  min-height: 360px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: clamp(24px, 4vw, 44px) 16px;
  overflow: hidden;
  border-radius: 10px;
  background:
    radial-gradient(circle at 50% 65%, rgba(23, 92, 230, 0.22), transparent 58%),
    radial-gradient(circle at 50% 20%, rgba(85, 217, 244, 0.14), transparent 50%),
    rgba(7, 11, 19, 0.85);
`;

const StarField = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
`;

const Star = styled.span`
  position: absolute;
  top: 0;
  left: ${({ $left }) => $left}%;
  width: 2px;
  height: ${({ $height }) => $height}px;
  border-radius: 999px;
  background: linear-gradient(180deg, transparent, #55d9f4, #edf7ff);
  opacity: 0.7;
  animation: ${starStreak} ${({ $duration }) => $duration}s linear infinite;
  animation-delay: ${({ $delay }) => $delay}s;
`;

const Shockwave = styled(motion.div)`
  position: absolute;
  bottom: 42px;
  width: 180px;
  height: 44px;
  border-radius: 50%;
  border: 2px solid rgba(85, 217, 244, 0.65);
  box-shadow: 0 0 28px rgba(85, 217, 244, 0.45);
  pointer-events: none;
`;

const RocketWrap = styled(motion.div)`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  z-index: 2;
`;

const ThrusterFlame = styled.div`
  width: 24px;
  height: 54px;
  margin-top: -8px;
  border-radius: 0 0 50% 50%;
  background: linear-gradient(
    180deg,
    #edf7ff 0%,
    #55d9f4 35%,
    #175ce6 78%,
    transparent 100%
  );
  filter: drop-shadow(0 0 18px rgba(85, 217, 244, 0.9));
  transform-origin: top center;
  animation: ${flameFlicker} 0.14s ease-in-out infinite;
`;

const FinaleTitle = styled(motion.h2)`
  margin-top: 16px;
  font-size: clamp(1.6rem, 3.6vw, 2.7rem);
  letter-spacing: -0.04em;
  color: ${({ theme }) => theme.text_primary};
  z-index: 2;
  span {
    color: ${({ theme }) => theme.accent};
  }
`;

const FinaleSubtitle = styled(motion.p)`
  margin-top: 10px;
  max-width: 48ch;
  color: ${({ theme }) => theme.text_secondary};
  font-size: 15px;
  line-height: 1.6;
  z-index: 2;
`;

const STARS = [
  { left: 8, height: 22, duration: 1.4, delay: 0.1 },
  { left: 16, height: 34, duration: 1.1, delay: 0.5 },
  { left: 24, height: 18, duration: 1.6, delay: 0.2 },
  { left: 33, height: 28, duration: 1.2, delay: 0.8 },
  { left: 42, height: 40, duration: 1.0, delay: 0.3 },
  { left: 56, height: 30, duration: 1.3, delay: 0.6 },
  { left: 64, height: 24, duration: 1.5, delay: 0.0 },
  { left: 74, height: 36, duration: 1.1, delay: 0.4 },
  { left: 83, height: 20, duration: 1.7, delay: 0.9 },
  { left: 91, height: 32, duration: 1.2, delay: 0.2 },
];

function RocketSvg() {
  return (
    <svg
      width="88"
      height="132"
      viewBox="0 0 88 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M27 78L10 104L28 98V78Z"
        fill="#175CE6"
        stroke="#55D9F4"
        strokeWidth="1.5"
      />
      <path
        d="M61 78L78 104L60 98V78Z"
        fill="#175CE6"
        stroke="#55D9F4"
        strokeWidth="1.5"
      />
      <path
        d="M44 6C29 24 25 50 26 96H62C63 50 59 24 44 6Z"
        fill="#0D1420"
        stroke="#55D9F4"
        strokeWidth="2"
      />
      <path
        d="M44 6C36 16 32 27 30 38H58C56 27 52 16 44 6Z"
        fill="#175CE6"
        fillOpacity="0.65"
      />
      <circle
        cx="44"
        cy="56"
        r="11"
        fill="#070B13"
        stroke="#55D9F4"
        strokeWidth="2.5"
      />
      <circle cx="44" cy="56" r="5.5" fill="#55D9F4" fillOpacity="0.85" />
      <rect x="33" y="96" width="22" height="10" rx="2" fill="#175CE6" />
      <path d="M35 106H53L57 116H31L35 106Z" fill="#55D9F4" />
    </svg>
  );
}

export default function Timer() {
  const initialRef = useRef(null);
  if (initialRef.current === null) {
    initialRef.current = getInitialTimerState();
  }
  const [remainingMs, setRemainingMs] = useState(initialRef.current.remaining);
  const [isRunning, setIsRunning] = useState(initialRef.current.running);
  const [isScheduledWait, setIsScheduledWait] = useState(
    initialRef.current.scheduled
  );
  const reduceMotion = useReducedMotion();

  const rafRef = useRef(null);
  const baseRemainingRef = useRef(initialRef.current.remaining);
  const startedAtRef = useRef(performance.now());

  const startLoop = useCallback((initialRemaining) => {
    cancelAnimationFrame(rafRef.current);
    if (typeof initialRemaining === "number") {
      baseRemainingRef.current = initialRemaining;
    }
    startedAtRef.current = performance.now();

    const tick = () => {
      const elapsed = performance.now() - startedAtRef.current;
      const next = Math.max(0, baseRemainingRef.current - elapsed);
      setRemainingMs(next);
      if (next > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        baseRemainingRef.current = 0;
        setIsRunning(false);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    if (initialRef.current.running) {
      startLoop(initialRef.current.remaining);
    }
    return () => cancelAnimationFrame(rafRef.current);
  }, [startLoop]);

  useEffect(() => {
    if (!isScheduledWait || isRunning) return undefined;
    const MAX_TIMEOUT_MS = 2147483647;
    let timerId;

    const scheduleCheck = () => {
      const delay = DEFAULT_START_MS - Date.now();
      if (delay <= 0) {
        setIsScheduledWait(false);
        setIsRunning(true);
        startLoop(FULL_DURATION_MS);
        return;
      }
      if (delay > MAX_TIMEOUT_MS) {
        timerId = setTimeout(scheduleCheck, MAX_TIMEOUT_MS);
      } else {
        timerId = setTimeout(() => {
          setIsScheduledWait(false);
          setIsRunning(true);
          startLoop(FULL_DURATION_MS);
        }, delay);
      }
    };

    scheduleCheck();
    return () => clearTimeout(timerId);
  }, [isScheduledWait, isRunning, startLoop]);

  const handleStartOrPause = () => {
    if (remainingMs <= 0) return;
    if (isRunning) {
      cancelAnimationFrame(rafRef.current);
      baseRemainingRef.current = remainingMs;
      setIsRunning(false);
    } else {
      setIsScheduledWait(false);
      setIsRunning(true);
      startLoop(remainingMs);
    }
  };

  const handleReset = () => {
    cancelAnimationFrame(rafRef.current);
    baseRemainingRef.current = FULL_DURATION_MS;
    setRemainingMs(FULL_DURATION_MS);
    setIsRunning(false);
    setIsScheduledWait(Date.now() < DEFAULT_START_MS);
  };

  const { hh, mm, ss, mmm } = splitTime(remainingMs);
  const isFinished = remainingMs <= 0;
  const progressPercent = (remainingMs / FULL_DURATION_MS) * 100;

  return (
    <Section aria-labelledby="timer-heading">
      <PageTitle id="timer-heading">24-Hour Mission Timer</PageTitle>

      <Stage>
        <StatusRow>
          <StatusPill>
            <Dot $active={isRunning} $finished={isFinished} />
            {isFinished
              ? "Mission Complete · Liftoff"
              : isRunning
                ? "Countdown Active"
                : isScheduledWait
                  ? "Scheduled · 11 Oct, 8:30 AM IST"
                  : "Ready to Start"}
          </StatusPill>
          <ScheduleLabel>Starts 11 Oct · 8:30 AM IST</ScheduleLabel>
        </StatusRow>

        <AnimatePresence mode="wait">
          {!isFinished ? (
            <motion.div
              key="countdown"
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25 }}
            >
              <ClockGrid role="timer" aria-live="off" aria-label={`${hh}:${mm}:${ss}:${mmm}`}>
                <UnitCard>
                  <Digits>{hh}</Digits>
                  <UnitLabel>Hours</UnitLabel>
                </UnitCard>
                <Colon aria-hidden="true">:</Colon>
                <UnitCard>
                  <Digits>{mm}</Digits>
                  <UnitLabel>Minutes</UnitLabel>
                </UnitCard>
                <Colon aria-hidden="true">:</Colon>
                <UnitCard>
                  <Digits>{ss}</Digits>
                  <UnitLabel>Seconds</UnitLabel>
                </UnitCard>
                <Colon aria-hidden="true">:</Colon>
                <UnitCard $highlight>
                  <Digits $accent>{mmm}</Digits>
                  <UnitLabel>Millis</UnitLabel>
                </UnitCard>
              </ClockGrid>

              <ProgressTrack aria-hidden="true">
                <ProgressFill style={{ width: `${progressPercent}%` }} />
              </ProgressTrack>

              <Controls>
                <ControlButton type="button" $primary onClick={handleStartOrPause}>
                  {isRunning ? <PauseRounded /> : <PlayArrowRounded />}
                  {isRunning ? "Pause" : "Start"}
                </ControlButton>
                <ControlButton type="button" onClick={handleReset}>
                  <ReplayRounded />
                  Reset 24h
                </ControlButton>
              </Controls>
            </motion.div>
          ) : (
            <FinaleOverlay
              key="finale"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35 }}
            >
              {!reduceMotion && (
                <StarField aria-hidden="true">
                  {STARS.map((star, idx) => (
                    <Star
                      key={idx}
                      $left={star.left}
                      $height={star.height}
                      $duration={star.duration}
                      $delay={star.delay}
                    />
                  ))}
                </StarField>
              )}

              {!reduceMotion && (
                <>
                  <Shockwave
                    initial={{ scale: 0.3, opacity: 0.9 }}
                    animate={{ scale: 2.5, opacity: 0 }}
                    transition={{ duration: 1.3, repeat: Infinity, ease: "easeOut" }}
                  />
                  <Shockwave
                    initial={{ scale: 0.3, opacity: 0.75 }}
                    animate={{ scale: 2.2, opacity: 0 }}
                    transition={{
                      duration: 1.3,
                      delay: 0.55,
                      repeat: Infinity,
                      ease: "easeOut",
                    }}
                  />
                </>
              )}

              <RocketWrap
                initial={reduceMotion ? false : { y: 120, scale: 0.85, opacity: 0 }}
                animate={
                  reduceMotion
                    ? { y: 0, opacity: 1 }
                    : {
                        y: [80, 8, -14, 0, -10],
                        x: [0, -2, 2, -1, 0],
                        scale: 1,
                        opacity: 1,
                      }
                }
                transition={
                  reduceMotion
                    ? { duration: 0.2 }
                    : {
                        y: {
                          duration: 2.6,
                          repeat: Infinity,
                          repeatType: "mirror",
                          ease: "easeInOut",
                        },
                        x: { duration: 0.35, repeat: Infinity, repeatType: "mirror" },
                        opacity: { duration: 0.5 },
                      }
                }
              >
                <RocketSvg />
                {!reduceMotion && <ThrusterFlame />}
              </RocketWrap>

              <FinaleTitle
                initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25, duration: 0.45 }}
              >
                <span>00:00:00:000</span> · Liftoff!
              </FinaleTitle>
              <FinaleSubtitle
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4, duration: 0.45 }}
              >
                24 hours complete. Pencils down, repositories locked — mission
                HACKKSHETRA 3.0 has reached launch velocity.
              </FinaleSubtitle>

              <Controls>
                <ControlButton type="button" $primary onClick={handleReset}>
                  <ReplayRounded />
                  Restart 24h Timer
                </ControlButton>
              </Controls>
            </FinaleOverlay>
          )}
        </AnimatePresence>
      </Stage>
    </Section>
  );
}
