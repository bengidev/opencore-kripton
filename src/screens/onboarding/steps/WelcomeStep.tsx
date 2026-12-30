import React, { useCallback, useEffect, useRef } from "react";
import { getBrand } from "../../../config/brand";
import { Button, Icon } from "../../../ds";
import { useT } from "../../../i18n";
import { useTheme } from "../../../theme/ThemeProvider";

export interface WelcomeStepProps {
  autoAdvance: boolean;
  onNext: () => void;
}

const AUTO_ADVANCE_MS = 2800;
const WORD_START_MS = 1150;
const WORD_OFFSET_START_MS = 78;
const WORD_OFFSET_STEP_MS = 7;
const WORD_OFFSET_MIN_MS = 52;

function buildWordDelays(count: number): number[] {
  const delays: number[] = [];
  let delay = WORD_START_MS;
  for (let index = 0; index < count; index += 1) {
    delays.push(delay);
    delay += Math.max(WORD_OFFSET_MIN_MS, WORD_OFFSET_START_MS - index * WORD_OFFSET_STEP_MS);
  }
  return delays;
}

export function WelcomeStep({ autoAdvance, onNext }: WelcomeStepProps): React.JSX.Element {
  const t = useT();
  const { reducedMotion } = useTheme();
  const brand = getBrand();
  const animated = autoAdvance && !reducedMotion;

  const title = t("onboarding.welcome.title");
  const words = title.split(/\s+/).filter(Boolean);
  const wordDelays = buildWordDelays(words.length);
  const startLabel = t("onboarding.welcome.start");

  const advancedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;

  const advance = useCallback(() => {
    if (advancedRef.current) {
      return;
    }
    advancedRef.current = true;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    onNextRef.current();
  }, []);

  useEffect(() => {
    advancedRef.current = false;
    if (!animated) {
      return;
    }
    const timer = window.setTimeout(() => {
      timerRef.current = null;
      advance();
    }, AUTO_ADVANCE_MS);
    timerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (timerRef.current === timer) {
        timerRef.current = null;
      }
    };
  }, [animated, advance]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    if (event.repeat) {
      return;
    }
    event.preventDefault();
    const action = event.currentTarget.querySelector<HTMLButtonElement>(
      ".zr-welcome__skip, .zr-welcome__start",
    );
    action?.click();
  };

  return (
    <div
      className={`zr-onboarding__step zr-welcome ${animated ? "zr-welcome--intro" : "zr-welcome--static"}`}
      onKeyDown={handleKeyDown}
    >
      <div className="zr-welcome__stage">
        {animated ? (
          <div className="zr-welcome__logo" aria-hidden="true">
            <Icon name="kripton-logo" size={28} />
            <span className="zr-welcome__wordmark">{brand.shortName}</span>
          </div>
        ) : null}

        <h1 className="zr-onboarding__title zr-welcome__title" aria-label={title}>
          {words.map((word, index) => (
            <React.Fragment key={`${word}-${index}`}>
              {index > 0 ? " " : null}
              <span
                className="zr-welcome__word"
                style={
                  {
                    "--ob-word-delay": `${wordDelays[index] ?? WORD_START_MS}ms`,
                  } as React.CSSProperties
                }
              >
                {word}
              </span>
            </React.Fragment>
          ))}
        </h1>
      </div>

      {animated ? (
        <button
          type="button"
          className="zr-welcome__skip"
          aria-label={startLabel}
          onClick={advance}
        />
      ) : (
        <div className="zr-welcome__actions">
          <Button
            variant="secondary"
            size="md"
            iconRight="arrow-right"
            className="zr-onboarding__pill-btn zr-welcome__start"
            onClick={advance}
          >
            {startLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
