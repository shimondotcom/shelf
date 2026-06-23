import { useState, useEffect } from "react";
import { X, ChevronRight, Sparkles, Plus, Settings, BookOpen, Users, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";

const TUTORIAL_STEPS = [
  {
    id: "welcome",
    title: "Welcome to Shelf! 👋",
    description: "Let's take a quick tour of your dashboard to help you get started.",
    icon: Sparkles,
    highlight: null,
  },
  {
    id: "libraries",
    title: "Your Libraries",
    description: "This is where you'll see all your library locations. Add books, track lending, and manage your collection.",
    icon: BookOpen,
    highlight: { selector: "[data-tutorial='my-library']", position: "below" },
  },
  {
    id: "add-book",
    title: "Add Books",
    description: "Click 'Add Book' to add books to your library. Scan barcodes or search by ISBN to auto-fill details.",
    icon: Plus,
    highlight: { selector: "[data-tutorial='add-book-btn']", position: "below" },
  },
  {
    id: "edit-library",
    title: "Edit Settings",
    description: "Use the Edit button to update your library name, address, or visibility settings.",
    icon: Settings,
    highlight: { selector: "[data-tutorial='edit-lib-btn']", position: "below" },
  },
  {
    id: "browse",
    title: "Browse Friends' Books",
    description: "Switch to 'Browse Books' to see what's available from your connected friends' shelves.",
    icon: Users,
    highlight: { selector: "[data-tutorial='browse-tab']", position: "below" },
  },
  {
    id: "notifications",
    title: "Notifications",
    description: "Get notified when friends borrow or return your books. You'll also receive weekly updates about new additions.",
    icon: Bell,
    highlight: { selector: "[data-tutorial='notifications-tab']", position: "below" },
  },
  {
    id: "complete",
    title: "You're All Set! 🎉",
    description: "You now know the basics. Start by adding your first book or connecting with friends!",
    icon: Sparkles,
    highlight: null,
  },
];

export default function DashboardTutorial({ onComplete, hasLibraries }) {
  const [currentStep, setCurrentStep] = useState(0);

  const step = TUTORIAL_STEPS[currentStep];
  const Icon = step.icon;

  const nextStep = () => {
    if (currentStep < TUTORIAL_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onComplete();
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const skipTutorial = () => {
    onComplete();
  };

  // Filter steps based on whether user has libraries
  const filteredSteps = hasLibraries 
    ? TUTORIAL_STEPS 
    : TUTORIAL_STEPS.filter(s => s.id !== "edit-library");

  useEffect(() => {
    if (!hasLibraries) {
      const adjustedIndex = currentStep >= 2 && currentStep <= 3 ? 2 : currentStep;
      if (adjustedIndex !== currentStep) {
        setCurrentStep(adjustedIndex);
      }
    }
  }, [hasLibraries, currentStep]);

  const currentVisibleStep = hasLibraries ? step : filteredSteps[currentStep] || TUTORIAL_STEPS[TUTORIAL_STEPS.length - 1];
  const CurrentIcon = currentVisibleStep.icon;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      {/* Highlight overlay */}
      {currentVisibleStep.highlight && (
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-black/50" />
        </div>
      )}

      {/* Tutorial card */}
      <div 
        className={`relative bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 z-10 ${
          currentVisibleStep.highlight ? "pointer-events-auto" : ""
        }`}
        data-tutorial="tutorial-card"
      >
        {/* Close button */}
        <button
          onClick={skipTutorial}
          className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Icon */}
        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
          <CurrentIcon className="w-6 h-6 text-primary" />
        </div>

        {/* Title */}
        <h2 className="font-fraunces text-xl font-medium mb-2">
          {currentVisibleStep.title}
        </h2>

        {/* Description */}
        <p className="text-muted-foreground text-sm mb-6 leading-relaxed">
          {currentVisibleStep.description}
        </p>

        {/* Progress dots */}
        <div className="flex items-center gap-2 mb-6">
          {(hasLibraries ? TUTORIAL_STEPS : filteredSteps).map((_, index) => (
            <div
              key={index}
              className={`h-2 rounded-full transition-all ${
                index === currentStep
                  ? "w-8 bg-primary"
                  : "w-2 bg-muted"
              }`}
            />
          ))}
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            onClick={skipTutorial}
            className="text-muted-foreground"
          >
            Skip
          </Button>
          
          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <Button variant="outline" onClick={prevStep}>
                Back
              </Button>
            )}
            <Button 
              onClick={nextStep}
              className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
            >
              {currentStep === (hasLibraries ? TUTORIAL_STEPS : filteredSteps).length - 1 ? "Get Started" : "Next"}
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}