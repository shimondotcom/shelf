import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { CheckCircle, XCircle, Loader2, ArrowLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

export default function ExtensionResponse() {
  const { extensionId, action } = useParams();
  const [processing, setProcessing] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!extensionId || !action) return;
    
    const handleResponse = async () => {
      try {
        const response = await base44.functions.invoke("handleExtensionRequest", {
          action,
          extensionRequestId: extensionId,
        });
        setResult(response.data);
      } catch (err) {
        console.error("Failed to process extension:", err);
        setError(err?.response?.data?.error || err.message || "Something went wrong. Please try again.");
      } finally {
        setProcessing(false);
      }
    };

    handleResponse();
  }, [extensionId, action]);

  if (processing) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Processing your response...</p>
        </div>
      </div>
    );
  }

  const isApproved = result?.status === "approved";
  const isRejected = result?.status === "rejected";

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <Link to="/dashboard">
            <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground">
              <ArrowLeft className="w-4 h-4" /> Dashboard
            </Button>
          </Link>
        </div>
      </nav>

      <div className="max-w-2xl mx-auto px-4 py-20">
        <div className="text-center">
          {isApproved && (
            <>
              <CheckCircle className="w-16 h-16 mx-auto mb-6 text-green-600" />
              <h1 className="font-fraunces text-3xl font-medium mb-4 text-green-600">Extension Approved!</h1>
              <p className="text-muted-foreground text-lg mb-8">
                The due date has been updated successfully. The borrower has been notified.
              </p>
            </>
          )}
          
          {isRejected && (
            <>
              <XCircle className="w-16 h-16 mx-auto mb-6 text-red-600" />
              <h1 className="font-fraunces text-3xl font-medium mb-4 text-red-600">Extension Declined</h1>
              <p className="text-muted-foreground text-lg mb-8">
                The extension request has been declined. The borrower has been notified.
              </p>
            </>
          )}

          {error && (
            <>
              <XCircle className="w-16 h-16 mx-auto mb-6 text-red-600" />
              <h1 className="font-fraunces text-3xl font-medium mb-4 text-red-600">Error</h1>
              <p className="text-muted-foreground text-lg mb-8">{error}</p>
            </>
          )}

          <Link to="/dashboard">
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
              Go to Dashboard
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}