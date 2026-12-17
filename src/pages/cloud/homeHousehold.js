/** Shared household helpers for the home venue console (FR-SW-UI-022). */

export function ageYears(dateOfBirth, now = new Date()) {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateOfBirth))) return null
  const [year, month, day] = String(dateOfBirth).split('-').map(Number)
  let age = now.getUTCFullYear() - year
  const hadBirthday =
    now.getUTCMonth() + 1 > month
    || (now.getUTCMonth() + 1 === month && now.getUTCDate() >= day)
  if (!hadBirthday) age -= 1
  return age >= 0 ? age : null
}
