import React, { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n";
import { nextOnboardingStep, prevOnboardingStep, type OnboardingStep } from "./onboardingSteps";
import { AppearanceStep } from "./steps/AppearanceStep";
import { DoneStep } from "./steps/DoneStep";
import { ProvidersStep } from "./steps/ProvidersStep";
import { SignInStep } from "./steps/SignInStep";
import { TourStep } from "./steps/TourStep";
import { WelcomeStep } from "./steps/WelcomeStep";
import "./onboarding.css";

export {
  ONBOARDING_STEPS,
  nextOnboardingStep,
  prevOnboardingStep,
  type OnboardingStep,
} from "./onboardingSteps";

export interface OnboardingModalProps {
  open: boolean;
  initialStep?: OnboardingStep;
  onComplete: () => void;
}

type StepDirection = "forward" | "back";

export function OnboardingModal({
  open,
  initialStep = "welcome",
  onComplete,
}: OnboardingModalProps): React.JSX.Element | null {
  const t = useT();
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [welcomeAuto, setWelcomeAuto] = useState(initialStep === "welcome");
  const [direction, setDirection] = useState<StepDirection | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const keyboardIntentRef = useRef(false);

  useEffect(() => {
    setStep(initialStep);
    setWelcomeAuto(initialStep === "welcome");
    setDirection(null);
    keyboardIntentRef.current = false;
  }, [open, initialStep]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const stepNode = contentRef.current?.querySelector<HTMLElement>(".zr-onboarding__step");
    if (!stepNode) {
      return;
    }
    stepNode.tabIndex = -1;
    stepNode.focus({ preventScroll: true });
  }, [open, step]);

  if (!open) {
    return null;
  }

  const consumeDirection = (fallback: StepDirection): StepDirection | null => {
    const fromKeyboard = keyboardIntentRef.current;
    keyboardIntentRef.current = false;
    return fromKeyboard ? null : fallback;
  };

  const handleNext = () => {
    const nextDirection = consumeDirection("forward");
    if (step === "welcome") {
      setWelcomeAuto(false);
    }
    const next = nextOnboardingStep(step);
    if (next === "complete") {
      onComplete();
      return;
    }
    setDirection(nextDirection);
    setStep(next);
  };

  const handleBack = () => {
    const nextDirection = consumeDirection("back");
    setWelcomeAuto(false);
    const previous = prevOnboardingStep(step);
    if (previous === step) {
      return;
    }
    setDirection(nextDirection);
    setStep(previous);
  };

  const handleAppearance = () => {
    const nextDirection = consumeDirection("forward");
    setDirection(nextDirection);
    setStep("appearance");
  };

  const showSkyline = step === "sign-in" || step === "done";

  return (
    <div className="zr-onboarding-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("onboarding.label")}
        className="zr-onboarding"
        data-step={step}
      >
        <div className="zr-onboarding__drag" data-tauri-drag-region="" aria-hidden="true" />

        {showSkyline ? <div className="zr-onboarding__skyline" aria-hidden="true" /> : null}

        <div
          className="zr-onboarding__content"
          ref={contentRef}
          key={step}
          data-direction={direction ?? undefined}
          onClickCapture={(event) => {
            keyboardIntentRef.current = event.detail === 0;
          }}
        >
          {step === "welcome" ? (
            <WelcomeStep autoAdvance={welcomeAuto} onNext={handleNext} />
          ) : step === "providers" ? (
            <ProvidersStep onBack={handleBack} onNext={handleNext} />
          ) : step === "tour" ? (
            <TourStep onBack={handleBack} onNext={handleNext} />
          ) : step === "sign-in" ? (
            <SignInStep onBack={handleBack} onNext={handleNext} />
          ) : step === "done" ? (
            <DoneStep onBack={handleBack} onAppearance={handleAppearance} onFinish={onComplete} />
          ) : (
            <AppearanceStep onBack={handleBack} onNext={handleNext} />
          )}
        </div>
      </div>
    </div>
  );
}
