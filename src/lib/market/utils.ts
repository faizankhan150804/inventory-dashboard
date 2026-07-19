export function quintalToKg(price: number | string): number {
  return Number(price) / 100;
}

export function convertArrivalDateToISO(value: string): string | null {
  if (!value) {
    return null;
  }

  const trimmedValue = value.trim();

  // Already in YYYY-MM-DD format
  const isoPattern = /^\d{4}-\d{2}-\d{2}$/;

  if (isoPattern.test(trimmedValue)) {
    return trimmedValue;
  }

  // AGMARKNET commonly returns DD/MM/YYYY
  const parts = trimmedValue.split("/");

  if (parts.length !== 3) {
    return null;
  }

  const [day, month, year] = parts;

  if (!day || !month || !year) {
    return null;
  }

  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);

  if (
    !Number.isInteger(parsedDay) ||
    !Number.isInteger(parsedMonth) ||
    !Number.isInteger(parsedYear)
  ) {
    return null;
  }

  if (
    parsedDay < 1 ||
    parsedDay > 31 ||
    parsedMonth < 1 ||
    parsedMonth > 12
  ) {
    return null;
  }

  return [
    String(parsedYear).padStart(4, "0"),
    String(parsedMonth).padStart(2, "0"),
    String(parsedDay).padStart(2, "0"),
  ].join("-");
}