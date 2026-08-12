import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0a0c10]">
      <SignIn
        appearance={{
          elements: {
            rootBox: "mx-auto w-full max-w-md",
            card: "bg-[#131921]/80 backdrop-blur-xl border border-white/12 shadow-2xl rounded-3xl",
            headerTitle: "text-white font-heading font-bold text-xl",
            headerSubtitle: "text-[#94a3b8]",
            formFieldLabel: "text-[#94a3b8] text-sm",
            formFieldInput:
              "bg-[#1a1f2b]/60 border border-white/10 text-white rounded-xl px-4 py-3 focus:border-[#EEFF00]",
            formButtonPrimary:
              "bg-[#EEFF00] text-[#0a0c10] font-bold rounded-xl py-3 hover:bg-[#EEFF00]/90 shadow-md shadow-[#EEFF00]/10",
            footerActionText: "text-[#94a3b8]",
            footerActionLink: "text-[#EEFF00]",
            dividerLine: "bg-white/10",
            dividerText: "text-[#94a3b8]",
            socialButtonsBlockButton:
              "border border-white/10 text-white bg-white/5 hover:bg-white/10 rounded-xl",
            socialButtonsBlockButtonText: "text-white font-medium",
            identityPreviewText: "text-[#94a3b8]",
            identityPreviewEditButton: "text-[#EEFF00]",
          },
        }}
      />
    </div>
  );
}
