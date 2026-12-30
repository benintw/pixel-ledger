/** Keep backend details out of auth UI and translate common actionable errors. */
export function authError(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  const msg = error instanceof Error ? error.message : "";
  if (/rate_limit|too_many|over_email_send_rate_limit/.test(code) || /rate limit/i.test(msg)) return "操作太頻繁，請稍後再試。";
  if (/weak_password/.test(code)) return "密碼強度不足，請換一組較長的密碼。";
  if (/email_address_not_authorized|email_address_invalid/.test(code)) return "目前無法寄信到這個信箱，請聯絡管理者。";
  if (/signup_disabled/.test(code)) return "目前暫停開放註冊，請稍後再試。";
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return "網路連線失敗，請確認連線後再試一次。";
  return "目前無法完成操作，請稍後再試。";
}
