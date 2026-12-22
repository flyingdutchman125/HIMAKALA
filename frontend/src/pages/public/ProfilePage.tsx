import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BadgeCheck,
  KeyRound,
  LockKeyhole,
  LogOut,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserRoundCog,
} from "lucide-react";
import { DataStateView, InitialAvatar } from "@/components/shared/DataStateView";
import { PixelBar } from "@/components/shared/PixelPanels";
import { IdCardPreview } from "@/features/profile/IdCardPreview";
import { useConfirmedSubmission } from "@/hooks/use-confirmed-submission";
import { getRoleLabel, isValidNoWa } from "@/lib/utils";
import { changeMemberPassword, setSecurityWord as saveSecurityWord } from "@/services/member-auth";
import { useHimakalaStore } from "@/services/himakala-store";
import type { ProdiLamongan } from "@/types/entities";

const PRODI_OPTIONS: ProdiLamongan[] = [
  "Teknik Informatika",
  "Multimedia Broadcasting",
];

export function ProfilePage({ onLogin }: { onLogin: () => void }) {
  const {
    currentUser,
    isSessionLoading,
    saveOwnProfile,
    uploadProfilePhoto,
    removeProfilePhoto,
    logout,
    currentDivision,
  } = useHimakalaStore();
  const { saving, save } = useConfirmedSubmission();
  const { saving: photoSaving, save: savePhoto } = useConfirmedSubmission();
  const navigate = useNavigate();

  const [nama, setNama] = useState("");
  const [noWa, setNoWa] = useState("");
  const [prodi, setProdi] = useState<ProdiLamongan | "">("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [photoNotice, setPhotoNotice] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordKataUnik, setPasswordKataUnik] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [securityWord, setSecurityWord] = useState("");
  const [securityWordConfirm, setSecurityWordConfirm] = useState("");
  const [securityWordError, setSecurityWordError] = useState("");
  const [securityWordNotice, setSecurityWordNotice] = useState("");
  const [securityWordSaving, setSecurityWordSaving] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setNama(currentUser.nama);
    setNoWa(currentUser.no_wa ?? "");
    setProdi(currentUser.prodi ?? "");
    setFormError("");
    setPhotoError("");
    setPhotoNotice("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordKataUnik("");
    setPasswordError("");
    setPasswordNotice("");
    setSecurityWord("");
    setSecurityWordConfirm("");
    setSecurityWordError("");
    setSecurityWordNotice("");
  }, [currentUser?.id]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || photoSaving || !currentUser) return;
    setFormError("");
    setNotice("");

    const cleanNama = nama.trim();
    const cleanWa = noWa.replace(/[\s-]/g, "");
    if (cleanNama.length < 2 || cleanNama.length > 120) {
      setFormError("Nama harus terdiri dari 2 sampai 120 karakter.");
      return;
    }
    if (cleanWa && !isValidNoWa(cleanWa)) {
      setFormError("Masukkan nomor WhatsApp yang valid, misalnya 081234567890.");
      return;
    }

    const result = await save(
      { nama: cleanNama, no_wa: cleanWa, prodi },
      (payload) => saveOwnProfile(payload),
    );
    if (!result) return;
    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    setNama(result.data.nama);
    setNoWa(result.data.no_wa);
    setProdi(result.data.prodi);
    setNotice("Profil berhasil disimpan.");
  }

  async function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !currentUser || photoSaving || saving) return;
    setPhotoError("");
    setPhotoNotice("");

    const result = await savePhoto(
      { kind: "upload", name: file.name, size: file.size, lastModified: file.lastModified },
      () => uploadProfilePhoto(file),
    );
    if (!result) return;
    if (!result.ok) {
      setPhotoError(result.error);
      return;
    }
    setPhotoNotice("Foto profil berhasil diperbarui.");
  }

  async function handlePhotoRemove() {
    if (!currentUser?.foto_url || photoSaving || saving) return;
    setPhotoError("");
    setPhotoNotice("");

    const result = await savePhoto(
      { kind: "remove", url: currentUser.foto_url },
      () => removeProfilePhoto(),
    );
    if (!result) return;
    if (!result.ok) {
      setPhotoError(result.error);
      return;
    }
    setPhotoNotice("Foto profil berhasil dihapus.");
  }

  async function handlePasswordSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (passwordSaving || saving || photoSaving) return;
    setPasswordError("");
    setPasswordNotice("");

    if (newPassword.trim().length < 6) {
      setPasswordError("Password baru minimal terdiri dari 6 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi password baru tidak sama.");
      return;
    }
    if (!passwordKataUnik.trim()) {
      setPasswordError("Kata unik keamanan wajib diisi.");
      return;
    }

    setPasswordSaving(true);
    try {
      const result = await changeMemberPassword(newPassword, passwordKataUnik);
      if (!result.ok) {
        setPasswordError(result.error || "Password belum dapat diperbarui. Coba lagi nanti.");
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setPasswordKataUnik("");
      setPasswordNotice("Password berhasil diperbarui.");
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleSecurityWordSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (securityWordSaving || saving || photoSaving) return;
    setSecurityWordError("");
    setSecurityWordNotice("");
    if (securityWord.trim().length < 6) {
      setSecurityWordError("Kata unik keamanan minimal terdiri dari 6 karakter.");
      return;
    }
    if (securityWord !== securityWordConfirm) {
      setSecurityWordError("Konfirmasi kata unik keamanan tidak sama.");
      return;
    }

    setSecurityWordSaving(true);
    try {
      const result = await saveSecurityWord(securityWord);
      if (!result.ok) {
        setSecurityWordError(result.error || "Kata unik keamanan belum dapat disimpan. Coba lagi nanti.");
        return;
      }
      setSecurityWord("");
      setSecurityWordConfirm("");
      setSecurityWordNotice("Kata unik keamanan berhasil disimpan.");
    } finally {
      setSecurityWordSaving(false);
    }
  }

  function handleLogout() {
    logout();
    navigate("/");
  }

  if (isSessionLoading) {
    return (
      <div className="pixel-page pixel-page-profile space-y-7">
        <DataStateView
          state="loading"
          emptyTitle="Profil belum tersedia"
          emptyDescription="Masuk untuk melihat profil akun HIMAKALA kamu."
          loadingLabel="Memeriksa sesi akun kamu…"
        >
          <div />
        </DataStateView>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="pixel-page pixel-page-profile">
        <section
          aria-labelledby="heading-profil-tamu"
          className="pixel-panel pixel-arrive mx-auto max-w-lg"
          data-tone="amber"
        >
          <PixelBar icon={LockKeyhole}>
            <h1 id="heading-profil-tamu" className="pixel-panel-title">
              Profil anggota
            </h1>
          </PixelBar>
          <div className="pixel-content">
            <p className="text-sm text-muted">
              Kamu belum masuk. Masuk dengan email kampus atau NRP untuk
              mengatur nama, nomor WhatsApp, program studi, dan foto profil
              akun HIMAKALA kamu.
            </p>
            <button type="button" onClick={onLogin} className="pixel-action mt-4">
              Masuk ke akun
            </button>
          </div>
        </section>
      </div>
    );
  }

  const isDirty =
    nama !== currentUser.nama ||
    noWa.replace(/[\s-]/g, "") !== (currentUser.no_wa ?? "").replace(/[\s-]/g, "") ||
    prodi !== (currentUser.prodi ?? "");

  return (
    <div className="pixel-page pixel-page-profile space-y-7">
      <header className="pixel-intro">
        <div className="pixel-intro-copy">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#026E9C]">
            Akun HIMAKALA
          </p>
          <h1 className="portal-page-title">Profil saya</h1>
          <p>
            Atur nama, nomor WhatsApp, program studi, dan foto profil yang
            melekat pada akun kamu. Perubahan hanya berlaku untuk akun ini.
          </p>
        </div>
        <div className="pixel-intro-art max-sm:col-span-2">
          <IdCardPreview user={currentUser} />
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section
          aria-labelledby="heading-data-profil"
          className="pixel-panel pixel-arrive lg:col-span-7"
        >
          <PixelBar icon={UserRoundCog}>
            <h2 id="heading-data-profil" className="pixel-panel-title">
              Data profil
            </h2>
          </PixelBar>
          <div className="pixel-content border-b border-[#0B1938]/15">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <InitialAvatar
                name={currentUser.nama}
                src={currentUser.foto_url}
                className="h-20 w-20 rounded-none text-2xl shadow-[4px_4px_0_#8d5d24]"
              />
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-bold text-[#0B1938]">
                  Foto profil
                </p>
                <p className="mt-1 text-xs text-muted">
                  Format JPG, PNG, atau WebP. Ukuran maksimal 2 MB.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <input
                    id="profil-foto"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="peer sr-only"
                    disabled={photoSaving || saving}
                    onChange={handlePhotoChange}
                  />
                  <label
                    htmlFor="profil-foto"
                    className="pixel-action cursor-pointer select-none peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0B1938] peer-disabled:pointer-events-none peer-disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {photoSaving
                      ? "Mengunggah…"
                      : currentUser.foto_url
                        ? "Ganti foto"
                        : "Unggah foto"}
                  </label>
                  {currentUser.foto_url && (
                    <button
                      type="button"
                      disabled={photoSaving || saving}
                      onClick={handlePhotoRemove}
                      className="pixel-action disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Hapus foto
                    </button>
                  )}
                </div>
                {photoError && (
                  <p
                    role="alert"
                    className="mt-2.5 rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {photoError}
                  </p>
                )}
                {photoNotice && (
                  <p
                    role="status"
                    className="mt-2.5 rounded-xl bg-[#CCF2EA] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {photoNotice}
                  </p>
                )}
              </div>
            </div>
          </div>
          <form onSubmit={handleSubmit} aria-busy={saving} className="pixel-form">
            <fieldset disabled={saving || photoSaving} className="min-w-0 space-y-4">
              <div>
                <label
                  htmlFor="profil-nama"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Nama lengkap
                </label>
                <input
                  id="profil-nama"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  autoComplete="name"
                  value={nama}
                  onChange={(event) => {
                    setNama(event.target.value);
                    setNotice("");
                    setFormError("");
                  }}
                  aria-invalid={Boolean(formError) || undefined}
                  aria-describedby={formError ? "profil-form-error" : undefined}
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
                />
              </div>

              <div>
                <label
                  htmlFor="profil-wa"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Nomor WhatsApp
                </label>
                <input
                  id="profil-wa"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={noWa}
                  onChange={(event) => {
                    setNoWa(event.target.value);
                    setNotice("");
                    setFormError("");
                  }}
                  placeholder="081234567890"
                  aria-invalid={Boolean(formError) || undefined}
                  aria-describedby={formError ? "profil-form-error" : "profil-wa-hint"}
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
                />
                <p id="profil-wa-hint" className="mt-1 text-xs text-muted">
                  Boleh dikosongkan. Format: 08xx, 628xx, atau +628xx.
                </p>
              </div>

              <div>
                <label
                  htmlFor="profil-prodi"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Program studi
                </label>
                <select
                  id="profil-prodi"
                  value={prodi}
                  onChange={(event) => {
                    setProdi(event.target.value as ProdiLamongan | "");
                    setNotice("");
                    setFormError("");
                  }}
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-xs font-bold text-[#0B1938] ink-border"
                >
                  <option value="">Belum ditentukan</option>
                  {PRODI_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              {formError && (
                <p
                  id="profil-form-error"
                  role="alert"
                  className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                >
                  {formError}
                </p>
              )}

              {notice && (
                <p
                  role="status"
                  className="rounded-xl bg-[#CCF2EA] p-2.5 text-xs font-bold text-[#0B1938]"
                >
                  {notice}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={saving || photoSaving || !isDirty}
                  className="pixel-action"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {saving ? "Menyimpan…" : "Simpan profil"}
                </button>
                <button
                  type="button"
                  disabled={saving || photoSaving || !isDirty}
                  onClick={() => {
                    setNama(currentUser.nama);
                    setNoWa(currentUser.no_wa ?? "");
                    setProdi(currentUser.prodi ?? "");
                    setFormError("");
                    setNotice("");
                  }}
                  className="pixel-action"
                >
                  Batalkan perubahan
                </button>
              </div>
            </fieldset>
          </form>
        </section>

        <div className="space-y-5 lg:col-span-5">
          <section
            aria-labelledby="heading-info-akun"
            className="pixel-panel pixel-arrive"
            data-tone="mint"
          >
          <PixelBar icon={ShieldCheck}>
            <h2 id="heading-info-akun" className="pixel-panel-title">
              Informasi akun
            </h2>
          </PixelBar>
          <div className="pixel-content">
            <div className="flex items-center gap-3">
              <InitialAvatar
                name={currentUser.nama}
                src={currentUser.foto_url}
                className="h-12 w-12 text-sm"
              />
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-[#0B1938] [overflow-wrap:anywhere]">
                  {currentUser.nama}
                </p>
                <p className="text-xs font-semibold text-muted">
                  {getRoleLabel(currentUser.peran)}
                  {currentDivision ? ` · ${currentDivision.nama}` : ""}
                </p>
              </div>
            </div>

            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#CCF2EA] px-3 py-1 text-xs font-semibold text-[#0B1938] ink-border">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Akun aktif
            </span>

            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-muted">
                  NRP
                </dt>
                <dd className="font-semibold text-[#0B1938]">
                  {currentUser.nrp || "Belum tercatat"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-muted">
                  Email
                </dt>
                <dd className="font-semibold text-[#0B1938] [overflow-wrap:anywhere]">
                  {currentUser.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-muted">
                  Divisi
                </dt>
                <dd className="font-semibold text-[#0B1938]">
                  {currentDivision?.nama || "Belum masuk divisi"}
                </dd>
              </div>
            </dl>

            <p className="mt-4 rounded-xl bg-white p-2.5 text-xs text-[#3B4E73] ink-border">
              Email kampus, NRP, peran, dan divisi hanya dapat diubah oleh Ketua
              atau Sekretaris HIMAKALA.
            </p>

            <button
              type="button"
              onClick={handleLogout}
              className="pixel-action mt-4"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Keluar dari akun
            </button>
          </div>
          </section>

          <section
            aria-labelledby="heading-kata-unik"
            className="pixel-panel pixel-arrive"
            data-tone="mint"
          >
            <PixelBar icon={ShieldCheck}>
              <h2 id="heading-kata-unik" className="pixel-panel-title">
                Kata unik keamanan
              </h2>
            </PixelBar>
            <form
              onSubmit={handleSecurityWordSubmit}
              aria-busy={securityWordSaving}
              aria-describedby={securityWordError ? "profil-kata-unik-error" : undefined}
              className="pixel-form"
            >
              <p className="text-xs text-muted">
                Kata unik ini dipakai untuk memverifikasi saat lupa password atau
                mengubah password. Minimal 6 karakter dan tidak boleh sama dengan
                password. Akun yang sudah ada sebelum fitur ini wajib mengaturnya
                di sini agar dapat memulihkan password.
              </p>
              <fieldset
                disabled={securityWordSaving || saving || photoSaving}
                className="mt-4 min-w-0 space-y-4"
              >
                <div>
                  <label
                    htmlFor="profil-kata-unik-baru"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Kata unik keamanan
                  </label>
                  <input
                    id="profil-kata-unik-baru"
                    type="text"
                    required
                    minLength={6}
                    maxLength={64}
                    autoComplete="off"
                    value={securityWord}
                    onChange={(event) => {
                      setSecurityWord(event.target.value);
                      setSecurityWordError("");
                      setSecurityWordNotice("");
                    }}
                    aria-invalid={Boolean(securityWordError) || undefined}
                    aria-describedby={securityWordError ? "profil-kata-unik-error" : undefined}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profil-kata-unik-konfirmasi"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Konfirmasi kata unik keamanan
                  </label>
                  <input
                    id="profil-kata-unik-konfirmasi"
                    type="text"
                    required
                    minLength={6}
                    maxLength={64}
                    autoComplete="off"
                    value={securityWordConfirm}
                    onChange={(event) => {
                      setSecurityWordConfirm(event.target.value);
                      setSecurityWordError("");
                      setSecurityWordNotice("");
                    }}
                    aria-invalid={Boolean(securityWordError) || undefined}
                    aria-describedby={securityWordError ? "profil-kata-unik-error" : undefined}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
                  />
                </div>

                {securityWordError && (
                  <p
                    id="profil-kata-unik-error"
                    role="alert"
                    className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {securityWordError}
                  </p>
                )}

                {securityWordNotice && (
                  <p
                    role="status"
                    className="rounded-xl bg-[#CCF2EA] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {securityWordNotice}
                  </p>
                )}

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={securityWordSaving || !securityWord || !securityWordConfirm}
                    className="pixel-action"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {securityWordSaving ? "Menyimpan…" : "Simpan kata unik keamanan"}
                  </button>
                </div>
              </fieldset>
            </form>
          </section>

          <section
            aria-labelledby="heading-ubah-password"
            className="pixel-panel pixel-arrive"
            data-tone="lavender"
          >
            <PixelBar icon={KeyRound}>
              <h2 id="heading-ubah-password" className="pixel-panel-title">
                Ubah password
              </h2>
            </PixelBar>
            <form
              onSubmit={handlePasswordSubmit}
              aria-busy={passwordSaving}
              aria-describedby={passwordError ? "profil-password-error" : undefined}
              className="pixel-form"
            >
              <p className="text-xs text-muted">
                Atur password baru langsung dari akun yang sedang masuk. Minimal
                6 karakter dan masukkan kata unik keamanan akunmu.
              </p>
              <fieldset
                disabled={passwordSaving || saving || photoSaving}
                className="mt-4 min-w-0 space-y-4"
              >
                <div>
                  <label
                    htmlFor="profil-password-baru"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Password baru
                  </label>
                  <input
                    id="profil-password-baru"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value);
                      setPasswordError("");
                      setPasswordNotice("");
                    }}
                    aria-invalid={Boolean(passwordError) || undefined}
                    aria-describedby={passwordError ? "profil-password-error" : undefined}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profil-password-konfirmasi"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Konfirmasi password baru
                  </label>
                  <input
                    id="profil-password-konfirmasi"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      setPasswordError("");
                      setPasswordNotice("");
                    }}
                    aria-invalid={Boolean(passwordError) || undefined}
                    aria-describedby={passwordError ? "profil-password-error" : undefined}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profil-password-kata-unik"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Kata unik keamanan
                  </label>
                  <input
                    id="profil-password-kata-unik"
                    type="text"
                    required
                    minLength={6}
                    maxLength={64}
                    autoComplete="off"
                    value={passwordKataUnik}
                    onChange={(event) => {
                      setPasswordKataUnik(event.target.value);
                      setPasswordError("");
                      setPasswordNotice("");
                    }}
                    aria-invalid={Boolean(passwordError) || undefined}
                    aria-describedby={passwordError ? "profil-password-error" : undefined}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
                  />
                  <p className="mt-1 text-[11px] text-[#3B4E73]">
                    Masukkan kata unik yang kamu buat saat registrasi.
                  </p>
                </div>

                {passwordError && (
                  <p
                    id="profil-password-error"
                    role="alert"
                    className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {passwordError}
                  </p>
                )}

                {passwordNotice && (
                  <p
                    role="status"
                    className="rounded-xl bg-[#CCF2EA] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {passwordNotice}
                  </p>
                )}

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={passwordSaving || !newPassword || !confirmPassword || !passwordKataUnik}
                    className="pixel-action"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    {passwordSaving ? "Menyimpan…" : "Simpan password baru"}
                  </button>
                </div>
              </fieldset>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
