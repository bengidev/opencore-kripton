export type OnboardingStep = "sign-in" | "appearance" | "providers" | "done";

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  "sign-in",
  "appearance",
  "providers",
  "done",
];

export const PROGRESS_STEPS: readonly OnboardingStep[] = [
  "appearance",
  "providers",
  "done",
];

export function nextOnboardingStep(step: OnboardingStep): OnboardingStep | "complete" {
  const index = ONBOARDING_STEPS.indexOf(step);
  if (index === -1 || index >= ONBOARDING_STEPS.length - 1) {
    return "complete";
  }
  return ONBOARDING_STEPS[index + 1];
}

export function prevOnboardingStep(step: OnboardingStep): OnboardingStep {
  const index = ONBOARDING_STEPS.indexOf(step);
  if (index <= 0) {
    return "sign-in";
  }
  return ONBOARDING_STEPS[index - 1];
}

export function getProgressIndicatorIndex(step: OnboardingStep): number | null {
  const index = PROGRESS_STEPS.indexOf(step);
  return index === -1 ? null : index;
}
