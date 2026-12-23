import LanguageToggle from "@/components/LanguageToggle";
import { useState } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import OnboardingStep1Books from "@/components/onboarding/OnboardingStep1Books";
import OnboardingStep2Library from "@/components/onboarding/OnboardingStep2Library";
import OnboardingStep3Friends from "@/components/onboarding/OnboardingStep3Friends";
import { t } from "@/i18n";

const STEPS = [
  { number: 1, label: t("Your Library") },
  { number: 2, label: t("Add Books") },
  { number: 3, label: t("Invite Friends") },
];

export default function Onboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [libraryId, setLibraryId] = useState(null);

  const handleLibraryCreated = (lib) => {
    setLibraryId(lib.id);
    setStep(2);
  };

  const handleFinish = () => {
    navigate("/my-library");
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center gap-2">
          <LogoMark className="w-7 h-7" />
          <span className="font-fraunces text-xl font-semibold text-foreground">Shelf</span>
          <LanguageToggle className="ms-auto" />
        </div>
      </div>

      {/* Progress */}
      <div className="max-w-xl mx-auto px-4 pt-8 w-full">
        <div className="flex items-center gap-0 mb-8">
          {STEPS.map((s, i) => (
            <div key={s.number} className="flex items-center flex-1">
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-colors ${
                  step > s.number ? "bg-primary text-primary-foreground" :
                  step === s.number ? "bg-primary text-primary-foreground ring-4 ring-primary/20" :
                  "bg-muted text-muted-foreground"
                }`}>
                  {step > s.number ? "✓" : s.number}
                </div>
                <span className={`text-xs mt-1 whitespace-nowrap ${step === s.number ? "text-primary font-medium" : "text-muted-foreground"}`}>
                  {s.label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`flex-1 h-0.5 mx-2 mb-5 transition-colors ${step > s.number ? "bg-primary" : "bg-border"}`} />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Step content */}
      <div className="max-w-xl mx-auto px-4 pb-12 w-full flex-1">
        {step === 1 && (
          <OnboardingStep2Library
            user={user}
            onLibraryCreated={handleLibraryCreated}
          />
        )}
        {step === 2 && (
          <OnboardingStep1Books
            user={user}
            libraryId={libraryId}
            onNext={() => setStep(3)}
          />
        )}
        {step === 3 && (
          <OnboardingStep3Friends
            user={user}
            libraryId={libraryId}
            onFinish={handleFinish}
          />
        )}
      </div>
    </div>
  );
}