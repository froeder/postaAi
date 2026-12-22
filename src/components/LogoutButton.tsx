"use client";
export default function LogoutButton() {
  return (
    <button
      className="text-sm text-slate-400 hover:text-white"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/login";
      }}
    >
      Sair
    </button>
  );
}