import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const projectId = process.argv[2];
const password = process.env.HIMAKALA_DEMO_PASSWORD;
const sqlFile = fileURLToPath(new URL("../database/seed/02_demo_local.sql", import.meta.url));

function docker(args, options = {}) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], ...options }).trim();
}

async function run() {
  if (!projectId || !/^[a-zA-Z0-9-]+$/.test(projectId)) {
    throw new Error("Sertakan project_id Supabase lokal sebagai argumen.");
  }
  if (!password || password.length < 14 || password.length > 64) {
    throw new Error("Atur HIMAKALA_DEMO_PASSWORD sepanjang 14–64 karakter di terminal.");
  }

  const { API_URL, SERVICE_ROLE_KEY } = JSON.parse(readFileSync(0, "utf8"));
  const api = new URL(API_URL);
  const ports = JSON.parse(docker([
    "inspect", "--format", "{{json .NetworkSettings.Ports}}", "supabase_kong_" + projectId,
  ]));
  if (api.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(api.hostname) ||
    api.pathname !== "/" || api.search || api.hash || api.username || api.password || !SERVICE_ROLE_KEY ||
    !ports?.["8000/tcp"]?.some(({ HostPort }) => HostPort === api.port)) {
    throw new Error("Seeder hanya menerima API loopback dari stack Docker lokal yang cocok.");
  }

  function sql(args, input) {
    return docker([
      "exec", "-i", "supabase_db_" + projectId,
      "psql", "-XAtq", "-d", "postgres", "-U", "postgres", "-v", "ON_ERROR_STOP=1", ...args,
    ], { input });
  }

  if (sql(["-c", "SELECT to_regprocedure('public.himakala_track_aspiration(text)') IS NOT NULL"]) !== "t") {
    throw new Error("Terapkan skema dasar dan migrasi 04 ke database lokal lebih dulu.");
  }
  if (sql(["-c", `SELECT count(*) FROM auth.users WHERE
    coalesce(raw_app_meta_data->>'himakala_demo','false') <> 'true'
    UNION ALL SELECT count(*) FROM public.pengguna p
    LEFT JOIN auth.users u ON u.id = p.auth_user_id
    WHERE coalesce(u.raw_app_meta_data->>'himakala_demo','false') <> 'true'`]) !== "0\n0") {
    throw new Error("Seeder dibatalkan karena database berisi akun di luar fixture demo.");
  }
  if (sql(["-c", "SELECT count(*) FROM public.periode WHERE status_aktif"]) !== "1" ||
    sql(["-c", "SELECT count(*) FROM public.divisi"]) !== "6") {
    throw new Error("Seeder membutuhkan tepat satu periode aktif dan enam divisi.");
  }

  const divisions = [
    ["luar-negeri", "Luar Negeri"],
    ["dalam-negeri", "Dalam Negeri"],
    ["medinfo", "Media dan Informasi"],
    ["psdm", "PSDM"],
    ["rstek", "RSTEK"],
  ];
  const roles = [
    ["ketua", "ketua_himakala", "bph", "Ketua HIMAKALA"],
    ["sekretaris", "sekretaris", "bph", "Sekretaris BPH"],
    ["bendahara", "bendahara", "bph", "Bendahara BPH"],
    ...divisions.flatMap(([slug, label]) => [
      ["ketua-" + slug, "ketua_divisi", slug, "Ketua " + label],
      ["staf-" + slug, "pengurus_divisi", slug, "Pengurus " + label],
    ]),
    ["anggota", "anggota", null, "Anggota Biasa"],
  ];

  const existing = JSON.parse(sql(["-c", `SELECT coalesce(jsonb_object_agg(email, id), '{}'::jsonb)
    FROM auth.users WHERE raw_app_meta_data->>'himakala_demo' = 'true'`]));
  const profiles = [];

  for (const [index, [alias, peran, divisi, jabatan]] of roles.entries()) {
    const email = alias + "@himakala.example.invalid";
    const existingId = existing[email];
    const route = "/auth/v1/admin/users" + (existingId ? "/" + existingId : "");
    const response = await fetch(new URL(route, api), {
      method: existingId ? "PUT" : "POST",
      headers: { apikey: SERVICE_ROLE_KEY, Authorization: "Bearer " + SERVICE_ROLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, email_confirm: true, app_metadata: { himakala_demo: true } }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Auth Admin gagal untuk fixture " + alias + " (HTTP " + response.status + ").");
    const { id } = await response.json();
    if (!id || (existingId && id !== existingId)) throw new Error("ID Auth fixture tidak sesuai.");
    profiles.push({
      auth_id: id, email, peran, divisi, jabatan, nama: "[DEMO] " + jabatan,
      nrp: String(9900000000 + index + 1),
      prodi: index % 2 === 0 ? "Teknik Informatika" : "Multimedia Broadcasting",
    });
  }

  const result = sql(["-v", "fixtures=" + JSON.stringify(profiles)], readFileSync(sqlFile, "utf8"));
  console.log(result);
  console.log("Contoh NRP lokal:", profiles[0].nrp, "(Ketua),", profiles.at(-1).nrp, "(Anggota).");
}

run().catch((error) => {
  if (error.stderr) {
    // Do not print subprocess arguments, headers or credentials.
    console.error(String(error.stderr).split("\n").filter((line) => /ERROR:|FATAL:/.test(line)).join("\n") ||
      "Perintah Docker/PostgreSQL gagal.");
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
});
