import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, KeyRound, LockKeyhole } from "lucide-react";
import { DataStateView } from "@/components/shared/DataStateView";
import { PixelBar } from "@/components/shared/PixelPanels";
import { updateMemberPassword } from "@/services/member-auth";
import { supabase } from "@/services/supabase-client";

type ResetState = "checking" | "ready" | "invalid" | "unavailable" | "success";

function readUrlAuthError() {
  if (typeof window === "undefined") return "";
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const search = new URLSearchParams(window.location.search);
  return (
    hash.get("error_description") ||
    search.get("error_description") ||
    hash.get("error_code") ||
    search.get("error_code") ||
    hash.get("error") ||
    search.get("error") ||
    ""
  );
}

export function ResetPasswordPage() {
  const [state, setState] = useState<ResetState>("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setState("unavailable");
      return;
    }
    if (readUrlAuthError()) {
      setState("invalid");
      return;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" && session) {
        setState("ready");
      }
    });

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError || !data.session) {
        setState((current) => current === "ready" || current === "success" ? current : "invalid");
        return;
      }
      setState((current) => current === "success" ? current : "ready");
    }).catch(() => {
      if (active) {
        setState((current) => current === "ready" || current === "success" ? current : "invalid");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError("");

    if (password.trim().length < 6) {
      setError("Password baru minimal terdiri dari 6 karakter.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Konfirmasi password baru tidak sama.");
      return;
    }

    setSaving(true);
    const result = await updateMemberPassword(password);
    setSaving(false);
    if (!result.ok) {
      setError(result.error || "Password belum dapat diperbarui. Coba lagi nanti.");
      return;
    }

    setPassword("");
    setConfirmPassword("");
    setState("success");
  }

  if (state === "checking") {
    return (
      <div className="pixel-page pixel-page-profile">
        <DataStateView
          state="loading"
          emptyTitle="Tautan reset password"
          emptyDescription="Menyiapkan halaman atur ulang password."
          loadingLabel="Memeriksa tautan reset password…"
        >
          <div />
        </DataStateView>
      </div>
    );
  }

  if (state === "invalid" || state === "unavailable") {
    return (
      <div className="pixel-page pixel-page-profile">
        <section
          aria-labelledby="heading-reset-tidak-valid"
          className="pixel-panel pixel-arrive mx-auto max-w-xl"
          data-tone="amber"
        >
          <PixelBar icon={LockKeyhole}>
            <h1 id="heading-reset-tidak-valid" className="pixel-panel-title">
              Atur ulang password
            </h1>
          </PixelBar>
          <div className="pixel-content">
            <p className="text-sm text-muted">
              {state === "unavailable"
                ? "Layanan akun HIMAKALA belum tersedia. Coba lagi nanti."
                : "Tautan reset password tidak valid, sudah kedaluwarsa, atau sudah pernah dipakai. Buka form masuk lalu pilih \"Lupa password?\" untuk meminta tautan baru."}
            </p>
            <Link to="/" className="pixel-action mt-4">
              Kembali ke beranda
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (state === "success") {
    return (
      <div className="pixel-page pixel-page-profile">
        <section
          aria-labelledby="heading-reset-berhasil"
          className="pixel-panel pixel-arrive mx-auto max-w-xl"
          data-tone="mint"
        >
          <PixelBar icon={CheckCircle2}>
            <h1 id="heading-reset-berhasil" className="pixel-panel-title">
              Password diperbarui
            </h1>
          </PixelBar>
          <div className="pixel-content">
            <p className="text-sm text-muted">
              Password akun HIMAKALA berhasil diubah. Gunakan password baru saat
              masuk berikutnya.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Link to="/profil" className="pixel-action">
                Ke profil saya
              </Link>
              <Link to="/" className="pixel-action">
                Ke beranda
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="pixel-page pixel-page-profile">
      <section
        aria-labelledby="heading-reset-password"
        className="pixel-panel pixel-arrive mx-auto max-w-xl"
        data-tone="lavender"
      >
        <PixelBar icon={KeyRound}>
          <h1 id="heading-reset-password" className="pixel-panel-title">
            Atur ulang password
          </h1>
        </PixelBar>
        <form
          onSubmit={handleSubmit}
          aria-busy={saving}
          aria-describedby={error ? "reset-password-error" : undefined}
          className="pixel-form"
        >
          <p className="text-sm text-muted">
            Masukkan password baru untuk akun HIMAKALA kamu. Minimal 6 karakter.
          </p>
          <fieldset disabled={saving} className="mt-4 min-w-0 space-y-4">
            <div>
              <label
                htmlFor="reset-password-baru"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Password baru
              </label>
              <input
                id="reset-password-baru"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? "reset-password-error" : undefined}
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
              />
            </div>

            <div>
              <label
                htmlFor="reset-password-konfirmasi"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Konfirmasi password baru
              </label>
              <input
                id="reset-password-konfirmasi"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError("");
                }}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? "reset-password-error" : undefined}
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
              />
            </div>

            {error && (
              <p
                id="reset-password-error"
                role="alert"
                className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
              >
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button type="submit" disabled={saving} className="pixel-action">
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Menyimpan…" : "Simpan password baru"}
              </button>
              <Link to="/" className="pixel-action">
                Batal
              </Link>
            </div>
          </fieldset>
        </form>
      </section>
    </div>
  );
}
