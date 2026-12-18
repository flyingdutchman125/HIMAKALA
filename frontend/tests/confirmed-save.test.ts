import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { insertConfirmed } from "../src/services/confirmed-save";

const row = { id: "same-attempt", isi: "Pesan yang akan disimpan" };
type Reply = { data: { id: string } | null; error: { code: string } | null; status: number };

function clientWith(insertReply: Reply, readReply?: Reply) {
  const eq = vi.fn().mockReturnValue({ maybeSingle: vi.fn().mockResolvedValue(readReply) });
  const from = vi.fn().mockReturnValue({
    insert: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue(insertReply) }),
    }),
    select: vi.fn().mockReturnValue({ eq }),
  });
  return { client: { from } as unknown as SupabaseClient, eq };
}

describe("konfirmasi penyimpanan formulir", () => {
  it("mengembalikan sukses ketika insert mengonfirmasi ID yang dikirim", async () => {
    const { client, eq } = clientWith({ data: { id: row.id }, error: null, status: 201 });
    await expect(insertConfirmed(client, "aspirasi", row, "id", "Belum tersimpan"))
      .resolves.toEqual({ ok: true, data: { id: row.id } });
    expect(eq).not.toHaveBeenCalled();
  });

  it("mengembalikan gagal saat database menolak insert", async () => {
    const { client, eq } = clientWith({ data: null, error: { code: "42501" }, status: 403 });
    await expect(insertConfirmed(client, "aspirasi", row, "id", "Belum tersimpan"))
      .resolves.toEqual({ ok: false, error: "Belum tersimpan" });
    expect(eq).not.toHaveBeenCalled();
  });

  it("mengakui pengiriman ulang hanya jika baris dengan ID yang sama ditemukan", async () => {
    const { client, eq } = clientWith(
      { data: null, error: { code: "23505" }, status: 409 },
      { data: { id: row.id }, error: null, status: 200 },
    );
    await expect(insertConfirmed(client, "aspirasi", row, "id", "Belum tersimpan"))
      .resolves.toEqual({ ok: true, data: { id: row.id } });
    expect(eq).toHaveBeenCalledWith("id", row.id);
  });

  it("tidak mengakui email atau NRP duplikat milik percobaan lain", async () => {
    const { client } = clientWith(
      { data: null, error: { code: "23505" }, status: 409 },
      { data: null, error: null, status: 200 },
    );
    await expect(insertConfirmed(client, "pengguna", row, "id", "Belum tersimpan", "Sudah terdaftar"))
      .resolves.toEqual({ ok: false, error: "Sudah terdaftar" });
  });

  it("tidak menampilkan sukses jika respons terputus dan baris tidak ditemukan", async () => {
    const { client } = clientWith(
      { data: null, error: { code: "" }, status: 0 },
      { data: null, error: { code: "" }, status: 0 },
    );
    await expect(insertConfirmed(client, "pendaftaran", row, "id", "Belum tersimpan"))
      .resolves.toEqual({ ok: false, error: "Belum tersimpan" });
  });
});
