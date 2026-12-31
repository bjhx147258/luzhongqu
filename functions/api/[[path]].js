const SESSION_COOKIE = "suimo_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const PASSWORD_ITERATIONS = 100000;
const QQ_RE = /^[0-9]{5,12}$/;
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function json(data, status = 200, extraHeaders = {}) {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "same-origin");
  return new Response(JSON.stringify(data), { status, headers });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

async function readBody(request) {
  try {
    const value = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return null;
  }
}

function base64url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64url(value) {
  const s = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = s + "=".repeat((4 - (s.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return base64url(new Uint8Array(digest));
}

function constantTimeEqual(a, b) {
  a = String(a ?? "");
  b = String(b ?? "");
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

async function passwordHash(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
    key, 256
  );
  return { salt: base64url(salt), hash: base64url(new Uint8Array(bits)) };
}

async function verifyPassword(password, saltText, expectedHash) {
  try {
    const salt = fromBase64url(saltText);
    const key = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
      key, 256
    );
    return constantTimeEqual(base64url(new Uint8Array(bits)), expectedHash);
  } catch {
    return false;
  }
}

function cookieValue(header, name) {
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

function sessionCookie(token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

async function createSession(env, role, qq) {
  const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, role, qq, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(await sha256(token), role, qq, now + SESSION_SECONDS, now).run();
  return { "Set-Cookie": sessionCookie(token) };
}

async function getSession(request, env) {
  const token = cookieValue(request.headers.get("Cookie"), SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256(token);
  const now = Math.floor(Date.now() / 1000);
  const session = await env.DB.prepare(
    "SELECT token_hash, role, qq, expires_at FROM sessions WHERE token_hash = ?"
  ).bind(tokenHash).first();
  if (!session) return null;
  if (Number(session.expires_at) <= now) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  if (session.role === "user") {
    const user = await env.DB.prepare("SELECT status FROM users WHERE qq = ?").bind(session.qq).first();
    if (!user || user.status !== "active") {
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
      return null;
    }
  }
  return session;
}

async function requireAdmin(request, env) {
  const session = await getSession(request, env);
  return session && session.role === "admin" ? session : null;
}

async function addLog(env, qq, event, success, detail = "") {
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    "INSERT INTO login_logs (qq, event, success, detail, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(String(qq || ""), String(event), success ? 1 : 0, String(detail).slice(0, 180), now).run();
  // Minimal operational history: at most 50 entries and no older than 7 days.
  await env.DB.prepare("DELETE FROM login_logs WHERE created_at < ?").bind(now - 7 * 86400).run();
  await env.DB.prepare("DELETE FROM login_logs WHERE id NOT IN (SELECT id FROM login_logs ORDER BY id DESC LIMIT 50)").run();
}

async function attemptKey(request, qq) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  return sha256(`${ip}|${qq}`);
}

async function checkRateLimit(request, env, qq) {
  const key = await attemptKey(request, qq);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("DELETE FROM auth_attempts WHERE created_at < ?").bind(now - 86400).run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now).run();
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM auth_attempts WHERE ip_hash = ? AND created_at > ?"
  ).bind(key, now - 900).first();
  if (Number(row?.count || 0) >= 12) return { blocked: true, key };
  await env.DB.prepare(
    "INSERT INTO auth_attempts (ip_hash, qq, created_at) VALUES (?, ?, ?)"
  ).bind(key, String(qq), now).run();
  return { blocked: false, key };
}

async function clearAttempts(env, key) {
  await env.DB.prepare("DELETE FROM auth_attempts WHERE ip_hash = ?").bind(key).run();
}

function newInviteCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const chars = Array.from(bytes, b => INVITE_ALPHABET[b % INVITE_ALPHABET.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

async function authUser(request, env) {
  const body = await readBody(request);
  if (!body) return fail("请求内容格式不正确。");
  const qq = String(body.qq || "").trim();
  const password = String(body.password || "");
  const inviteCode = String(body.invite_code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  if (!QQ_RE.test(qq)) return fail("QQ 号码格式不正确，请输入 5–12 位数字。");
  if (password.length < 8 || password.length > 128) return fail("岁末手帖密码须为 8–128 位。");

  const rate = await checkRateLimit(request, env, qq);
  if (rate.blocked) return fail("尝试次数过多，请 15 分钟后再试。", 429);

  const existing = await env.DB.prepare(
    "SELECT qq, salt, password_hash, status FROM users WHERE qq = ?"
  ).bind(qq).first();

  let event = "login";
  let recoveryCode = null;

  if (existing) {
    if (existing.status !== "active") {
      await addLog(env, qq, "login", false, "账号已暂停");
      return fail("该账号已被管理员暂停使用。", 403);
    }
    const valid = await verifyPassword(password, existing.salt, existing.password_hash);
    if (!valid) {
      await addLog(env, qq, "login", false, "密码错误");
      return fail("QQ 号码或岁末手帖密码错误。", 401);
    }
    await env.DB.prepare("UPDATE users SET last_login = ? WHERE qq = ?")
      .bind(Math.floor(Date.now() / 1000), qq).run();
    await addLog(env, qq, "login", true, "登录成功");

    // Existing accounts created before self-recovery was added receive a code
    // on their next successful login, shown to them once.
    const storedRecovery = await env.DB.prepare(
      "SELECT code_hash FROM user_recovery_codes WHERE qq = ?"
    ).bind(qq).first();
    if (!storedRecovery) {
      const candidate = newInviteCode();
      const candidateHash = await sha256(candidate.replace(/-/g, ""));
      await env.DB.prepare(
        "INSERT INTO user_recovery_codes (qq, code_hash, created_at) VALUES (?, ?, ?) " +
        "ON CONFLICT(qq) DO NOTHING"
      ).bind(qq, candidateHash, Math.floor(Date.now() / 1000)).run();
      const afterInsert = await env.DB.prepare(
        "SELECT code_hash FROM user_recovery_codes WHERE qq = ?"
      ).bind(qq).first();
      if (afterInsert?.code_hash === candidateHash) recoveryCode = candidate;
    }
  } else {
    const white = await env.DB.prepare("SELECT qq FROM whitelist WHERE qq = ?").bind(qq).first();
    let usedInvite = false;
    if (!white) {
      if (!inviteCode) {
        await addLog(env, qq, "register", false, "不在白名单且没有邀请码");
        return fail("这个 QQ 尚未加入白名单，请填写全员共享邀请码。", 403);
      }
      const invite = await env.DB.prepare(
        "SELECT code_hash, expires_at FROM shared_invite WHERE id = 1"
      ).first();
      const now = Math.floor(Date.now() / 1000);
      if (!invite?.code_hash || (invite.expires_at && Number(invite.expires_at) <= now)) {
        await addLog(env, qq, "register", false, "共享邀请码不存在或已过期");
        return fail("当前共享邀请码不可用，请联系管理员。", 403);
      }
      const suppliedHash = await sha256(inviteCode);
      if (!constantTimeEqual(suppliedHash, invite.code_hash)) {
        await addLog(env, qq, "register", false, "共享邀请码错误");
        return fail("共享邀请码不正确。", 403);
      }
      usedInvite = true;
    }

    const credentials = await passwordHash(password);
    const now = Math.floor(Date.now() / 1000);
    recoveryCode = newInviteCode();
    const recoveryHash = await sha256(recoveryCode.replace(/-/g, ""));
    try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO users (qq, salt, password_hash, status, created_at, last_login) VALUES (?, ?, ?, 'active', ?, ?)"
        ).bind(qq, credentials.salt, credentials.hash, now, now),
        env.DB.prepare(
          "INSERT INTO user_recovery_codes (qq, code_hash, created_at) VALUES (?, ?, ?)"
        ).bind(qq, recoveryHash, now)
      ]);
    } catch {
      return fail("这个 QQ 已经注册，或账号初始化暂时失败，请稍后重试。", 409);
    }

    if (usedInvite) {
      await env.DB.prepare("UPDATE shared_invite SET used_count = used_count + 1 WHERE id = 1").run();
    }
    event = "register";
    await addLog(env, qq, "register", true, white ? "白名单直接注册" : "共享邀请码注册");
  }

  await clearAttempts(env, rate.key);
  const headers = await createSession(env, "user", qq);
  return json({
    ok: true,
    event,
    user: { qq, role: "user", is_admin: false },
    ...(recoveryCode ? { recovery_code: recoveryCode } : {})
  }, 200, headers);
}

async function createRecoveryCode(request, env) {
  const session = await getSession(request, env);
  if (!session || session.role !== "user") return fail("请先登录用户账号。", 401);
  const qq = String(session.qq || "");
  const user = await env.DB.prepare("SELECT qq, status FROM users WHERE qq = ?").bind(qq).first();
  if (!user || user.status !== "active") return fail("账号当前不可用。", 403);

  const code = newInviteCode();
  const codeHash = await sha256(code.replace(/-/g, ""));
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    "INSERT INTO user_recovery_codes (qq, code_hash, created_at) VALUES (?, ?, ?) " +
    "ON CONFLICT(qq) DO UPDATE SET code_hash = excluded.code_hash, created_at = excluded.created_at"
  ).bind(qq, codeHash, now).run();

  await addLog(env, qq, "recovery_code_rotate", true, "用户自行更新恢复码");
  return json({ ok: true, recovery_code: code });
}

async function resetPasswordWithCode(request, env) {
  const body = await readBody(request);
  if (!body) return fail("请求内容格式不正确。");
  const qq = String(body.qq || "").trim();
  const code = String(body.reset_code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const password = String(body.password || "");
  if (!QQ_RE.test(qq)) return fail("QQ 号码格式不正确。");
  if (code.length < 8) return fail("请输入注册时保存的自助恢复码。");
  if (password.length < 8 || password.length > 128) return fail("新密码须为 8–128 位。");

  const rate = await checkRateLimit(request, env, "reset:" + qq);
  if (rate.blocked) return fail("尝试次数过多，请 15 分钟后再试。", 429);

  const oldHash = await sha256(code);
  const stored = await env.DB.prepare(
    "SELECT code_hash FROM user_recovery_codes WHERE qq = ?"
  ).bind(qq).first();
  if (!stored || !constantTimeEqual(oldHash, stored.code_hash)) {
    await addLog(env, qq, "password_reset", false, "自助恢复码错误");
    return fail("QQ 或自助恢复码不正确。请使用注册时保存的恢复码。", 403);
  }

  const credentials = await passwordHash(password);
  const newRecoveryCode = newInviteCode();
  const newRecoveryHash = await sha256(newRecoveryCode.replace(/-/g, ""));
  const now = Math.floor(Date.now() / 1000);

  // Atomically update the password and rotate the single-use recovery code.
  const results = await env.DB.batch([
    env.DB.prepare(
      "UPDATE users SET salt = ?, password_hash = ? WHERE qq = ? AND status = 'active' " +
      "AND EXISTS (SELECT 1 FROM user_recovery_codes WHERE qq = ? AND code_hash = ?)"
    ).bind(credentials.salt, credentials.hash, qq, qq, oldHash),
    env.DB.prepare(
      "UPDATE user_recovery_codes SET code_hash = ?, created_at = ? WHERE qq = ? AND code_hash = ?"
    ).bind(newRecoveryHash, now, qq, oldHash)
  ]);

  const changed = Number(results?.[0]?.meta?.changes || 0);
  if (!changed) return fail("恢复码已使用或已失效，请使用最新的恢复码。", 403);

  await env.DB.prepare("DELETE FROM sessions WHERE role = 'user' AND qq = ?").bind(qq).run();
  await clearAttempts(env, rate.key);
  await addLog(env, qq, "password_reset", true, "用户自行使用恢复码重设密码");
  return json({
    ok: true,
    message: "密码已重置。请保存系统新生成的恢复码，再使用新密码登录。",
    recovery_code: newRecoveryCode
  });
}

async function adminLogin(request, env) {
  const body = await readBody(request);
  if (!body) return fail("请求内容格式不正确。");
  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  const expectedUser = String(env.ADMIN_USER || "admin");
  const expectedPassword = String(env.ADMIN_PASSWORD || "");
  if (!expectedPassword) return fail("管理员密码尚未在 Cloudflare Workers 运行时密钥中设置。", 503);

  const key = await attemptKey(request, "admin");
  const now = Math.floor(Date.now() / 1000);
  const attempts = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM auth_attempts WHERE ip_hash = ? AND created_at > ?"
  ).bind(key, now - 900).first();
  if (Number(attempts?.count || 0) >= 12) return fail("管理员登录尝试过多，请 15 分钟后再试。", 429);
  await env.DB.prepare("INSERT INTO auth_attempts (ip_hash, qq, created_at) VALUES (?, 'admin', ?)")
    .bind(key, now).run();

  if (!constantTimeEqual(username, expectedUser) || !constantTimeEqual(password, expectedPassword)) {
    await addLog(env, "admin", "admin_login", false, "管理员账号或密码错误");
    return fail("管理员账号或密码错误。", 401);
  }
  await clearAttempts(env, key);
  await addLog(env, expectedUser, "admin_login", true, "管理员登录");
  const headers = await createSession(env, "admin", expectedUser);
  return json({ ok: true, admin: expectedUser }, 200, headers);
}

async function adminOverview(env) {
  const [usersResult, whiteResult, invite, logsResult, statsResult] = await Promise.all([
    env.DB.prepare(
      "SELECT u.qq, u.status, u.created_at, u.last_login, CASE WHEN w.qq IS NULL THEN 0 ELSE 1 END AS whitelisted " +
      "FROM users u LEFT JOIN whitelist w ON w.qq = u.qq ORDER BY u.created_at DESC"
    ).all(),
    env.DB.prepare("SELECT qq, added_at FROM whitelist ORDER BY added_at DESC").all(),
    env.DB.prepare("SELECT preview, expires_at, used_count, created_at, revoked_at, code_hash FROM shared_invite WHERE id = 1").first(),
    env.DB.prepare("SELECT qq, event, success, detail, created_at FROM login_logs ORDER BY id DESC LIMIT 80").all(),
    env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM users) AS users, " +
      "(SELECT COUNT(*) FROM users WHERE status = 'active') AS active, " +
      "(SELECT COUNT(*) FROM whitelist) AS whitelist"
    ).first()
  ]);
  return {
    stats: {
      users: Number(statsResult?.users || 0),
      active: Number(statsResult?.active || 0),
      whitelist: Number(statsResult?.whitelist || 0),
      inviteActive: !!invite?.code_hash && !invite?.revoked_at && (!invite?.expires_at || Number(invite.expires_at) > Math.floor(Date.now() / 1000))
    },
    users: usersResult.results || [],
    whitelist: whiteResult.results || [],
    invite: invite ? {
      preview: invite.preview,
      expires_at: invite.expires_at,
      used_count: invite.used_count,
      created_at: invite.created_at,
      active: !!invite.code_hash && !invite.revoked_at
    } : null,
    logs: logsResult.results || []
  };
}

async function adminAction(request, env, path) {
  const body = await readBody(request);
  if (!body) return fail("请求内容格式不正确。");

  if (path === "/api/admin/whitelist/add") {
    const qq = String(body.qq || "").trim();
    if (!QQ_RE.test(qq)) return fail("QQ 号码格式不正确。");
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare(
      "INSERT INTO whitelist (qq, added_at) VALUES (?, ?) " +
      "ON CONFLICT(qq) DO UPDATE SET added_at = excluded.added_at"
    ).bind(qq, now).run();
    await addLog(env, qq, "whitelist_add", true, "加入 QQ 白名单");
    return json({ ok: true });
  }

  if (path === "/api/admin/whitelist/remove") {
    const qq = String(body.qq || "").trim();
    await env.DB.prepare("DELETE FROM whitelist WHERE qq = ?").bind(qq).run();
    await addLog(env, qq, "whitelist_remove", true, "移出 QQ 白名单");
    return json({ ok: true });
  }

  if (path === "/api/admin/invite/rotate") {
    let days = Number(body.expires_days ?? 0);
    if (!Number.isInteger(days) || days < 0 || days > 3650) return fail("有效天数须为 0–3650，0 表示永不过期。");
    const code = newInviteCode();
    const normalized = code.replace(/-/g, "");
    const codeHash = await sha256(normalized);
    const now = Math.floor(Date.now() / 1000);
    const expires = days ? now + days * 86400 : null;
    const preview = code.slice(0, 4) + "-****-****";
    await env.DB.prepare(
      "INSERT INTO shared_invite (id, code_hash, preview, expires_at, used_count, created_at, revoked_at) " +
      "VALUES (1, ?, ?, ?, 0, ?, NULL) " +
      "ON CONFLICT(id) DO UPDATE SET code_hash = excluded.code_hash, preview = excluded.preview, " +
      "expires_at = excluded.expires_at, used_count = 0, created_at = excluded.created_at, revoked_at = NULL"
    ).bind(codeHash, preview, expires, now).run();
    await addLog(env, "all", "invite_rotate", true, "生成新的全员共享邀请码，旧码已失效");
    return json({ ok: true, code });
  }

  if (path === "/api/admin/invite/revoke") {
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare(
      "UPDATE shared_invite SET code_hash = NULL, preview = NULL, revoked_at = ? WHERE id = 1"
    ).bind(now).run();
    await addLog(env, "all", "invite_revoke", true, "撤销全员共享邀请码");
    return json({ ok: true });
  }

  if (path === "/api/admin/users/status") {
    const qq = String(body.qq || "").trim();
    const status = String(body.status || "");
    if (!QQ_RE.test(qq) || !["active", "blocked"].includes(status)) return fail("QQ 或用户状态无效。");
    await env.DB.prepare("UPDATE users SET status = ? WHERE qq = ?").bind(status, qq).run();
    if (status === "blocked") await env.DB.prepare("DELETE FROM sessions WHERE role = 'user' AND qq = ?").bind(qq).run();
    await addLog(env, qq, "user_status", true, status === "blocked" ? "封禁用户" : "恢复用户");
    return json({ ok: true });
  }

  return fail("后台操作不存在。", 404);
}


// Device-to-device signaling only. The document travels over a WebRTC data channel.
async function devicePair(request,env,path){
 const session=await getSession(request,env);
 if(!session)return fail("请先登录同一个 QQ 账号。",401);
 const now=Math.floor(Date.now()/1000),qq=session.qq;
 let b;
 try{
  const reader=request.body?.getReader(),decoder=new TextDecoder();let raw="",size=0;
  if(!reader)return fail("请求格式错误。");
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();return fail("配对信令过大。",413);}raw+=decoder.decode(value,{stream:true});}
  raw+=decoder.decode();b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b))throw Error();
 }catch{return fail("请求格式错误。");}
 const action=path.slice("/api/pair/".length);
 const sdpOK=s=>typeof s==="string"&&s.length<=24000&&s.startsWith("v=0")&&/^m=application /m.test(s)&&!/^m=(audio|video) /m.test(s);
 const randomHex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,"0")).join("");
 if(action==="create"){
  if(!sdpOK(b.offer))return fail("连接信令无效。");
  await env.DB.prepare("DELETE FROM device_pairings WHERE expires_at<=?").bind(now).run();
  const id=randomHex(16),code=randomHex(6).toUpperCase(),owner=randomHex(24),expires=now+600;
  await env.DB.prepare("INSERT INTO device_pairings(qq,id,code_hash,owner_hash,offer,answer,expires_at) VALUES(?,?,?,?,?,NULL,?) ON CONFLICT(qq) DO UPDATE SET id=excluded.id,code_hash=excluded.code_hash,owner_hash=excluded.owner_hash,offer=excluded.offer,answer=NULL,expires_at=excluded.expires_at").bind(qq,id,await sha256(code),await sha256(owner),b.offer,expires).run();
  return json({id,code,owner,expires});
 }
 const row=await env.DB.prepare("SELECT * FROM device_pairings WHERE qq=? AND expires_at>?").bind(qq,now).first();
 if(!row)return fail("没有有效配对，请重新生成配对码。",404);
 if(action==="join"||action==="answer"){
  const code=String(b.code||"").replace(/[\s-]/g,"").toUpperCase();
  if(!/^[0-9A-F]{12}$/.test(code)||!constantTimeEqual(await sha256(code),row.code_hash))return fail("配对码无效或已过期。",404);
  if(row.answer)return fail("配对码已使用，请重新生成。",409);
  if(action==="join")return json({id:row.id,offer:row.offer,expires:row.expires_at});
  if(b.id!==row.id||!sdpOK(b.answer))return fail("连接信令无效。");
  const result=await env.DB.prepare("UPDATE device_pairings SET answer=? WHERE qq=? AND id=? AND answer IS NULL AND expires_at>?").bind(b.answer,qq,row.id,now).run();
  return result.meta.changes===1?json({ok:true}):fail("配对已失效。",409);
 }
 if(b.id!==row.id||!constantTimeEqual(await sha256(String(b.owner||"")),row.owner_hash))return fail("配对权限无效。",403);
 if(action==="status")return json({answer:row.answer});
 if(action==="close"){await env.DB.prepare("DELETE FROM device_pairings WHERE qq=? AND id=?").bind(qq,row.id).run();return json({ok:true});}
 return fail("接口不存在。",404);
}

export async function onRequest(context) {
  const { request, env } = context;
  if (!env.DB) return fail("Cloudflare D1 尚未绑定。请在当前 Worker 的 wrangler.jsonc 中配置名为 DB 的 D1 binding。", 503);

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (method === "GET" && path === "/api/health") return json({ ok: true });
  if (method === "GET" && path === "/api/me") {
    const session = await getSession(request, env);
    if (!session) return fail("未登录。", 401);
    if (session.role === "admin") {
      return json({ user: { qq: session.qq, role: "admin", is_admin: true } });
    }
    return json({ user: { qq: session.qq, role: "user", is_admin: false } });
  }

  if (method === "POST") {
    const origin = request.headers.get("Origin");
    if (origin && new URL(origin).origin !== url.origin) return fail("跨站请求已被拒绝。", 403);
    if (path.startsWith("/api/pair/")) return devicePair(request, env, path);
    if (path === "/api/auth") return authUser(request, env);
    if (path === "/api/account/recovery-code/create") return createRecoveryCode(request, env);
    if (path === "/api/password/reset") return resetPasswordWithCode(request, env);
    if (path === "/api/admin/login") return adminLogin(request, env);
    if (path === "/api/logout") {
      const token = cookieValue(request.headers.get("Cookie"), SESSION_COOKIE);
      if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
      return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
    }
    if (path.startsWith("/api/admin/")) {
      const session = await requireAdmin(request, env);
      if (!session) return fail("请先登录管理员后台。", 401);
      return adminAction(request, env, path);
    }
  }

  if (method === "GET" && path === "/api/admin/overview") {
    const session = await requireAdmin(request, env);
    if (!session) return fail("请先登录管理员后台。", 401);
    return json(await adminOverview(env));
  }

  return fail("接口不存在。", 404);
}
