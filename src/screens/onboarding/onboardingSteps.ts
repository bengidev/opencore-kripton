export type OnboardingStep = "welcome" | "providers" | "tour" | "sign-in" | "done" | "appearance";

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  "welcome",
  "providers",
  "tour",
  "sign-in",
  "done",
  "appearance",
];

export function nextOnboardingStep(step: OnboardingStep): OnboardingStep | "complete" {
  if (step === "appearance") {
    return "done";
  }
  if (step === "done") {
    return "complete";
  }
  const index = ONBOARDING_STEPS.indexOf(step);
  if (index === -1 || index >= ONBOARDING_STEPS.length - 1) {
    return "complete";
  }
  return ONBOARDING_STEPS[index + 1];
}

export function prevOnboardingStep(step: OnboardingStep): OnboardingStep {
  if (step === "appearance") {
    return "done";
  }
  const index = ONBOARDING_STEPS.indexOf(step);
  if (index <= 0) {
    return "welcome";
  }
  return ONBOARDING_STEPS[index - 1];
}
