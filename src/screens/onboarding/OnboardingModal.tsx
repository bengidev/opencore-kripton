import React, { useEffect, useState } from "react";
import { cx } from "../../ds";
import { useI18n } from "../../i18n";
import {
  PROGRESS_STEPS,
  getProgressIndicatorIndex,
  nextOnboardingStep,
  prevOnboardingStep,
  type OnboardingStep,
} from "./onboardingSteps";
import { AppearanceStep } from "./steps/AppearanceStep";
import { DoneStep } from "./steps/DoneStep";
import { ProvidersStep } from "./steps/ProvidersStep";
import { SignInStep } from "./steps/SignInStep";
import "./onboarding.css";

export {
  ONBOARDING_STEPS,
  PROGRESS_STEPS,
  getProgressIndicatorIndex,
  nextOnboardingStep,
  prevOnboardingStep,
  type OnboardingStep,
} from "./onboardingSteps";

export interface OnboardingModalProps {
  open: boolean;
  initialStep?: OnboardingStep;
  standalone?: boolean;
  onComplete: () => void;
}

export function OnboardingModal({
  open,
  initialStep = "sign-in",
  standalone = false,
  onComplete,
}: OnboardingModalProps): React.JSX.Element | null {
  const { brandMode } = useI18n();
  const [step, setStep] = useState<OnboardingStep>(initialStep);

  useEffect(() => {
    if (open) {
      setStep(initialStep);
    }
  }, [open, initialStep]);

  if (!open) {
    return null;
  }

  const progressIndex = getProgressIndicatorIndex(step);
  const brandSlug = brandMode;

  const handleNext = () => {
    const next = nextOnboardingStep(step);
    if (next === "complete") {
      onComplete();
    } else {
      setStep(next);
    }
  };

  const handleBack = () => {
    setStep((current) => prevOnboardingStep(current));
  };

  return (
    <div
      className={cx(
        "zr-onboarding-backdrop",
        standalone && "zr-onboarding-backdrop--standalone",
      )}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Onboarding"
        className={cx("zr-onboarding", standalone && "zr-onboarding--standalone")}
        style={standalone ? undefined : { width: "680px", height: "500px" }}
        data-step={step}
      >
        {progressIndex !== null ? (
          <div className="zr-onboarding__dots" aria-label="Onboarding progress">
            {PROGRESS_STEPS.map((stepId, index) => (
              <span
                key={stepId}
                className={cx(
                  "zr-onboarding__dot",
                  index === progressIndex && "zr-onboarding__dot--active",
                )}
                aria-current={index === progressIndex ? "step" : undefined}
              />
            ))}
          </div>
        ) : null}

        <div className="zr-onboarding__content">
          {step === "sign-in" ? (
            <SignInStep onNext={handleNext} brandSlug={brandSlug} />
          ) : step === "appearance" ? (
            <AppearanceStep onBack={handleBack} onNext={handleNext} />
          ) : step === "providers" ? (
            <ProvidersStep onBack={handleBack} onNext={handleNext} />
          ) : (
            <DoneStep onBack={handleBack} onFinish={onComplete} />
          )}
        </div>
      </div>
    </div>
  );
}
