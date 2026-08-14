import { SignUp } from "@clerk/nextjs";

import { AuthShell } from "@/components/auth/auth-shell";

export default function SignUpPage() {
  return (
    <AuthShell mobileTagline="Create your free account and start training smarter in minutes.">
      <div className="flex w-full max-w-[420px] flex-col items-center">
        <SignUp
          appearance={{
            elements: {
              rootBox: "mx-auto",
              card: "bg-transparent border-0 shadow-none p-0 w-full",
              headerTitle: "text-white font-heading font-bold text-2xl",
              headerSubtitle: "text-[#94a3b8] mt-1",
              formFieldLabel: "text-[#94a3b8] text-sm",
              formFieldInput:
                "bg-[#1a1f2b]/60 border border-white/10 text-white rounded-xl px-4 py-3 focus:border-[#EEFF00] focus:ring-0",
              formButtonPrimary:
                "bg-[#EEFF00] text-[#0a0c10] font-bold rounded-xl py-3 hover:bg-[#EEFF00]/90 shadow-md shadow-[#EEFF00]/10",
              footerActionText: "text-[#94a3b8]",
              footerActionLink: "text-[#EEFF00] font-medium hover:underline",
              dividerLine: "bg-white/10",
              dividerText: "text-[#94a3b8]",
              socialButtonsBlockButton:
                "border border-white/10 text-white bg-white/5 hover:bg-white/10 rounded-xl",
              socialButtonsBlockButtonText: "text-white font-medium",
              identityPreviewText: "text-[#94a3b8]",
              identityPreviewEditButton: "text-[#EEFF00]",
              formFieldAction: "text-[#EEFF00] hover:underline",
              otpCodeFieldInputs: "border-white/10 bg-[#1a1f2b]/60",
            },
          }}
        />
      </div>
    </AuthShell>
  );
}
